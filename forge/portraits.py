"""Portraits de studio des combattants, à partir de la pose exportée du jeu (jeu/poses.cjs).
usage : portraits.py <perso|perso-cible> <corps|tete> [apercu]"""
import base64
import json
import sys
from chemins import MODELES
from decor import *
from bpy_extras.object_utils import world_to_camera_view  # n'existe qu'une fois Blender chargé

QUI, CADRE = sys.argv[1], sys.argv[2]
APERCU = 'apercu' in sys.argv
PERSO, CIBLE = QUI.replace('-cible', ''), QUI.endswith('-cible')
# Couleur des contre-jours : à gauche et à droite de l'image.
TEINTES = {'epeiste': ((0.30, 0.62, 1.0), (1.0, 0.72, 0.36)), 'boxeur': ((0.55, 0.38, 1.0), (1.0, 0.70, 0.25)), 'stickman': ((0.25, 0.95, 1.0), (1.0, 0.55, 0.22)),
           'gigachad': ((0.62, 0.36, 1.0), (1.0, 0.74, 0.36)), 'hawking': ((0.30, 0.72, 1.0), (1.0, 0.62, 0.30))}
DOUBLURES = {'epeiste': (0x8f, 0x1c, 0x2b)}
# Centre visé (x, hauteur) et hauteur cadrée, en mètres ; taille de l'image.
CADRES = {
    'epeiste': {'corps': (0.08, 1.27, 1.75, 1200, 1200, 0), 'tete': (0.05, 1.63, 0.62, 512, 512, 8), 'zoom': (0.12, 0.75, 0.5, 1400, 1400, 0)},
    'boxeur': {'corps': (0.08, 1.2, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.5, 0.54, 512, 512, 8), 'zoom': (0.1, 0.72, 0.5, 1400, 1400, 0)},
    'stickman': {'corps': (0.08, 1.2, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.54, 0.56, 512, 512, 8), 'zoom': (0.12, 0.72, 0.5, 1400, 1400, 0)},
    'gigachad': {'corps': (0.02, 1.18, 1.75, 1200, 1200, 0), 'tete': (0.03, 1.64, 0.56, 512, 512, 8), 'zoom': (0.03, 1.45, 0.8, 1400, 1400, 0)},
    'hawking': {'corps': (0.03, 1.15, 1.85, 1200, 1200, 0), 'tete': (-0.045, 1.25, 0.51, 512, 512, 8), 'zoom': (0.0, 1.1, 0.8, 1400, 1400, 0), 'tout': (0, 1.1, 2.6, 1400, 1400, 0)},
}[PERSO]


