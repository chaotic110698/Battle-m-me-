"""Étapes communes aux personnages : squelette réduit, poids, relief, surfaces implicites, cuisson, export."""
import json
import struct

from atelier import *  # charge bpy, nécessaire avant bmesh

import bmesh
from mathutils.bvhtree import BVHTree

from chemins import SORTIE

# ---------- squelette ----------
# Os du jeu -> os MakeHuman qui lui donnent leurs poids.
CENTRE = [('bassin', None, ['root', 'spine05', 'pelvis']), ('dos1', 'bassin', ['spine04']), ('dos2', 'dos1', ['spine03', 'spine02', 'breast']),
          ('torse', 'dos2', ['spine01']), ('cou', 'torse', ['neck01', 'neck02', 'neck03']), ('tete', 'cou', ['*'])]
COTE = [('clavicule', 'torse', ['clavicle', 'shoulder01']), ('bras', 'clavicule', ['upperarm01']), ('brasV', 'bras', ['upperarm02']),
        ('avant', 'brasV', ['lowerarm01']), ('avantV', 'avant', ['lowerarm02']), ('main', 'avantV', ['wrist', 'finger', 'metacarpal']),
        ('cuisse', 'bassin', ['upperleg01']), ('cuisseV', 'cuisse', ['upperleg02']), ('tibia', 'cuisseV', ['lowerleg']),
        ('pied', 'tibia', ['foot']), ('orteils', 'pied', ['toe'])]
OS = [(n, p) for n, p, _ in CENTRE] + [(n + c, p + (c if p != 'torse' and p != 'bassin' else '')) for c in 'GD' for n, p, _ in COTE]
if os.environ.get('ARME'):  # os supplémentaire, porté par la main : l'épée
    OS.append(('arme', 'bassin'))
if os.environ.get('SQUELETTE'):  # une machine a son propre squelette : « os:parent os:parent … »
    OS = [(n, p or None) for n, p in (o.split(':') for o in os.environ['SQUELETTE'].split())]
INDICE = {n: i for i, (n, _) in enumerate(OS)}


def _os_reduit(nom):
    cote = {'.L': 'G', '.R': 'D'}.get(nom[-2:], '')
    for n, _, sources in COTE if cote else []:
        if any(nom.startswith(s) for s in sources):
            return n + cote
    for n, _, sources in CENTRE[:-1]:
        if any(nom.startswith(s) for s in sources):
            return n
    return 'tete'


def poids_corps():
    """Matrice (points de la peau × os du jeu)."""
    meta, t = humain.base()
    table = np.array([INDICE[_os_reduit(b['name'])] for b in meta['bones']])
    n = 13380
    w = np.zeros((n, len(OS)))
    off = t['wOff'].astype(np.int64)
    lignes = np.repeat(np.arange(n), np.diff(off[:n + 1]))
    np.add.at(w, (lignes, table[t['wBone'][:off[n]]]), t['wVal'][:off[n]])
    return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def articulations(pos, sol):
    a = lambda nom: vers_blender(np.array([humain.articulation(pos, nom + '____head')]))[0] - [0, 0, sol]
    j = {'dos1': a('spine04'), 'dos2': a('spine02'), 'torse': a('spine01'), 'cou': a('neck01'), 'tete': a('head')}
    for c, s in (('G', '.L'), ('D', '.R')):
        j['clavicule' + c] = a('clavicle' + s)
        j['bras' + c], j['avant' + c], j['main' + c] = a('upperarm01' + s), a('lowerarm01' + s), a('wrist' + s)
        j['cuisse' + c], j['tibia' + c], j['pied' + c] = a('upperleg01' + s), a('lowerleg01' + s), a('foot' + s)
        j['orteils' + c] = a('toe2-1' + s) * [1, 1, 0] + [0, 0, 0.025]
        # Os de torsion : exactement sur la ligne des articulations voisines.
        j['brasV' + c] = j['bras' + c] * 0.6 + j['avant' + c] * 0.4
        j['avantV' + c] = j['avant' + c] * 0.5 + j['main' + c] * 0.5
        j['cuisseV' + c] = j['cuisse' + c] * 0.65 + j['tibia' + c] * 0.35
    j['bassin'] = (j['cuisseG'] + j['cuisseD']) / 2
    j['arme'] = j['bassin'] + [0, -0.35, 0.1]
    return j


