"""Pièces de tenue construites autour du corps."""
from commun import *


def simuler(ob, epingle, images=45, obstacle=None, **reglages):
    """Simulation de tissu : `epingle` (0 à 1 par point) retient l'étoffe."""
    g = ob.vertex_groups.new(name='epingle')
    for i, p in enumerate(epingle):
        if p > 0:
            g.add([i], float(p), 'REPLACE')
    if obstacle:
        c = obstacle.modifiers.new('collision', 'COLLISION')
        obstacle.collision.thickness_outer = 0.004
        obstacle.collision.cloth_friction = 8
    m = ob.modifiers.new('tissu', 'CLOTH')
    s = m.settings
    s.quality = reglages.get('qualite', 8)
    s.mass = reglages.get('masse', 0.12)
    s.tension_stiffness = s.compression_stiffness = reglages.get('raideur', 12)
    s.shear_stiffness = reglages.get('cisaillement', 4)
    s.bending_stiffness = reglages.get('pliure', 0.05)
    s.tension_damping = s.compression_damping = 4
    s.air_damping = 2
    s.shrink_min = s.shrink_max = reglages.get('retrait', -0.06)
    s.vertex_group_mass = 'epingle'
    s.effector_weights.gravity = reglages.get('gravite', 1.0)
    if reglages.get('cousu'):  # forme où l'étoffe n'est pas tendue, si ce n'est pas celle de départ
        s.rest_shape_key = reglages['cousu']
    m.collision_settings.collision_quality = 4
    m.collision_settings.distance_min = 0.004
    m.collision_settings.use_self_collision = reglages.get('auto', False)
    m.point_cache.frame_end = images + 2
    scene = bpy.context.scene
    for f in range(1, images + 1):
        scene.frame_set(f)
    dep = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dep)
    v = np.empty(len(ob.data.vertices) * 3, np.float32)
    ev.data.vertices.foreach_get('co', v)
    ob.modifiers.remove(m)
    if obstacle:
        obstacle.modifiers.remove(c)
    scene.frame_set(1)
    deplacer(ob, v.reshape(-1, 3))
    return ob


def corps_collision(C, epaisseur=0.0):
    ob, _ = C.region(np.ones(len(C.faces), bool), 'obstacle')
    if epaisseur:
        deplacer(ob, points(ob) + normales_ob(ob) * epaisseur)
    ob.hide_render = True
    return ob


