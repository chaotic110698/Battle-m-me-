"""Portraits de studio des combattants, à partir de la pose exportée du jeu (jeu/poses.cjs).
usage : portraits.py <perso|perso-cible> <corps|tete> [apercu]"""
import base64
import json
import sys
from chemins import MODELES
from decor import *

QUI, CADRE = sys.argv[1], sys.argv[2]
APERCU = 'apercu' in sys.argv
PERSO, CIBLE = QUI.replace('-cible', ''), QUI.endswith('-cible')
# Couleur des contre-jours : à gauche et à droite de l'image.
TEINTES = {'epeiste': ((0.30, 0.62, 1.0), (1.0, 0.72, 0.36)), 'boxeur': ((0.55, 0.38, 1.0), (1.0, 0.70, 0.25)), 'stickman': ((0.25, 0.95, 1.0), (1.0, 0.55, 0.22)),
           'gigachad': ((0.62, 0.36, 1.0), (1.0, 0.74, 0.36))}
DOUBLURES = {'epeiste': (0x8f, 0x1c, 0x2b)}
# Centre visé (x, hauteur) et hauteur cadrée, en mètres ; taille de l'image.
CADRES = {
    'epeiste': {'corps': (0.08, 1.27, 1.75, 1200, 1200, 0), 'tete': (0.05, 1.63, 0.62, 512, 512, 8), 'zoom': (0.12, 0.75, 0.5, 1400, 1400, 0)},
    'boxeur': {'corps': (0.08, 1.2, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.5, 0.54, 512, 512, 8), 'zoom': (0.1, 0.72, 0.5, 1400, 1400, 0)},
    'stickman': {'corps': (0.08, 1.2, 1.75, 1200, 1200, 0), 'tete': (0.06, 1.54, 0.56, 512, 512, 8), 'zoom': (0.12, 0.72, 0.5, 1400, 1400, 0)},
    'gigachad': {'corps': (0.02, 1.18, 1.75, 1200, 1200, 0), 'tete': (0.03, 1.64, 0.56, 512, 512, 8), 'zoom': (0.03, 1.45, 0.8, 1400, 1400, 0)},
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


def matiere_corps():
    m, nt, bsdf = neuve('corps')
    c = image(m, MODELES + f"{PERSO}-{'cible' if CIBLE else 'couleur'}.webp")
    orm = image(m, MODELES + PERSO + '-orm.webp', False)
    nrm = image(m, MODELES + PERSO + '-normale.webp', False)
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
    # Yeux du casque : ils brillent toujours.
    nt.links.new(c.outputs[0], bsdf.inputs['Emission Color'])
    e = nt.nodes.new('ShaderNodeMath')
    e.operation = 'MULTIPLY'
    e.inputs[1].default_value = 2.2
    nt.links.new(borne(-1.2, -1.9), e.inputs[0])
    nt.links.new(e.outputs[0], bsdf.inputs['Emission Strength'])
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


vider()
donnees = json.load(open(SORTIE + f'pose-{QUI}.json'))
corps, poils = matiere_corps(), matiere_poils() if any(d['nom'] == 'poils' for d in donnees) else None
or_ = neuve('or')
or_[2].inputs['Base Color'].default_value = (*lineaire((0xd9, 0xab, 0x4a)), 1)
or_[2].inputs['Metallic'].default_value, or_[2].inputs['Roughness'].default_value = 1, 0.28
for i, d in enumerate(donnees):
    o = maille(d, i)
    if d['genre'] == 'corps':
        habiller(o, poils if d['nom'] == 'poils' else corps)
    elif d['genre'] == 'metal':
        habiller(o, or_[0])
    else:
        habiller(o, matiere_etoffe(d, i, d['nom'] == 'etoffe'))
        if d['nom'] == 'etoffe':
            s = o.modifiers.new('lisse', 'SUBSURF')
            s.levels = s.render_levels = 1
studio()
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
al = np.clip(a[..., 3:], 0, 1)
rgb = np.asarray(filmique(a[..., :3] / np.maximum(al, 1e-4), 1.12))
im = Image.fromarray(np.concatenate([rgb, (al * 255).round().astype(np.uint8)], -1), 'RGBA')
im.save(SORTIE + f'portrait-{QUI}-{CADRE}.png')
dit('fini', im.size, im.getbbox())