class Corps:
    """Corps modelé, posé au sol, avec ses poids et une recherche du point le plus proche."""

    def __init__(self, fiche):
        self.fiche = fiche
        self.brut = humain.modeler(fiche['macro'], fiche['details'])
        v = vers_blender(self.brut)
        self.sol = v[:13380, 2].min()
        self.v = v[:13380] - [0, 0, self.sol]
        self.j = articulations(self.brut, self.sol)
        self.poids = poids_corps()
        _, t = humain.base()
        self.faces = t['faceVerts'].reshape(-1, 4).astype(np.int64)
        self.uv = t['uvs'].reshape(-1, 2)
        self.faces_uv = t['faceUVs'].reshape(-1, 4).astype(np.int64)
        self.deformer(0)

    def deformer(self, decalages):
        """Change la forme de la peau (doigts repliés) et remet à jour ce qui en dépend."""
        self.v = self.v + decalages
        self.normales = normales(self.v, self.faces)
        self.centres = self.v[self.faces].mean(1)
        self.arbre = BVHTree.FromPolygons([Vector(p) for p in self.v], [tuple(int(i) for i in f) for f in self.faces])

    def accessoire(self, fichier):
        meta, t, p = humain.ajuster(self.brut, 'proxies/' + fichier + '.pack')
        return meta, t, vers_blender(p) - [0, 0, self.sol]

    def poids_proches(self, points):
        """Poids du point de peau le plus proche, interpolés dans la face."""
        sortie = np.zeros((len(points), len(OS)))
        for k, p in enumerate(points):
            lieu, _, f, _ = self.arbre.find_nearest(Vector(p))
            ids = self.faces[f]
            d = 1 / (np.linalg.norm(self.v[ids] - np.array(lieu), axis=1) + 1e-5)
            sortie[k] = (self.poids[ids] * (d / d.sum())[:, None]).sum(0)
        return sortie

    def region(self, garder, nom):
        """Objet Blender avec les faces choisies ; l'attribut `source` garde le numéro d'origine des points."""
        faces, faces_uv = self.faces[garder], self.faces_uv[garder]
        uniques, inverse = np.unique(faces, return_inverse=True)
        ob = maillage(nom, self.v[uniques], np.full(len(faces), 4), inverse.ravel(), self.uv, faces_uv.ravel())
        a = ob.data.attributes.new('source', 'INT', 'POINT')
        a.data.foreach_set('value', uniques.astype(np.int32))
        return ob, uniques


def normales(v, faces):
    a, b, c, d = (v[faces[:, i]] for i in range(4))
    n = np.cross(c - a, d - b)
    s = np.zeros_like(v)
    for i in range(4):
        np.add.at(s, faces[:, i], n)
    return s / np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-12)


# ---------- tableaux <-> objets ----------
def points(ob):
    a = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(np.float64)


def normales_ob(ob):
    a = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get('normal', a)
    return a.reshape(-1, 3).astype(np.float64)


def deplacer(ob, v):
    ob.data.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    ob.data.update()