def bords(ob):
    """Points au bord d'une surface ouverte."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    b = np.array([v.is_boundary for v in bm.verts])
    bm.free()
    return b


def attribut(ob, nom, valeurs):
    a = ob.data.attributes.get(nom) or ob.data.attributes.new(nom, 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.asarray(valeurs, np.float32))


def lire_attribut(ob, nom):
    b = np.empty(len(ob.data.vertices), np.float32)
    ob.data.attributes[nom].data.foreach_get('value', b)
    return b


def short(C, haut=1.02, bas=0.655, ampleur=0.05, colle=0.007):
    """Short ample : la peau du bassin et des cuisses, élargie puis simulée."""
    j = C.j
    c = C.centres
    p = C.poids[C.faces].mean(1)
    zone = p[:, [INDICE[n] for n in ('bassin', 'dos1', 'dos2', 'cuisseG', 'cuisseD', 'cuisseVG', 'cuisseVD')]].sum(1) > 0.6
    ob, ids = C.region(zone & (c[:, 2] < haut + 0.005) & (c[:, 2] > bas - 0.005), 'short')
    v = points(ob)
    n = normales_ob(ob)
    bord = bords(ob)
    en_haut = bord & (v[:, 2] > 0.95)
    en_bas = bord & ~en_haut
    v[en_haut, 2] = haut
    v[en_bas, 2] = bas
    v = lisser(v, voisins(ob), 25, 0.5, bord * 1.0)
    deplacer(ob, v)
    n = normales_ob(ob)
    # Écartement : la taille colle, les jambes s'évasent.
    f = marche(haut - 0.05, bas, v[:, 2])
    cote = np.where(v[:, 0] > 0, 1, -1)
    axe = np.where(cote[:, None] > 0, j['cuisseG'], j['cuisseD'])
    fin = np.where(cote[:, None] > 0, j['tibiaG'], j['tibiaD'])
    t = np.clip((axe[:, 2] - v[:, 2]) / (axe[:, 2] - fin[:, 2]), 0, 1)[:, None]
    centre = axe + (fin - axe) * t
    radial = (v - centre) * [1, 1, 0]
    radial /= np.linalg.norm(radial, axis=1, keepdims=True).clip(1e-6)
    direction = n * (1 - f[:, None]) + radial * f[:, None]
    v = v + direction * (colle + ampleur * f[:, None])
    # Fente remontée sur le côté.
    lateral = marche(0.6, 1.0, radial[:, 0] * cote)
    v[:, 2] += 0.045 * lateral * marche(bas + 0.09, bas, v[:, 2])
    # Les deux jambes ne se traversent pas.
    v[:, 0] = np.where(cote > 0, np.maximum(v[:, 0], np.where(v[:, 2] < 0.83, 0.006, 0)), np.minimum(v[:, 0], np.where(v[:, 2] < 0.83, -0.006, 0)))
    deplacer(ob, v)
    attribut(ob, 'epingle', np.where(v[:, 2] > haut - 0.045, 1.0, 0.0))
    leger = copie(ob, 'short-leger')
    subdiviser(leger, 1)
    avant_leger = points(leger)
    subdiviser(ob, 3)
    avant = points(ob)
    # Bande sur l'extérieur et liseré de l'ourlet, repérés sur le tissu à plat.
    cote = np.where(avant[:, 0] > 0, 1, -1)
    axe = np.where(cote[:, None] > 0, j['cuisseG'], j['cuisseD'])
    fin = np.where(cote[:, None] > 0, j['tibiaG'], j['tibiaD'])
    t = np.clip((axe[:, 2] - avant[:, 2]) / (axe[:, 2] - fin[:, 2]), 0, 1)[:, None]
    r = (avant - axe - (fin - axe) * t) * [1, 1, 0]
    r_ = r / np.linalg.norm(r, axis=1, keepdims=True).clip(1e-6)
    lateral = marche(0.6, 1.0, r_[:, 0] * cote)
    attribut(ob, 'bande', np.where(r_[:, 0] * cote > 0.2, 0.05 - np.abs(r[:, 1] - 0.004), 0))
    attribut(ob, 'bord', avant[:, 2] - bas - 0.045 * lateral)
    obstacle = corps_collision(C)
    simuler(ob, lire_attribut(ob, 'epingle'), 40, obstacle, retrait=-0.025, pliure=0.45, raideur=10)
    apres = lisser(points(ob), voisins(ob), 3, 0.5)
    deplacer(ob, apres)
    bpy.data.objects.remove(obstacle)
    from mathutils.kdtree import KDTree
    k = KDTree(len(avant))
    for i, q in enumerate(avant):
        k.insert(q, i)
    k.balance()
    deplacer(leger, np.array([apres[k.find(q)[1]] for q in avant_leger]))
    return ob, leger


def poids_comme(source, poids, pts):
    """Poids repris du vêtement au plus près : ce qui le double le suit exactement."""
    from mathutils.kdtree import KDTree
    arbre = KDTree(len(source.data.vertices))
    for i, p in enumerate(points(source)):
        arbre.insert(Vector(p), i)
    arbre.balance()
    sortie = np.zeros((len(pts), poids.shape[1]))
    for k, p in enumerate(pts):
        proches = arbre.find_n(Vector(p), 4)
        d = np.array([1 / (e ** 2 + 1e-8) for _, _, e in proches])
        sortie[k] = (poids[[i for _, i, _ in proches]] * (d / d.sum())[:, None]).sum(0)
    return sortie


def doublure(ob, hauteur, epaisseur=0.005):
    """Rabat intérieur le long des ourlets du bas, pour qu'on ne voie pas au travers. Il longe l'étoffe, dedans."""
    v = points(ob)
    n = normales_ob(ob)
    arbre = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    libres = [e for e in bm.edges if e.is_boundary and max(x.co.z for x in e.verts) < 0.95]
    faces, sommets = [], []
    index = {}
    def ajoute(i, etage):
        if (i, etage) not in index:
            index[i, etage] = len(sommets)
            if etage == 2:
                lieu, nn, _, _ = arbre.find_nearest(Vector(v[i] - n[i] * epaisseur) + Vector((0, 0, hauteur)))
                sommets.append(np.array(lieu) - np.array(nn) * epaisseur * 1.8)
            else:
                sommets.append(v[i] - n[i] * epaisseur * etage)
        return index[i, etage]
    for e in libres:
        f = e.link_faces[0]
        a, b = e.verts[0].index, e.verts[1].index
        coins = [x.index for x in f.verts]
        if coins[(coins.index(a) + 1) % len(coins)] != b:
            a, b = b, a
        for etage in (0, 1):
            faces.append([ajoute(b, etage), ajoute(a, etage), ajoute(a, etage + 1), ajoute(b, etage + 1)])
    bm.free()
    return maillage(ob.name + '-doublure', np.array(sommets), np.full(len(faces), 4), np.array(faces).ravel())


def anneau(C, z0, z1, marge, nom, pas=48, epaisseur=0.004, noms=('bassin', 'dos1', 'dos2')):
    """Bande horizontale serrée autour du buste. `marge` : distance au corps, fixe ou selon la hauteur."""
    loin = marge if callable(marge) else lambda z: marge
    lignes = []
    for z in np.linspace(z0, z1, 5):
        cercle = []
        for a in np.linspace(0, 2 * np.pi, pas, endpoint=False):
            d = Vector((math.cos(a), math.sin(a), 0))
            centre = Vector((0, 0.0, z))
            lieu = C.arbre.ray_cast(centre + d * 0.32, -d, 0.4)[0]
            cercle.append(np.array(lieu if lieu else centre + d * 0.13) + np.array(d) * loin(z))
        lignes.append(cercle)
    v = np.array(lignes)
    for _ in range(6):
        v = v * 0.5 + 0.25 * (np.roll(v, 1, 1) + np.roll(v, -1, 1))
    # Profil bombé, refermé vers l'intérieur en haut et en bas.
    c = v.mean(1, keepdims=True)
    rentre = lambda ligne_, z: np.concatenate([(ligne_ - c[0])[:, :2] * 0.93 + c[0][:, :2], np.full((pas, 1), z)], 1)
    profil = [rentre(v[0], z0 + 0.003)] + list(v) + [rentre(v[-1], z1 - 0.003)]
    v = np.array(profil).reshape(-1, 3)
    n = len(profil)
    faces = [[i * pas + k, i * pas + (k + 1) % pas, (i + 1) * pas + (k + 1) % pas, (i + 1) * pas + k] for i in range(n - 1) for k in range(pas)]
    return maillage(nom, v, np.full(len(faces), 4), np.array(faces).ravel())


def bottine(C, cote, haut=0.34, semelle=0.013, pas=0.0036, gomme=0.0):
    """Bottine lacée : le pied et le mollet, épaissis, orteils réunis, sur une semelle fine."""
    j = C.j
    x0 = j['pied' + cote][0]
    s = 1 if cote == 'G' else -1
    p = C.poids[C.faces].mean(1)
    zone = p[:, [INDICE[n + cote] for n in ('tibia', 'pied', 'orteils')]].sum(1) > 0.6
    if haut > 0.4:  # au niveau du genou les poids se mélangent : on coupe à hauteur fixe
        zone = C.centres[:, 0] * s > 0
    ob, _ = C.region(zone & (C.centres[:, 2] < haut + 0.03), 'pied-nu')
    activer(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.fill_holes(sides=0)
    bpy.ops.object.mode_set(mode='OBJECT')
    modifier(ob, 'REMESH', mode='VOXEL', voxel_size=0.005)
    arbre = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())

    def distance(q):
        sortie = np.empty(len(q))
        for i, pt in enumerate(q):
            lieu, nn, _, d = arbre.find_nearest(Vector(pt), 0.06)
            sortie[i] = 0.06 if lieu is None else (d if (Vector(pt) - lieu).dot(nn) > 0 else -d)
        return sortie

    pied = j['pied' + cote]
    orteils = j['orteils' + cote]
    direction = (orteils - pied) * [1, 1, 0]
    direction /= np.linalg.norm(direction)
    cotep = np.array([-direction[1], direction[0], 0])

    def f(q):
        d = distance(q) - 0.0065
        # Bout arrondi : une coque réunit les orteils.
        local = np.stack([(q - pied) @ direction, (q - pied) @ cotep, q[:, 2]], 1)
        coque = ellipsoide(local, (0.118, 0.0, 0.022), (0.078, 0.047, 0.034))
        d = union(d, coque, 0.018)
        talon = ellipsoide(local, (-0.022, 0, 0.032), (0.036, 0.034, 0.05))
        d = union(d, talon, 0.012)
        # Semelle plate qui déborde un peu.
        contour = np.minimum(capsule(local * [1, 1, 0], (-0.018, 0, 0), (0.05, 0.004 * s, 0), 0.036, 0.037), capsule(local * [1, 1, 0], (0.05, 0.004 * s, 0), (0.142, -0.004 * s, 0), 0.040, 0.048))
        if gomme:
            # Semelle épaisse de basket : elle remonte autour du pied et se relève à la pointe.
            sol_ = -semelle + 0.010 * marche(0.085, 0.165, local[:, 0]) + 0.004 * marche(0.0, -0.05, local[:, 0])
            plaque = np.maximum(contour - 0.003, np.maximum(q[:, 2] - gomme, sol_ - q[:, 2])) - 0.002
            d = union(np.maximum(d, -q[:, 2]), plaque, 0.004)
        else:
            plaque = np.maximum(contour, np.abs(q[:, 2] + semelle / 2 - 0.003) - (semelle / 2 + 0.003))
            d = np.minimum(np.maximum(d, -q[:, 2]), plaque)
        # Ourlet du haut.
        d = np.maximum(d, q[:, 2] - haut)
        return d

    mini = [x0 - 0.10, pied[1] - 0.24, -semelle - 0.012]
    maxi = [x0 + 0.10, pied[1] + 0.09, haut + 0.012]
    o = surface(f, mini, maxi, pas, 'bottine' + cote)
    fixe = marche(-semelle + 0.02, -semelle + 0.004, points(o)[:, 2])
    deplacer(o, lisser(points(o), voisins(o), 8, 0.5, fixe))
    bpy.data.objects.remove(ob)
    return o


def repere_main(C, cote):
    """Axe de la main (vers les doigts), dos de la main, côté du pouce."""
    s = {'G': '.L', 'D': '.R'}[cote]
    a = lambda n: vers_blender(np.array([humain.articulation(C.brut, n + s + '____head')]))[0] - [0, 0, C.sol]
    axe = C.j['main' + cote] - C.j['avant' + cote]
    axe /= np.linalg.norm(axe)
    pouce = a('finger2-1') - a('finger5-1')
    pouce -= axe * (pouce @ axe)
    pouce /= np.linalg.norm(pouce)
    dos = np.cross(axe, pouce)
    if dos[2] < 0:
        dos = -dos
    return np.array([pouce, dos, axe])


def gant(C, cote, echelle=1.06, pas=0.0033):
    m = repere_main(C, cote)
    o0 = C.j['main' + cote]

    def f(q):
        l = ((q - o0) @ m.T) / echelle
        x, y, z = l.T
        d = boite(l, (0, 0.002, 0.092), (0.064, 0.055, 0.076), 0.050)
        d = union(d, ellipsoide(l, (-0.002, 0.012, 0.112), (0.067, 0.056, 0.070)), 0.03)
        d = union(d, capsule(l, (-0.040, -0.040, 0.100), (0.036, -0.040, 0.102), 0.037), 0.016)
        # Pli de la paume.
        d = -union(-d, capsule(l, (-0.07, -0.070, 0.045), (0.06, -0.070, 0.045), 0.020), 0.012)
        poignet = np.hypot(x / 0.050, (y - 0.002) / 0.046)
        manchette = np.maximum((poignet - 1) * 0.047, np.maximum(z - 0.05, -0.112 - z))
        d = union(d, manchette, 0.014)
        d = union(d, capsule(l, (0.047, -0.030, 0.030), (0.062, -0.034, 0.112), 0.0265, 0.0255), 0.006)
        # Bande de serrage en relief et bourrelet du bord.
        bande = np.maximum(np.abs(poignet - 1.05) * 0.047 - 0.0035, np.abs(z + 0.030) - 0.024)
        d = union(d, bande, 0.0025)
        bourrelet = np.hypot((poignet - 1.02) * 0.047, z + 0.108) - 0.006
        d = union(d, bourrelet, 0.003)
        # L'avant-bras entre dans la manchette.
        d = np.maximum(d, -np.maximum((np.hypot(x / 0.042, (y - 0.002) / 0.038) - 1) * 0.04, z + 0.078))
        return d * echelle

    r = 0.21 * echelle
    centre = o0 + m[2] * 0.045
    ob = surface(f, centre - r, centre + r, pas, 'gant' + cote)
    deplacer(ob, lisser(points(ob), voisins(ob), 5, 0.5))
    l = ((points(ob) - o0) @ m.T) / echelle
    for i, nom in enumerate('xyz'):
        attribut(ob, 'l' + nom, l[:, i])
    return ob


# ---------- pièces de costume ----------
def grille(f, nu, nv, nom, ferme=True):
    """Surface paramétrée f(u, v) → points ; v fait le tour si `ferme`."""
    u = np.linspace(0, 1, nu)
    v = np.linspace(0, 1, nv, endpoint=not ferme)
    uu, vv = np.meshgrid(u, v, indexing='ij')
    p = f(uu.ravel(), vv.ravel())
    i, k = np.meshgrid(np.arange(nu - 1), np.arange(nv if ferme else nv - 1), indexing='ij')
    i, k = i.ravel(), k.ravel()
    k2 = (k + 1) % nv
    faces = np.stack([i * nv + k, i * nv + k2, (i + 1) * nv + k2, (i + 1) * nv + k], 1)
    return maillage(nom, p, np.full(len(faces), 4), faces.ravel())


def rayon_autour(C, a, b, avant, t, ang, marge, faux=0.05):
    """Points à `marge` de la peau, autour de l'axe a → b (t : avancement, ang : tour de 0 à 1)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    axe = (b - a) / np.linalg.norm(b - a)
    av = np.asarray(avant, float)
    av = av - axe * (av @ axe)
    av /= np.linalg.norm(av)
    cote = np.cross(axe, av)
    d = av * np.cos(ang * 2 * np.pi)[:, None] + cote * np.sin(ang * 2 * np.pi)[:, None]
    c = a + (b - a) * t[:, None]
    r = np.empty(len(t))
    for i in range(len(t)):
        # On part de l'axe vers l'extérieur : le premier contact est la peau de ce membre.
        lieu = C.arbre.ray_cast(Vector(c[i]), Vector(d[i]), 0.35)[0]
        r[i] = (lieu - Vector(c[i])).length if lieu else faux
    return c, d, r, marge


