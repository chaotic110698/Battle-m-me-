"""Les trois arènes.  usage : arenes.py <trois|plate|duo> <fond|loin|ambiance|socle> [apercu]"""
import sys
from decor import *

QUI, QUOI = sys.argv[1], sys.argv[2]
APERCU = 'apercu' in sys.argv
CIELS = {  # photo, position de l'astre dans la photo (0 à 1), son azimut à l'écran
    'trois': ('the_sky_is_on_fire', 0.665, -16),
    'plate': ('dikhololo_night_edit', 0.300, 4),
    'duo': ('winter_lake_01', 0.600, 15),
}
PHOTO, U0, AZ = CIELS[QUI]
HDR = {'trois': 'the_sky_is_on_fire_2k', 'plate': 'dikhololo_night_edit_1k', 'duo': 'winter_lake_01_2k'}[QUI]


def lire_hdr(nom):
    im = bpy.data.images.load(BIBLI + 'hdris/' + nom + '.hdr')
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy()
    bpy.data.images.remove(im)
    return a


def ciel_net(l, h, champ=CHAMP):
    """Ciel de la photo 8K, dans le champ de la caméra, avec les vraies intensités du fichier HDR."""
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(BIBLI + 'backstops/' + PHOTO + '.jpg').convert('RGB')
    W, H = im.size
    centre = U0 - AZ / 360
    im = np.asarray(im)
    im = np.roll(im, round((0.5 - centre) * W), 1)
    boite_ = lambda W, H: ((0.5 + champ[0] / 360) * W, (90 - champ[3]) / 180 * H, (0.5 + champ[1] / 360) * W, (90 - champ[2]) / 180 * H)
    net = Image.fromarray(im).resize((l, h), Image.LANCZOS, box=boite_(W, H))
    net = np.asarray(net).astype(np.float64) / 255
    net = np.where(net <= 0.04045, net / 12.92, ((net + 0.055) / 1.055) ** 2.4)
    hdr = lire_hdr(HDR)
    hh, hw = hdr.shape[:2]
    hdr = np.roll(hdr, round((0.5 - centre) * hw), 1)
    vrai = np.stack([np.asarray(Image.fromarray(hdr[..., c]).resize((l, h), Image.BICUBIC, box=boite_(hw, hh))) for c in range(3)], -1)
    r = l / 60
    rapport = flouter(np.maximum(vrai, 0), r) / np.maximum(flouter(net, r), 0.02)
    c = net * np.clip(rapport, 0.2, 40)
    # Les lumières les plus fortes tirent vers le blanc, comme sur une pellicule.
    lum = c @ [0.2126, 0.7152, 0.0722]
    fort = c.max(-1)
    t = (marche(0.5, 2.6, fort) * 0.62)[..., None]
    return c * (1 - t) + (lum[..., None] * 0.55 + fort[..., None] * 0.45) * t


tourne_ciel = -(U0 * 360 - 90 - AZ)


def direction(az, el):
    a, e = math.radians(az), math.radians(el)
    return np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])


def adoucir(h, passes):
    for _ in range(passes):
        q = np.pad(h, 1, mode='edge')
        h = (q[1:-1, 1:-1] * 4 + (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) * 2 + q[:-2, :-2] + q[2:, 2:] + q[:-2, 2:] + q[2:, :-2]) / 16
    return h


def montagne(nom, x0, x1, y0, y1, n, m, haut, graine, enveloppe, base=5, gouttes=70000, force=0.30, bas=0.0):
    """Chaîne érodée. `enveloppe(u, v)` : hauteur relative selon la largeur et la profondeur (0 à 1)."""
    h = octaves(n, m, base, 8, graine, crete=True, gain=0.44)
    q = np.quantile(h, 0.99)
    h = np.where(h > q, q + (h - q) * 0.4, h)  # pas d'aiguilles isolées
    h = (h - h.min()) / (h.max() - h.min())
    v, u = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij')
    h = adoucir(h * enveloppe(u, v), 2)
    maille_ = (x1 - x0) / m
    h = adoucir(eroder(h * haut / maille_, gouttes, 70, graine, force) * maille_, 1)
    return terrain(nom, h + bas, x0, x1, y0, y1), h


def versant(nom, roche, sol, taille, neige=None, pente=(0.62, 0.80), sombre=1.0, haut_neige=None, froid=0.0):
    """Roche sur les pentes raides, végétation ou neige ailleurs. `froid` : part de roche grise et bleutée."""
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    r = photo(m, roche, taille)
    r = m.fois(r, photo(m, roche, taille * 5.3, decal=0.37))
    r = m.nuance(r, 2.6 * sombre)
    if froid:
        r = m.mel(r, m.nuance((0.80, 0.95, 1.20), gris(m, r)), froid)
    s = m.nuance(photo(m, sol, taille * 0.8), sombre)
    t = (nz + (m.bruit(4 / taille, 5, 0.65) - 0.5) * 0.35).seuil(*pente)
    c = m.mel(r, s, t)
    if neige:
        plat = (nz + (m.bruit(3 / taille, 6, 0.7) - 0.5) * 0.30).seuil(neige[0], neige[1])
        if haut_neige:
            plat = plat * (m.z + (m.bruit(1.5 / taille, 4) - 0.5) * haut_neige[1]).seuil(haut_neige[0], haut_neige[0] + haut_neige[1] * 0.5)
        c = m.mel(c, (0.82, 0.86, 0.93), plat)
    return m.finir(c, 0.9, 0, gris(m, photo(m, roche, taille)) + m.bruit(10 / taille, 6, 0.7) * 0.6, taille * 0.06)