def activer(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def modifier(ob, genre, **options):
    m = ob.modifiers.new(genre, genre)
    for k, v in options.items():
        setattr(m, k, v)
    activer(ob)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def copie(ob, nom):
    o = ob.copy()
    o.data = ob.data.copy()
    o.name = nom
    bpy.context.scene.collection.objects.link(o)
    return o


def subdiviser(ob, niveaux):
    return modifier(ob, 'SUBSURF', levels=niveaux, render_levels=niveaux) if niveaux else ob


def voisins(ob):
    e = np.empty(len(ob.data.edges) * 2, np.int32)
    ob.data.edges.foreach_get('vertices', e)
    return e.reshape(-1, 2)


def lisser(v, aretes, passes, force=0.5, fixe=None):
    """Lissage laplacien ; `fixe` (0 à 1) retient les points du bord."""
    v = v.copy()
    compte = np.bincount(aretes.ravel(), minlength=len(v))[:, None].clip(1)
    f = force if fixe is None else force * (1 - np.asarray(fixe)[:, None])
    for _ in range(passes):
        s = np.zeros_like(v)
        np.add.at(s, aretes[:, 0], v[aretes[:, 1]])
        np.add.at(s, aretes[:, 1], v[aretes[:, 0]])
        v += (s / compte - v) * f
    return v


# ---------- relief ----------
def marche(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


DOUCEUR = 0.38  # adoucit le bord des muscles : sans cela, ils ressemblent à des plaques


def dome(u, v, ru, rv, p=2.2, raide=0.8, angle=0.0):
    """Bosse, 1 au centre et 0 au bord."""
    if angle:
        c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        u, v = u * c + v * s, -u * s + v * c
    r = np.abs(u / ru) ** p + np.abs(v / rv) ** p
    return np.clip(1 - r, 0, 1) ** (raide + DOUCEUR)


def segment(p, a, b):
    """Distance à un segment et avancement le long de celui-ci."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * d, axis=1), t


def ligne(p, trace, largeur):
    """1 sur la polyligne, 0 au-delà de `largeur`."""
    d = np.min([segment(p, a, b)[0] for a, b in zip(trace, trace[1:])], 0)
    return np.exp(-((d / largeur) ** 2))


def repere_membre(p, a, b, avant):
    """Coordonnées d'un point autour d'un membre : avancement, angle (degrés, 0 = avant), rayon."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    axe = (b - a) / np.linalg.norm(b - a)
    av = np.asarray(avant, float)
    av = av - axe * (av @ axe)
    av /= np.linalg.norm(av)
    cote = np.cross(axe, av)
    q = p - a
    t = q @ axe
    return t / np.linalg.norm(b - a), np.degrees(np.arctan2(q @ cote, q @ av)), np.hypot(q @ av, q @ cote)


def ecart(a, b):
    return (a - b + 180) % 360 - 180


# ---------- surfaces implicites ----------
def union(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def capsule(p, a, b, ra, rb=None):
    d, t = segment(p, a, b)
    return d - (ra + ((rb if rb is not None else ra) - ra) * t)


def ellipsoide(p, c, r, m=None):
    q = p - np.asarray(c, float)
    if m is not None:
        q = q @ np.asarray(m, float)
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / r ** 2, axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def boite(p, c, demi, arrondi):
    q = np.abs(p - np.asarray(c, float)) - (np.asarray(demi, float) - arrondi)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - arrondi


def surface(f, mini, maxi, pas, nom):
    """Maillage de quadrilatères de la surface f = 0 (« surface nets »)."""
    mini, maxi = np.asarray(mini, float), np.asarray(maxi, float)
    n = np.ceil((maxi - mini) / pas).astype(int) + 1
    axes = [mini[i] + np.arange(n[i]) * pas for i in range(3)]
    g = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([f(g[i:i + 400000]) for i in range(0, len(g), 400000)]).reshape(n)
    coins = np.stack([d[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k] for i in (0, 1) for j in (0, 1) for k in (0, 1)], -1)
    dedans = coins < 0
    actif = dedans.any(-1) & ~dedans.all(-1)
    decal = np.array([(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    val = coins[actif]
    somme, compte = np.zeros((len(val), 3)), np.zeros(len(val))
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(decal[a] - decal[b]).sum() != 1:
                continue
            c = (val[:, a] < 0) != (val[:, b] < 0)
            t = val[c, a] / (val[c, a] - val[c, b])
            somme[c] += decal[a] + t[:, None] * (decal[b] - decal[a])
            compte[c] += 1
    ijk = np.argwhere(actif)
    sommets = mini + (ijk + somme / compte[:, None]) * pas
    num = -np.ones(actif.shape, int)
    num[actif] = np.arange(len(ijk))
    faces = []
    for axe in range(3):
        b, c = [x for x in range(3) if x != axe]
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[axe], s1[axe] = slice(0, -1), slice(1, None)
        d0, d1 = d[tuple(s0)] < 0, d[tuple(s1)] < 0
        lieux = np.argwhere(d0 != d1)
        ok = (lieux[:, b] > 0) & (lieux[:, c] > 0) & (lieux[:, b] < n[b] - 1) & (lieux[:, c] < n[c] - 1)
        lieux = lieux[ok]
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


def retirer_faces(ob, lesquelles):
    """Supprime les faces marquées, et les points qu'elles laissent seuls."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.flatnonzero(lesquelles)], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def remailler(ob, faces, nom):
    """Version légère et régulière d'un objet détaillé."""
    o = copie(ob, nom)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    sain = all(e.is_manifold for e in bm.edges)
    bm.free()
    if not sain:  # le remaillage exige une surface fermée et sans arête ambiguë
        modifier(o, 'REMESH', mode='VOXEL', voxel_size=0.0032)
    activer(o)
    bpy.ops.object.quadriflow_remesh(target_faces=faces, use_mesh_symmetry=False, seed=1)
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    m = o.modifiers.new('colle', 'SHRINKWRAP')
    m.target = ob
    m.wrap_method = 'NEAREST_SURFACEPOINT'
    activer(o)
    bpy.ops.object.modifier_apply(modifier=m.name)
    if len(o.data.polygons) > faces * 1.6:  # les très petites pièces ne se remaillent pas assez finement
        modifier(o, 'DECIMATE', ratio=faces / len(o.data.polygons))
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    return o
