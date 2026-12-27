"""Décors : volumes sculptés, montagnes érodées, brume calculée, éclairage précalculé et export."""
import time

from chemins import BIBLI
from fabrique import *
from PIL import Image

T0 = time.time()
dit = lambda *a: print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)
OEIL = np.array([0, -21.0, 4.0])  # place moyenne de la caméra du jeu
CHAMP = (-50, 50, -30, 28)  # degrés visibles depuis cette place : gauche, droite, bas, haut


# ---------- bruit ----------
_tables = {}


def bruit3(p, echelle, graine=0):
    """Bruit lissé, entre −1 et 1."""
    t = _tables.setdefault(graine, np.random.default_rng(1000 + graine).uniform(-1, 1, (64, 64, 64)).astype(np.float32))
    q = np.asarray(p, np.float32) * echelle
    i = np.floor(q).astype(np.int32)
    f = q - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    i &= 63
    k = (i + 1) & 63
    (x0, y0, z0), (x1, y1, z1), (u, v, w) = i.T, k.T, f.T
    a = t[x0, y0, z0] * (1 - u) + t[x1, y0, z0] * u
    b = t[x0, y1, z0] * (1 - u) + t[x1, y1, z0] * u
    c = t[x0, y0, z1] * (1 - u) + t[x1, y0, z1] * u
    d = t[x0, y1, z1] * (1 - u) + t[x1, y1, z1] * u
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w


def fbm3(p, echelle, octaves=4, gain=0.5, graine=0, crete=False):
    s, a, total = 0, 1.0, 0
    for o in range(octaves):
        b = bruit3(p, echelle * 2.03 ** o, graine + o)
        s = s + a * ((1 - 2 * np.abs(b)) if crete else b)
        total += a
        a *= gain
    return s / total


# ---------- volumes ----------
def nets(d, mini, pas, nom):
    """Maillage de la surface d = 0 d'une grille (« surface nets »)."""
    n = np.array(d.shape)
    signe = d < 0
    dedans = np.zeros(n - 1, np.uint8)
    decal = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for i, j, k in decal:
        dedans += signe[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k]
    actif = (dedans > 0) & (dedans < 8)
    ijk = np.argwhere(actif)
    val = np.stack([d[ijk[:, 0] + i, ijk[:, 1] + j, ijk[:, 2] + k] for i, j, k in decal], 1)
    decal = np.array(decal)
    somme, compte = np.zeros((len(val), 3)), np.zeros(len(val))
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(decal[a] - decal[b]).sum() != 1:
                continue
            c = (val[:, a] < 0) != (val[:, b] < 0)
            t = val[c, a] / (val[c, a] - val[c, b])
            somme[c] += decal[a] + t[:, None] * (decal[b] - decal[a])
            compte[c] += 1
    sommets = np.asarray(mini) + (ijk + somme / compte[:, None]) * pas
    num = -np.ones(actif.shape, np.int32)
    num[actif] = np.arange(len(ijk))
    faces = []
    for axe in range(3):
        b, c = [x for x in range(3) if x != axe]
        s0, s1 = [slice(None)] * 3, [slice(None)] * 3
        s0[axe], s1[axe] = slice(0, -1), slice(1, None)
        d0, d1 = signe[tuple(s0)], signe[tuple(s1)]
        lieux = np.argwhere(d0 != d1)
        lieux = lieux[(lieux[:, b] > 0) & (lieux[:, c] > 0) & (lieux[:, b] < n[b] - 1) & (lieux[:, c] < n[c] - 1)]
        def cellule(db, dc):
            q = lieux.copy()
            q[:, b] -= db
            q[:, c] -= dc
            return num[q[:, 0], q[:, 1], q[:, 2]]
        quad = np.stack([cellule(1, 1), cellule(0, 1), cellule(0, 0), cellule(1, 0)], 1)
        sens = d0[tuple(lieux.T)] ^ (axe == 1)
        quad[~sens] = quad[~sens][:, ::-1]
        faces.append(quad)
    faces = np.concatenate(faces)
    return maillage(nom, sommets, np.full(len(faces), 4), faces.ravel())


