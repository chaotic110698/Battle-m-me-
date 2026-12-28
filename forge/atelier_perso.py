"""Étapes répétées pour chaque personnage : corps de base, matières courantes, aperçu, cuisson, expressions, export."""
import sys
import time

from fabrique import *
from mathutils.kdtree import KDTree
from PIL import Image, ImageDraw, ImageFont
import muscles
import poils
import tenues

T0 = time.time()
dit = lambda *a: print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)
APERCU = 'apercu' in sys.argv
VARIANTE = 'variante' in sys.argv
ZONES = 'zones' in sys.argv
TAILLE = 1024 if 'petit' in sys.argv else 2048
PLAFOND = 2.0  # plus forte valeur écrite dans une carte des zones (src/render/teinture.js)


def detailler(C, visible, nom, niveaux=3, force=1.0, sec=1.0, ecart=0.0, lissage=0, decor=None, tendu=None, coque=None):
    """Peau ou vêtement moulant : version légère et version détaillée, avec le relief des muscles.
    `decor(points, poids, normales)` renvoie {attribut: valeurs} et, sous la clé 'relief', une hauteur en mètres.
    `ecart` : distance au corps, fixe ou calculée d'après les points."""
    loin = ecart if callable(ecart) else lambda q: np.full(len(q), ecart)
    leger, ids = C.region(visible, nom + '-leger')
    W = C.poids[ids]
    v = C.v[ids]
    if lissage:
        v = lisser(v, voisins(leger), lissage, 0.5, bords_doux(leger))
        if tendu:  # zones où l'étoffe rigide efface toute la forme du corps
            v = lisser(v, voisins(leger), 90, 0.5, np.maximum(bords_doux(leger), 1 - tendu(v)))
        deplacer(leger, v)
    if coque:  # protection rigide : la surface devient une coque bombée, sans rien laisser deviner du corps
        zone, forme = coque(v, normales_ob(leger))
        v = np.where(np.arange(3) == 1, (v[:, 1] * (1 - zone) + forme * zone)[:, None], v)
        deplacer(leger, v)
    detail = copie(leger, nom + '-detail')
    n = normales_ob(leger)
    nu = lambda q, m: 1 - coque(q, m)[0] if coque else 1
    deplacer(leger, v + n * (muscles.relief(C, v, n, W, force, sec) * nu(v, n) + loin(v))[:, None])
    for k in range(len(OS)):
        tenues.attribut(detail, 'w%d' % k, W[:, k])
    subdiviser(detail, niveaux if TAILLE > 1024 else niveaux - 1)
    v, n = points(detail), normales_ob(detail)
    w = np.stack([tenues.lire_attribut(detail, 'w%d' % k) for k in range(len(OS))], 1)
    h = muscles.relief(C, v, n, w, force, sec) * nu(v, n)
    d = decor(v, w, n) if decor else {}
    creux = np.clip(-h / 0.004, 0, 1)
    h = h + d.pop('relief', 0)
    deplacer(detail, v + n * (h + loin(v))[:, None])
    for nom_, val in {'creux': creux, 'vx': v[:, 0], 'vy': v[:, 1], 'vz': v[:, 2], **d}.items():
        tenues.attribut(detail, nom_, val)
    return leger, detail, W, ids


def bords_doux(ob):
    return tenues.bords(ob) * 1.0


def plis_articulations(C, v, w, force=1.0, graine=5):
    """Plis de tissu au creux des coudes et des genoux, et à l'aine."""
    j = C.j
    h = np.zeros(len(v))
    onde = lambda u, k, ph: np.sin(u * k + ph) * 0.6 + np.sin(u * k * 1.7 + ph * 2.3) * 0.4
    for c, s in (('G', 1), ('D', -1)):
        for a, b, m, avant, noms, creux, l in [
            (j['bras' + c], j['avant' + c], j['main' + c], j['main' + c] - j['avant' + c], ('bras', 'brasV', 'avant', 'avantV'), 0, 0.055),
            (j['cuisse' + c], j['tibia' + c], j['pied' + c], (0, -1, 0), ('cuisse', 'cuisseV', 'tibia'), 180, 0.075),
        ]:
            poids = sum(w[:, INDICE[o + c]] for o in noms)
            t, ang, r = repere_membre(v, a, b, avant)
            longueur = np.linalg.norm(b - a)
            u = (t - 1) * longueur
            pres = np.exp(-(u / l) ** 2) * (0.35 + 0.65 * np.exp(-(ecart(ang * s, creux) / 75) ** 2))
            h += poids * pres * onde(u + 0.010 * np.sin(np.radians(ang) * 2 + graine), 330, graine + s) * 0.0022
    return h * force