def sangle(C, centre, normale, largeur, marge, nom, pas=72, rangs=5, epaisseur=0.004):
    """Lanière plate serrée autour du buste, dans un plan incliné. `marge` : distance au corps, fixe ou selon le lieu."""
    loin = marge if callable(marge) else lambda q: marge
    n = np.asarray(normale, float)
    n /= np.linalg.norm(n)
    e1 = np.cross(n, (0, 0, 1))
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(n, e1)
    lignes = []
    for d in np.linspace(-largeur / 2, largeur / 2, rangs):
        cercle = []
        for a in np.linspace(0, 2 * np.pi, pas, endpoint=False):
            dir_ = e1 * math.cos(a) + e2 * math.sin(a)
            o = np.asarray(centre, float) + n * d
            lieu = C.arbre.ray_cast(Vector(o + dir_ * 0.42), Vector(-dir_), 0.5)[0]
            p = np.array(lieu) if lieu else o + dir_ * 0.14
            cercle.append(p + dir_ * loin(p))
        lignes.append(cercle)
    v = np.array(lignes)
    for _ in range(30):
        v = v * 0.5 + 0.25 * (np.roll(v, 1, 1) + np.roll(v, -1, 1))
        # La lanière ne rentre jamais dans le corps.
        for i in range(v.shape[0]):
            for k in range(v.shape[1]):
                lieu, nn, _, _ = C.arbre.find_nearest(Vector(v[i, k]), 0.2)
                if lieu is None:
                    continue
                h = (Vector(v[i, k]) - lieu).dot(nn)
                voulu = loin(v[i, k]) * 0.95
                if h < voulu:
                    v[i, k] += np.array(nn) * (voulu - h) * 0.7
    c = np.asarray(centre, float)
    rentre = lambda l, s: l + (c - l) / np.linalg.norm(c - l, axis=1, keepdims=True) * epaisseur * 1.6 + n * s
    v = np.concatenate([rentre(v[0], 0.0006)[None], v, rentre(v[-1], -0.0006)[None]])
    nb = len(v)
    faces = [[i * pas + k, i * pas + (k + 1) % pas, (i + 1) * pas + (k + 1) % pas, (i + 1) * pas + k] for i in range(nb - 1) for k in range(pas)]
    ob = maillage(nom, v.reshape(-1, 3), np.full(len(faces), 4), np.array(faces).ravel())
    return orienter_dehors(ob, centre)