class Volume:
    """Grille de distances où l'on pose, creuse et ride des formes simples."""

    def __init__(self, mini, maxi, pas, loin=1.0):
        """`loin` : distance par défaut ; à agrandir si le relief dépasse un mètre."""
        self.mini, self.pas = np.array(mini, float), pas
        self.n = np.ceil((np.array(maxi) - self.mini) / pas).astype(int) + 1
        self.d = np.full(self.n, loin, np.float32)

    def _zone(self, a, b):
        i0 = np.clip(np.floor((np.array(a) - self.mini) / self.pas).astype(int), 0, self.n - 1)
        i1 = np.clip(np.ceil((np.array(b) - self.mini) / self.pas).astype(int) + 1, 1, self.n)
        axes = [self.mini[k] + np.arange(i0[k], i1[k]) * self.pas for k in range(3)]
        g = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
        return tuple(slice(x, y) for x, y in zip(i0, i1)), g

    def _calcul(self, f, a, b):
        s, g = self._zone(a, b)
        return s, np.asarray(f(g.reshape(-1, 3)), np.float32).reshape(g.shape[:3])

    def poser(self, f, a, b, k=0.0):
        s, d = self._calcul(f, a, b)
        self.d[s] = union(self.d[s], d, k) if k else np.minimum(self.d[s], d)

    def creuser(self, f, a, b, k=0.0):
        s, d = self._calcul(f, a, b)
        self.d[s] = -union(-self.d[s], d, k) if k else np.maximum(self.d[s], -d)

    def rider(self, h, bande=0.1):
        """Ajoute h(points) mètres de matière en moins, près de la surface."""
        m = np.abs(self.d) < bande
        for lot in np.array_split(np.argwhere(m), max(1, int(m.sum() // 1500000))):
            self.d[tuple(lot.T)] += np.asarray(h(self.mini + lot * self.pas), np.float32)

    def maille(self, nom):
        return nets(self.d, self.mini, self.pas, nom)


def bloc(centre, demi, arrondi=0.02, tourne=None):
    """Pierre taillée aux arêtes adoucies ; `tourne` : petites rotations en radians."""
    centre, demi = np.asarray(centre, float), np.asarray(demi, float)
    m = None
    if tourne is not None:
        m = np.array(Matrix.Rotation(tourne[0], 3, 'X') @ Matrix.Rotation(tourne[1], 3, 'Y') @ Matrix.Rotation(tourne[2], 3, 'Z'))
    def f(p):
        q = p - centre
        if m is not None:
            q = q @ m
        return boite(q, (0, 0, 0), demi, arrondi)
    r = np.linalg.norm(demi) if tourne is not None else demi
    return f, centre - r - 0.08, centre + r + 0.08


def alleger(ob, triangles, nom):
    """Version légère par simplification ; les faces que la caméra du jeu ne peut pas voir disparaissent."""
    o = copie(ob, nom)
    modifier(o, 'TRIANGULATE')
    modifier(o, 'DECIMATE', ratio=min(1, triangles * 1.35 / len(o.data.polygons)))
    cacher_dos(o)
    modifier(o, 'DECIMATE', ratio=min(1, triangles / max(1, len(o.data.polygons))))
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    return o


def cacher_dos(o):
    vues = np.array([(x, y, z) for x in (-13, 0, 13) for y in (-48, -20, -7) for z in (-3, 4, 11)], float)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    dos = [f for f in bm.faces if ((vues - np.array(f.calc_center_median())) @ np.array(f.normal)).max() < 0]
    bmesh.ops.delete(bm, geom=dos, context='FACES')
    bm.to_mesh(o.data)
    bm.free()


def sans_miettes(ob, part=0.02):
    """Retire les morceaux détachés de la masse principale."""
    e = voisins(ob)
    n = len(ob.data.vertices)
    num = np.arange(n)
    while True:  # étiquettes propagées de proche en proche
        m = np.minimum(num[e[:, 0]], num[e[:, 1]])
        suite = num.copy()
        np.minimum.at(suite, e[:, 0], m)
        np.minimum.at(suite, e[:, 1], m)
        suite = suite[suite]
        if (suite == num).all():
            break
        num = suite
    noms, compte = np.unique(num, return_counts=True)
    petits = np.isin(num, noms[compte < part * n])
    if petits.any():
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.flatnonzero(petits)], context='VERTS')
        bm.to_mesh(ob.data)
        bm.free()
    return ob


def joindre(objets, nom):
    activer(objets[0])
    for o in objets:
        o.select_set(True)
    bpy.ops.object.join()
    objets[0].name = nom
    return objets[0]


# ---------- matières ----------
def photo(m, nom, taille=2.0, couleur=True, vec=None, decal=0.0):
    """Texture photographiée, projetée selon l'orientation de la surface ; `taille` en mètres."""
    n = m.noeud('ShaderNodeTexImage', projection='BOX', projection_blend=0.3)
    n.image = image(BIBLI + nom, couleur)
    q = m.nuance(vec or m.p, 1 / taille)
    if decal:
        a = m.noeud('ShaderNodeVectorMath', operation='ADD')
        m.lier(q, a.inputs[0])
        a.inputs[1].default_value = (decal, decal * 1.7, decal * 0.6)
        q = X(m, a.outputs[0])
    m.lier(q, n.inputs[0])
    return X(m, n.outputs['Color'])


def gris(m, c):
    n = m.noeud('ShaderNodeRGBToBW')
    m.lier(c, n.inputs[0])
    return X(m, n.outputs[0])


def geometrie(m, quoi):
    n = m.noeud('ShaderNodeNewGeometry')
    return X(m, n.outputs[quoi])


def composantes(m, v):
    s = m.noeud('ShaderNodeSeparateXYZ')
    m.lier(v, s.inputs[0])
    return tuple(X(m, s.outputs[i]) for i in range(3))


def teinter(m, c, teinte=0.5, saturation=1.0, valeur=1.0):
    n = m.noeud('ShaderNodeHueSaturation')
    n.inputs['Hue'].default_value = teinte
    m.lier(saturation, n.inputs['Saturation'])
    m.lier(valeur, n.inputs['Value'])
    m.lier(c, n.inputs['Color'])
    return X(m, n.outputs[0])


def occlusion(m, distance=0.2):
    n = m.noeud('ShaderNodeAmbientOcclusion', samples=6)
    n.inputs['Distance'].default_value = distance
    return X(m, n.outputs['AO'])


# ---------- terrains ----------
def octaves(n, m, base, nb, graine, crete=False, gain=0.5):
    alea = np.random.default_rng(graine)
    h, a, poids = np.zeros((n, m)), 1.0, 1.0
    for o in range(nb):
        k = base * 2 ** o
        g = alea.uniform(-1, 1, (max(4, round(k * n / m)) + 3, k + 3)).astype(np.float32)
        z = np.asarray(Image.fromarray(g).resize((m, n), Image.BICUBIC)).astype(np.float64)
        if crete:
            z = np.clip(1 - np.abs(z) * 1.5, 0, 1) ** 2
            h += a * z * poids
            poids = np.clip(z * 1.6, 0.15, 1)
        else:
            h += a * z
        a *= gain
    return h


def eroder(h, gouttes=90000, pas=60, graine=0, force=0.32):
    """Érosion par ruissellement : des milliers de gouttes creusent des ravins. `h` en mailles."""
    alea = np.random.default_rng(graine)
    n, m = h.shape
    h0, h = h, h.copy()
    for _ in range(10):
        h = np.clip(h, h0 - 40, h0 + 3)  # des dépôts empilés au même endroit finiraient par diverger
        k = gouttes // 10
        p = alea.uniform(1, 1, (k, 2)) * 0 + np.stack([alea.uniform(1, n - 3, k), alea.uniform(1, m - 3, k)], 1)
        d = np.zeros((k, 2))
        v, eau, charge = np.ones(k), np.ones(k), np.zeros(k)
        for _ in range(pas):
            i = np.floor(p).astype(int)
            f = p - i
            a, b, c, e = h[i[:, 0], i[:, 1]], h[i[:, 0] + 1, i[:, 1]], h[i[:, 0], i[:, 1] + 1], h[i[:, 0] + 1, i[:, 1] + 1]
            u, w = f.T
            z = (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + e * u) * w
            g = np.stack([(b - a) * (1 - w) + (e - c) * w, (c - a) * (1 - u) + (e - b) * u], 1)
            d = d * 0.12 - g * 0.88
            d /= np.linalg.norm(d, axis=1, keepdims=True).clip(1e-6)
            q = np.clip(p + d, 1, [n - 3, m - 3])
            j = np.floor(q).astype(int)
            fj = q - j
            uj, wj = fj.T
            zj = (h[j[:, 0], j[:, 1]] * (1 - uj) + h[j[:, 0] + 1, j[:, 1]] * uj) * (1 - wj) + (h[j[:, 0], j[:, 1] + 1] * (1 - uj) + h[j[:, 0] + 1, j[:, 1] + 1] * uj) * wj
            dz = zj - z
            capacite = np.maximum(-dz, 0.01) * v * eau * 6
            depose = np.where(dz > 0, np.minimum(dz, charge), np.where(charge > capacite, (charge - capacite) * 0.3, 0))
            creuse = np.where((dz <= 0) & (charge <= capacite), np.minimum((capacite - charge) * force, -dz), 0)
            delta = depose - creuse
            charge += creuse - depose
            for di, dj, part in ((0, 0, (1 - u) * (1 - w)), (1, 0, u * (1 - w)), (0, 1, (1 - u) * w), (1, 1, u * w)):
                np.add.at(h, (i[:, 0] + di, i[:, 1] + dj), delta * part)
            v = np.sqrt(np.maximum(v * v - dz * 4, 0.01)).clip(0, 6)
            eau *= 0.975
            p = q
    return np.clip(h, h0 - 40, h0 + 3)


def terrain(nom, h, x0, x1, y0, y1):
    """Relief en grille : h[profondeur, largeur] en mètres, plus fin près de la caméra."""
    n, m = h.shape
    x, y = np.linspace(x0, x1, m), np.linspace(y0, y1, n)
    xx, yy = np.meshgrid(x, y)
    p = np.stack([xx, yy, h], -1).reshape(-1, 3)
    i, k = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij')
    a = (i * m + k).ravel()
    f = np.stack([a, a + 1, a + m + 1, a + m], 1)
    return maillage(nom, p, np.full(len(f), 4), f.ravel())


# ---------- rendu du fond ----------
def ciel(photo_ciel, tourne, force=1.0, reglage=None):
    """Ciel photographié. `tourne` : azimut (degrés) de la photo placé au centre de l'écran."""
    monde = bpy.data.worlds.new('monde')
    bpy.context.scene.world = monde
    monde.use_nodes = True
    nt = monde.node_tree
    c = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, math.radians(tourne))
    t = nt.nodes.new('ShaderNodeTexEnvironment')
    t.image = bpy.data.images.load(photo_ciel, check_existing=True)
    nt.links.new(c.outputs['Generated'], mp.inputs[0])
    nt.links.new(mp.outputs[0], t.inputs[0])
    fond = nt.nodes['Background']
    sortie = t.outputs[0]
    if reglage:
        sortie = reglage(nt, sortie)
    nt.links.new(sortie, fond.inputs[0])
    fond.inputs[1].default_value = force
    return monde