# ---------------------------------------------------------------- fonds
def nuee(nom, bas, haut, x, y0, y1, taille, densite, seuil_=0.0, couleur=(1, 1, 1)):
    """Couche de vrais nuages : un volume dont la densité vient d'un bruit, épaisse en bas, déchirée en haut."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, (y0 + y1) / 2, (bas + haut) / 2))
    o = bpy.context.object
    o.name = nom
    o.scale = (2 * x, y1 - y0, haut - bas)
    bpy.ops.object.transform_apply(location=True, scale=True)
    m = Matiere(nom)
    g = m.noeud('ShaderNodeNewGeometry')
    m.p = X(m, g.outputs['Position'])
    _, _, z = composantes(m, m.p)
    t = (z - bas) / (haut - bas)
    grand = m.bruit(1 / taille, 2, 0.5)
    fin = m.bruit(3.2 / taille, 7, 0.62, distorsion=0.6)
    d = (grand * 0.62 + fin * 0.62 - t * 0.62 - 0.20 + seuil_).seuil(0.0, 0.16) * densite
    v = m.noeud('ShaderNodeVolumeScatter')
    v.inputs['Anisotropy'].default_value = 0.45
    m.lier(couleur, v.inputs['Color'])
    m.lier(d, v.inputs['Density'])
    m.arbre.links.new(v.outputs[0], m.sortie.inputs['Volume'])
    habiller(o, m.mat)
    return o


def fond_trois(l, h, ech):
    """Vallée au couchant : pics escarpés émergeant d'une mer de nuages."""
    ciel(BIBLI + 'hdris/' + HDR + '.hdr', tourne_ciel, 0.55)
    soleil(direction(-58, 10), 6.5, (1.0, 0.58, 0.30), 1.0)
    creux = lambda u, c, l_: 1 - 0.85 * np.exp(-((u - c) / l_) ** 2)
    m1, _ = montagne('proche', -330, 330, 150, 470, 700, 1440, 165, 11, lambda u, v: creux(u, 0.47, 0.19) * marche(0, 0.35, v) * marche(1, 0.7, v), 6, bas=-75)
    m2, _ = montagne('moyenne', -1100, 1100, 620, 1700, 640, 1300, 430, 23, lambda u, v: creux(u, 0.42, 0.13) * marche(0, 0.4, v) * marche(1, 0.7, v), 7, bas=-140)
    m3, _ = montagne('lointaine', -5200, 5200, 2600, 6400, 460, 1200, 1500, 5, lambda u, v: (0.55 + 0.45 * np.sin(u * 7 + 1) ** 2) * marche(0, 0.5, v) * marche(1, 0.8, v), 9, bas=-420)
    habiller(m1, versant('v1', 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 'aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg', 34, sombre=1.2))
    habiller(m2, versant('v2', 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 'aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg', 90, sombre=1.2))
    habiller(m3, versant('v3', 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 300, neige=(0.55, 0.72), haut_neige=(250, 300)))
    panorama()
    img = rendre_lineaire('fond-trois', l, h, ech, True)
    pos, al = positions('fond-trois-pos', l, h)
    dit('montagnes')
    # Nuages à part, plus petits : ils sont flous de nature. Les montagnes y restent présentes pour les ombres.
    nuee('nuages', -58, -17, 900, -60, 1500, 62, 0.16, couleur=(0.98, 0.97, 0.97))
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.85
    for o in (m1, m2, m3):
        o.is_holdout = True
    f = 1 if APERCU else 2
    n = rendre_lineaire('fond-trois-nuages', l // f, h // f, max(24, ech), True, rebonds=6)
    dit('nuages')
    n = np.stack([np.asarray(Image.fromarray(n[..., c]).resize((l, h), Image.BICUBIC)) for c in range(4)], -1)
    voute = ciel_net(l, h) * 0.95
    ray = rayons(l, h)
    # Couleur de la brume : le ciel à l'horizon, dans la même direction, réchauffé vers l'astre.
    horizon = flouter(voute, l / 16)[int(h * CHAMP[3] / (CHAMP[3] - CHAMP[2])) - max(2, h // 40)]
    vers = np.clip(ray @ direction(AZ, 3), 0, 1)[..., None]
    brume = horizon[None] * 0.50 + np.array([0.24, 0.20, 0.30]) * 0.6 + np.array([1.0, 0.42, 0.14]) * vers ** 18 * 0.9
    rgb = img[..., :3] / np.maximum(img[..., 3:], 1e-4)
    rgb, _ = brumer(rgb, pos, al, None, brume, 1 / 3000, 0, 260)
    a = al[..., None]
    voute = voute + (brume - voute) * marche(0.012, -0.012, ray[..., 2])[..., None]
    out = rgb * a + voute * (1 - a)
    # Les nuages lointains se fondent aussi dans la brume.
    loin = np.clip((ray[..., 2] + 0.10) / 0.10, 0, 1)[..., None] ** 2
    na = np.clip(n[..., 3:], 0, 1)
    out = out * (1 - na) + n[..., :3] * (1 - loin * 0.6) + brume * na * loin * 0.6
    # Halo de l'astre dans l'air humide.
    return out + np.array([1.0, 0.46, 0.17]) * (vers ** 90 * 0.40 + vers ** 14 * 0.10)


# ---------- nuit au bord du lac
LUNE = (10.5, 8.4)  # azimut et hauteur de la lune à l'écran


def voute_nuit(ray, astres=None):
    """Crépuscule finissant : bande rougeoyante, violet, bleu nuit ; pleine lune. `astres` : étoiles photographiées, déjà cadrées."""
    el = np.degrees(np.arcsin(np.clip(ray[..., 2], -1, 1)))
    az = np.degrees(np.arctan2(ray[..., 0], ray[..., 1]))
    e = np.maximum(el, 0)[..., None]
    couchant = (0.30 + 0.70 * np.exp(-((az + 14) / 42) ** 2))[..., None]
    c = np.array([0.010, 0.017, 0.058]) + np.array([0.055, 0.030, 0.115]) * np.exp(-e / 24) + np.array([0.46, 0.10, 0.21]) * np.exp(-e / 8.5) * couchant + np.array([1.0, 0.36, 0.14]) * np.exp(-e / 2.6) * couchant * 0.75
    if astres is not None:
        net = np.maximum(astres - flouter(astres, astres.shape[1] / 260), 0)
        voile = flouter(astres, astres.shape[1] / 420)
        c = c + (net * 9 + np.maximum(voile - 0.004, 0) * 3.2) * marche(3, 20, el)[..., None]
    d = np.degrees(np.arccos(np.clip(ray @ direction(*LUNE), -1, 1)))
    c = c + np.array([0.62, 0.66, 0.95]) * (np.exp(-d / 3.0) * 0.50 + np.exp(-d / 12) * 0.11)[..., None]
    # Disque : mers sombres, bord à peine assombri.
    r = 1.9
    dedans = marche(r + 0.03, r - 0.03, d)[..., None]
    if dedans.max() > 0:
        mers = fbm3(ray.reshape(-1, 3), 38, 5, 0.6, graine=4).reshape(el.shape)
        crateres = fbm3(ray.reshape(-1, 3), 190, 4, 0.6, graine=9, crete=True).reshape(el.shape)
        clair = (0.86 - 0.40 * marche(0.02, 0.34, mers) + 0.10 * crateres) * np.sqrt(np.clip(1 - (d / r) ** 2 * 0.45, 0, 1))
        c = c * (1 - dedans) + np.array([1.0, 0.93, 0.80]) * clair[..., None] * 2.6 * dedans
    return c


def etoiles(l, h):
    """Voie lactée de la photo 16K, abaissée pour entrer dans le champ."""
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(BIBLI + 'backstops/dikhololo_night_edit.jpg').convert('RGB')
    W, H = im.size
    u, monte = 0.415 + 9 / 360, 27
    b = ((u + CHAMP[0] / 360) * W, (90 - CHAMP[3] - monte) / 180 * H, (u + CHAMP[1] / 360) * W, (90 - CHAMP[2] - monte) / 180 * H)
    a = np.asarray(im.resize((l, h), Image.LANCZOS, box=b)).astype(np.float64) / 255
    a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return a * np.array([0.86, 0.95, 1.12])


def monde_image(f, l=2048, force=1.0):
    """Ciel calculé, posé autour de la scène pour l'éclairer et se refléter."""
    lo = (np.arange(l) + 0.5) / l * 2 * np.pi - np.pi
    la = np.pi / 2 - (np.arange(l // 2) + 0.5) / (l // 2) * np.pi
    lo, la = np.meshgrid(lo, la)
    # Une image d'environnement a +X en son centre dans Blender ; l'azimut 0 (vers +Y) est au quart gauche.
    ray = np.stack([np.cos(lo) * np.cos(la), -np.sin(lo) * np.cos(la), np.sin(la)], -1)
    a = f(np.where(ray[..., 2:] < 0, ray * [1, 1, -1], ray))
    im = bpy.data.images.new('voute', l, l // 2, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a, np.ones(a.shape[:2] + (1,))], -1)[::-1].astype(np.float32).ravel())
    im.pack()
    monde = bpy.data.worlds.new('monde')
    bpy.context.scene.world = monde
    monde.use_nodes = True
    t = monde.node_tree.nodes.new('ShaderNodeTexEnvironment')
    t.image = im
    monde.node_tree.links.new(t.outputs[0], monde.node_tree.nodes['Background'].inputs[0])
    monde.node_tree.nodes['Background'].inputs[1].default_value = force


def eau(z, couleur, taille, relief, rugueux=0.04):
    """Lac : des rides de tailles différentes, calmées par endroits."""
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 2500, z))
    o = bpy.context.object
    o.scale = (6000, 2560, 1)
    bpy.ops.object.transform_apply(location=False, scale=True)
    m = Matiere('eau')
    g = m.noeud('ShaderNodeNewGeometry')
    p = X(m, g.outputs['Position'])
    x, y, _ = composantes(m, p)
    q = m.vec(x * 0.55, y)
    calme = m.bruit(0.03, 3, vec=p).seuil(0.38, 0.62) * 0.75 + 0.25
    v = (m.bruit(1 / taille, 5, 0.55, vec=q) + m.bruit(4.7 / taille, 4, 0.55, vec=q) * 0.35) * calme
    mat = m.finir(couleur, rugueux, 0, v, relief)
    m.bsdf.inputs['IOR'].default_value = 1.33
    habiller(o, mat)
    return o


def lueur_papier(nom, force, z0, z1):
    """Papier éclairé de l'intérieur : plus vif près de la flamme."""
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    c, s, k, r, e, o = (nt.nodes.new(n) for n in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeMapRange', 'ShaderNodeValToRGB', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial'))
    k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = z0, z1
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (1.0, 0.50, 0.15, 1), (0.55, 0.09, 0.015, 1)
    e.inputs[1].default_value = force
    nt.links.new(c.outputs['Object'], s.inputs[0])
    nt.links.new(s.outputs[2], k.inputs['Value'])
    nt.links.new(k.outputs[0], r.inputs[0])
    nt.links.new(r.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], o.inputs[0])
    return mat


def tourner_profil(nom, profil, cotes=14):
    """Solide de révolution : profil [(rayon, hauteur)…] de bas en haut."""
    n, th = len(profil), np.linspace(0, 2 * np.pi, cotes, endpoint=False)
    p = np.array([(r * math.cos(t), r * math.sin(t), z) for r, z in profil for t in th])
    f = [(i * cotes + k, i * cotes + (k + 1) % cotes, (i + 1) * cotes + (k + 1) % cotes, (i + 1) * cotes + k) for i in range(n - 1) for k in range(cotes)]
    return maillage(nom, p, np.full(len(f), 4), np.array(f).ravel())


def copies(o, lieux):
    """`lieux` : [(position, échelle, rotation)…] ; la forme d'origine disparaît."""
    for k, (p, e, r) in enumerate(lieux):
        q = o.copy()
        q.location, q.scale, q.rotation_euler = p, (e, e, e), (0, 0, r)
        bpy.context.scene.collection.objects.link(q)
    bpy.data.objects.remove(o)


def toit(nom, demi, haut, epais=0.18):
    """Toit de pagode : pente creuse, coins relevés, dessous plat."""
    n = 25
    u = np.linspace(-1, 1, n)
    a, b = np.meshgrid(u, u, indexing='ij')
    r = np.maximum(np.abs(a), np.abs(b))
    z = haut * (1 - r) ** 1.7 + (np.abs(a * b) ** 5) * haut * 0.55
    p = np.stack([a * demi, b * demi, z], -1).reshape(-1, 3)
    i, k = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij')
    q = (i * n + k).ravel()
    o = maillage(nom, p, np.full(len(q), 4), np.stack([q, q + n, q + n + 1, q + 1], 1).ravel())
    modifier(o, 'SOLIDIFY', thickness=epais, offset=-1)
    return o


def pagode(x, y, z, e, etages, tuile, bois, papier, tourne=0.35):
    """Tour à étages éclairée de l'intérieur."""
    tout, zz, w = [], 0.0, 3.4
    for i in range(etages):
        h = 2.5 * 0.94 ** i
        for genre, (cx, cy, cz), t in [('bois', (0, 0, zz + 0.14), (2 * w + 1.3, 2 * w + 1.3, 0.28)), ('papier', (0, 0, zz + h / 2), (2 * w - 0.3, 2 * w - 0.3, h))]:
            tout.append((boite((cx, cy, cz), t, bois if genre == 'bois' else papier)))
        for k in range(5):  # montants devant le papier
            for c in (-1, 1):
                f = -w + 2 * w * k / 4
                tout.append(boite((f, c * w, zz + h / 2), (0.24, 0.24, h), bois))
                tout.append(boite((c * w, f, zz + h / 2), (0.24, 0.24, h), bois))
        for c in (-1, 1):
            for hz in (0.42, 0.98):
                tout.append(boite((0, c * w, zz + h * hz), (2 * w, 0.18, 0.16), bois))
                tout.append(boite((c * w, 0, zz + h * hz), (0.18, 2 * w, 0.16), bois))
        t = toit(f'toit{i}', w + 1.75, 1.75 if i < etages - 1 else 3.2)
        t.location = (0, 0, zz + h + 0.1)
        habiller(t, tuile)
        tout.append(t)
        zz += h + 1.05
        w *= 0.80
    fleche = tourner_profil('fleche', [(0.16, 0), (0.12, 1.2), (0.34, 1.5), (0.10, 1.8), (0.28, 2.2), (0.08, 2.5), (0.02, 4.2)], 10)
    fleche.location = (0, 0, zz + 2.0)
    habiller(fleche, tuile)
    tout.append(fleche)
    o = joindre(tout, 'pagode')
    bpy.context.view_layer.update()
    activer(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.location, o.scale, o.rotation_euler = (x, y, z), (e, e, e), (0, 0, tourne)
    return o


def pin(nom, graine, haut=10.0, etages=9):
    """Conifère : couronnes de branches tombantes, de plus en plus courtes."""
    alea = np.random.default_rng(graine)
    p, f = [], []
    for i in range(etages):
        t = i / (etages - 1)
        r, zb = haut * 0.21 * (1 - t * 0.93), haut * (0.10 + 0.80 * t)
        n = 15
        base = len(p)
        p.append((0, 0, zb + haut * 0.17 * (1 - t * 0.4)))
        for k in range(2 * n):
            a = k / (2 * n) * 2 * math.pi + alea.uniform(-0.09, 0.09)
            q = r * (alea.uniform(0.86, 1.16) if k % 2 == 0 else alea.uniform(0.42, 0.60))
            p.append((q * math.cos(a), q * math.sin(a), zb - (0.03 if k % 2 == 0 else -0.05) * haut * (1 - t * 0.7) + alea.uniform(-0.08, 0.08)))
        f += [(base, base + 1 + k, base + 1 + (k + 1) % (2 * n)) for k in range(2 * n)]
    return maillage(nom, np.array(p), np.full(len(f), 3), np.array(f).ravel())


def planter(formes, h, cadre, nombre, bas, graine, garder, taille=(0.7, 1.5)):
    """Forêt posée sur un relief. `cadre` : (x0, x1, y0, y1) ; `garder(x, y, z)` : densité entre 0 et 1."""
    alea = np.random.default_rng(graine)
    x0, x1, y0, y1 = cadre
    n, m = h.shape
    x, y = alea.uniform(x0, x1, nombre), alea.uniform(y0, y1, nombre)
    z = h[np.clip(((y - y0) / (y1 - y0) * (n - 1)).round().astype(int), 0, n - 1), np.clip(((x - x0) / (x1 - x0) * (m - 1)).round().astype(int), 0, m - 1)] + bas
    ok = alea.random(nombre) < garder(x, y, z)
    lieux = [((a, b, c - 0.3), alea.uniform(*taille), alea.uniform(0, 6.28)) for a, b, c in zip(x[ok], y[ok], z[ok])]
    for k, forme in enumerate(formes):
        copies(forme, lieux[k::len(formes)])
    return int(ok.sum())


def rayonner(out, seuil_, parts):
    """Lumière qui bave autour des sources vives, comme dans un objectif."""
    vif = np.maximum(out - seuil_, 0)
    for r, k in parts:
        out = out + flouter(vif, r) * k
    return out


def fond_plate(l, h, ech):
    """Lac à la nuit tombée : pagode éclairée, lanternes sur l'eau et dans le ciel."""
    monde_image(voute_nuit, 2048, 1.0)
    soleil(direction(LUNE[0] + 12, 34), 0.55, (0.62, 0.72, 1.0), 1.5).visible_glossy = False  # son reflet doublerait celui de la lune
    lac = -7.0
    eau(lac, (0.006, 0.011, 0.020), 1.9, 0.045)
    vallee = lambda u, c, l_, p=0.9: 1 - p * np.exp(-((u - c) / l_) ** 2)
    # L'écran s'arrête vers 13° de hauteur : des reliefs bas laissent voir le ciel, avec un col sous la lune.
    m1, h1 = montagne('rive', -420, 420, 210, 560, 520, 1300, 46, 31, lambda u, v: vallee(u, 0.55, 0.19, 1.0) * marche(0, 0.45, v) * marche(1, 0.75, v), 7, bas=lac - 3)
    m2, _ = montagne('monts', -1500, 1500, 900, 2300, 560, 1300, 290, 47, lambda u, v: vallee(u, 0.58, 0.11, 0.85) * marche(0, 0.4, v) * marche(1, 0.7, v), 6, bas=lac - 40)
    m3, _ = montagne('cimes', -6200, 6200, 4200, 8200, 420, 1200, 1250, 53, lambda u, v: (0.5 + 0.5 * np.sin(u * 9 + 2.4) ** 2) * vallee(u, 0.595, 0.050, 0.62) * marche(0, 0.5, v) * marche(1, 0.8, v), 9, bas=-260)
    roche, herbe = 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 'aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg'
    habiller(m1, versant('r1', roche, herbe, 30, sombre=0.8))
    habiller(m2, versant('r2', roche, herbe, 90, sombre=0.8))
    habiller(m3, versant('r3', roche, roche, 300, neige=(0.50, 0.70), haut_neige=(500, 400)))
    feuillage = simple('aiguilles', (0.020, 0.032, 0.026), 0.8)
    pins = [pin(f'pin{k}', k) for k in range(3)]
    for q in pins:
        habiller(q, feuillage)
    nb = planter(pins, h1, (-420, 420, 210, 560), 9000, lac - 3, 6, lambda x, y, z: np.where(z > lac + 0.6, np.clip(1.15 - (z - lac) / 62, 0, 1), 0), (0.8, 1.7))
    dit('forêt', nb)
    # Presqu'île de la pagode, et son reflet.
    tuile, bois = simple('tuile', (0.018, 0.022, 0.030), 0.35), simple('bois', (0.075, 0.018, 0.012), 0.5)
    papier = lueur_papier('papier-pagode', 3.2, -1e3, 1e3)
    alea = np.random.default_rng(3)
    x, y = vers_place(-20.5, 122)
    v = Volume((x - 26, y - 16, lac - 3), (x + 26, y + 16, lac + 5.5), 0.9 if APERCU else 0.45, 30)
    v.poser(lambda p: (np.sqrt(((p[:, 0] - x) / 21) ** 2 + ((p[:, 1] - y) / 11) ** 2 + ((p[:, 2] - lac + 3) / 6.2) ** 2) - 1) * 6, v.mini, v.mini + v.n * v.pas)
    v.rider(lambda p: -(fbm3(p, 0.22, 4, crete=True) - 0.1) * 1.5, 3)
    ilot = v.maille('ilot')
    habiller(ilot, versant('r4', roche, herbe, 9, sombre=0.9))
    pagode(x + 1, y, lac + 2.6, 1.32, 5, tuile, bois, papier)
    copies_ = [((x + alea.uniform(-15, 15), y + alea.uniform(-5, 6), lac + 1.6), alea.uniform(0.5, 1.0), alea.uniform(0, 6)) for _ in range(9)]
    q = pin('pin-ilot', 9)
    habiller(q, feuillage)
    copies(q, [c for c in copies_ if abs(c[0][0] - x - 1) > 6.5])
    # Pavillon lointain à droite, sous la lune.
    x2, y2 = vers_place(27, 205)
    pagode(x2, y2, lac + 0.4, 1.25, 2, tuile, bois, papier, -0.5)
    boite((x2, y2, lac), (17, 17, 1.6), simple('quai', (0.05, 0.05, 0.055)))
    # Lanternes posées sur l'eau.
    flottante = boite((0, 0, 0.42), (0.52, 0.52, 0.72), lueur_papier('papier-eau', 13, -0.5, 0.6))
    activer(flottante)
    bpy.ops.object.transform_apply(location=True, scale=True)
    lieux = []
    while len(lieux) < 85:
        d = 30 + 250 * alea.random() ** 1.5
        az = alea.normal(0, 20) + 30 * alea.choice([-1, 1]) * (alea.random() < 0.45)
        px, py = vers_place(az, d)
        if abs(px - x) < 22 and abs(py - y) < 13 or abs(px - x2) < 11 and abs(py - y2) < 11 or abs(az) > 49:
            continue
        lieux.append(((px, py, lac), alea.uniform(0.9, 1.35), alea.uniform(0, 1.5)))
    copies(flottante, lieux)
    # Lanternes qui s'envolent.
    volante = tourner_profil('volante', [(0.44, -0.6), (0.60, -0.2), (0.66, 0.25), (0.55, 0.62), (0.25, 0.80), (0.01, 0.84)])
    habiller(volante, lueur_papier('papier-ciel', 9, -0.6, 0.9))
    lieux = []
    while len(lieux) < 78:
        d, az, el = alea.uniform(70, 420), alea.uniform(-47, 47), alea.uniform(-1.5, 20)
        el *= 0.55 + 0.45 * abs(az) / 47
        if -25.5 < az < -16 and el < 11 or np.hypot(az - LUNE[0], el - LUNE[1]) < 3:
            continue  # la pagode et la lune restent dégagées
        px, py = vers_place(az, d)
        lieux.append(((px, py, OEIL[2] + d * math.tan(math.radians(el))), alea.uniform(0.9, 1.5), alea.uniform(0, 6)))
    copies(volante, lieux)
    panorama()
    img = rendre_lineaire('fond-plate', l, h, ech, True, rebonds=5)
    pos, al = positions('fond-plate-pos', l, h)
    ray = rayons(l, h)
    voute = voute_nuit(ray, etoiles(l, h))
    horizon = voute_nuit(np.stack([ray[..., 0], ray[..., 1], np.full(ray.shape[:2], 0.035)], -1))
    rgb = img[..., :3] / np.maximum(img[..., 3:], 1e-4)
    # Air humide : bande de brume au ras de l'eau, lointains qui bleuissent.
    rgb, _ = brumer(rgb, pos, al, None, horizon * 0.62 + np.array([0.03, 0.035, 0.07]), 1 / 5200, 0, 420)
    rgb, _ = brumer(rgb, pos, al, None, horizon * 0.48 + np.array([0.035, 0.040, 0.075]), 1 / 520, lac, 3.6, 0.5)
    a = al[..., None]
    out = rgb * a + voute * (1 - a)
    k = l / 3072
    return rayonner(out, 1.2, ((5 * k, 0.10), (22 * k, 0.05), (90 * k, 0.03)))


# ---------- matin d'hiver sur un fjord
def sapin_blanc(nom):
    """Aiguilles sombres, neige sur le dessus des branches."""
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    t = (nz + (m.bruit(1.1, 4, 0.7) - 0.5) * 0.9).seuil(0.42, 0.62)
    return m.finir(m.mel((0.016, 0.028, 0.022), (0.74, 0.80, 0.90), t), 0.85)


def cabane(x, y, z, e, tourne, murs, blanc, neige_, papier, bois, large=4.2, long=6.0):
    """Cabane de pêcheur sur pilotis : murs rouges, encadrements blancs, toit chargé de neige."""
    h, tout = 2.7, []
    a, b = large / 2, long / 2
    # Murs et pignons d'un seul tenant.
    pts = [(-a, -b, 0), (a, -b, 0), (a, -b, h), (0, -b, h + 2.0), (-a, -b, h), (-a, b, 0), (a, b, 0), (a, b, h), (0, b, h + 2.0), (-a, b, h)]
    faces = [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5), (1, 6, 7, 2), (5, 0, 4, 9), (0, 5, 6, 1)]
    corps = maillage('murs', np.array(pts, float), np.array([len(f) for f in faces]), np.concatenate(faces))
    corps.data.polygons.foreach_set('use_smooth', np.zeros(len(faces), bool))
    habiller(corps, murs)
    tout.append(corps)
    pente = math.atan2(2.0, a)
    for sens in (-1, 1):
        for genre, decale, epais, saillie in ((bois, 0.10, 0.16, 0.45), (neige_, 0.36, 0.40, 0.38)):
            l = a / math.cos(pente) + saillie
            o = boite((0, 0, 0), (1, 1, 1), genre)
            o.scale = (l, long + 2 * saillie, epais)
            o.rotation_euler = (0, sens * pente, 0)
            o.location = (sens * (a / 2 + saillie * 0.4), 0, h + 1.0 + decale - saillie * 0.35)
            if genre is neige_:
                activer(o)
                bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
                modifier(o, 'BEVEL', width=0.17, segments=3)
            tout.append(o)
    fen = lambda cx, cy, cz, l, h_, sur_y: (tout.append(boite((cx, cy, cz), (l + 0.24, 0.10, h_ + 0.24) if sur_y else (0.10, l + 0.24, h_ + 0.24), blanc)),
                                            tout.append(boite((cx, cy - 0.03, cz) if sur_y else (cx + (0.03 if cx > 0 else -0.03), cy, cz), (l, 0.10, h_) if sur_y else (0.10, l, h_), papier)))
    fen(-1.05, -b, 1.45, 0.75, 0.95, True)
    fen(1.05, -b, 1.45, 0.75, 0.95, True)
    fen(0, -b, 3.35, 0.6, 0.6, True)
    for sens in (-1, 1):
        for cy in (-1.6, 1.0):
            fen(sens * a, cy, 1.5, 0.8, 0.95, False)
    for cx in (-a, a):
        tout.append(boite((cx, -b, h / 2), (0.20, 0.20, h), blanc))
    tout.append(boite((0.9, 1.2, h + 2.2), (0.65, 0.65, 1.7), bois))
    tout.append(boite((0, 0, -0.14), (large + 1.4, long + 1.6, 0.24), bois))
    for px in (-a - 0.4, 0, a + 0.4):
        for py in (-b - 0.5, 0, b):
            tout.append(boite((px, py, -1.6), (0.24, 0.24, 3.0), bois))
    o = joindre(tout, 'cabane')
    bpy.context.view_layer.update()
    activer(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.location, o.scale, o.rotation_euler = (x, y, z), (e, e, e), (0, 0, tourne)
    return o


def fond_duo(l, h, ech):
    """Fjord au soleil bas : parois enneigées, eau claire, sapins et cabanes rouges."""
    ciel(BIBLI + 'hdris/' + HDR + '.hdr', tourne_ciel, 1.0)
    soleil(direction(56, 17), 5.2, (1.0, 0.70, 0.44), 0.9).visible_glossy = False
    lac = -7.0
    eau(lac, (0.006, 0.030, 0.036), 2.3, 0.040)
    vallee = lambda u, c, l_, p=0.9: 1 - p * np.exp(-((u - c) / l_) ** 2)
    m1, h1 = montagne('rive', -420, 420, 175, 540, 560, 1300, 62, 61, lambda u, v: vallee(u, 0.535, 0.17, 1.0) * marche(0, 0.40, v) * marche(1, 0.75, v), 7, bas=lac - 3)
    m2, h2 = montagne('parois', -1500, 1500, 760, 2300, 640, 1300, 520, 77, lambda u, v: vallee(u, 0.545, 0.085, 0.96) * vallee(u, 0.545, 0.22, 0.35) * marche(0, 0.30, v) * marche(1, 0.7, v), 7, bas=lac - 30)
    m3, _ = montagne('cimes', -6200, 6200, 3600, 8200, 460, 1200, 1500, 83, lambda u, v: (0.55 + 0.45 * np.sin(u * 8 + 0.6) ** 2) * vallee(u, 0.56, 0.045, 0.45) * marche(0, 0.5, v) * marche(1, 0.8, v), 9, bas=-240)
    roche, herbe = 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 'aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg'
    habiller(m1, versant('h1', roche, herbe, 28, neige=(0.38, 0.58), sombre=1.0, froid=0.75))
    habiller(m2, versant('h2', roche, roche, 90, neige=(0.27, 0.47), sombre=1.1, froid=0.85))
    habiller(m3, versant('h3', roche, roche, 300, neige=(0.16, 0.38), sombre=1.0, froid=0.85))
    feuillage = sapin_blanc('sapins')
    pins = [pin(f'pin{k}', k + 20) for k in range(3)]
    for q in pins:
        habiller(q, feuillage)
    dit('forêt', planter(pins, h1, (-420, 420, 175, 540), 10000, lac - 3, 16, lambda x, y, z: np.where(z > lac + 0.7, np.clip(1.05 - (z - lac) / 52, 0, 1) * (0.35 + 0.65 * (np.sin(x * 0.045 + 1) * np.sin(y * 0.05) > -0.2)), 0), (0.7, 1.6)))
    grands = [pin(f'grand{k}', k + 40, 10, 8) for k in range(2)]
    for q in grands:
        habiller(q, feuillage)
    dit('forêt haute', planter(grands, h2, (-1500, 1500, 760, 2300), 12000, lac - 30, 26, lambda x, y, z: np.where(z > lac + 1, np.clip(0.9 - (z - lac) / 130, 0, 1), 0), (1.6, 3.0)))
    # Hameau sur une avancée de rocher, à gauche ; deux cabanes isolées à droite.
    alea = np.random.default_rng(8)
    x, y = vers_place(-20, 128)
    v = Volume((x - 34, y - 14, lac - 3), (x + 30, y + 20, lac + 7.5), 1.0 if APERCU else 0.5, 30)
    v.poser(lambda p: (np.sqrt(((p[:, 0] - x + 3) / 27) ** 2 + ((p[:, 1] - y - 6) / 11) ** 2 + ((p[:, 2] - lac + 3) / 6.6) ** 2) - 1) * 6, v.mini, v.mini + v.n * v.pas)
    v.rider(lambda p: -(fbm3(p, 0.2, 4, crete=True) - 0.1) * 1.7, 3)
    avancee = v.maille('avancee')
    habiller(avancee, versant('h4', roche, roche, 8, neige=(0.38, 0.58), sombre=0.9, froid=0.75))
    rouge, blanc = simple('rouge', (0.36, 0.028, 0.020), 0.7), simple('blanc', (0.72, 0.72, 0.70), 0.6)
    ocre = simple('ocre', (0.46, 0.24, 0.05), 0.7)
    neige_, bois = simple('neige', (0.80, 0.85, 0.93), 0.9), simple('bois', (0.075, 0.052, 0.038), 0.85)
    papier = lueur_papier('fenetre', 4.5, -1e3, 1e3)
    for dx, dy, dz, e, t, murs in ((-19, 1, 0.4, 1.0, 0.25, rouge), (-10.5, -3.5, 0.0, 1.12, -0.30, rouge), (0.5, -5.5, -0.1, 1.05, 0.12, ocre), (10.5, -3.5, 0.0, 1.0, -0.42, rouge), (-4.5, 5.5, 3.4, 1.05, 0.5, rouge), (18.5, 0.5, 0.2, 0.9, 0.3, rouge)):
        cabane(x + dx, y + dy, lac + 2.2 + dz, e, t, murs, blanc, neige_, papier, bois)
    for az, d, e, t, murs in ((25.5, 176, 1.1, -0.5, rouge), (29.5, 181, 1.0, -0.2, ocre), (-41, 120, 1.0, 0.4, rouge), (42, 130, 1.1, -0.4, rouge)):
        px, py = vers_place(az, d)
        cabane(px, py, lac + 2.3, e, t, murs, blanc, neige_, papier, bois)
    q = pin('pin-hameau', 9)
    habiller(q, feuillage)
    copies(q, [((x + a, y + b, lac + 2.4), alea.uniform(0.55, 1.0), alea.uniform(0, 6)) for a, b in ((-26, 5), (-15, 8), (-13, 11), (3.5, 6), (6, 9), (15, 8), (22, 5), (-22, 10), (11, 12))])
    # Barques amarrées.
    for dx, dy, t in ((5.5, -12.5, 0.5), (-5.5, -13, -0.4), (15, -11.5, 1.2)):
        coque = boite((0, 0, 0), (1, 1, 1), rouge if t > 0.8 else blanc)
        coque.scale = (4.6, 1.5, 0.75)
        activer(coque)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        me = coque.data
        c = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', c)
        c = c.reshape(-1, 3)
        c[:, 1] *= np.where(c[:, 2] < 0, 0.55, 1)
        c[:, 0] *= np.where(c[:, 2] < 0, 0.72, 1)
        me.vertices.foreach_set('co', c.ravel())
        coque.location, coque.rotation_euler = (x + dx, y + dy, lac + 0.18), (0, 0, t)
    panorama()
    img = rendre_lineaire('fond-duo', l, h, ech, True, rebonds=5)
    pos, al = positions('fond-duo-pos', l, h)
    ray = rayons(l, h)
    # Lueur du soir : dorée autour du soleil, bleue ailleurs.
    d = np.degrees(np.arccos(np.clip(ray @ direction(AZ, 9), -1, 1)))
    pres = np.exp(-(d / 21) ** 1.5)[..., None]
    lueur = np.array([1.22, 0.76, 0.42]) * pres + np.array([0.46, 0.60, 0.84]) * (1 - pres)
    voute = ciel_net(l, h)
    gris_ = (voute @ [0.2126, 0.7152, 0.0722])[..., None]
    voute = gris_ + (voute - gris_) * 1.35
    voute = np.maximum(voute, 0) ** 1.18 * (np.array([1.16, 0.88, 0.60]) * pres + np.array([0.58, 0.76, 1.02]) * (1 - pres))
    rgb = img[..., :3] / np.maximum(img[..., 3:], 1e-4)
    rgb, _ = brumer(rgb, pos, al, None, lueur * 0.80, 1 / 6800, 0, 700)
    rgb, _ = brumer(rgb, pos, al, None, lueur * 0.92, 1 / 760, lac, 4.2, 0.55)
    a = al[..., None]
    voute = voute * (1 - 0.55 * marche(7, 0, np.degrees(np.arcsin(ray[..., 2])))[..., None]) + lueur * 0.85 * 0.55 * marche(7, 0, np.degrees(np.arcsin(ray[..., 2])))[..., None]
    out = rgb * a + voute * (1 - a)
    k = l / 3072
    return rayonner(out, 1.5, ((6 * k, 0.08), (30 * k, 0.05), (110 * k, 0.03)))


FONDS = {'trois': fond_trois, 'plate': fond_plate, 'duo': fond_duo}

# ---------------------------------------------------------------- terrains de jeu
# Repère : x à droite, y vers le fond, z en haut ; les combattants marchent sur z = 0, en y = 0.
# Le grand sol fait 34 m : deux travées identiques de 17 m, posées côte à côte, qui partagent leurs textures.
# Leur lumière, elle, est calculée pour chacune (voir UNIQUES).
DEVANT, FOND_ = -1.55, 2.05
D = 8.5  # demi-longueur d'une travée
TRAVEES_SOL = [(-D, 0, 0), (D, 0, 0)]
BASSES, HAUTES = (-12.75, -4.25, 4.25, 12.75), (-8.5, 0, 8.5)  # centres des plateformes, comme dans src/data/arena.js


def dallage(v, alea, x0, x1, rangees, epaisseur=0.08, joint=0.024, large=(0.9, 1.7), jeu_=0.005):
    """Dalles irrégulières, à peine de guingois."""
    for a, b in zip(rangees, rangees[1:]):
        x = x0 - alea.uniform(0, 0.7)
        while x < x1:
            l = alea.uniform(*large)
            g, d = max(x, x0), min(x + l, x1)
            if x1 - d < 0.35:
                d = x1
            if d - g > 0.12:
                v.poser(*bloc(((g + d) / 2, (a + b) / 2, -epaisseur + alea.uniform(-jeu_, jeu_ * 0.6)), ((d - g - joint) / 2, (b - a - joint) / 2, epaisseur), 0.016, alea.uniform(-0.004, 0.004, 3)))
            x = d if d == x1 else x + l
        v.poser(*bloc(((x0 + x1) / 2, (a + b) / 2, -epaisseur * 1.4), ((x1 - x0) / 2 - 0.05, (b - a) / 2, epaisseur), 0.01))


def usure(force=1.0, graine=0):
    """Arêtes ébréchées, surface travaillée par le temps."""
    def h(p):
        eclats = np.clip(fbm3(p, 3.4, 3, graine=graine) - 0.22, 0, 1) * 0.055
        return (eclats + fbm3(p, 13, 3, graine=graine + 9) * 0.0035) * force
    return h


def spirale(cx, cz, s, sens, y, creux, demi):
    """Grecque carrée en relief."""
    q = np.array([(-1, -1), (-1, 1), (1, 1), (1, -0.62), (-0.48, -0.62), (-0.48, 0.5), (0.5, 0.5), (0.5, -0.12), (0, -0.12)], float) * s
    q[:, 0] *= sens
    formes = []
    for a, b in zip(q, q[1:]):
        m, d = (a + b) / 2, np.abs(b - a) / 2 + demi
        formes.append(((cx + m[0], y + creux / 2, cz + m[1]), (d[0], creux / 2 + 0.004, d[1])))
    return formes


def lozenge(cx, cz, r, y, prof):
    c = np.array([cx, y, cz])
    def f(p):
        q = np.abs(p - c)
        return np.maximum((q[:, 0] + q[:, 2] - r) * 0.7071, q[:, 1] - prof)
    return f, c - [r + 0.06, prof + 0.06, r + 0.06], c + [r + 0.06, prof + 0.06, r + 0.06]


def objet_lozenge(nom, centre, r, prof, etire=1.0):
    """Cristal taillé."""
    c = np.asarray(centre, float)
    p = np.array([(r, 0, 0), (-r, 0, 0), (0, 0, r * etire), (0, 0, -r * etire), (0, -prof, 0), (0, prof, 0)]) + c
    f = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]
    o = maillage(nom, p, np.full(8, 3), np.array(f).ravel())
    o.data.polygons.foreach_set('use_smooth', np.zeros(8, bool))
    return o


def runes(nom, alea, x0, x1, y, z, h, pas=0.135, trait=0.0085):
    """Ligne de signes gravés : chaque rune est faite de quelques traits."""
    noeuds = np.array([(-0.6, -1), (0.6, -1), (-0.6, 0), (0.6, 0), (-0.6, 1), (0.6, 1), (0, 1), (0, -1), (0, 0)], float)
    choix = [(0, 4), (1, 5), (6, 7), (4, 5), (0, 1), (4, 8), (5, 8), (0, 8), (1, 8), (2, 3), (4, 3), (0, 3), (6, 2), (6, 3), (7, 2), (7, 3)]
    p, faces = [], []
    n = int((x1 - x0) / pas)
    for i in range(n + 1):
        cx = x0 + (x1 - x0) * i / n
        if i % 6 == 3:  # un point entre les mots
            traits = [((-0.16, 0), (0.16, 0))]
        else:
            traits = [(noeuds[a], noeuds[b]) for a, b in (choix[k] for k in alea.choice(len(choix), alea.integers(3, 5), replace=False))]
        for a, b in traits:
            a, b = np.asarray(a) * h + [cx, z], np.asarray(b) * h + [cx, z]
            u = (b - a) / np.linalg.norm(b - a)
            v = np.array([-u[1], u[0]]) * trait
            a, b = a - u * trait * 0.8, b + u * trait * 0.8
            k = len(p)
            p += [(q[0], y, q[1]) for q in (a - v, b - v, b + v, a + v)]
            faces += [k, k + 1, k + 2, k + 3]
    o = maillage(nom, p, np.full(len(faces) // 4, 4), faces)
    m = np.empty(len(o.data.polygons) * 3)
    o.data.polygons.foreach_get('normal', m)
    for q, ny in zip(o.data.polygons, m.reshape(-1, 3)[:, 1]):
        if ny > 0:
            q.flip()
    return o


def pierre_trois(nom, mousse=1.0, chaude=1.0):
    """Grès chaud patiné, mousse sur les replats et dans les creux."""
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    gres = photo(m, 'sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg', 1.7)
    roche = photo(m, 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 1.3)
    lichen = photo(m, 'mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg', 1.15)
    herbe = photo(m, 'aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg', 2.1)
    creux = occlusion(m, 0.09).seuil(0.86, 0.42)
    grand = m.bruit(0.9, 5, 0.6)
    c = teinter(m, gres, saturation=0.62, valeur=0.80)
    c = m.mel(c, teinter(m, roche, saturation=0.75, valeur=2.1), grand.seuil(0.42, 0.66) * 0.75)
    c = m.nuance(c, m.bruit(5, 4, 0.6) * 0.45 + 0.78)
    c = m.mel(c, m.nuance(lichen, 1.35), (m.bruit(1.7, 6, 0.7) + nz * 0.10).seuil(0.55, 0.68) * 0.75 * mousse)
    vert = (creux * 0.75 + m.bruit(2.6, 6, 0.7) * 0.65 + nz * 0.10).seuil(0.62, 0.92) * mousse
    c = m.mel(c, m.nuance(teinter(m, herbe, 0.515, 0.95), 0.95), vert * 0.85)
    c = m.mel(c, m.fois(c, (0.34, 0.29, 0.25)), creux * 0.75)
    # Coulures sombres sous les arêtes.
    coule = m.bruit(1, 5, 0.6, vec=m.vec(m.x * 7, m.y * 7, m.z * 0.7)).seuil(0.52, 0.72) * nz.abs().seuil(0.5, 0.2)
    c = m.mel(c, m.fois(c, (0.50, 0.46, 0.44)), coule * 0.6)
    h = gris(m, gres) * 1.1 + gris(m, roche) * 1.6 + m.bruit(60, 5, 0.7) * 0.35 + vert * m.bruit(90, 4, 0.7) * 0.8
    return m.finir(c, m.v(0.88) - vert * 0.02 + m.bruit(12, 4) * 0.08, 0, h, 0.012)


def rocher(nom, taille=1.9, mousse=0.6, valeur=1.9):
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    r1, r2 = photo(m, 'rock_05_2k_jpg/rock_05_diff_2k.jpg', taille), photo(m, 'mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg', taille * 1.2)
    c = teinter(m, r1, saturation=0.8, valeur=valeur)
    c = m.mel(c, m.nuance(r2, 0.95), (m.bruit(0.8, 6, 0.65) + nz * 0.22).seuil(0.50, 0.68) * mousse)
    creux = occlusion(m, 0.35).seuil(0.85, 0.35)
    c = m.mel(c, m.fois(c, (0.30, 0.26, 0.25)), creux * 0.8)
    c = m.nuance(c, m.bruit(2.2, 5, 0.6) * 0.6 + 0.7)
    return m.finir(c, 0.93, 0, gris(m, r1) * 2.2 + m.bruit(26, 6, 0.72) * 0.6, 0.022)


def pointe(x, y, z, r, l):
    a, b = np.array([x, y, z]), np.array([x + 0.05 * l, y + 0.03 * l, z - l])
    return (lambda p: capsule(p, a, b, r, r * 0.06)), np.minimum(a, b) - r - 0.5, np.maximum(a, b) + r + 0.5


def rocher_suspendu(alea, lobes, y0, epais, pas, amplitude, nb, fin=True):
    """Dessous d'île : des masses qui s'effilent, des aiguilles, des strates. `lobes` : (centre, demi-largeur, profondeur)."""
    demi, prof = max(abs(x) + d for x, d, _ in lobes), max(l[2] for l in lobes)
    v = Volume((-demi - 0.7, y0 - epais - 0.6, -prof - 0.6), (demi + 0.7, y0 + epais + 0.6, -0.75), pas)
    def masse(cx, demi, prof):
        def f(p):
            t = np.clip((-1.0 - p[:, 2]) / (prof - 1.0), 0, 1)
            rx, ry = demi * (1 - t) ** 0.75 + 0.12, epais * (1 - 0.8 * t) + 0.05
            r = np.sqrt(((p[:, 0] - cx) / rx) ** 2 + ((p[:, 1] - y0 - 0.5 * t) / ry) ** 2)
            return np.maximum((r - 1) * np.minimum(rx, ry), np.maximum(p[:, 2] + 0.95, -prof - p[:, 2]))
        return f
    for k, (cx, d, h) in enumerate(lobes):
        v.poser(masse(cx, d, h), v.mini, -v.mini + [0, 9, 0], **(dict(k=0.5) if k else {}))
    for i in range(nb):
        cx, d, h = lobes[i % len(lobes)]
        x = alea.uniform(-d * 0.86, d * 0.86)
        l = alea.uniform(0.8, 2.3) * (1.25 - abs(x) / d) * (h / 7.6) ** 0.5
        v.poser(*pointe(cx + x, y0 + alea.uniform(-0.35, 0.4) * epais, -1.0, alea.uniform(0.35, 0.75), l + 0.5), k=0.28)
    def h(p):
        q = p + 0.35 * np.stack([fbm3(p, 0.7, 2, graine=k) for k in (31, 41, 51)], 1)
        strates = np.abs(((q[:, 2] * 1.55 + fbm3(p, 0.5, 2, graine=61) * 1.3) % 1) - 0.5) * 2
        return -(fbm3(q, 0.85, 5 if fin else 3, 0.55, graine=21, crete=True) - 0.15) * amplitude + (strates * 0.10 * amplitude / 0.4 + fbm3(p, 4.5, 3, graine=71) * 0.05) * fin
    v.rider(h, amplitude * 1.7)
    return v


def ame(v):
    """Cœur de la travée, en retrait des façades : on ne voit pas le jour entre deux travées."""
    v.poser(*bloc((0, 0.30, -0.60), (D - 0.003, 1.62, 0.52), 0.003))


def ile_trois(fin):
    """Dallage, frise gravée, moulure, bossages. `fin` faux : mêmes masses sans gravures ni joints, pour le maillage du jeu."""
    alea = np.random.default_rng(12)
    gemmes = []
    v = Volume((-D - 0.2, -1.78, -1.36), (D + 0.2, 2.2, 0.13), 0.032 if APERCU or not fin else 0.0195)
    nb = 12
    l = 2 * D / nb
    if fin:
        dallage(v, alea, -D, D, [DEVANT, -0.70, 0.22, 1.13, FOND_])
    else:
        v.poser(*bloc((0, 0.25, -0.082), (D, 1.80, 0.080), 0.02))
        v.poser(*bloc((0, 0.25, -0.385), (D - 0.01, 1.72, 0.224), 0.018))
    for i in range(nb if fin else 0):
        cx, cz = -D + (i + 0.5) * l, -0.385
        v.poser(*bloc((cx, 0.25, cz), (l / 2 - 0.011, 1.72, 0.222), 0.018, alea.uniform(-0.003, 0.003, 3)))
        y = -1.47
        v.creuser(*bloc((cx, y, cz), (l / 2 - 0.075, 0.030, 0.158), 0.008))
        for sens in (-1, 1):
            for c, d in spirale(cx + sens * 0.42, cz, 0.112, sens, y, 0.030, 0.0165):
                v.poser(*bloc(c, d, 0.006), k=0.006)
        v.poser(*lozenge(cx, cz, 0.185, y + 0.004, 0.026))
        v.creuser(*lozenge(cx, cz, 0.122, y - 0.03, 0.05))
        gemmes.append(objet_lozenge(f'gemme{i}', (cx, y + 0.012, cz), 0.112, 0.045))
    x = -D
    while x < D:
        k = min(D, x + alea.uniform(1.6, 3.4)) if fin else D
        bout = 0.03 if fin else 0.05
        a, b = np.array([x + bout, -1.46, -0.655]), np.array([k - bout, -1.46, -0.655])
        v.poser(lambda p, a=a, b=b: capsule(p, a, b, 0.056), a - 0.15, b + 0.15)
        x = k
    v.poser(*bloc((0, 0.3, -0.70), (D - 0.02, 1.74, 0.10), 0.01))
    ame(v)
    if fin:
        x = -D
        while x < D - 0.05:
            k = x + alea.uniform(0.62, 1.15)
            k = D if D - k < 0.4 else k
            v.poser(*bloc(((x + k) / 2, 0.3 + alea.uniform(-0.02, 0.03), -0.955), ((k - x) / 2 - 0.010, 1.72, 0.232), 0.04, alea.uniform(-0.010, 0.010, 3)))
            x = k
        v.poser(*bloc((0, 0.34, -0.95), (D - 0.10, 1.69, 0.22), 0.02))
        v.poser(*bloc((0, 0.30, -0.40), (D - 0.03, 1.735, 0.30), 0.01))
        v.rider(usure(1.0, 2), 0.09)
    else:
        v.poser(*bloc((0, 0.3, -0.955), (D - 0.01, 1.725, 0.232), 0.04))
        v.rider(lambda p: np.clip(fbm3(p, 3.4, 2, graine=2) - 0.24, 0, 1) * 0.05, 0.09)
    return sans_miettes(v.maille('ile' if fin else 'ile-simple'), 0.004), gemmes


def table_trois(nom, large, fin, graine):
    """Dalle flottante : une table taillée sur un éclat de roche, en retrait pour ne jamais cacher un combattant."""
    alea = np.random.default_rng(graine)
    d = large / 2
    cadre = (-d - 0.2, -1.15, -1.5), (d + 0.2, 1.45, 0.12), 0.026 if APERCU or not fin else 0.0145
    v = Volume(*cadre)
    if fin:
        dallage(v, alea, -d, d, [-0.92, -0.06, 0.92], 0.05, 0.018, (0.7, 1.25), 0.003)
        v.poser(*bloc((0, 0, -0.125), (d, 0.92, 0.095), 0.016))
        v.creuser(*bloc((0, -0.92, -0.135), (d - 0.10, 0.022, 0.040), 0.006))
    else:
        v.poser(*bloc((0, 0, -0.110), (d, 0.92, 0.110), 0.016))
    for sens in (-1, 1):
        v.poser(*bloc((sens * (d - 0.05), 0, -0.13), (0.075, 0.96, 0.105), 0.02))
    def dessous(p):
        t = np.clip((-0.2 - p[:, 2]) / 0.95, 0, 1)
        rx, ry = (d - 0.22) * (1 - t) ** 0.8 + 0.02, 0.31 * (1 - 0.75 * t)
        r = np.sqrt((p[:, 0] / rx) ** 2 + ((p[:, 1] - 0.80) / ry) ** 2)
        return np.maximum((r - 1) * np.minimum(rx, ry), np.maximum(p[:, 2] + 0.19, -1.15 - p[:, 2]))
    v2 = Volume(*cadre)
    v2.poser(dessous, (-d, 0.2, -1.4), (d, 1.4, -0.12))
    relief = lambda p: -(fbm3(p + 0.1 * fbm3(p, 2, 2)[:, None], 2.1, 4, graine=81, crete=True) - 0.1) * 0.20
    v2.rider((lambda p: relief(p) + fbm3(p, 11, 2) * 0.012) if fin else relief, 0.3)
    v.rider(usure(0.62, 5) if fin else (lambda p: np.clip(fbm3(p, 3.4, 2, graine=5) - 0.24, 0, 1) * 0.03), 0.07)
    v.d = np.minimum(v.d, np.where(np.indices(v.d.shape)[2] * v.pas + v.mini[2] < -0.17, v2.d, 1))
    return sans_miettes(v.maille(nom if fin else nom + '-simple'))


LOBES = [(0, 16.2, 3.4), (-0.6, 8.2, 8.8), (-10.6, 5.4, 6.4), (10.2, 5.8, 7.0)]  # dessous de l'île : centre, demi-largeur, profondeur


def socle_trois():
    ile, gemmes_ = ile_trois(True)
    dit('maçonnerie', len(ile.data.polygons))
    roc = sans_miettes(rocher_suspendu(np.random.default_rng(12), LOBES, 1.95, 1.35, 0.10 if APERCU else 0.06, 0.42, 60).maille('roc'))
    roc_simple = sans_miettes(rocher_suspendu(np.random.default_rng(12), LOBES, 1.95, 1.35, 0.10, 0.42, 60, fin=False).maille('roc-simple'))
    dit('rocher', len(roc.data.polygons))
    alea = np.random.default_rng(5)
    tables, lueurs = [], []
    for nom, large, graine in (('dalleB', 3.4, 3), ('dalleH', 3.0, 4)):
        d = large / 2
        tables.append((table_trois(nom, large, True, graine), table_trois(nom, large, False, graine)))
        lueurs.append(joindre([runes(nom + '-lueur', alea, -d + 0.20, d - 0.20, -0.923, -0.135, 0.036), objet_lozenge(nom + '-cristal', (0, 0.62, -1.22), 0.085, 0.045, 2.1)], 'lueur' + nom[-1]))
    dit('dalles', [len(t.data.polygons) for t, _ in tables])
    legers = [alleger(ile_trois(False)[0], 5200, 'ile-l'), alleger(roc_simple, 6800, 'roc-l'), alleger(tables[0][1], 1500, 'dalleB-l'), alleger(tables[1][1], 1400, 'dalleH-l')]
    for o in list(bpy.data.objects):
        if o.name.endswith('-simple'):
            bpy.data.objects.remove(o)
    dit('allégé', [len(o.data.polygons) for o in legers])
    tables = [t for t, _ in tables]
    pierre, pierre2, roche = pierre_trois('pierre'), pierre_trois('pierre-dalles', 0.75), rocher('roche')
    habiller(ile, pierre)
    habiller(roc, roche)
    for t in tables:
        habiller(t, pierre2)
    sommet = lambda p: np.where(p[:, 2] < -1.25, 0.45, np.where(p[:, 1] > 1.2, 0.7, 1.0))
    pieces = [Piece('ile', ile, legers[0], None, sommet, saillie=0.06), Piece('roc', roc, legers[1], None, lambda p: np.where(p[:, 2] < -4, 0.20, 0.36), saillie=0.20),
              Piece('dalleB', tables[0], legers[2], None, 1.25, saillie=0.05), Piece('dalleH', tables[1], legers[3], None, 1.25, saillie=0.05)]
    places = {'ile': TRAVEES_SOL, 'dalleB': [(x, 0, 2.2) for x in BASSES], 'dalleH': [(x, 0, 4.2) for x in HAUTES]}
    brille = [(joindre(gemmes_, 'gemmes'), TRAVEES_SOL), (lueurs[0], places['dalleB']), (lueurs[1], places['dalleH'])]
    return pieces, places, brille


# ---------- estrade de basalte et de bronze, sur sa pile en arches
PAS_F = 2 * D / 8
FENETRES = [-D + PAS_F * (i + 0.5) for i in range(8)]  # centre de chaque fenêtre de papier
FEN_Z, FEN_L, FEN_H = -0.43, 0.66, 0.185
FEUX_PLATE = tuple((x, 1.5, 1.02) for x in (-16.25, -5.4, 5.4, 16.25))


def ecailles():
    """Vagues en écailles superposées, dessinées sur un carreau qui se répète (1 de large, 0,5 de haut)."""
    l, h = 512, 256
    x, z = np.meshgrid((np.arange(l) + 0.5) / l, (np.arange(h) + 0.5) / h * 0.5)
    img, pris = np.zeros((h, l)), np.zeros((h, l), bool)
    for k in range(-2, 3):  # les rangées du bas passent devant
        dec = (k % 2) * 0.5
        d = np.hypot(x - dec - np.round(x - dec), z - k * 0.25) / 0.5
        dedans = (d < 1) & (z >= k * 0.25) & ~pris
        img = np.where(dedans, 1 - np.exp(-(((d * 3) % 1 - 0.5) / 0.24) ** 2), img)
        pris |= dedans
    chemin = SORTIE + 'ecailles.png'
    Image.fromarray((img[::-1] * 255).astype(np.uint8)).save(chemin)
    return chemin


def estrade_plate(fin):
    """Dalles polies, nez de marche, frise à fenêtres, soubassement gravé."""
    alea = np.random.default_rng(21)
    v = Volume((-D - 0.2, -1.72, -1.36), (D + 0.2, 2.2, 0.12), 0.032 if APERCU or not fin else 0.019)
    if fin:
        dallage(v, alea, -D, D, [DEVANT, -0.65, 0.25, 1.15, FOND_], 0.06, 0.016, (1.5, 2.3), 0.0015)
    else:
        v.poser(*bloc((0, 0.25, -0.062), (D, 1.80, 0.060), 0.014))
    v.poser(*bloc((0, 0.27, -0.43), (D - 0.07, 1.71, 0.33), 0.01))       # frise en retrait
    if fin:
        for cx in FENETRES:
            v.creuser(*bloc((cx, -1.44, FEN_Z), (FEN_L + 0.012, 0.045, FEN_H + 0.012), 0.004))
        for i in range(9):                                                   # pilastres entre les fenêtres
            cx = max(-D + 0.2, min(D - 0.2, -D + PAS_F * i))
            v.poser(*bloc((cx, -1.46, -0.43), (0.235 if 0 < i < 8 else 0.13, 0.030, 0.285), 0.010))
    x = -D
    while x < D - 0.05:                                                      # soubassement
        k = x + alea.uniform(1.1, 1.9) if fin else D
        k = D if D - k < 0.6 else k
        v.poser(*bloc(((x + k) / 2, 0.25, -0.975), ((k - x) / 2 - (0.007 if fin else 0), 1.80, 0.225), 0.016))
        x = k
    v.poser(*bloc((0, 0.27, -0.96), (D - 0.05, 1.75, 0.21), 0.01))
    ame(v)
    if fin:
        v.rider(usure(0.35, 8), 0.06)
    else:
        v.rider(lambda p: np.clip(fbm3(p, 3.4, 2, graine=8) - 0.26, 0, 1) * 0.02, 0.06)
    return sans_miettes(v.maille('estrade' if fin else 'estrade-simple'), 0.004)


def anneau(cx, cz, y, r, demi, prof):
    c = np.array([cx, y, cz])
    def f(p):
        q = p - c
        return np.hypot(np.hypot(q[:, 0], q[:, 2]) - r, q[:, 1] * (demi / prof)) - demi
    e = np.array([r + demi + 0.03, prof + 0.03, r + demi + 0.03])
    return f, c - e, c + e


def bronze_plate():
    """Tout ce qui est en métal : filets, treillis des fenêtres, rosaces, cornières, rosace du sol."""
    v = Volume((-D - 0.2, -1.72, -1.30), (D + 0.2, 2.2, 0.06), 0.032 if APERCU else 0.0165)
    for z, demi, y in ((-0.138, 0.016, -1.545), (-0.735, 0.020, -1.535)):
        v.poser(*bloc((0, y + 0.14, z), (D - 0.01, 0.15, demi), 0.010))
    for cx in FENETRES:
        y = -1.452
        for dz in (-FEN_H, -0.075, 0.075, FEN_H):
            v.poser(*bloc((cx, y, FEN_Z + dz), (FEN_L + 0.02, 0.020 if abs(dz) > 0.1 else 0.012, 0.020 if abs(dz) > 0.1 else 0.0125), 0.005))
        for f in (-1, -0.62, -0.31, 0, 0.31, 0.62, 1):
            v.poser(*bloc((cx + f * FEN_L, y, FEN_Z), (0.020 if abs(f) == 1 else 0.0125, 0.020 if abs(f) == 1 else 0.012, FEN_H + 0.02), 0.005))
    for sens in (-1, 1):                                                     # cornières
        for z0, z1, dy in ((-0.11, 0.004, -1.555), (-1.19, -0.755, -1.555)):
            v.poser(*bloc((sens * (D - 0.07), dy + 0.12, (z0 + z1) / 2), (0.085, 0.14, (z1 - z0) / 2), 0.008))
    # Sol : filets le long des bords et grande rosace centrale, au ras des dalles.
    for y in (-1.22, 1.76):
        v.poser(*bloc((0, y, -0.017), (D - 0.38, 0.024, 0.021), 0.004))
    for x in (-D + 0.38, D - 0.38):
        v.poser(*bloc((x, 0.27, -0.017), (0.024, 1.49, 0.021), 0.004))
    for r, demi in ((1.36, 0.030), (1.16, 0.014), (0.42, 0.020)):
        c = np.array([0, 0.25, -0.004])
        v.poser(lambda p, r=r, demi=demi: np.maximum(np.abs(np.hypot(p[:, 0], p[:, 1] - 0.25) - r) - demi, np.abs(p[:, 2] + 0.017) - 0.021), c - [r + 0.1, r + 0.1, 0.07], c + [r + 0.1, r + 0.1, 0.05])
    def petales(p):
        x, y = p[:, 0], p[:, 1] - 0.25
        a = (np.arctan2(y, x) + math.pi / 8) % (math.pi / 4) - math.pi / 8
        r = np.hypot(x, y)
        d = np.hypot(r * np.cos(a) - 0.79, r * np.sin(a) * 2.2) - 0.29
        return np.maximum(np.abs(d) - 0.022, np.abs(p[:, 2] + 0.017) - 0.021)
    v.poser(petales, np.array([-1.2, -0.95, -0.08]), np.array([1.2, 1.45, 0.06]))
    # Rosaces des pilastres : une seule est sculptée, finement, puis recopiée.
    r = Volume((-0.22, -1.52, -0.22), (0.22, -1.42, 0.22), 0.006)
    r.poser(*anneau(0, 0, -1.470, 0.158, 0.015, 0.024))
    r.poser(*anneau(0, 0, -1.470, 0.038, 0.012, 0.024))
    def fleur(p):
        a = (np.arctan2(p[:, 2], p[:, 0]) + math.pi / 8) % (math.pi / 4) - math.pi / 8
        q = np.hypot(p[:, 0], p[:, 2])
        d = np.sqrt(((q * np.cos(a) - 0.092) / 0.044) ** 2 + (q * np.sin(a) / 0.024) ** 2 + ((p[:, 1] + 1.468) / 0.022) ** 2)
        return (d - 1) * 0.022
    r.poser(fleur, r.mini, r.mini + r.n * r.pas)
    modele = r.maille('rosace')
    metal, rosaces = v.maille('bronze'), []
    for i in range(1, 8):
        o = modele.copy()
        o.data = modele.data.copy()
        bpy.context.scene.collection.objects.link(o)
        o.location = (-D + PAS_F * i, 0, -0.43)
        rosaces.append(o)
    bpy.data.objects.remove(modele)
    for o in rosaces:
        activer(o)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    return joindre([metal, *rosaces], 'bronze')


def pile_plate(fin):
    """Mur de soutien percé de sept arches, qui plonge dans le lac."""
    v = Volume((-16.25, 0.25, -7.9), (16.25, 2.25, -1.05), 0.085 if APERCU or not fin else 0.05)
    v.poser(*bloc((0, 1.35, -4.5), (15.75, 0.72, 3.35), 0.03))
    centres, r, naissance = [4.45 * k for k in range(-3, 4)], 1.55, -3.55
    def arche(p, cx):
        q = np.hypot(p[:, 0] - cx, np.maximum(p[:, 2] - naissance, 0)) - r
        return np.where(p[:, 2] < naissance, np.abs(p[:, 0] - cx) - r, q)
    for cx in centres:
        a, b = np.array([cx - r - 0.5, 0.2, -8.2]), np.array([cx + r + 0.5, 2.4, naissance + r + 0.5])
        v.poser(lambda p, cx=cx: np.maximum(np.abs(arche(p, cx) - 0.14) - 0.17, np.maximum(0.565 - p[:, 1], p[:, 1] - 1.9)), a, b)
        v.creuser(lambda p, cx=cx: arche(p, cx), a, b)
    v.poser(*bloc((0, 1.30, naissance + r + 0.62), (15.85, 0.80, 0.09), 0.03))   # bandeau
    for x in [-15.3, *(4.45 * k + 2.225 for k in range(-3, 3)), 15.3]:          # avant-becs
        v.poser(*bloc((x, 1.25, -7.0), (0.72, 0.92, 0.95), 0.05))
        v.poser(*bloc((x, 1.25, -5.98), (0.64, 0.86, 0.10), 0.05))
    def joints(p):
        """Assises et claveaux : fins sillons entre les pierres."""
        d = np.min([np.abs(arche(p, cx) - 0.14) for cx in centres], axis=0)
        k = np.floor(p[:, 2] / 0.42)
        x = np.abs(((p[:, 0] + 0.43 * (k % 2) + 0.13 * np.sin(k * 7.3)) % 0.86) - 0.43)
        s = np.minimum(np.abs((p[:, 2] / 0.42) % 1 - 0.5) * 0.42 - 0.21, 0) * -1
        mur = np.minimum(0.43 - x, s)
        cx = np.choose(np.argmin([np.abs(p[:, 0] - c) for c in centres], axis=0), centres)
        angle = np.arctan2(p[:, 2] - naissance, p[:, 0] - cx) / (math.pi / 13)
        rayon = np.abs(angle - np.round(angle)) * (math.pi / 13) * (r + 0.14)
        rayon = np.where(p[:, 2] < naissance, s, rayon)
        t = np.where(d < 0.17, rayon, mur)
        return 0.030 * np.exp(-(t / 0.024) ** 2)
    if fin:
        v.rider(lambda p: joints(p) + usure(1.3, 14)(p) + (fbm3(p, 1.9, 4, graine=15) + 0.2) * 0.035, 0.14)
    else:
        v.rider(lambda p: (fbm3(p, 1.9, 2, graine=15) + 0.2) * 0.035, 0.14)
    return sans_miettes(v.maille('pile' if fin else 'pile-simple'), 0.01)


VASQUE = [(0.30, 0.0), (0.31, 0.03), (0.27, 0.06), (0.12, 0.10), (0.075, 0.18), (0.07, 0.27), (0.12, 0.31), (0.12, 0.345), (0.07, 0.385), (0.075, 0.47), (0.15, 0.53),
          (0.28, 0.60), (0.37, 0.70), (0.405, 0.80), (0.40, 0.86), (0.44, 0.885), (0.44, 0.915), (0.385, 0.915), (0.37, 0.86), (0.30, 0.80)]


def vasque(cotes, nom):
    o = tourner_profil(nom, VASQUE, cotes)
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    return o


def papiers():
    """Carreaux des fenêtres : un rectangle entre chaque baguette du treillis."""
    p, f = [], []
    xs, zs = [t * FEN_L for t in (-1, -0.62, -0.31, 0, 0.31, 0.62, 1)], [-FEN_H, -0.075, 0.075, FEN_H]
    for cx in FENETRES:
        for a, b in zip(xs, xs[1:]):
            for c, d in zip(zs, zs[1:]):
                k = len(p)
                g, h = 0.0125 + 0.0075 * (abs(a) == FEN_L), 0.0125 + 0.0075 * (abs(b) == FEN_L)
                i, j = 0.0125 + 0.0075 * (abs(c) == FEN_H), 0.0125 + 0.0075 * (abs(d) == FEN_H)
                p += [(cx + a + g, -1.447, FEN_Z + c + i), (cx + b - h, -1.447, FEN_Z + c + i), (cx + b - h, -1.447, FEN_Z + d - j), (cx + a + g, -1.447, FEN_Z + d - j)]
                f += [k, k + 1, k + 2, k + 3]
    return maillage('papiers', p, np.full(len(f) // 4, 4), f)


def basalte(nom, poli=1.0, eau_=None, vagues=False):
    """Basalte sombre : poli et humide sur le dessus, brut et taché ailleurs. `eau_` : hauteurs où la pierre se perd dans la nuit."""
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    roche = photo(m, 'rock_05_2k_jpg/rock_05_diff_2k.jpg', 1.5)
    gres = photo(m, 'sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg', 2.2)
    creux = occlusion(m, 0.08).seuil(0.88, 0.40)
    dessus = nz.seuil(0.80, 0.97) * poli
    c = m.mel(teinter(m, roche, saturation=0.35, valeur=1.25), (0.060, 0.064, 0.080), 0.55)
    c = m.nuance(c, m.bruit(2.4, 5, 0.65) * 0.75 + 0.62)
    veine = (m.bruit(0.9, 7, 0.62, distorsion=1.4) - 0.5).abs().seuil(0.016, 0.0) * m.bruit(1.7, 3).seuil(0.42, 0.62)
    c = m.mel(c, (0.23, 0.22, 0.25), veine * 0.55)
    c = m.mel(c, m.fois(c, (0.36, 0.32, 0.35)), creux * 0.85)
    mousse = (creux * 0.55 + m.bruit(2.2, 6, 0.7) * 0.75).seuil(0.62, 0.92) * (1 - dessus) * 0.6
    c = m.mel(c, (0.035, 0.050, 0.022), mousse)
    rude = m.v(0.62) - dessus * 0.30 + (m.bruit(5, 6, 0.7) - 0.5) * 0.42 + mousse * 0.2 - veine * 0.1
    if eau_:
        nuit = m.z.seuil(eau_[0], eau_[1])
        c = m.mel(c, (0.004, 0.003, 0.007), nuit)
        rude = rude + nuit * 0.5
    h = gris(m, gres) * (1 - dessus * 0.85) * 1.3 + m.bruit(55, 5, 0.7) * 0.30 * (1 - dessus * 0.8)
    if vagues:  # gravure du soubassement
        zone = (m.z + 0.975).abs().seuil(0.172, 0.160) * (ny * -1).seuil(0.80, 0.95)
        trait = 1 - gris(m, m.image(ecailles(), m.vec(m.x / 0.44, (m.z + 0.03) / 0.22), False)[0])
        c = m.mel(c, m.fois(c, (0.30, 0.28, 0.32)), zone * trait * 0.9)
        c = m.mel(c, (0.17, 0.165, 0.19), zone * (1 - trait) * 0.30)
        h = h - zone * trait * 2.4
    return m.finir(c, rude.max(0.16).min(0.95), 0, h, 0.008)


def bronze(nom, usage=1.0):
    """Bronze patiné : brillant sur les arêtes, brun et vert-de-gris dans les creux."""
    m = Matiere(nom)
    creux = occlusion(m, 0.05).seuil(0.92, 0.45)
    t = photo(m, 'Metal035_2K-JPG/Metal035_2K_Color.jpg', 0.9)
    c = m.mel(teinter(m, t, 0.495, 0.95, 0.95), (0.62, 0.36, 0.15), 0.5)
    c = m.nuance(c, m.bruit(4, 5, 0.6) * 0.5 + 0.66)
    c = m.mel(c, (0.090, 0.052, 0.030), creux * 0.85)
    vert = (creux * 0.7 + m.bruit(6, 6, 0.7) * 0.7).seuil(0.72, 1.0) * usage
    c = m.mel(c, (0.060, 0.120, 0.095), vert * 0.7)
    return m.finir(c, m.v(0.27) + m.bruit(9, 6, 0.7) * 0.26 + creux * 0.25 + vert * 0.25, 1 - vert * 0.7 - creux * 0.15, m.bruit(40, 5, 0.7), 0.0012)


def socle_plate():
    estrade, metal, pile = estrade_plate(True), bronze_plate(), pile_plate(True)
    dit('estrade', len(estrade.data.polygons), len(metal.data.polygons), len(pile.data.polygons))
    simples = [estrade_plate(False), pile_plate(False)]
    legers = [alleger(simples[0], 1500, 'estrade-l'), alleger(simples[1], 6400, 'pile-l'), vasque(18, 'vasque-l')]
    cacher_dos(legers[2])
    for o in simples:
        bpy.data.objects.remove(o)
    dit('allégé', [len(o.data.polygons) for o in legers])
    habiller(estrade, basalte('basalte', vagues=True))
    habiller(metal, bronze('bronze'))
    habiller(pile, basalte('basalte-pile', 0.0, (-4.2, -6.7)))
    coupe = vasque(72, 'vasque')
    habiller(coupe, bronze('bronze-vasque', 0.7))
    pieces = [Piece('estrade', [estrade, metal], legers[0], None, lambda p: np.where(p[:, 1] > 1.9, 0.5, np.where(p[:, 2] > -0.02, 1.0, 1.25)), saillie=0.062),
              Piece('pile', pile, legers[1], None, lambda p: np.where(p[:, 2] < -4.4, 0.24, 0.42), saillie=0.16), Piece('vasque', coupe, legers[2], None, 1.0, saillie=0.02)]
    places = {'estrade': TRAVEES_SOL, 'vasque': [(x, y, 0) for x, y, _ in FEUX_PLATE]}
    braises = tourner_profil('braises', [(0.355, 0.862), (0.22, 0.885), (0.01, 0.90)], 16)
    return pieces, places, [(papiers(), TRAVEES_SOL), (braises, places['vasque'])]


# ---------- pont de bois enneigé
def poutre(a, b, demi_y, demi_n, arrondi=0.012):
    """Pièce de bois droite de a à b, dans un plan vertical face à la caméra."""
    a, b = np.array(a, float), np.array(b, float)
    u = (b - a) / np.linalg.norm(b - a)
    n = np.cross(u, [0, 1, 0])
    n /= np.linalg.norm(n)
    w = np.cross(n, u)
    c, demi = (a + b) / 2, np.array([np.linalg.norm(b - a) / 2, demi_y, demi_n])
    def f(p):
        q = p - c
        e = np.abs(np.stack([q @ u, q @ w, q @ n], -1)) - (demi - arrondi)
        return np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - arrondi
    r = max(demi_y, demi_n) + 0.08
    return f, np.minimum(a, b) - r, np.maximum(a, b) + r


def manteau(epaisseur, x0, x1, y0, y1, bas):
    """Couche de neige d'épaisseur variable, arrondie sur ses bords."""
    def f(p):
        bord = np.minimum(np.minimum(p[:, 0] - x0, x1 - p[:, 0]), np.minimum(p[:, 1] - y0, y1 - p[:, 1]))
        h = bas + epaisseur(p[:, 0], p[:, 1]) * np.sqrt(np.clip(bord / 0.07, 0, 1))
        return np.maximum(np.maximum(p[:, 2] - h, bas - 0.02 - p[:, 2]) * 0.75, -bord)
    return f, np.array([x0, y0, bas - 0.1]), np.array([x1, y1, bas + 0.34])


def plan(x, y, z=0.0):
    return np.stack([x, y, np.full_like(x, z)], -1)


def planches(v, alea, x0, x1, y0, y1, haut, epais, large=0.24):
    x = x0
    while x < x1 - 0.02:
        l = min(large * alea.uniform(0.86, 1.14), x1 - x)
        l = x1 - x if x1 - x - l < 0.10 else l
        v.poser(*bloc((x + l / 2, (y0 + y1) / 2 + alea.uniform(-0.02, 0.02), haut - epais / 2 + alea.uniform(-0.007, 0.004)), (l / 2 - 0.007, (y1 - y0) / 2 - 0.02, epais / 2), 0.010, alea.uniform(-0.005, 0.005, 3)))
        x += l


def stalactites(alea, lignes):
    """Glaçons : cônes à peine tordus. `lignes` : (x0, x1, y, z, nombre, long mini, long maxi)."""
    p, f = [], []
    for x0, x1, y, z, nombre, court, long in lignes:
        for _ in range(nombre):
            x, l = alea.uniform(x0, x1), alea.uniform(0, 1) ** 2.2 * (long - court) + court
            r, tx = 0.016 + l * 0.055, alea.uniform(-0.03, 0.03)
            base = len(p)
            for t, e in ((0, 1.0), (0.35, 0.62), (0.75, 0.30)):
                p += [(x + r * e * math.cos(a) + tx * t * l, y + r * e * math.sin(a), z + 0.02 - l * t) for a in np.arange(6) * math.pi / 3]
            p.append((x + tx * l, y, z - l))
            for k in range(2):
                f += [(base + 6 * k + i, base + 6 * (k + 1) + i, base + 6 * (k + 1) + (i + 1) % 6, base + 6 * k + (i + 1) % 6) for i in range(6)]
            f += [(base + 12 + i, base + 18, base + 12 + (i + 1) % 6) for i in range(6)]
    o = maillage('glacons', np.array(p), np.array([len(q) for q in f]), np.concatenate(f))
    o.data.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    return o


TRAVEES = 13
NOEUDS_PONT = [-D + 0.15 + (2 * D - 0.3) * i / TRAVEES for i in range(TRAVEES + 1)]


def epaisseur_pont(x, y):
    """Neige du tablier : tassée au milieu, en congère au fond, en bourrelet au bord."""
    # Le bout droit rejoint le bout gauche : les deux travées se touchent sans marche dans la neige.
    w = marche(D - 2, D, x)
    b = fbm3(plan(x, y), 1.1, 4, graine=91) * (1 - w) + fbm3(plan(x - 2 * D, y), 1.1, 4, graine=91) * w
    fin = fbm3(plan(x, y), 5.0, 3, graine=92) * (1 - w) + fbm3(plan(x - 2 * D, y), 5.0, 3, graine=92) * w
    fond = marche(0.75, 1.95, y + b * 0.35) * (0.13 + b * 0.10)
    bord = marche(-1.24, -1.42, y + b * 0.16) * (0.052 + b * 0.05)
    pistes = marche(0.02, 0.24, b + fin * 0.35 - 0.10 * marche(1.0, 0.2, np.abs(y))) * 0.030
    return np.maximum(np.maximum(fond, bord), pistes) + fin * 0.006


def tablier_duo(fin):
    alea = np.random.default_rng(33)
    pas = 0.032 if APERCU or not fin else 0.019
    cadre = (-D - 0.2, -1.76, -1.36), (D + 0.2, 2.25, 0.30), pas
    if not fin:
        v = Volume(*cadre)
        v.poser(*bloc((0, 0.25, -0.055), (D, 1.80, 0.040), 0.012))
        v.poser(*bloc((0, -1.36, -0.225), (D - 0.01, 0.16, 0.135), 0.02))
        v.poser(*bloc((0, -1.36, -1.085), (D - 0.01, 0.16, 0.115), 0.02))
        v.poser(*bloc((0, 0.40, -0.65), (D - 0.004, 1.68, 0.54), 0.003))
        for i, x in enumerate(NOEUDS_PONT):
            v.poser(*bloc((x, -1.36, -0.66), (0.085, 0.10, 0.36), 0.012))
            if i < TRAVEES:
                a, b = (x + 0.04, -1.375, -0.97), (NOEUDS_PONT[i + 1] - 0.04, -1.375, -0.35)
                v.poser(*poutre((a[0], a[1], b[2] if i % 2 else a[2]), (b[0], b[1], a[2] if i % 2 else b[2]), 0.055, 0.058))
        v.poser(*manteau(epaisseur_pont, -D - 0.06, D + 0.06, -1.62, 2.12, -0.03))
        return sans_miettes(v.maille('tablier-simple'), 0.004)
    dessus = Volume(*cadre)
    planches(dessus, alea, -D, D, DEVANT, FOND_, -0.018, 0.070)
    longues = Volume(*cadre)
    for z, demi, coupes in ((-0.225, 0.133, (-D, -3.3, 2.4, D)), (-1.085, 0.113, (-D, -5.1, 0.7, 5.2, D))):
        for a, b in zip(coupes, coupes[1:]):
            longues.poser(*bloc(((a + b) / 2, -1.36, z), ((b - a) / 2 - 0.006, 0.16, demi), 0.022, alea.uniform(-0.0012, 0.0012, 3)))
    longues.rider(lambda p: np.clip(fbm3(p * [0.35, 1, 1], 5, 3, graine=36) - 0.10, 0, 1) * 0.022, 0.05)
    debout = Volume(*cadre)
    debout.poser(*bloc((0, 0.40, -0.65), (D - 0.004, 1.68, 0.54), 0.003))
    x = -D + 0.1
    while x < D - 0.1:  # paroi de planches au fond du treillis
        debout.creuser(*bloc((x, -1.29, -0.66), (0.007, 0.022, 0.6), 0.002))
        x += alea.uniform(0.17, 0.24)
    for i, x in enumerate(NOEUDS_PONT):
        debout.poser(*bloc((x, -1.36, -0.66), (0.085, 0.112, 0.37), 0.012, alea.uniform(-0.006, 0.006, 3)))
    biais = Volume(*cadre)
    for i in range(TRAVEES):
        a, b = (NOEUDS_PONT[i] + 0.04, -1.375, -0.97), (NOEUDS_PONT[i + 1] - 0.04, -1.375, -0.35)
        biais.poser(*poutre((a[0], a[1], b[2] if i % 2 else a[2]), (b[0], b[1], a[2] if i % 2 else b[2]), 0.052, 0.055))
    fer = Volume((-D - 0.2, -1.76, -1.36), (D + 0.2, -1.2, 0.02), 0.032 if APERCU else 0.0135)
    boulon = lambda x, y, z, r: fer.poser(lambda p: np.linalg.norm((p - [x, y, z]) * [1, 1.4, 1], axis=1) - r, np.array([x, y, z]) - 0.1, np.array([x, y, z]) + 0.1)
    for x in NOEUDS_PONT:
        for z in (-0.225, -1.085):
            fer.poser(*bloc((x, -1.525, z), (0.125, 0.012, 0.092), 0.004))
            for dx in (-0.088, 0.088):
                for dz in (-0.055, 0.055):
                    boulon(x + dx, -1.538, z + dz, 0.022)
    for x, z, h in ((-3.3, -0.225, 0.075), (2.4, -0.225, 0.075), (-5.1, -1.085, 0.06), (0.7, -1.085, 0.06), (5.2, -1.085, 0.06)):
        fer.poser(*bloc((x, -1.525, z), (0.36, 0.013, h), 0.004))
        for dx in (-0.30, -0.18, -0.06, 0.06, 0.18, 0.30):
            boulon(x + dx, -1.540, z, 0.024)
    for sens in (-1, 1):
        fer.poser(*bloc((sens * (D - 0.035), -1.42, -0.225), (0.050, 0.125, 0.148), 0.006))
        fer.poser(*bloc((sens * (D - 0.035), -1.42, -1.085), (0.050, 0.125, 0.128), 0.006))
    blanc = Volume(*cadre)
    blanc.poser(*manteau(epaisseur_pont, -D - 0.06, D + 0.06, -1.62, 2.12, -0.03))
    rebord = lambda x, y: 0.035 + 0.05 * np.clip(fbm3(plan(x, y), 1.6, 4, graine=95) + 0.15, 0, 1)
    blanc.poser(*manteau(rebord, -D - 0.05, D + 0.05, -1.51, -1.26, -0.975))
    return [sans_miettes(o.maille(n), 0.0005) if n != 'neige' else o.maille(n) for o, n in ((dessus, 'planches'), (longues, 'poutres'), (debout, 'montants'), (biais, 'biais'), (fer, 'fer'), (blanc, 'neige'))]


def epaisseur_passerelle(x, y):
    b = fbm3(plan(x, y), 1.7, 4, graine=71)
    fin = fbm3(plan(x, y), 6.0, 3, graine=72)
    fond = marche(0.30, 0.86, y + b * 0.25) * (0.085 + b * 0.07)
    bord = marche(-0.68, -0.80, y + b * 0.12) * (0.045 + b * 0.04)
    pistes = marche(0.05, 0.26, b + fin * 0.35) * 0.022
    return np.maximum(np.maximum(fond, bord), pistes) + fin * 0.005


def passerelle_duo(fin):
    """Pont haut : planches, deux longerons, poteaux et jambes de force à l'arrière."""
    alea = np.random.default_rng(44)
    pas = 0.032 if APERCU or not fin else 0.0155
    haut = ((-2.3, -1.12, -0.42), (2.3, 1.12, 0.24), pas)
    bas = ((-2.3, 0.55, -2.5), (2.3, 1.02, -0.02), pas)
    def charpente(v):
        for sens in (-1, 1):
            v.poser(*bloc((sens * 1.78, 0.79, -1.32), (0.080, 0.080, 1.12), 0.014))
            v.poser(*poutre((sens * 1.78, 0.79, -1.02), (sens * 0.98, 0.79, -0.18), 0.050, 0.052))
    if not fin:
        v = Volume((-2.3, -1.12, -2.5), (2.3, 1.12, 0.24), pas)
        v.poser(*bloc((0, 0, -0.045), (2.1, 0.9, 0.032), 0.010))
        for y in (-0.80, 0.80):
            v.poser(*bloc((0, y, -0.145), (2.085, 0.085, 0.078), 0.014))
        charpente(v)
        v.poser(*manteau(epaisseur_passerelle, -2.13, 2.13, -0.95, 0.95, -0.025))
        return sans_miettes(v.maille('passerelle-simple'), 0.01)
    dessus = Volume(*haut)
    planches(dessus, alea, -2.1, 2.1, -0.9, 0.9, -0.014, 0.060, 0.21)
    longues = Volume(*haut)
    for y in (-0.80, 0.80):
        longues.poser(*bloc((0, y, -0.145), (2.085, 0.085, 0.078), 0.016))
    longues.rider(lambda p: np.clip(fbm3(p * [0.35, 1, 1], 5, 3, graine=46) - 0.10, 0, 1) * 0.018, 0.04)
    debout = Volume(*bas)
    charpente(debout)
    fer = Volume((-2.3, -1.0, -0.30), (2.3, -0.7, 0.0), 0.032 if APERCU else 0.0115)
    for x in (-1.98, -0.70, 0.70, 1.98):
        fer.poser(*bloc((x, -0.888, -0.145), (0.105 if abs(x) > 1 else 0.05, 0.011, 0.082), 0.004))
        for dx in ((-0.06, 0.06) if abs(x) > 1 else (0,)):
            for dz in (-0.045, 0.045):
                c = np.array([x + dx, -0.900, -0.145 + dz])
                fer.poser(lambda p, c=c: np.linalg.norm((p - c) * [1, 1.4, 1], axis=1) - 0.018, c - 0.08, c + 0.08)
    blanc = Volume(*haut)
    blanc.poser(*manteau(epaisseur_passerelle, -2.13, 2.13, -0.95, 0.95, -0.025))
    return [o.maille(n) for o, n in ((dessus, 'planches2'), (longues, 'poutres2'), (debout, 'montants2'), (fer, 'fer2'), (blanc, 'neige2'))]


def pied_duo(fin):
    """Étage du bas des ponts hauts : deux poteaux croisillonnés, posés sur le tablier."""
    v = Volume((-2.1, 0.55, -0.1), (2.1, 1.05, 2.5), 0.032 if APERCU or not fin else 0.0155)
    for sens in (-1, 1):
        v.poser(*bloc((sens * 1.78, 0.79, 1.17), (0.088, 0.088, 1.17), 0.014))
        v.poser(*bloc((sens * 1.78, 0.79, 0.09), (0.15, 0.15, 0.09), 0.02))
        v.poser(*poutre((sens * -1.70, 0.79 + sens * 0.035, 0.30), (sens * 1.70, 0.79 + sens * 0.035, 2.08), 0.032, 0.052))
    v.poser(*bloc((0, 0.79, 2.20), (1.95, 0.075, 0.075), 0.014))
    return v.maille('pied' if fin else 'pied-simple')


def treteaux_duo(fin):
    """Chevalets qui portent le tablier, contreventés, un peu de neige sur les traverses."""
    v = Volume((-7.6, 0.15, -8.6), (7.6, 2.05, -1.1), 0.085 if APERCU or not fin else 0.05)
    blanc = Volume((-7.6, 0.15, -8.6), (7.6, 2.05, -1.1), 0.085 if APERCU else 0.05)
    pieds = (-6.2, -2.07, 2.07, 6.2)
    for x in pieds:
        for y in (0.55, 1.65):
            for sens in (-1, 1):
                v.poser(*poutre((x + sens * 0.22, y, -1.15), (x + sens * 0.92, y, -8.6), 0.13, 0.13, 0.03))
        for z, l in ((-1.34, 0.70), (-3.55, 0.92), (-6.05, 1.14)):
            v.poser(*bloc((x, 0.52, z), (l, 0.20, 0.125), 0.03))
            if fin:
                blanc.poser(*manteau(lambda a, b: 0.07 + 0.05 * fbm3(plan(a, b), 2.1, 3, graine=5), x - l, x + l, 0.33, 0.73, z + 0.11))
    for a, b in zip(pieds, pieds[1:]):
        for z0, z1 in ((-1.55, -3.45), (-3.75, -5.95)):
            v.poser(*poutre((a + 0.45, 1.05, z0), (b - 0.45, 1.05, z1), 0.06, 0.085, 0.02))
            v.poser(*poutre((a + 0.45, 1.18, z1), (b - 0.45, 1.18, z0), 0.06, 0.085, 0.02))
    if not fin:
        return sans_miettes(v.maille('treteaux-simple'), 0.002)
    v.rider(lambda p: np.clip(fbm3(p, 3.0, 3, graine=57), 0, 1) * 0.03, 0.12)
    return [v.maille('treteaux'), blanc.maille('neige-treteaux')]


def lampadaire(fin):
    """Poteau et sa lanterne de fer, coiffée de neige."""
    pas = 0.03 if APERCU or not fin else 0.011
    bois_, fer, blanc = (Volume((-0.36, -0.36, -0.08), (0.36, 0.36, 3.0), pas) for _ in range(3))
    bois_.poser(*bloc((0, 0, 1.10), (0.062, 0.062, 1.16), 0.012))
    bois_.poser(*bloc((0, 0, 0.12), (0.10, 0.10, 0.14), 0.02))
    fer.poser(*bloc((0, 0, 2.285), (0.155, 0.155, 0.018), 0.006))
    for x in (-0.125, 0.125):
        for y in (-0.125, 0.125):
            fer.poser(*bloc((x, y, 2.44), (0.014, 0.014, 0.16), 0.003))
        fer.poser(*bloc((x, 0, 2.44), (0.009, 0.125, 0.009), 0.002))
        fer.poser(*bloc((0, x, 2.44), (0.125, 0.009, 0.009), 0.002))
    toit_ = lambda e: (lambda p: np.maximum((np.maximum(np.abs(p[:, 0]), np.abs(p[:, 1])) - (0.205 + e - (p[:, 2] - 2.60) * 1.05)) * 0.7, 2.60 - p[:, 2]), np.array([-0.35, -0.35, 2.5]), np.array([0.35, 0.35, 2.95]))
    fer.poser(*toit_(0.0))
    blanc.poser(lambda p: np.maximum(toit_(0.045)[0](p) + fbm3(p, 6, 2) * 0.012, 2.615 - p[:, 2]), np.array([-0.35, -0.35, 2.5]), np.array([0.35, 0.35, 2.98]))
    if not fin:
        bois_.d = np.minimum(np.minimum(bois_.d, blanc.d), fer.d)
        return bois_.maille('lampe-simple')
    return [o.maille(n) for o, n in ((bois_, 'poteau'), (fer, 'cage'), (blanc, 'coiffe'))]


def bois(nom, grain='x', valeur=1.0, planche=0.0, givre=0.6, eau_=None):
    """Bois vieilli : fil dans le sens de la pièce, gris par endroits, givre sur le dessus."""
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    vec = {'x': m.p, 'y': m.vec(m.y, m.x, m.z), 'z': m.vec(m.z, m.z, m.x + m.y)}[grain]
    fil = photo(m, 'Wood027_2K-JPG/Wood027_2K_Color.jpg', 0.85, vec=vec)
    vieux = photo(m, 'brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg', 3.1, vec=vec, decal=0.23)
    creux = occlusion(m, 0.10).seuil(0.88, 0.40)
    c = m.mel(teinter(m, fil, 0.495, 0.72, 3.3), teinter(m, vieux, saturation=0.9, valeur=0.62), m.bruit(1.3, 5, 0.65).seuil(0.36, 0.70) * 0.75)
    ton = m.bruit(1.9, 4, 0.6) * 0.7 + 0.55
    if planche:
        q = (m.x if grain == 'y' else m.z) * (1 / planche)
        rang = q - q.frac()
        ton = ton * (((rang * 12.9898).sin() * 437.585).frac() * 0.55 + 0.68)
    c = m.nuance(c, ton * valeur)
    # Fentes le long du fil.
    fente = m.bruit(1, 5, 0.7, vec=m.vec(*[(k * (2.2 if g == grain else 38)) for g, k in zip('xyz', (m.x, m.y, m.z))])).seuil(0.60, 0.72)
    c = m.mel(c, m.fois(c, (0.32, 0.28, 0.25)), fente * 0.75)
    c = m.mel(c, m.fois(c, (0.30, 0.26, 0.26)), creux * 0.85)
    blanc = ((nz * 0.55 + m.bruit(6, 6, 0.75) * 0.75).seuil(0.72, 0.98) + (nz * 0.2 + m.bruit(2.3, 6, 0.75)).seuil(0.70, 0.84) * 0.5).min(1.0) * givre
    c = m.mel(c, (0.72, 0.78, 0.88), blanc * 0.85)
    rude = m.v(0.80) - blanc * 0.10 + (m.bruit(9, 5, 0.7) - 0.5) * 0.2
    if eau_:
        c = m.mel(c, (0.020, 0.052, 0.058), m.z.seuil(eau_[0], eau_[1]))
    return m.finir(c, rude, 0, gris(m, fil) * 3.2 + gris(m, vieux) * 0.5 - fente * 0.7 + blanc * m.bruit(60, 4, 0.7) * 0.7, 0.007)


def neige_matiere(nom):
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    photo_ = photo(m, 'Snow003_2K-JPG/Snow003_2K_Color.jpg', 1.4)
    creux = occlusion(m, 0.12).seuil(0.92, 0.45)
    c = m.mel(photo_, (0.84, 0.885, 0.95), 0.55)
    c = m.mel(c, m.fois(c, (0.60, 0.72, 0.88)), creux * 0.8)
    grain = m.bruit(24, 6, 0.75)
    return m.finir(c, m.v(0.72) + m.bruit(80, 3) * 0.15, 0, m.bruit(6, 5, 0.6) * 1.6 + grain * 0.7 + m.bruit(130, 3, 0.7) * 0.25, 0.018)


def glace_matiere(nom):
    m = Matiere(nom)
    c = m.mel((0.46, 0.66, 0.78), (0.80, 0.90, 0.96), m.bruit(9, 4, 0.6).seuil(0.35, 0.7))
    return m.finir(c, 0.10, 0, m.bruit(30, 4), 0.003)


def fer_matiere(nom):
    m = Matiere(nom)
    nx, ny, nz = composantes(m, geometrie(m, 'Normal'))
    rouille = m.bruit(7, 7, 0.75).seuil(0.48, 0.68)
    c = m.mel((0.070, 0.074, 0.084), (0.20, 0.072, 0.028), rouille * 0.8)
    c = m.nuance(c, m.bruit(20, 4) * 0.6 + 0.7)
    blanc = (nz * 0.6 + m.bruit(8, 6, 0.75) * 0.7).seuil(0.80, 1.05)
    c = m.mel(c, (0.74, 0.80, 0.90), blanc * 0.8)
    return m.finir(c, m.v(0.48) + rouille * 0.3 + blanc * 0.2, (1 - rouille * 0.8) * (1 - blanc), m.bruit(45, 5, 0.7) + rouille * 0.4, 0.0016)


def socle_duo():
    alea = np.random.default_rng(3)
    tablier, haut, treteaux, lampe = tablier_duo(True), passerelle_duo(True), treteaux_duo(True), lampadaire(True)
    dit('bois', [[len(o.data.polygons) for o in l] for l in (tablier, haut, treteaux, lampe)])
    pied = pied_duo(True)
    simples = [tablier_duo(False), passerelle_duo(False), treteaux_duo(False), lampadaire(False), pied_duo(False)]
    legers = [alleger(o, t, n) for o, t, n in zip(simples, (5400, 2300, 2400, 480, 520), ('tablier-l', 'passerelle-l', 'treteaux-l', 'lampe-l', 'pied-l'))]
    for o in simples:
        bpy.data.objects.remove(o)
    dit('allégé', [len(o.data.polygons) for o in legers])
    neige_, fer = neige_matiere('neige'), fer_matiere('fer')
    for o, mat in zip(tablier, (bois('b-planches', 'y', 1.0, 0.24), bois('b-poutres', 'x', 0.95), bois('b-montants', 'z', 0.62), bois('b-biais', 'x', 1.0), fer, neige_)):
        habiller(o, mat)
    for o, mat in zip(haut, (bois('b-planches2', 'y', 1.05, 0.21), bois('b-poutres2', 'x', 1.0), bois('b-montants2', 'z', 0.85), fer, neige_)):
        habiller(o, mat)
    habiller(treteaux[0], bois('b-treteaux', 'z', 0.62, 0, 0.45, (-4.6, -7.6)))
    habiller(treteaux[1], neige_)
    for o, mat in zip(lampe, (bois('b-poteau', 'z', 0.9), fer, neige_)):
        habiller(o, mat)
    habiller(pied, bois('b-pied', 'z', 0.85))
    glace = stalactites(alea, [(-8.4, 8.4, -1.49, -1.195, 78, 0.05, 0.62), (-8.4, 8.4, -1.545, -0.085, 48, 0.03, 0.17), (-8.4, 8.4, -1.47, -0.355, 27, 0.04, 0.22)])
    glace2 = stalactites(alea, [(-2.0, 2.0, -0.86, -0.22, 26, 0.04, 0.34), (-2.0, 2.0, -0.90, -0.065, 12, 0.02, 0.09)])
    paires = []
    for o in (glace, glace2):
        l = copie(o, o.name + '-l')
        habiller(o, glace_matiere('glace'))
        paires.append(l)
    pieces = [Piece('tablier', tablier, legers[0], None, lambda p: np.where(p[:, 1] > 1.9, 0.55, np.where(p[:, 1] < -1.2, 1.15, 0.85)), saillie=0.07),
              Piece('passerelle', haut, legers[1], None, lambda p: np.where(p[:, 2] < -0.35, 0.6, 1.2), saillie=0.05),
              Piece('treteaux', treteaux, legers[2], None, lambda p: np.where(p[:, 2] < -4.2, 0.26, 0.42), saillie=0.12), Piece('lampe', lampe, legers[3], None, 0.9, saillie=0.035),
              Piece('pied', pied, legers[4], None, 0.7, saillie=0.035),
              Piece('glace', glace, paires[0], None, 0.45, saillie=0.004), Piece('glace2', glace2, paires[1], None, 0.45, saillie=0.004)]
    ponts = [(x, 0, 2.4) for x in BASSES] + [(x, 0, 4.7) for x in PONTS_HAUTS]
    places = {'tablier': TRAVEES_SOL, 'glace': TRAVEES_SOL, 'treteaux': [(-8.28, 0, 0), (8.28, 0, 0)], 'passerelle': ponts, 'glace2': ponts,
              'pied': [(x, 0, 0) for x in PONTS_HAUTS], 'lampe': [(x, y, 0) for x, y, _ in LAMPES_DUO]}
    vitres = boite((0, 0, 2.44), (0.228, 0.228, 0.27), None)
    activer(vitres)
    bpy.ops.object.transform_apply(location=True, scale=True)
    return pieces, places, [(vitres, places['lampe'])]


LAMPES_DUO = tuple((x, 1.72, 2.44) for x in (-16.4, -8.5, 8.5, 16.4))
PONTS_HAUTS = (-8.5, 8.5)


SOCLES = {'trois': socle_trois, 'plate': socle_plate, 'duo': socle_duo}
UNIQUES = ('ile', 'estrade', 'tablier', 'glace', 'treteaux')  # pièces posées deux fois, chacune avec sa propre lumière
TEINTES = {'trois': (0.25, 0.85, 1.0), 'plate': (1.0, 0.36, 0.09), 'duo': (1.0, 0.55, 0.18)}  # couleur de ce qui brille, pour la lumière précalculée
SOLEILS = {'trois': (direction(-62, 28), 4.0, (1.0, 0.72, 0.45)), 'plate': (direction(40, 52), 1.6, (0.62, 0.70, 1.0)), 'duo': (direction(48, 32), 4.2, (1.0, 0.80, 0.58))}  # aperçu seulement


def point_lumineux(place, force, couleur, rayon=0.12):
    d = bpy.data.lights.new('feu', 'POINT')
    d.energy, d.color, d.shadow_soft_size = force, couleur, rayon
    o = bpy.data.objects.new('feu', d)
    o.location = place
    bpy.context.scene.collection.objects.link(o)
    return o


def lumiere_socle():
    """Même ciel que le fond, sans l'astre principal : le jeu l'ajoute avec ses ombres."""
    if QUI == 'trois':
        ciel(BIBLI + 'hdris/' + HDR + '.hdr', tourne_ciel, 0.9)
    if QUI == 'duo':
        ciel(BIBLI + 'hdris/' + HDR + '.hdr', tourne_ciel, 1.0)
        for f in LAMPES_DUO:
            point_lumineux(f, 90, (1.0, 0.58, 0.22), 0.1)
    if QUI == 'plate':
        monde_image(voute_nuit, 1024, 1.7)
        for f in FEUX_PLATE:
            point_lumineux(np.array(f) + [0, 0, 0.25], 260, (1.0, 0.42, 0.13))
        # Lanternes du public, hors champ, côté caméra.
        for x in (-19, -11.5, -4, 4, 11.5, 19):
            point_lumineux((x, -13, 3.2), 420, (1.0, 0.50, 0.22), 1.2)


# ---------------------------------------------------------------- plans intermédiaires
def vers_place(azimut, distance):
    """Point du sol vu dans une direction donnée depuis la place de la caméra."""
    a = math.radians(azimut)
    return OEIL[0] + math.sin(a) * distance, OEIL[1] + math.cos(a) * distance


def colonne(v, x, y, z, haut, r=0.62, cassee=0.0, graine=0, socle=True):
    """Colonne cannelée en tambours ; `cassee` : hauteur perdue, tranche irrégulière."""
    fut = haut - (0.55 if not cassee else 0) - (0.45 if socle else 0)
    z0 = z + (0.45 if socle else 0)
    alea = np.random.default_rng(graine)
    pente = alea.uniform(-0.45, 0.45, 2)
    def f(p):
        dx, dy = p[:, 0] - x, p[:, 1] - y
        rho = np.hypot(dx, dy)
        t = np.clip((p[:, 2] - z0) / max(fut, 0.1), 0, 1)
        rayon = r * (1 - 0.14 * t) - 0.045 * np.abs(np.sin(np.arctan2(dy, dx) * 10)) ** 0.6
        joint = 0.03 * np.exp(-((((p[:, 2] - z0) + 0.8) % 1.6 - 0.8) / 0.035) ** 2)
        haut_ = z0 + fut
        if cassee:
            haut_ = haut_ + pente[0] * dx + pente[1] * dy + fbm3(p, 1.4, 3, graine=graine + 3) * 0.7
        return np.maximum(rho - rayon + joint, np.maximum(z0 - p[:, 2], p[:, 2] - haut_))
    v.poser(f, (x - r - 0.2, y - r - 0.2, z0 - 0.1), (x + r + 0.2, y + r + 0.2, z0 + fut + 1.2))
    if socle:
        v.poser(*bloc((x, y, z + 0.13), (r * 1.45, r * 1.45, 0.14), 0.03))
        v.poser(lambda p: np.maximum(np.hypot(p[:, 0] - x, p[:, 1] - y) - r * 1.22 + np.abs(p[:, 2] - z - 0.36) * 0.35, np.abs(p[:, 2] - z - 0.36) - 0.11), (x - r * 1.5, y - r * 1.5, z + 0.1), (x + r * 1.5, y + r * 1.5, z + 0.6))
    if not cassee:
        h = z0 + fut
        v.poser(lambda p: np.maximum(np.hypot(p[:, 0] - x, p[:, 1] - y) - r * (0.86 + 0.55 * np.clip((p[:, 2] - h) / 0.32, 0, 1) ** 1.6), np.maximum(h - p[:, 2], p[:, 2] - h - 0.32)), (x - r * 1.6, y - r * 1.6, h - 0.1), (x + r * 1.6, y + r * 1.6, h + 0.45))
        v.poser(*bloc((x, y, h + 0.43), (r * 1.5, r * 1.5, 0.12), 0.025))


def piton(nom, x, y, haut, rayon, prof, graine, pas):
    """Éperon rocheux qui sort des nuages, au sommet aplani."""
    v = Volume((x - rayon * 2.1, y - rayon * 2.1, haut - prof), (x + rayon * 2.1, y + rayon * 2.1, haut + 1.2), pas, 40)
    def masse(p):
        t = np.clip((haut - p[:, 2]) / prof, 0, 1)
        r = rayon * (0.92 + 0.85 * t ** 0.8)
        return np.maximum(np.hypot(p[:, 0] - x, (p[:, 1] - y) * 1.15) - r, p[:, 2] - haut)
    v.poser(masse, v.mini, v.mini + v.n * v.pas)
    def h(p):
        # Relief lu sur la paroi, pas dans l'air autour : sinon la roche se troue comme une dentelle.
        t = np.clip((haut - p[:, 2]) / prof, 0, 1)
        dx, dy = p[:, 0] - x, (p[:, 1] - y) * 1.15
        f = np.minimum(rayon * (0.92 + 0.85 * t ** 0.8) / np.maximum(np.hypot(dx, dy), 0.01), 3)
        p = np.stack([x + dx * f, y + dy * f, p[:, 2]], 1)
        q = p + 1.1 * np.stack([fbm3(p, 0.22, 2, graine=graine + k) for k in (1, 2, 3)], 1)
        haut_ = marche(haut - 0.4, haut - 2.2, p[:, 2])
        colonnes = fbm3(np.stack([q[:, 0], q[:, 1], q[:, 2] * 0.18], 1), 0.42, 4, 0.55, graine=graine, crete=True)
        strates = np.abs(((q[:, 2] * 0.42 + fbm3(p, 0.15, 2, graine=graine + 9) * 1.6) % 1) - 0.5) * 2
        return -(colonnes - 0.1) * 1.9 * (0.25 + 0.75 * haut_) + strates * 0.45 * haut_ + fbm3(p, 1.5, 4, graine=graine + 5) * 0.22
    v.rider(h, 2.6)
    return sans_miettes(v.maille(nom))


def arc(v, x, y, z, rayon, e, p_, debut, fin, graine):
    """Voûte de claveaux en plein cintre, entre deux angles (0 à droite, 180 à gauche)."""
    n = 15
    def f(p):
        dx, dz = p[:, 0] - x, p[:, 2] - z
        rho, th = np.hypot(dx, dz), np.degrees(np.arctan2(dz, dx))
        joint = 0.05 * np.exp(-(((th / 180 * n + 0.5) % 1 - 0.5) / 0.05) ** 2)
        bruit_ = fbm3(p, 0.8, 3, graine=graine) * 9
        return np.maximum(np.maximum(np.abs(rho - rayon) - e, np.abs(p[:, 1] - y) - p_) + joint, np.maximum(debut + bruit_ - th, th - fin - bruit_) * rayon * math.pi / 180)
    v.poser(f, (x - rayon - e - 0.4, y - p_ - 0.2, z - 0.3), (x + rayon + e + 0.4, y + p_ + 0.2, z + rayon + e + 0.4))


def loin_trois(l, h, ech):
    """À gauche une arche brisée, à droite une colonnade, chacune sur son piton."""
    ciel(BIBLI + 'hdris/' + HDR + '.hdr', tourne_ciel, 0.7)
    soleil(direction(-58, 14), 6.5, (1.0, 0.60, 0.32), 1.0)
    pas = 0.11 if APERCU else 0.06
    gres, roc = pierre_trois('gres', 0.9), rocher('roc', 6.0, 0.9, 1.7)
    morceaux = []
    # Arche.
    x, y = vers_place(-24.5, 52)
    haut = -4.2
    morceaux.append((piton('pitonG', x, y, haut, 6.4, 34, 100, 0.3 if APERCU else 0.17), roc))
    v = Volume((x - 6.6, y - 3.2, haut - 0.9), (x + 6.6, y + 3.2, haut + 13.6), pas)
    v.poser(*bloc((x, y, haut - 0.1), (5.6, 2.5, 0.42), 0.06))
    v.poser(*bloc((x + 0.2, y, haut + 0.36), (4.9, 2.0, 0.17), 0.05))
    for k, sens in enumerate((-1, 1)):
        colonne(v, x + sens * 3.3, y, haut + 0.5, 6.6, 0.78, graine=k)
    arc(v, x, y, haut + 7.1, 3.3, 0.62, 0.95, 38, 180, 5)
    v.poser(*bloc((x - 3.3, y, haut + 7.4), (1.1, 1.15, 0.33), 0.05))
    for cx, cy, r in ((2.4, -1.1, 0.55), (0.9, -1.5, 0.42), (4.3, -0.9, 0.38)):  # claveaux tombés
        v.poser(*bloc((x + cx, y + cy, haut + 0.5 + r * 0.6), (r * 1.2, r * 0.8, r * 0.7), 0.05, np.random.default_rng(int(cx * 10)).uniform(-0.5, 0.5, 3)))
    v.rider(lambda p: usure(2.2, 40)(p) + np.clip(fbm3(p, 0.9, 3, graine=77) - 0.28, 0, 1) * 0.35, 0.3)
    morceaux.append((sans_miettes(v.maille('arche'), 0.002), gres))
    # Colonnade.
    x, y = vers_place(24.5, 60)
    haut = -3.4
    morceaux.append((piton('pitonD', x, y, haut, 8.2, 38, 300, 0.32 if APERCU else 0.18), roc))
    v = Volume((x - 8.6, y - 3.4, haut - 0.9), (x + 8.6, y + 3.4, haut + 11.2), pas)
    v.poser(*bloc((x, y, haut - 0.1), (7.6, 2.7, 0.42), 0.06))
    v.poser(*bloc((x, y, haut + 0.36), (6.9, 2.2, 0.17), 0.05))
    for k, (cx, hc, cassee) in enumerate(((-5.4, 8.2, 0), (-1.9, 8.2, 0), (1.7, 5.4, 1), (5.2, 2.6, 1))):
        colonne(v, x + cx, y, haut + 0.5, hc, 0.74, cassee, graine=20 + k)
    # Entablement brisé posé sur les deux premières colonnes.
    v.poser(lambda p: np.maximum(np.maximum(np.abs(p[:, 0] - (x - 3.0)) - 3.9 + fbm3(p, 0.7, 3, graine=9) * 0.9, np.abs(p[:, 1] - y) - 0.92), np.abs(p[:, 2] - haut - 9.25) - 0.52), (x - 7.8, y - 1.2, haut + 8.5), (x + 1.8, y + 1.2, haut + 10))
    v.poser(*bloc((x - 3.4, y, haut + 9.92), (3.6, 1.12, 0.14), 0.04))
    v.poser(lambda p: colonne_couchee(p, x + 3.4, y - 1.3, haut + 1.05), (x + 1.2, y - 2.3, haut + 0.2), (x + 6.0, y - 0.3, haut + 2))
    v.rider(lambda p: usure(2.2, 60)(p) + np.clip(fbm3(p, 0.9, 3, graine=97) - 0.28, 0, 1) * 0.35, 0.3)
    morceaux.append((sans_miettes(v.maille('colonnade'), 0.002), gres))
    # Éclats qui flottent, comme les dalles du terrain.
    alea = np.random.default_rng(8)
    for k, (az, d, z, r) in enumerate(((-15.5, 74, -7.5, 1.7), (-33, 60, 5.5, 1.5), (34, 66, 6.5, 1.9), (14.5, 88, -9, 2.1), (-19, 58, 9.2, 0.8), (29.5, 58, 10.2, 0.7))):
        x, y = vers_place(az, d)
        v = Volume((x - r * 1.7, y - r * 1.7, z - r * 2.4), (x + r * 1.7, y + r * 1.7, z + r * 0.9), r / (16 if APERCU else 34), 40)
        v.poser(lambda p: np.maximum(np.hypot(p[:, 0] - x, p[:, 1] - y) - r * np.clip(1 - (z - p[:, 2]) / (2.2 * r), 0.02, 1) ** 0.7, p[:, 2] - z), v.mini, v.mini + v.n * v.pas)
        def relief(p):
            f = np.minimum(r * np.clip(1 - (z - p[:, 2]) / (2.2 * r), 0.02, 1) ** 0.7 / np.maximum(np.hypot(p[:, 0] - x, p[:, 1] - y), 0.01), 3)
            p = np.stack([x + (p[:, 0] - x) * f, y + (p[:, 1] - y) * f, p[:, 2]], 1)
            return -(fbm3(p, 1.1 / r, 4, graine=200 + k, crete=True) - 0.1) * 0.42 * r + fbm3(p, 4 / r, 3, graine=k) * 0.08 * r
        v.rider(relief, r * 0.7)
        morceaux.append((sans_miettes(v.maille(f'eclat{k}')), roc))
    for o, m in morceaux:
        habiller(o, m)
    dit('ruines', sum(len(o.data.polygons) for o, _ in morceaux))
    panorama()
    img = rendre_lineaire('loin-trois', l, h, ech, True)
    pos, al = positions('loin-trois-pos', l, h)
    rgb = img[..., :3] / np.maximum(img[..., 3:], 1e-4)
    # Air du lointain, puis le pied des pitons se perd dans les nuages.
    ray = rayons(l, h)
    vers = np.clip(ray @ direction(AZ, 3), 0, 1)[..., None]
    brume = np.array([0.62, 0.53, 0.60]) + np.array([1.0, 0.50, 0.22]) * vers ** 10 * 0.7
    bas = marche(-9, -27, pos[..., 2] + fbm3(pos.reshape(-1, 3), 0.11, 4, graine=3).reshape(h, l) * 14)
    rgb = rgb + (brume - rgb) * np.clip(0.13 + bas * 0.75, 0, 1)[..., None]
    return rgb, img[..., 3] * (1 - marche(0.45, 1.0, bas))


def colonne_couchee(p, x, y, z, r=0.66, demi=1.9):
    """Tambours tombés au sol."""
    q = p - np.array([x, y, z])
    q = np.stack([q[:, 0] * 0.96 + q[:, 1] * 0.28, -q[:, 0] * 0.28 + q[:, 1] * 0.96, q[:, 2]], 1)
    rho = np.hypot(q[:, 1], q[:, 2])
    joint = 0.10 * np.exp(-((((q[:, 0] + demi) % 1.27) - 0.02) / 0.06) ** 2)
    return np.maximum(rho - r + 0.045 * np.abs(np.sin(np.arctan2(q[:, 2], q[:, 1]) * 10)) ** 0.6 + joint, np.abs(q[:, 0]) - demi)


LOINS = {'trois': loin_trois}


def etendre(rgb, a, tours=24):
    """Prolonge les couleurs hors du contour : pas de liseré quand l'image est réduite."""
    c, p = rgb * (a > 0.5)[..., None], (a > 0.5).astype(np.float64)
    plein, poids = c.copy(), p.copy()
    for r in (2, 6, 18):
        cc = flouter(np.concatenate([c, p[..., None]], -1), r)
        vide = (poids < 0.5) & (cc[..., 3] > 1e-3)
        plein[vide] = cc[..., :3][vide] / cc[..., 3:][vide]
        poids[vide] = 1
    return plein


def simple(nom, couleur, rugueux=0.9):
    m = matiere(nom)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*couleur, 1)
    b.inputs['Roughness'].default_value = rugueux
    return m


def boite(centre, taille, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    o = bpy.context.object
    o.scale = taille
    if m:
        habiller(o, m)
    return o


def ambiance_duo():
    """Ciel d'hiver, eau sombre, tablier enneigé qui renvoie la lumière par en dessous."""
    ciel(BIBLI + 'hdris/' + HDR + '.hdr', tourne_ciel, 1.0)
    soleil(direction(48, 32), 4.2, (1.0, 0.80, 0.58), 1.0)
    boite((0, 0, -9), (900, 900, 1), simple('lac', (0.020, 0.060, 0.070), 0.1))
    boite((0, 0.25, -0.6), (4 * D, 3.6, 1.2), simple('neige', (0.52, 0.52, 0.55), 0.8))
    for x in BASSES:
        boite((x, 0, 2.29), (4.2, 1.8, 0.22), simple('bois', (0.16, 0.11, 0.075), 0.8))


def ambiance_plate():
    """Nuit violette, lac sombre, et la chaleur des lanternes du côté de la caméra."""
    monde_image(voute_nuit, 1024, 2.0)
    boite((0, 0, -9), (900, 900, 1), simple('lac', (0.012, 0.016, 0.030), 0.1))
    boite((0, 0.25, -0.6), (4 * D, 3.6, 1.2), simple('basalte', (0.055, 0.055, 0.070), 0.35))
    papier = lueur_papier('papier', 8, -1e3, 1e3)
    for x in (-13, -7.5, 7.5, 13):
        boite((x, -11, 4.2 + 0.15 * abs(x)), (1.5, 0.3, 2.3), papier)
    for x, y, z in FEUX_PLATE:
        boite((x, y, z + 0.3), (0.45, 0.45, 0.9), lueur_papier('flamme', 14, -1e3, 1e3))
    point_lumineux((0, -9, 4), 900, (1.0, 0.55, 0.28), 1.5)


def ambiance_trois():
    """Ce que reflètent les personnages : le ciel, la mer de nuages et la pierre éclairée sous leurs pieds."""
    lumiere_socle()
    soleil(direction(-60, 38), 4.6, (1.0, 0.68, 0.42), 1.0)
    pierre = simple('pierre', (0.42, 0.33, 0.26))
    boite((0, 0.25, -0.6), (4 * D, 3.6, 1.2), pierre)
    for x, z, l in [(x, 2.2, 3.4) for x in BASSES] + [(x, 4.2, 3) for x in HAUTES]:
        boite((x, 0, z - 0.11), (l, 1.8, 0.22), pierre)
    boite((0, 0, -40), (900, 900, 1), simple('nuages', (0.85, 0.80, 0.84)))


AMBIANCES = {'trois': ambiance_trois, 'plate': ambiance_plate, 'duo': ambiance_duo}


def placer(o, d):
    o.location = d
    bpy.context.view_layer.update()


if QUOI == 'fond':
    vider()
    l, h = (1000, 580) if APERCU else (3072, 1782)
    a = FONDS[QUI](l, h, 24 if APERCU else 40)
    np.save(SORTIE + f'fond-{QUI}{"-apercu" if APERCU else ""}.npy', a.astype(np.float32))
    vue = filmique(a)
    vue.save(SORTIE + f'vue-fond-{QUI}.png')
    px = lambda az, el: (round((az - CHAMP[0]) / (CHAMP[1] - CHAMP[0]) * l), round((CHAMP[3] - el) / (CHAMP[3] - CHAMP[2]) * h))
    vue.crop((*px(-29.5, 12.8), *px(29.5, -22.5))).resize((1180, 706), Image.LANCZOS).save(SORTIE + f'cadre-fond-{QUI}.png')  # ce que montre l'écran
    if not APERCU:
        compresser(a).save(SORTIE + f'{QUI}-fond.png')
    dit('fini')

if QUOI == 'loin':
    vider()
    l, h = (1300, 754) if APERCU else (3072, 1782)
    rgb, a = LOINS[QUI](l, h, 24 if APERCU else 64)
    if APERCU:
        fond = np.load(SORTIE + f'fond-{QUI}.npy')
        fond = np.stack([np.asarray(Image.fromarray(fond[..., c]).resize((l, h), Image.LANCZOS)) for c in range(3)], -1)
        filmique(rgb * a[..., None] + fond * (1 - a[..., None])).save(SORTIE + f'vue-loin-{QUI}.png')
    else:
        compresser(etendre(rgb, a), a).save(SORTIE + f'{QUI}-loin.png')
    dit('fini')

if QUOI == 'ambiance':
    vider()
    AMBIANCES[QUI]()
    cam = panorama((-180, 180, -90, 90), (0, 0, 1.1))
    cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)  # le centre de l'image regarde vers +X, comme dans le jeu
    a = rendre_lineaire(f'ambiance-{QUI}', 512, 256, 256)
    a = np.minimum(a[..., :3], 12)
    compresser(a).save(SORTIE + f'{QUI}-ambiance.png')
    filmique(a).save(SORTIE + f'vue-ambiance-{QUI}.png')
    dit('fini')

if QUOI == 'socle':
    vider()
    pieces, places, brille = SOCLES[QUI]()
    lumiere_socle()
    lueur = matiere('lueur')
    lueur.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*TEINTES[QUI], 1)
    lueur.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 5
    for o, _ in brille:
        habiller(o, lueur)
    if APERCU:
        for p in pieces:
            p.leger.hide_render = True
        doubles = []
        for p in pieces:
            for k, d in enumerate(places.get(p.nom, [])):
                for o in p.detail:
                    if k:
                        o = o.copy()
                        bpy.context.scene.collection.objects.link(o)
                    o.location = d
        for o, ds in brille:
            for k, d in enumerate(ds):
                q = o if k == 0 else o.copy()
                if k:
                    bpy.context.scene.collection.objects.link(q)
                q.location = d
        soleil(*SOLEILS[QUI], 1.0)
        for nom, pos, cible, foc, l, h in [('large', (0, -37, 5), (0, 0, 0.6), 38, 1600, 760), ('pres', (-1.6, -9.5, 1.9), (-1.2, 0, 0.6), 40, 1300, 800)]:
            camera(pos, cible, foc)
            a = rendre_lineaire('socle-apercu', l, h, 24)
            filmique(a, 1.5).save(SORTIE + f'vue-socle-{QUI}-{nom}.png')
        dit('fini')
        sys.exit()
    deplier_decor(pieces, 0.002)
    dit('déplié')
    ecarter(pieces)
    cuire(pieces, QUI, 2048)
    ecarter(pieces, 0)
    dit('cuit')
    for o, ds in brille:
        placer(o, ds[0])
    cuire_lumiere(pieces, QUI, places, UNIQUES, 1024, 256)
    dit('lumière')
    for p in pieces:
        placer(p.leger, (0, 0, 0))
    for o, _ in brille:
        placer(o, (0, 0, 0))
        o.data.uv_layers.new(name='atlas')
    exporter_decor(SORTIE + f'{QUI}-socle.glb', pieces, places, UNIQUES, [(Piece('lueur%d' % i, o, o, None), ds) for i, (o, ds) in enumerate(brille)])
    dit('fini')