def cible_peinte(m, c, zx, zz, haut, devant):
    """Cible d'entraînement peinte à la main sur la poitrine."""
    r = m.vec(zx, zz - haut)
    n_ = m.noeud('ShaderNodeVectorMath', operation='LENGTH')
    m.lier(r, n_.inputs[0])
    r = X(m, n_.outputs['Value']) + (m.bruit(60, 3) - 0.5) * 0.004
    use = m.bruit(140, 4, 0.7).seuil(0.36, 0.5) * 0.9 * devant
    rouge, blanc = (0.55, 0.02, 0.02), (0.85, 0.83, 0.80)
    for couleur, rayon in ((rouge, 0.112), (blanc, 0.082), (rouge, 0.052), (blanc, 0.022)):
        c = m.mel(c, couleur, r.seuil(rayon, rayon - 0.002) * use)
    return c


def poser(pieces, mat):
    for p in pieces:
        cle = p.nom if p.nom in mat else p.nom.rstrip('GD')
        for d in p.detail:
            habiller(d, mat[cle])


def cuire_zones(nom, pieces, poser_, matieres, palettes):
    """Où sont les trois zones que le jeu sait reteindre, et avec quelle force : trois images grises posées l'une sous l'autre.
    `palettes['zones']` : {couleur de la palette: (zone, force)}. Les couleurs entrent toutes une seule fois dans les matières, sans
    jamais se multiplier entre elles : l'écart entre une cuisson avec ces couleurs et une cuisson en noir donne donc leur part exacte."""
    ESSAI = 0.25  # assez sombre pour qu'aucune nuance ne déborde du blanc
    def essai(v, allume):
        if isinstance(v[0], tuple):
            return tuple(essai(x, allume) for x in v)
        return tuple(ESSAI * v[1] * allume if k == v[0] else 0.0 for k in range(3))
    vues = []
    for allume in (1, 0):
        poser_(pieces, matieres({**palettes['couleur'], **{k: essai(v, allume) for k, v in palettes['zones'].items()}}))
        fichier = cuire(pieces, nom, TAILLE // 2, ('couleur',), base='zones')['couleur']
        a = np.array(Image.open(fichier).convert('RGB')) / 255
        vues.append(np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4))
    part = np.clip((vues[0] - vues[1]) / ESSAI / PLAFOND, 0, 1)
    Image.fromarray(np.round(np.concatenate([part[..., k] for k in range(3)]) * 255).astype(np.uint8)).save(SORTIE + nom + '-zones.png')
    dit('carte des zones')