def soleil(direction, force, couleur, angle=1.0):
    """`direction` : d'où vient la lumière."""
    d = bpy.data.lights.new('soleil', 'SUN')
    d.energy, d.color, d.angle = force, couleur, math.radians(angle)
    o = bpy.data.objects.new('soleil', d)
    o.rotation_euler = Vector(direction).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def panorama(champ=CHAMP, place=OEIL):
    d = bpy.data.cameras.new('panorama')
    d.type = 'PANO'
    d.panorama_type = 'EQUIRECTANGULAR'
    d.longitude_min, d.longitude_max, d.latitude_min, d.latitude_max = (math.radians(a) for a in champ)
    d.clip_start, d.clip_end = 0.05, 50000
    o = bpy.data.objects.new('panorama', d)
    o.location = place
    o.rotation_euler = (math.pi / 2, 0, 0)  # regarde vers +Y
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def lire_exr(chemin):
    im = bpy.data.images.load(chemin)
    im.colorspace_settings.name = 'Non-Color'
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)[::-1].copy()
    bpy.data.images.remove(im)
    return a


def rendre_lineaire(nom, l, h, echantillons, transparent=False, debruite=True, rebonds=4):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = echantillons
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.03
    s.cycles.use_denoising = debruite
    s.cycles.max_bounces = rebonds
    s.cycles.sample_clamp_indirect = 6
    s.cycles.volume_bounces = 3
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = l, h, 100
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'OPEN_EXR'
    s.render.image_settings.color_depth = '32'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.filepath = SORTIE + nom + '.exr'
    bpy.ops.render.render(write_still=True)
    return lire_exr(SORTIE + nom + '.exr')