def envers(ob, epaisseur, nom):
    """Doublure complète : la même surface, retournée, et l'épaisseur des bords."""
    v, n = points(ob), normales_ob(ob)
    f = [list(p.vertices) for p in ob.data.polygons]
    nv = len(v)
    faces = [[i + nv for i in x[::-1]] for x in f]
    aretes = {}
    for x in f:
        for a, b in zip(x, x[1:] + x[:1]):
            aretes[(a, b)] = True
    faces += [[b, a, a + nv, b + nv] for a, b in aretes if (b, a) not in aretes]
    ob2 = maillage(nom, np.concatenate([v, v - n * epaisseur]), np.array([len(x) for x in faces]), np.array([i for x in faces for i in x]))
    modifier(ob2, 'WELD', merge_threshold=1e-6)
    bm = bmesh.new()
    bm.from_mesh(ob2.data)
    bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS')
    bm.to_mesh(ob2.data)
    bm.free()
    ob2.data.polygons.foreach_set('use_smooth', np.ones(len(ob2.data.polygons), bool))
    return ob2


def orienter_dehors(ob, centre):
    """Retourne les faces si elles regardent vers le centre."""
    n, p = normales_ob(ob), points(ob)
    if ((p - np.asarray(centre)) * n).sum() < 0:
        activer(ob)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def basques(C, haut, bas, evase, nom='basques', nu=26, nv=132, fente=0.03):
    """Pan de tunique : une jupe courte fendue devant, posée à la taille puis simulée."""
    j = C.j
    centre = j['bassin'] * [0, 1, 0]
    def f(u, v):
        ang = (fente + (1 - 2 * fente) * v) * 2 * np.pi
        d = np.stack([np.sin(ang), -np.cos(ang), np.zeros(len(u))], 1)
        r = np.empty(len(u))
        for i in range(len(u)):
            o = Vector((0, centre[1], haut))
            lieu = C.arbre.ray_cast(o + Vector(d[i]) * 0.4, -Vector(d[i]), 0.45)[0]
            r[i] = (lieu - o).length + 0.016 if lieu else 0.16
        p = np.stack([np.zeros(len(u)), np.full(len(u), centre[1]), haut - u * (haut - bas)], 1)
        return p + d * (r + evase * u + 0.018 * u * np.cos(ang * 9))[:, None]
    ob = grille(f, nu, nv, nom, ferme=False)
    leger = grille(f, 9, 56, nom + '-leger', ferme=False)
    avant_leger = points(leger)
    subdiviser(ob, 1)
    avant = points(ob)
    v_ = np.arctan2(avant[:, 0], -(avant[:, 1] - centre[1])) / (2 * np.pi) % 1
    bord_ = np.minimum((avant[:, 2] - bas), np.minimum(v_ - fente, 1 - fente - v_) * 2 * np.pi * np.hypot(avant[:, 0], avant[:, 1] - centre[1]))
    attribut(ob, 'bord', bord_)
    attribut(ob, 'epingle', np.where(avant[:, 2] > haut - 0.02, 1.0, 0.0))
    obstacle = corps_collision(C, 0.008)
    simuler(ob, lire_attribut(ob, 'epingle'), 36, obstacle, retrait=-0.01, pliure=0.8, raideur=14, masse=0.18)
    apres = lisser(points(ob), voisins(ob), 4, 0.5)
    deplacer(ob, apres)
    bpy.data.objects.remove(obstacle)
    from mathutils.kdtree import KDTree
    k = KDTree(len(avant))
    for i, q in enumerate(avant):
        k.insert(q, i)
    k.balance()
    deplacer(leger, np.array([apres[k.find(q)[1]] for q in avant_leger]))
    c0 = (0, centre[1], haut + 0.3)
    return orienter_dehors(ob, c0), orienter_dehors(leger, c0)