def lineaire(c):
    c = np.asarray(c, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def image(m, fichier, couleur=True, uv='uv', taille=None):
    im = bpy.data.images.load(fichier, check_existing=True)
    im.colorspace_settings.name = 'sRGB' if couleur else 'Non-Color'
    n = m.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = im
    u = m.node_tree.nodes.new('ShaderNodeUVMap')
    u.uv_map = uv
    if taille:
        k = m.node_tree.nodes.new('ShaderNodeVectorMath')
        k.operation = 'MULTIPLY'
        k.inputs[1].default_value = (*taille, 1)
        m.node_tree.links.new(u.outputs[0], k.inputs[0])
        m.node_tree.links.new(k.outputs[0], n.inputs[0])
    else:
        m.node_tree.links.new(u.outputs[0], n.inputs[0])
    return n


def neuve(nom):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes['Principled BSDF']


def maille(d, i):
    pos, nor = np.array(d['pos']).reshape(-1, 3), np.array(d['nor']).reshape(-1, 3)
    tri = np.array(d['index']).reshape(-1, 3)
    versB = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    pos, nor = versB(pos), versB(nor)
    me = bpy.data.meshes.new(d['nom'] + str(i))
    me.from_pydata(pos.tolist(), [], tri.tolist())
    # from_pydata garde l'ordre des faces ; `validate` pourrait en retirer.
    coins = np.empty(len(me.loops), int)
    me.loops.foreach_get('vertex_index', coins)
    uv = np.array(d['uv']).reshape(-1, 2).copy()
    if d['genre'] == 'corps':
        uv[:, 1] = 1 - uv[:, 1]
    couche = me.uv_layers.new(name='uv')
    couche.data.foreach_set('uv', uv[coins].astype(np.float32).ravel())
    a = me.attributes.new('peau', 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.array(d['peau'], np.float32))
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if d['genre'] == 'corps':
        me.normals_split_custom_set_from_vertices(nor.tolist())
    o = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def matiere_corps(nom=PERSO):
    m, nt, bsdf = neuve(nom)
    c = image(m, MODELES + f"{nom}-{'cible' if CIBLE else 'couleur'}.webp")
    orm = image(m, MODELES + nom + '-orm.webp', False)
    nrm = image(m, MODELES + nom + '-normale.webp', False)
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(orm.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[1], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs[2], bsdf.inputs['Metallic'])
    nt.links.new(c.outputs[0], bsdf.inputs['Base Color'])
    n = nt.nodes.new('ShaderNodeNormalMap')
    n.uv_map = 'uv'
    nt.links.new(nrm.outputs[0], n.inputs[1])
    nt.links.new(n.outputs[0], bsdf.inputs['Normal'])
    a = nt.nodes.new('ShaderNodeAttribute')
    a.attribute_name = 'peau'
    def borne(de, vers, ecart=0.0):
        k = nt.nodes.new('ShaderNodeMapRange')
        k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = de, vers
        nt.links.new(a.outputs['Fac'], k.inputs['Value'])
        return k.outputs[0]
    peau = borne(0.2, 1.0)
    f = nt.nodes.new('ShaderNodeMath')
    f.operation = 'MULTIPLY'
    f.inputs[1].default_value = 0.35
    nt.links.new(peau, f.inputs[0])
    nt.links.new(f.outputs[0], bsdf.inputs['Subsurface Weight'])
    bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.32, 0.16)
    bsdf.inputs['Subsurface Scale'].default_value = 0.011
    # Yeux du casque, voyants du fauteuil : ils brillent toujours.
    nt.links.new(c.outputs[0], bsdf.inputs['Emission Color'])
    e = nt.nodes.new('ShaderNodeMath')
    e.operation = 'MULTIPLY'
    e.inputs[1].default_value = 2.2
    nt.links.new(borne(-1.2, -1.9), e.inputs[0])
    nt.links.new(e.outputs[0], bsdf.inputs['Emission Strength'])
    return m


def matiere_verre():
    m, nt, bsdf = neuve('verre')
    bsdf.inputs['Base Color'].default_value = (0.95, 0.97, 1.0, 1)
    bsdf.inputs['Roughness'].default_value, bsdf.inputs['Alpha'].default_value = 0.03, 0.10
    return m