def positions(nom, l, h):
    """Position dans le monde de ce que voit chaque pixel ; alpha nul dans le ciel."""
    m = bpy.data.materials.new('position')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    g, e, o = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(g.outputs['Position'], e.inputs[0])
    nt.links.new(e.outputs[0], o.inputs[0])
    calque = bpy.context.view_layer
    calque.material_override = m
    # Une émission ne peut pas être négative : on décale tout dans le positif.
    decale = nt.nodes.new('ShaderNodeVectorMath')
    decale.operation = 'ADD'
    decale.inputs[1].default_value = (20000, 20000, 20000)
    nt.links.new(g.outputs['Position'], decale.inputs[0])
    nt.links.new(decale.outputs[0], e.inputs[0])
    clamp = bpy.context.scene.cycles.sample_clamp_indirect
    a = rendre_lineaire(nom, l, h, 1, True, False, 0)
    bpy.context.scene.cycles.sample_clamp_indirect = clamp
    calque.material_override = None
    al = a[..., 3:]
    return a[..., :3] / np.maximum(al, 1e-6) - 20000, al[..., 0]


def rayons(l, h, champ=CHAMP):
    """Direction de chaque pixel d'une vue panoramique."""
    lo = np.radians(champ[0] + (np.arange(l) + 0.5) / l * (champ[1] - champ[0]))
    la = np.radians(champ[3] - (np.arange(h) + 0.5) / h * (champ[3] - champ[2]))
    lo, la = np.meshgrid(lo, la)
    return np.stack([np.sin(lo) * np.cos(la), np.cos(lo) * np.cos(la), np.sin(la)], -1)


