"""Portraits de studio des combattants, à partir de la pose exportée du jeu (jeu/photographe.cjs).
usage : portraits.py <perso|perso-cible|perso-3 à perso-8> <corps|tete> [apercu]"""
import base64
import json
import sys
from chemins import MODELES
from decor import *
from bpy_extras.object_utils import world_to_camera_view  # n'existe qu'une fois Blender chargé

QUI, CADRE = sys.argv[1], sys.argv[2]
APERCU = 'apercu' in sys.argv
PERSO, _, SUITE = QUI.partition('-')
CIBLE, NUMERO = SUITE == 'cible', SUITE if SUITE.isdigit() else ''
# Couleur des contre-jours : à gauche et à droite de l'image.
TEINTES = {'epeiste': ((0.30, 0.62, 1.0), (1.0, 0.72, 0.36)), 'boxeur': ((0.55, 0.38, 1.0), (1.0, 0.70, 0.25)), 'stickman': ((0.25, 0.95, 1.0), (1.0, 0.55, 0.22)),
           'gigachad': ((0.62, 0.36, 1.0), (1.0, 0.74, 0.36)), 'hawking': ((0.30, 0.72, 1.0), (1.0, 0.62, 0.30)),
           'tesla': ((0.32, 0.66, 1.0), (1.0, 0.66, 0.32)), 'einstein': ((0.46, 0.66, 1.0), (1.0, 0.78, 0.42)),
           'darwin': ((0.66, 0.86, 0.60), (1.0, 0.72, 0.34)), 'newton': ((0.44, 0.58, 1.0), (1.0, 0.56, 0.40))}
DOUBLURES = {'epeiste': (0x8f, 0x1c, 0x2b), 'einstein': (0x2f, 0x23, 0x1b), 'darwin': (0x24, 0x1a, 0x11), 'newton': (0x3a, 0x1f, 0x16)}
BLANCS = {'einstein': 1.6, 'darwin': 1.9}  # cheveux blancs, et de combien ils s'éclairent
# Centre visé (x, hauteur) et hauteur cadrée, en mètres ; taille de l'image.
CADRES = {
    'epeiste': {'corps': (0.08, 1.27, 1.75, 1200, 1200, 0), 'tete': (0.05, 1.63, 0.62, 512, 512, 8), 'zoom': (0.12, 0.75, 0.5, 1400, 1400, 0)},
    'boxeur': {'corps': (0.08, 1.2, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.5, 0.54, 512, 512, 8), 'zoom': (0.1, 0.72, 0.5, 1400, 1400, 0)},
    'stickman': {'corps': (0.08, 1.2, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.54, 0.56, 512, 512, 8), 'zoom': (0.12, 0.72, 0.5, 1400, 1400, 0)},
    'gigachad': {'corps': (0.02, 1.18, 1.75, 1200, 1200, 0), 'tete': (0.03, 1.64, 0.56, 512, 512, 8), 'zoom': (0.03, 1.45, 0.8, 1400, 1400, 0)},
    'hawking': {'corps': (0.03, 1.15, 1.85, 1200, 1200, 0), 'tete': (-0.045, 1.25, 0.51, 512, 512, 8), 'zoom': (0.0, 1.1, 0.8, 1400, 1400, 0), 'tout': (0, 1.1, 2.6, 1400, 1400, 0)},
    'einstein': {'corps': (0.10, 1.13, 1.75, 1200, 1200, 0), 'tete': (0.02, 1.56, 0.62, 512, 512, 8), 'zoom': (0.05, 1.40, 0.8, 1400, 1400, 0)},
    'tesla': {'corps': (0.12, 1.24, 1.75, 1200, 1200, 0), 'tete': (0.03, 1.68, 0.60, 512, 512, 8), 'zoom': (0.05, 1.45, 0.8, 1400, 1400, 0)},
    'newton': {'corps': (0.10, 1.20, 1.75, 1200, 1200, 0), 'tete': (0.04, 1.63, 0.66, 512, 512, 8), 'zoom': (0.10, 1.30, 0.8, 1400, 1400, 0)},
    'darwin': {'corps': (0.10, 1.20, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.60, 0.66, 512, 512, 8), 'zoom': (0.10, 1.30, 0.8, 1400, 1400, 0)},
}[PERSO]