def col_rabattu(C, nu, nv, nom, ecart=0.0270, fente=0.12):
    """Grand col de dentelle posé à plat sur les épaules, fendu devant et festonné."""
    base = C.j['cou'] * [0, 1, 0] + [0, 0.004, 0]
    lignes = []
    for q in np.linspace(fente, 2 * np.pi - fente, nv):
        dehors = np.array([math.sin(q), -math.cos(q), 0.0])
        devant = min(q - fente, 2 * np.pi - fente - q)
        longueur = 0.098 + 0.050 * math.exp(-(devant / 0.42) ** 2) - 0.030 * math.exp(-((devant - 1.45) / 0.5) ** 2) + 0.005 * abs(math.sin(q * 12))
        lieu = C.arbre.ray_cast(Vector(base + [0, 0, 1.512] + dehors * 0.4), Vector(-dehors), 0.5)
        p, n = np.array(lieu[0]), np.array(lieu[1])
        va = dehors + [0, 0, -0.5]
        trait = [p + n * 0.007 + [0, 0, 0.014], p + n * 0.012]
        pas = longueur / (nu - 2)
        for k in range(nu - 2):
            va = va - n * (n @ va)
            va /= np.linalg.norm(va)
            touche = C.arbre.ray_cast(Vector(p + va * pas + n * 0.05), Vector(-n), 0.1)
            if touche[0] is None:
                p = p + va * pas
            else:
                p, m = np.array(touche[0]), np.array(touche[1])
                n = n * 0.55 + m * 0.45
                n /= np.linalg.norm(n)
            trait.append(p + n * np.interp((k + 1) * pas, [0.004, 0.016], [0.018, ecart]))
        lignes.append(trait)
    v = np.array(lignes).transpose(1, 0, 2)
    for _ in range(5):  # l'étoffe tend les creux ; ni le tour de cou ni la fente ne bougent
        d = v.copy()
        d[2:, 1:-1] = v[2:, 1:-1] * 0.4 + 0.3 * (v[2:, 2:] + v[2:, :-2])
        v = d
    faces = [[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(nu - 1) for k in range(nv - 1)]
    ob = maillage(nom, v.reshape(-1, 3), np.full(len(faces), 4), np.array(faces).ravel())
    u = np.repeat(np.linspace(0, 1, nu), nv)
    w = np.tile(np.linspace(0, 1, nv), nu)
    attribut(ob, 'long', u)
    attribut(ob, 'tour', w)
    return orienter_dehors(ob, base + [0, 0, 1.30])


INCLINAISON = 35  # degrés entre l'axe de la main et la lame


def poing_arme(C, cote, pas=0.0021, crispin=True):
    """Gant de cuir fermé sur une poignée, avec sa manchette évasée."""
    m = repere_main(C, cote)
    o0 = C.j['main' + cote]
    b = np.array([math.sin(math.radians(INCLINAISON)), 0, math.cos(math.radians(INCLINAISON))])
    p0 = np.array([0.002, -0.026, 0.074])
    e1 = np.array([0, 1.0, 0])
    e2 = np.array([-b[2], 0, b[0]])  # vers l'avant des phalanges
    e2 = np.array([0, 0, 1.0]) - b * b[2]
    e2 /= np.linalg.norm(e2)
    chaines = []
    for k, (recul, grosseur) in enumerate(((0.0, 0.0098), (0.0, 0.0102), (0.0, 0.0099), (0.0, 0.0090))):
        s = (1.5 - k) * 0.0192 + 0.002
        c = p0 + b * s
        rho = 0.0232
        pts = [c + rho * (e1 * math.cos(math.radians(a)) + e2 * math.sin(math.radians(a))) * q for a, q in ((-12, 1.22), (52, 1.22), (112, 1.08), (178, 0.98), (238, 0.92))]
        chaines.append((pts, grosseur))
    pouce = [np.array([0.030, -0.006, 0.022]), np.array([0.043, -0.026, 0.052]), p0 + b * 0.052 + np.array([0.004, -0.018, 0.004]), p0 + b * 0.074 + np.array([-0.010, -0.017, -0.002])]

    def f(q):
        l = (q - o0) @ m.T
        x, y, z = l.T
        d = boite(l, (-0.002, 0.004, 0.043), (0.040, 0.0165, 0.050), 0.0155)
        d = union(d, ellipsoide(l, (-0.018, -0.012, 0.034), (0.022, 0.016, 0.036)), 0.012)
        d = union(d, ellipsoide(l, (0.024, -0.012, 0.030), (0.020, 0.017, 0.034)), 0.012)
        for pts, g in chaines:
            doigt = np.min([capsule(l, a_, b_, g, g * 0.97) for a_, b_ in zip(pts, pts[1:])], 0)
            articulations_ = np.min([np.linalg.norm(l - a_, axis=1) - g * 1.07 for a_ in pts[:4]], 0)
            d = union(d, union(doigt, articulations_, 0.004), 0.0045)
        d = union(d, np.min([capsule(l, a_, b_, 0.0128 - 0.0014 * i, 0.0118 - 0.0012 * i) for i, (a_, b_) in enumerate(zip(pouce, pouce[1:]))], 0), 0.005)
        poignet = np.hypot(x / 0.036, (y - 0.001) / 0.029)
        d = union(d, np.maximum((poignet - 1) * 0.031, np.maximum(z - 0.02, -0.03 - z)), 0.010)
        if crispin:
            # Manchette en entonnoir, creuse : l'avant-bras y entre.
            t = np.clip((0.0 - z) / 0.128, 0, 1)
            rayon = 0.031 + 0.036 * t ** 1.25
            ext = np.hypot(x / 1.05, y - 0.001) - rayon
            coque_ = np.maximum(np.abs(ext) - 0.0022, np.maximum(z - 0.004, -0.128 - z))
            bourrelet = np.hypot(ext, z + 0.126) - 0.0042
            d = union(np.minimum(d, coque_), bourrelet, 0.002)
        return d

    r = 0.155
    centre = o0 + m[2] * -0.012
    ob = surface(f, centre - r, centre + r, pas, 'poing' + cote)
    deplacer(ob, lisser(points(ob), voisins(ob), 4, 0.5))
    l = (points(ob) - o0) @ m.T
    for i, nom in enumerate('xyz'):
        attribut(ob, 'l' + nom, l[:, i])
    return ob, m.T @ p0, m.T @ b
