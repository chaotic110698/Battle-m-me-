"""Donner une pose à un corps modelé debout : doigts repliés, squelette plié os par os, habits qui retombent."""
from commun import *
import tenues

unite = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def tourner(axe, degres):
    """Matrice de rotation autour d'un axe."""
    x, y, z = unite(axe)
    a = math.radians(degres)
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(a) * k + (1 - math.cos(a)) * k @ k


def viser(a, b):
    """Rotation la plus courte de la direction a vers la direction b."""
    a, b = unite(a), unite(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def part_de(r, t):
    """Une rotation accomplie à moitié (t = 0,5), aux trois quarts…"""
    c = np.clip((np.trace(r) - 1) / 2, -1, 1)
    angle = math.acos(c)
    if angle < 1e-6:
        return np.eye(3)
    axe = np.array([r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1]])
    return tourner(axe, math.degrees(angle) * t)


class Pose:
    """Rotations de chaque os, dans le repère du corps debout, et place du bassin."""

    def __init__(self, C, tours, bassin):
        self.j = {n: C.j[n].copy() for n, _ in OS}
        self.tours, self.bassin = tours, np.asarray(bassin, float)

    def etape(self, t=1.0):
        """Rotation et place de chaque os quand le mouvement en est à t (0 : debout, 1 : assis)."""
        r, p = {}, {}
        for n, parent in OS:
            r[n] = part_de(self.tours[n], t)
            p[n] = p[parent] + r[parent] @ (self.j[n] - self.j[parent]) if parent else self.j[n] * (1 - t) + self.bassin * t
        return r, p

    def suivre(self, v, w, t=1.0):
        """Points entraînés par les os, selon leurs poids."""
        r, p = self.etape(t)
        s = np.zeros((len(v), 3))
        for n, i in INDICE.items():
            m = w[:, i] > 1e-5
            s[m] += w[m, i][:, None] * ((v[m] - self.j[n]) @ r[n].T + p[n])
        return s


def plier(C, cote, doigts, pouce):
    """Déplacement des points de la peau quand la main `cote` se ferme plus ou moins.
    `doigts` : angle de chaque phalange avec la paume ouverte, de l'index à l'auriculaire ; `pouce` : direction de ses
    trois os, comptée [vers le côté du pouce, vers le dos de la main, vers le bout des doigts]."""
    s = {'G': '.L', 'D': '.R'}[cote]
    meta, t = humain.base()
    lieu = lambda nom: vers_blender(np.array([humain.articulation(C.brut, nom)]))[0] - [0, 0, C.sol]
    m = tenues.repere_main(C, cote)

    def cadre(d):  # phalange de direction d, qui plie autour de l'axe de la main
        l = unite(m[0] - d * (m[0] @ d))
        return np.stack([l, np.cross(d, l), d])

    os_, total = {}, len(C.v)
    for f in range(1, 6):
        fin = None
        for k in range(1, 4):
            nom = f'finger{f}-{k}{s}'
            a, b = lieu(nom + '____head'), lieu(nom + '____tail')
            d = unite(b - a)
            if f == 1:
                rot = viser(d, unite(np.array(pouce[k - 1]) @ m))
            else:
                q = math.radians(doigts[f - 2][k - 1])
                rot = cadre(m[2] * math.cos(q) - m[1] * math.sin(q)).T @ cadre(d)
            debut = a if fin is None else fin
            os_[nom] = (rot, a, debut)
            fin = debut + rot @ (b - a)
    noms = [b['name'] for b in meta['bones']]
    debuts = t['wOff'].astype(np.int64)
    qui = np.repeat(np.arange(total), np.diff(debuts[:total + 1]))
    os_pt, poids = t['wBone'][:debuts[total]], t['wVal'][:debuts[total]]
    somme = np.bincount(qui, poids, total)
    dep = np.zeros((total, 3))
    for nom, (rot, a, debut) in os_.items():
        k = os_pt == noms.index(nom)
        i = qui[k]
        np.add.at(dep, i, (poids[k] / somme[i])[:, None] * ((C.v[i] - a) @ rot.T + debut - C.v[i]))
    return dep


def relacher(ob, assis, corps, epingle, images=40, **reglages):
    """Laisse retomber un habit cousu debout et porté assis : il plisse là où le corps se plie.
    `assis` : ses points entraînés par les os ; `epingle` (0 à 1 par point) : ce qui y reste attaché."""
    ob.shape_key_add(name='debout')
    cle = ob.shape_key_add(name='assis')
    cle.data.foreach_set('co', np.asarray(assis, np.float32).ravel())
    cle.value = 1
    tenues.simuler(ob, epingle, images, corps, cousu=ob.data.shape_keys.key_blocks['debout'], **reglages)
    v = points(ob)
    ob.shape_key_clear()
    deplacer(ob, v)
    return v


def sortir(ob, corps, ecart=0.004, tours=4):
    """Repousse hors du corps ce qui le traverse, sans toucher au reste."""
    arbre = BVHTree.FromObject(corps, bpy.context.evaluated_depsgraph_get())
    v, e = points(ob), voisins(ob)
    for _ in range(tours):
        pousse = np.zeros(len(v))
        for i, q in enumerate(v):
            lieu, n, _, d = arbre.find_nearest(Vector(q), 0.06)
            if lieu is not None:
                h = (Vector(q) - lieu).dot(n)
                if h < ecart:
                    pousse[i] = 1
                    v[i] += np.array(n) * (ecart - h)
        autour = lisser(np.repeat(pousse[:, None], 3, 1), e, 4, 0.5)[:, 0]
        v = lisser(v, e, 2, 0.5, 1 - np.clip(autour * 1.5, 0, 1))
    deplacer(ob, v)