def brumer(img, pos, al, couche, couleur, densite, base, hauteur, bruit_=0.0):
    """Brume exponentielle : plus épaisse vers le bas. `couche` : image derrière. `couleur` : par pixel."""
    v = pos - OEIL
    d = np.linalg.norm(v, axis=-1)
    dz = v[..., 2]
    # Intégrale le long du rayon d'une densité exp(−(z − base) / hauteur).
    z0 = np.clip((OEIL[2] - base) / hauteur, -30, 30)
    k = dz / hauteur
    f = np.where(np.abs(k) > 1e-4, (1 - np.exp(-np.clip(k, -30, 30))) / np.where(np.abs(k) > 1e-4, k, 1), 1)
    epaisseur = densite * d * math.exp(-z0) * f
    if bruit_:
        epaisseur = epaisseur * (1 + bruit_ * fbm3(pos.reshape(-1, 3), 1 / 45, 4, graine=7).reshape(d.shape))
    t = 1 - np.exp(-np.clip(epaisseur, 0, 60))
    return img * (1 - t[..., None]) + couleur * t[..., None], t


def flouter(a, r):
    """Flou gaussien d'une image flottante (canaux séparés)."""
    from PIL import ImageFilter
    h, l = a.shape[:2]
    k = max(1, int(r // 6))
    out = []
    for c in range(a.shape[2]):
        im = Image.fromarray(a[..., c].astype(np.float32))
        im = im.resize((max(8, l // k), max(8, h // k)), Image.BOX)
        x = np.asarray(im)
        rr = r / k
        n = int(rr * 3)
        g = np.exp(-0.5 * (np.arange(-n, n + 1) / rr) ** 2)
        g /= g.sum()
        x = np.pad(x, n, mode='edge')
        x = np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 0, x)
        x = np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 1, x)
        out.append(np.asarray(Image.fromarray(x.astype(np.float32)).resize((l, h), Image.BICUBIC)))
    return np.stack(out, -1)


srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def compresser(a, alpha=None):
    """Lumières fortes comprises : c / (1 + c), puis courbe sRGB. Le jeu fait l'inverse."""
    c = np.maximum(a[..., :3], 0)
    e = srgb(c / (1 + c))
    alea = np.random.default_rng(1).uniform(-0.5, 0.5, e.shape[:2] + (1,))
    e = np.clip(e * 255 + alea, 0, 255)
    if alpha is not None:
        return Image.fromarray(np.concatenate([e, np.clip(alpha, 0, 1)[..., None] * 255], -1).round().astype(np.uint8), 'RGBA')
    return Image.fromarray(e.round().astype(np.uint8), 'RGB')


def filmique(a, expo=1.0):
    """Aperçu à l'écran, proche du rendu du jeu (courbe ACES)."""
    c = np.maximum(a[..., :3], 0) * expo * 0.6
    c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14)
    return Image.fromarray((srgb(np.clip(c, 0, 1)) * 255).round().astype(np.uint8), 'RGB')


# ---------- éclairage précalculé et export ----------
def cuire_lumiere(pieces, prefixe, places, uniques=(), taille=1024, echantillons=192):
    """Lumière du ciel et des feux reçue par chaque surface, rebonds compris ; le soleil est ajouté par le jeu.

    Les copies d'une pièce partagent la lumière de la première, sauf les `uniques` : la deuxième a la sienne,
    calculée à sa place et rangée dans la moitié droite de l'image."""
    s = bpy.context.scene
    s.cycles.use_denoising = False
    s.cycles.samples = echantillons
    s.cycles.max_bounces = 4
    s.cycles.sample_clamp_indirect = 4
    canal('rendu')
    lieux = {p.nom: places.get(p.nom, [(0, 0, 0)]) for p in pieces}
    cibles, doubles = {}, {}
    for p in pieces:
        m = bpy.data.materials.new('cible')
        m.use_nodes = True
        cibles[p.nom] = t = m.node_tree.nodes.new('ShaderNodeTexImage')
        m.node_tree.nodes.active = t
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.4, 0.38, 0.35, 1)
        habiller(p.leger, m)
        p.leger.data.uv_layers.active = p.leger.data.uv_layers['atlas']
        p.leger.hide_render = True
        for d in p.detail:
            d.hide_render = True
        # Une copie à chaque endroit fait de l'ombre et renvoie de la lumière.
        doubles[p.nom] = []
        for d in lieux[p.nom]:
            q = p.leger.copy()
            bpy.context.scene.collection.objects.link(q)
            q.location, q.hide_render = d, False
            doubles[p.nom].append(q)
    moities = []
    for k in range(2 if any(p.nom in uniques for p in pieces) else 1):
        im = bpy.data.images.new('lumiere', taille, taille, alpha=False, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        for t in cibles.values():
            t.image = im
        for p in pieces:
            if k and p.nom not in uniques:
                continue
            p.leger.location, p.leger.hide_render = lieux[p.nom][k], False
            doubles[p.nom][k].hide_render = True
            bpy.context.view_layer.update()
            bpy.ops.object.select_all(action='DESELECT')
            p.leger.select_set(True)
            bpy.context.view_layer.objects.active = p.leger
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_selected_to_active=False, margin=8, use_clear=False)
            p.leger.hide_render, doubles[p.nom][k].hide_render = True, False
        a = np.empty(taille * taille * 4, np.float32)
        im.pixels.foreach_get(a)
        moities.append(a.reshape(taille, taille, 4)[::-1, :, :3])
        bpy.data.images.remove(im)
    for q in sum(doubles.values(), []):
        bpy.data.objects.remove(q)
    # Le grain restant s'efface avec un léger flou, sans mélanger les îlots éloignés.
    a = np.concatenate([flouter(np.minimum(a, 8), 1.3 * taille / 1024) for a in moities], 1)
    compresser(a).save(SORTIE + prefixe + '-lumiere.png')
    return a


def monde_jeu(v):
    """Repère du décor (x droite, y au loin, z haut) -> repère du jeu (x droite, y haut, z vers la caméra)."""
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def exporter_decor(chemin, pieces, places, uniques, brille):
    """Décor sans squelette. Les pièces posées aux mêmes endroits forment une maille « decor », partagée par ses copies ;
    `lumiere` : quelle moitié de l'image de lumière elle utilise. Ce qui brille est dans des mailles « lueur »."""
    g = Glb()
    for nom in ('decor', 'lueur'):
        g.j['materials'].append(dict(name=nom))
    def poser(nom, lots, endroits, unique=False):
        base = np.cumsum([0] + [len(d['p']) for d in lots])
        c = lambda k: np.concatenate([d[k] for d in lots])
        attributs = dict(POSITION=g.acces(monde_jeu(c('p')), 'VEC3', 5126, bornes=True), NORMAL=g.acces(monde_jeu(c('n')), 'VEC3', 5126))
        if nom == 'decor':
            uv, t = c('uv'), c('t')
            attributs['TEXCOORD_0'] = g.acces(np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'VEC2', 5126)
            attributs['TANGENT'] = g.acces(np.concatenate([monde_jeu(t[:, :3]), t[:, 3:]], 1), 'VEC4', 5126)
        idx = np.concatenate([d['i'] + b for d, b in zip(lots, base)])
        prim = dict(attributes=attributs, indices=g.acces(idx.ravel()[:, None], 'SCALAR', 5123 if base[-1] < 65536 else 5125, cible=34963), material=int(nom == 'lueur'))
        g.j['meshes'].append(dict(name=nom, primitives=[prim]))
        for k, e in enumerate(endroits):
            g.j['scenes'][0]['nodes'].append(len(g.j['nodes']))
            g.j['nodes'].append(dict(name=nom, mesh=len(g.j['meshes']) - 1, translation=[float(x) for x in monde_jeu(np.array([e], float))[0]], extras=dict(genre=nom, lumiere=k if unique else 0)))
        print(f'  {nom}: {base[-1]} sommets, {len(idx)} triangles, {len(endroits)} fois')
    groupes = {}
    for p in pieces:
        p.poids = np.zeros((len(p.leger.data.vertices), 1))
        groupes.setdefault((p.nom in uniques, tuple(places.get(p.nom, [(0, 0, 0)]))), []).append(donnees(p))
    for (unique, endroits), lots in groupes.items():
        poser('decor', lots, endroits, unique)
    for p, endroits in brille:
        p.poids = np.zeros((len(p.leger.data.vertices), 1))
        poser('lueur', [donnees(p)], endroits)
    g.ecrire(chemin)


def ecarter(pieces, pas=60):
    for k, p in enumerate(pieces):
        for o in [p.leger, *p.detail]:
            o.location = (0, pas * k, 0)
    bpy.context.view_layer.update()


def deplier_decor(pieces, marge=0.003):
    """Dépliage automatique puis rangement commun ; `densite` : importance de chaque pièce ou de chaque point."""
    for p in pieces:
        p.leger.data.uv_layers.new(name='atlas', do_init=False)
        p.leger.data.uv_layers.active = p.leger.data.uv_layers['atlas']
        activer(p.leger)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.0, area_weight=0.5)
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    for p in pieces:
        p.leger.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0].leger
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in pieces:
        couche = p.leger.data.uv_layers['atlas']
        uv = np.empty(len(p.leger.data.loops) * 2, np.float32)
        couche.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        uv = echelle_ilots(p.leger, uv, p.densite) if callable(p.densite) else uv * p.densite
        couche.data.foreach_set('uv', uv.ravel().astype(np.float32))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=marge, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