def lineaire(c):
    c = np.asarray(c, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


octets = lambda c: (c >> 16, c >> 8 & 255, c & 255)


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


def matiere_corps(nom=PERSO, objet=False):
    """`objet` : ce qu'il tient en main, qui n'a ni teinte ni seconde tenue."""
    m, nt, bsdf = neuve(nom)
    lieu = MODELES.replace('modeles', 'objets') if objet else MODELES
    c = image(m, SORTIE + f'teinte-{nom}-{NUMERO}.png' if NUMERO and not objet else lieu + f"{nom}-{'cible' if CIBLE and not objet else 'couleur'}.webp")
    orm = image(m, lieu + nom + '-orm.webp', False)
    nrm = image(m, lieu + nom + '-normale.webp', False)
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
    f.inputs[1].default_value = 0.1 if PERSO in ('darwin', 'newton') else 0.35  # ses poignets, ouverts dans des manchettes larges, rougiraient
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
    teinte = nt.nodes.new('ShaderNodeHueSaturation')
    teinte.inputs['Value'].default_value = BLANCS.get(PERSO, 1)
    nt.links.new(c.outputs[0], teinte.inputs['Color'])
    nt.links.new(teinte.outputs[0], bsdf.inputs['Base Color'])
    seuil = nt.nodes.new('ShaderNodeMapRange')
    seuil.inputs['From Min'].default_value, seuil.inputs['From Max'].default_value = 0.22, 0.62
    nt.links.new(c.outputs[1], seuil.inputs['Value'])
    nt.links.new(seuil.outputs[0], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.46
    if PERSO in BLANCS:  # la lumière traverse des mèches blanches, au lieu de noircir celles de dessous
        clair, melange, trou, coupe = (nt.nodes.new(f'ShaderNode{n}') for n in ('BsdfTranslucent', 'MixShader', 'BsdfTransparent', 'MixShader'))
        nt.links.new(teinte.outputs[0], clair.inputs[0])
        nt.links.new(seuil.outputs[0], coupe.inputs[0])
        nt.links.new(trou.outputs[0], coupe.inputs[1])
        nt.links.new(clair.outputs[0], coupe.inputs[2])
        melange.inputs[0].default_value = 0.5
        nt.links.new(bsdf.outputs[0], melange.inputs[1])
        nt.links.new(coupe.outputs[0], melange.inputs[2])
        nt.links.new(melange.outputs[0], nt.nodes['Material Output'].inputs[0])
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
        k.inputs[7].default_value = (*lineaire(octets(teinte['doublure']) if teinte else DOUBLURES[PERSO]), 1)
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
    if teinte:  # les couleurs de ses éclats et de son fond, sans pousser trop loin
        gauche, droite = (0.25 + 0.75 * lineaire(octets(teinte[k])) for k in ('eclat', 'fond'))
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


def alea3(p):
    p = np.modf(p * 0.1031)[0]
    p = p - np.floor(p)
    p = p + (p * (p[..., ::-1] + 31.32)).sum(-1, keepdims=True)
    q = (p[..., 0] + p[..., 1]) * p[..., 2]
    return q - np.floor(q)


def filaments(p):
    """Les fines lignes d'une boule de plasma, comme dans le jeu (src/render/plasma.js)."""
    def bruit(p):
        i = np.floor(p)
        f = p - i
        f = f * f * (3 - 2 * f)
        somme = 0
        for coin in np.ndindex(2, 2, 2):
            c = np.array(coin, float)
            somme = somme + alea3(i + c) * np.prod(np.where(c > 0, f, 1 - f), -1)
        return somme
    n = bruit(p) * 0.66 + bruit(p * 2.3 + 11.0) * 0.34
    return (1 - np.minimum(1, np.abs(n - 0.5) * 2.4)) ** 10


def flouter(a, rayon):
    """Flou doux : trois moyennes glissantes de suite."""
    for _ in range(3):
        for axe in (0, 1):
            b = np.pad(a, [(rayon + 1, rayon) if k == axe else (0, 0) for k in range(3)], 'constant').cumsum(axe)
            a = (np.take(b, range(2 * rayon + 1, b.shape[axe]), axe) - np.take(b, range(0, b.shape[axe] - 2 * rayon - 1), axe)) / (2 * rayon + 1)
    return a


def poser_foudre(a, d, cam):
    """Ajoute à l'image `a` les éclairs et les boules de plasma que le jeu montrait, sauf ce que le corps cache."""
    h, l = a.shape[:2]
    scene, graphe = bpy.context.scene, bpy.context.evaluated_depsgraph_get()
    oeil = cam.matrix_world.translation
    lieu = lambda p: Vector((p[0], -p[2], p[1]))
    couleur = np.asarray(d['couleur'], float)

    def projeter(p):
        u, v, loin = world_to_camera_view(scene, cam, p)
        return u * l, (1 - v) * h, cam.data.lens / cam.data.sensor_height * h / loin  # et pixels par mètre

    def visible(p, marge):
        vers = p - oeil
        return not scene.ray_cast(graphe, oeil, vers.normalized(), distance=max(vers.length - marge, 0.01))[0]

    def fenetre(x, y, rx, ry):
        ax, ay, bx, by = max(int(x - rx), 0), max(int(y - ry), 0), min(int(x + rx) + 2, l), min(int(y + ry) + 2, h)
        return None if bx <= ax or by <= ay else (slice(ay, by), slice(ax, bx), *np.mgrid[ay:by, ax:bx][::-1])
    lignes, boules = np.zeros((h, l, 4)), np.zeros((h, l, 4))
    for ligne in d['lignes']:
        points = [(lieu(p), p[3], p[4]) for p in ligne]
        for (p, e, f), (q, e2, f2) in zip(points, points[1:]):
            if not visible((p + q) / 2, 0.06):
                continue
            (x, y, k), (x2, y2, _) = projeter(p), projeter(q)
            demi, force = max((e + e2) / 4 * k, h / 1100), (f + f2) / 2
            zone = fenetre((x + x2) / 2, (y + y2) / 2, abs(x2 - x) / 2 + demi * 7, abs(y2 - y) / 2 + demi * 7)
            if not zone:
                continue
            gx, gy = zone[2] - x, zone[3] - y
            t = np.clip((gx * (x2 - x) + gy * (y2 - y)) / max((x2 - x) ** 2 + (y2 - y) ** 2, 1e-6), 0, 1)
            u = np.hypot(gx - t * (x2 - x), gy - t * (y2 - y)) / demi
            coeur, halo = 1 - marche(0.55, 1.5, u), np.exp(-u * 1.1) * (1 - marche(4.5, 7, u))
            vu = np.concatenate([((couleur * 0.3 + 0.7) * coeur[..., None] * 3.4 + couleur * halo[..., None] * 1.3) * force, (np.minimum(1, coeur * 0.85 + halo * 0.35) * min(force, 1))[..., None]], -1)
            lignes[zone[:2]] = np.maximum(lignes[zone[:2]], vu)
    for x, y, z, rayon, force, violence, graine in d['boules']:
        centre = lieu((x, y, z))
        if not visible(centre, rayon + 0.06):
            continue
        px, py, k = projeter(centre)
        zone = fenetre(px, py, rayon * k * 1.8, rayon * k * 1.8)
        if not zone:
            continue
        gx, gy = (zone[2] - px) / (rayon * k), (py - zone[3]) / (rayon * k)
        r = np.hypot(gx, gy)
        fond = np.sqrt(np.maximum(0, 1 - r * r))
        vif = 0 * r if d.get('calme') else filaments(np.stack([gx, gy, fond], -1) * 1.8 + np.array([graine, 0.7, 0]))
        loin = 0 * r if d.get('calme') else filaments(np.stack([gx, gy, -fond], -1) * 1.8 + np.array([graine + 9.0, 0, 0.4]))
        net, bord = (1 - marche(0.95, 1.0, r)), np.minimum(r, 1) ** 5
        coeur = np.exp(-r * r * (13 - 7.5 * violence))
        halo = marche(0.8, 1.0, r) * np.exp(-np.maximum(r - 0.95, 0) * 5) * (1 - marche(1.3, 1.8, r))
        blanc = couleur * 0.4 + 0.6
        lum = (blanc * (vif * (2.2 + 2.6 * violence) + loin * 0.9)[..., None] + couleur * (0.30 + bord * 1.9)[..., None]) * net[..., None] * 0.62
        lum = lum + (couleur * 0.18 + 0.82) * (coeur * (2.2 + 1.6 * violence))[..., None] + couleur * (halo * (0.9 + 0.7 * violence))[..., None]
        voile = np.maximum(np.clip(0.34 + 0.34 * bord + 0.5 * vif, 0, 0.92) * net, np.maximum(coeur, halo * 0.22))
        boules[zone[:2]] += np.concatenate([lum * force, (voile * min(force, 1))[..., None]], -1)
    vu = lignes + boules
    vu[..., :3] += flouter(np.minimum(vu[..., :3], 4), h // 60) * 0.55 + flouter(np.minimum(vu[..., :3], 4), h // 20) * 0.35
    voile = np.clip(np.maximum(vu[..., 3], vu[..., :3].max(-1)), 0, 1)[..., None]
    a[...] = np.concatenate([vu[..., :3] + a[..., :3] * (1 - np.clip(vu[..., 3:], 0, 1)), voile + a[..., 3:] * (1 - voile)], -1)


vider()
donnees = json.load(open(SORTIE + f'pose-{QUI}.json'))
trou = next((d for d in donnees if d['genre'] == 'trou'), None)
foudre = next((d for d in donnees if d['genre'] == 'foudre'), None)
teinte = next((d for d in donnees if d['genre'] == 'teinte'), None)
donnees = [d for d in donnees if d not in (trou, foudre, teinte)]
corps, poils = matiere_corps(), matiere_poils() if any(d['nom'] == 'poils' for d in donnees) else None
or_ = neuve('or')
or_[2].inputs['Base Color'].default_value = (*lineaire((0xd9, 0xab, 0x4a)), 1)
or_[2].inputs['Metallic'].default_value, or_[2].inputs['Roughness'].default_value = 1, 0.28
for i, d in enumerate(donnees):
    o = maille(d, i)
    if d['genre'] == 'corps':
        autres = {'poils': lambda: poils, 'verres': matiere_verre, 'fauteuil': lambda: matiere_corps('hawking-fauteuil')}
        habiller(o, matiere_corps(d['objet'], True) if d.get('objet') else autres.get(d['nom'], lambda: corps)())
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
if foudre:  # la lumière de la plus grosse boule
    x, y, z, rayon = max(foudre['boules'], key=lambda b: b[3])[:4]
    l = bpy.data.lights.new('foudre', 'POINT')
    l.energy, l.color, l.shadow_soft_size = 9 + 60 * rayon, foudre['couleur'], 0.08
    o = bpy.data.objects.new('foudre', l)
    o.location = (x, -z - 0.05, y)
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
if foudre and not (foudre.get('calme') and CADRE == 'tete'):  # rien de fin devant un visage en petit
    a = np.array(a)
    bpy.context.view_layer.update()
    poser_foudre(a, foudre, o)
al = np.clip(a[..., 3:], 0, 1)
rgb = np.asarray(filmique(a[..., :3] / np.maximum(al, 1e-4), 1.12))
im = Image.fromarray(np.concatenate([rgb, (al * 255).round().astype(np.uint8)], -1), 'RGBA')
im.save(SORTIE + f'portrait-{QUI}-{CADRE}.png')
dit('fini', im.size, im.getbbox())