def apercu(nom, pieces, poils_p, matieres, palette, vues=None):
    poser(pieces, matieres(palette))
    if poils_p:
        mp = matiere('poils', rugosite=0.55, alpha=False)
        nt = mp.node_tree
        ti = nt.nodes.new('ShaderNodeTexImage')
        ti.image = image(SORTIE + nom + '-poils.png')
        nt.links.new(ti.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
        nt.links.new(ti.outputs[1], nt.nodes['Principled BSDF'].inputs['Alpha'])
        for p in poils_p:
            habiller(p.leger, mp)
    for p in pieces:
        p.leger.hide_render = True
    eclairage(1.0, 0.35)
    for vue, pos, vise, foc, l, H in vues or [('corps', (-2.6, -4.6, 1.35), (0, 0, 0.90), 70, 900, 1250), ('buste', (-1.1, -2.5, 1.66), (0.0, -0.05, 1.42), 80, 1000, 1000), ('dos', (2.6, 4.6, 1.35), (0, 0, 0.90), 70, 900, 1250)]:
        if bpy.context.scene.camera:
            bpy.data.objects.remove(bpy.context.scene.camera)
        camera(pos, vise, foc)
        rendre(SORTIE + f'apercu-{nom}-{vue}.png', l, H, 24)
    dit('aperçu')


EXPRESSIONS = {
    'cligne': {'eye-left-closure': 1, 'eye-right-closure': 1},
    'effort': {'mouth-open': 0.35, 'mouth-retraction': 0.8, 'eyebrows-left-down': 0.5, 'eyebrows-right-down': 0.5, 'eye-left-slit': 0.4, 'eye-right-slit': 0.4, 'nose-left-elevation': 0.6, 'nose-right-elevation': 0.6},
    'douleur': {'mouth-open': 0.6, 'mouth-depression': 0.6, 'eye-left-closure': 0.85, 'eye-right-closure': 0.9, 'eyebrows-left-inner-up': 0.8, 'eyebrows-right-inner-up': 0.8, 'nose-compression': 0.5},
}


def expressions_visage(C, ids, accessoires, colles=(), plus=None):
    """Déformations du visage pour la peau et ce qui y est accroché (sourcils, cils).
    `colles` : pièces qui suivent le point de peau le plus proche (moustache, barbe) ; `plus` : expressions propres au personnage."""
    F = C.fiche
    arbre = KDTree(13380)
    for i, q in enumerate(C.v[:13380]):
        arbre.insert(q, i)
    arbre.balance()
    neutre = vers_blender(C.brut) - [0, 0, C.sol]
    def une(details):
        f_ = dict(F['details'])
        for k, x in details.items():
            cle = 'expression/units/' + F.get('expressions', 'caucasian') + '/' + k
            f_[cle] = f_.get(cle, 0) + x
        pose = vers_blender(humain.modeler(F['macro'], f_)) - [0, 0, C.sol]
        delta = (pose - neutre)[:13380]
        brut = np.stack([pose[:, 0], pose[:, 2] + C.sol, -pose[:, 1]], 1) * 10
        def f(d):
            if d['nom'] == 'peau':
                return delta[ids[d['ids']]]
            if d['nom'] in colles:
                return delta[[arbre.find(q)[1] for q in d['p']]]
            if d['nom'] in accessoires:
                paquet = 'proxies/' + accessoires[d['nom']] + '.pack'
                return (vers_blender(humain.ajuster(brut, paquet)[2]) - vers_blender(humain.ajuster(C.brut, paquet)[2]))[d['ids']]
            return np.zeros((len(d['p']), 3))
        return f
    return {k: une(e) for k, e in {**EXPRESSIONS, **(plus or {})}.items()}


def fabriquer(nom, C, pieces, poils_p, matieres, palettes, infos, morphes, degats=None, avant_export=None, plus=None):
    """`degats(C, pieces)` : où ce personnage s’abîme, une fonction à donner à `carte` (blessures.py).
    `avant_export()` : change la pose au repos une fois les textures cuites (poings qui se ferment).
    `plus` : {matière: [pièces]} qui n'ont pas de texture, comme des verres de lunettes."""
    if APERCU:
        apercu(nom, pieces, poils_p, matieres, palettes['cible' if VARIANTE else 'couleur'])
        return
    deplier(pieces)
    dit('déplié')
    if ZONES:
        cuire_zones(nom, pieces, poser, matieres, palettes)
        return
    if 'export' not in sys.argv:  # sinon : mêmes textures, on ne refait que le maillage et ses poids
        poser(pieces, matieres(palettes['couleur']))
        cuire(pieces, nom, TAILLE)
        dit('cuisson principale')
        poser(pieces, matieres(palettes['cible']))
        cuire(pieces, nom, TAILLE // 2, ('couleur',), base='cible')
        dit('cuisson de la variante')
    if avant_export:
        avant_export()
    def avec_nom(p):
        d = donnees(p)
        d['nom'] = p.nom
        return d
    for p in pieces + poils_p:
        print('  ', p.nom, len(p.leger.data.polygons))
    groupes = [('corps', [avec_nom(p) for p in pieces])]
    if poils_p:
        groupes.append(('poils', [avec_nom(p) for p in poils_p]))
    groupes += [(genre, [avec_nom(p) for p in lot]) for genre, lot in (plus or {}).items()]
    if degats:
        carte(groupes[0][1], 1024, degats(C, pieces), SORTIE + nom + '-degats.png')
        dit('carte des dégâts')
    exporter(SORTIE + nom + '.glb', C.j, groupes, infos, morphes)
    dit('export', os.path.getsize(SORTIE + nom + '.glb') // 1024, 'Ko')