def matiere_poils():
    m, nt, bsdf = neuve('poils')
    c = image(m, MODELES + PERSO + '-poils.webp')
    nt.links.new(c.outputs[0], bsdf.inputs['Base Color'])
    seuil = nt.nodes.new('ShaderNodeMapRange')
    seuil.inputs['From Min'].default_value, seuil.inputs['From Max'].default_value = 0.22, 0.62
    nt.links.new(c.outputs[1], seuil.inputs['Value'])
    nt.links.new(seuil.outputs[0], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.46
    return m


def matiere_etoffe(d, i, nappe):
    m, nt, bsdf = neuve(f'etoffe{i}')
    fichier = SORTIE + f'dessin-{QUI}-{i}.png'
    open(fichier, 'wb').write(base64.b64decode(d['dessin'].split(',')[1]))
    c = image(m, fichier)
    sortie = c.outputs[0]
    if nappe and PERSO in DOUBLURES:
        g = nt.nodes.new('ShaderNodeNewGeometry')
        k = nt.nodes.new('ShaderNodeMix')
        k.data_type = 'RGBA'
        k.inputs[7].default_value = (*lineaire(DOUBLURES[PERSO]), 1)
        nt.links.new(g.outputs['Backfacing'], k.inputs[0])
        nt.links.new(sortie, k.inputs[6])
        sortie = k.outputs[2]
    nt.links.new(sortie, bsdf.inputs['Base Color'])
    tissage = image(m, BIBLI + 'Fabric026_2K-JPG/Fabric026_2K_Normal.jpg', False, taille=(5, 9) if nappe else (14, 2))
    n = nt.nodes.new('ShaderNodeNormalMap')
    n.uv_map = 'uv'
    n.inputs[0].default_value = 0.7
    nt.links.new(tissage.outputs[0], n.inputs[1])
    nt.links.new(n.outputs[0], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.8
    bsdf.inputs['Sheen Weight'].default_value = 0.35
    return m


def studio():
    monde = bpy.data.worlds.new('studio')
    bpy.context.scene.world = monde
    monde.use_nodes = True
    monde.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.50, 0.70, 1)
    monde.node_tree.nodes['Background'].inputs[1].default_value = 0.30
    gauche, droite = TEINTES[PERSO]
    if CIBLE:
        gauche, droite = (1.0, 0.45, 0.42), (0.62, 0.70, 1.0)
    for place, vise, force, couleur, taille in (
            ((-2.4, -3.2, 3.4), (0, 0, 1.3), 290, (1.0, 0.90, 0.79), 1.5),   # principale
            ((3.4, -2.6, 1.5), (0, 0, 1.1), 46, (0.68, 0.80, 1.0), 2.6),     # débouche les ombres
            ((-2.5, 2.2, 2.3), (0, 0, 1.2), 420, gauche, 1.1),               # contre-jours
            ((2.6, 2.0, 2.1), (0, 0, 1.2), 420, droite, 1.1),
            ((0.2, 1.6, 4.4), (0, 0, 1.5), 130, (1, 1, 1), 0.8)):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.color, l.size = force, couleur, taille
        o = bpy.data.objects.new('l', l)
        o.location = place
        o.rotation_euler = (Vector(vise) - Vector(place)).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


def trou_noir(n, couleur, roulis=-0.22):
    """Un trou noir comme dans le jeu (src/render/trous.js) : chaque pixel suit un rayon que la gravité dévie, jusqu'au disque de gaz.
    Image de n × n, lumière prémultipliée ; son demi-côté fait 7,4 fois le rayon de Schwarzschild."""
    demi, dedans, dehors, ombre = 7.4, 2.7, 5.7, 2.598
    y, x = np.mgrid[0:n, 0:n]
    p = np.stack([((x + 0.5) / n * 2 - 1) * demi, (1 - (y + 0.5) / n * 2) * demi, np.full((n, n), 6.0)], -1).reshape(-1, 3)
    b = np.hypot(p[:, 0], p[:, 1])
    v = np.tile([0.0, 0.0, -1.0], (len(p), 1))
    normale = np.array([-0.985 * math.sin(roulis), 0.985 * math.cos(roulis), 0.175])
    normale /= np.linalg.norm(normale)
    e = np.cross(normale, (0, 0, 1.0))
    e /= np.linalg.norm(e)
    e2, couleur = np.cross(normale, e), np.asarray(couleur, float)
    grille = np.random.default_rng(5).random((64, 64))

    def anneau(u, w, tours):
        i, j = np.floor(u).astype(int), np.floor(w).astype(int)
        f, g = u - i, w - j
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
        a, c, j = i % tours, (i + 1) % tours, j % 63
        return (grille[a, j] * (1 - f) + grille[c, j] * f) * (1 - g) + (grille[a, j + 1] * (1 - f) + grille[c, j + 1] * f) * g
    lumiere, opaque, cote = np.zeros((len(p), 3)), np.zeros(len(p)), p @ normale
    lisse = np.clip((b - ombre - 0.02) / 0.40, 0, 1) ** 2 * (3 - 2 * np.clip((b - ombre - 0.02) / 0.40, 0, 1))
    passe, vit = np.zeros(len(p), bool), np.ones(len(p), bool)
    for _ in range(150):
        r = np.linalg.norm(p, axis=1)
        pas = np.clip(r * 0.07, 0.05, 0.4)
        v = v - p * (1.5 * b * b * pas / r ** 5)[:, None]
        q = p + v * pas[:, None]
        c = q @ normale
        k = np.flatnonzero((c * cote < 0) & vit)
        lieu = p[k] + (q[k] - p[k]) * (cote[k] / (cote[k] - c[k]))[:, None]
        rho = np.linalg.norm(lieu, axis=1)
        dans = marche(dedans, dedans + 0.3, rho) * (1 - marche(dehors * 0.58, dehors, rho))
        tour = np.arctan2(lieu @ e2, lieu @ e) / (2 * math.pi) + 0.5
        filets = anneau(tour * 14 + 3.1, rho * 4.2 + 3, 14) * 0.6 + anneau(tour * 37 + 1.7, rho * 11 + 3, 37) * 0.4
        proche, dense = (dedans / rho) ** 1.7, dans * (0.25 + 1.15 * filets)
        sens = np.cross(normale, lieu)
        vers = -(sens * v[k]).sum(1) / np.maximum(np.linalg.norm(sens, axis=1) * np.linalg.norm(v[k], axis=1), 1e-9)
        effet = (1 / (1 - 0.36 * np.sqrt(proche) * vers)) ** 2.6
        t = couleur ** 2 + (couleur - couleur ** 2) * np.clip(proche * 1.2, 0, 1)[:, None]
        t = t + (np.array([1.0, 0.93, 0.82]) - t) * np.clip(proche ** 2 * 0.42 * effet, 0, 0.7)[:, None]
        devant = ~passe[k] & (lieu[:, 2] > 0)
        part = np.where(devant, 1.0, lisse[k]) * (1 - opaque[k])
        lumiere[k] += t * (dense * (0.34 + 1.05 * proche) * effet * part)[:, None]
        opaque[k] += np.clip(dense * 1.1, 0, 0.94) * part
        passe |= q[:, 2] < 0
        vit &= (np.linalg.norm(q, axis=1) > 1.0) & ~(passe & (r > 6.4))
        p, cote = np.where(vit[:, None], q, p), np.where(vit, c, cote)
    net = 2 * demi / n * 1.5
    noir = 1 - marche(ombre - net, ombre + net, b)
    cerne = np.exp(-((b - ombre - 0.07) / max(0.06, net)) ** 2)
    lueur = np.exp(-np.maximum(b - ombre, 0) * 0.85) * (1 - noir)
    lumiere += (1 - opaque)[:, None] * ((couleur * 0.4 + 0.6) * cerne[:, None] * 1.5 + couleur * lueur[:, None] * 0.16)
    opaque += (1 - opaque) * noir
    cadre = 1 - marche(0.80, 0.99, b / demi)
    return np.concatenate([lumiere, opaque[:, None]], 1).reshape(n, n, 4) * cadre.reshape(n, n, 1)


def poser_trou(a, d, cam):
    """Ajoute le trou noir à l'image `a`, à la place et à la taille où l'objectif le verrait."""
    h, l = a.shape[:2]
    lieu = Vector((d['pos'][0], -d['pos'][2], d['pos'][1]))
    u, v, loin = world_to_camera_view(bpy.context.scene, cam, lieu)
    demi = d['rayon'] * 0.62 / 2.598 * 7.4 * cam.data.lens / cam.data.sensor_height * h / loin  # en pixels
    n = 2 * int(demi)
    im = trou_noir(n, d['couleur'])
    x0, y0 = round(u * l - demi), round((1 - v) * h - demi)
    ax, ay = max(x0, 0), max(y0, 0)
    bx, by = min(x0 + n, l), min(y0 + n, h)
    if bx <= ax or by <= ay:  # hors du cadre
        return
    im = im[ay - y0:by - y0, ax - x0:bx - x0]
    fond = a[ay:by, ax:bx]
    # Ce qui n'est que lumière doit aussi se voir sur un fond transparent.
    voile = np.clip(np.maximum(im[..., 3], im[..., :3].max(-1)), 0, 1)[..., None]
    a[ay:by, ax:bx] = np.concatenate([im[..., :3] + fond[..., :3] * (1 - im[..., 3:]), voile + fond[..., 3:] * (1 - voile)], -1)


vider()
donnees = json.load(open(SORTIE + f'pose-{QUI}.json'))
trou = next((d for d in donnees if d['genre'] == 'trou'), None)
donnees = [d for d in donnees if d is not trou]
corps, poils = matiere_corps(), matiere_poils() if any(d['nom'] == 'poils' for d in donnees) else None
or_ = neuve('or')
or_[2].inputs['Base Color'].default_value = (*lineaire((0xd9, 0xab, 0x4a)), 1)
or_[2].inputs['Metallic'].default_value, or_[2].inputs['Roughness'].default_value = 1, 0.28
for i, d in enumerate(donnees):
    o = maille(d, i)
    if d['genre'] == 'corps':
        autres = {'poils': lambda: poils, 'verres': matiere_verre, 'fauteuil': lambda: matiere_corps('hawking-fauteuil')}
        habiller(o, autres.get(d['nom'], lambda: corps)())
    elif d['genre'] == 'metal':
        habiller(o, or_[0])
    else:
        habiller(o, matiere_etoffe(d, i, d['nom'] == 'etoffe'))
        if d['nom'] == 'etoffe':
            s = o.modifiers.new('lisse', 'SUBSURF')
            s.levels = s.render_levels = 1
studio()
if trou:  # la lumière de son disque
    l = bpy.data.lights.new('trou', 'POINT')
    l.energy, l.color, l.shadow_soft_size = 16, trou['couleur'], 0.12
    o = bpy.data.objects.new('trou', l)
    o.location = (trou['pos'][0], -trou['pos'][2] - 0.05, trou['pos'][1])
    bpy.context.scene.collection.objects.link(o)
x, z, haut, l, h, tourne = CADRES[CADRE]
if APERCU:
    l, h = l // 2, h // 2
focale = 85
recul = haut / 24 * focale * (l / h if l < h else 1) * (36 / 24 if l >= h else 1)
cam = bpy.data.cameras.new('c')
cam.sensor_fit, cam.sensor_height, cam.lens = 'VERTICAL', 24, focale
cam.clip_start = 0.05
recul = haut / 24 * focale
o = bpy.data.objects.new('c', cam)
a = math.radians(tourne)
o.location = (x + math.sin(a) * recul, -math.cos(a) * recul, z + 0.06 * recul)
o.rotation_euler = (Vector((x, 0, z)) - o.location).to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.collection.objects.link(o)
bpy.context.scene.camera = o
a = rendre_lineaire(f'portrait-{QUI}-{CADRE}', l, h, 48 if APERCU else 260, True, rebonds=6)
if trou:
    a = np.array(a)
    bpy.context.view_layer.update()
    poser_trou(a, trou, o)
al = np.clip(a[..., 3:], 0, 1)
rgb = np.asarray(filmique(a[..., :3] / np.maximum(al, 1e-4), 1.12))
im = Image.fromarray(np.concatenate([rgb, (al * 255).round().astype(np.uint8)], -1), 'RGBA')
im.save(SORTIE + f'portrait-{QUI}-{CADRE}.png')
dit('fini', im.size, im.getbbox())
