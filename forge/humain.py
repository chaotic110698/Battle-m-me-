"""Corps humain paramétrable à partir des cibles MakeHuman (CC0). Unités : mètres, +Y haut, face à +Z."""
import numpy as np
from paquets import lire

_base = None
_cibles = None


def base():
    global _base
    if _base is None:
        _base = lire('base.pack')
    return _base


def cible(nom):
    global _cibles
    if _cibles is None:
        meta, t = lire('targets.pack')
        def entier(a):
            return (t[a + 'lo'].astype(np.uint16) | (t[a + 'hi'].astype(np.uint16) << 8)).astype(np.int16)
        _cibles = meta['targets'], t['idx'], np.stack([entier('x'), entier('y'), entier('z')], 1)
    table, idx, delta = _cibles
    debut, nombre, echelle = table[nom]
    # Indices et décalages sont enregistrés en différences successives (16 bits).
    d = np.cumsum(delta[debut:debut + nombre].astype(np.int64), 0).astype(np.uint16).astype(np.int16)
    return np.cumsum(idx[debut:debut + nombre].astype(np.int64)), d * echelle


def poids_macro(genre=1.0, age=0.5, muscle=0.5, poids=0.5, taille=0.5, proportions=0.5, african=0.0, asian=0.0, caucasian=1.0):
    """Mêmes règles de mélange que MakeHuman (âge 0,5 = 25 ans)."""
    g = {'male': genre, 'female': 1 - genre}
    if age < 0.5:
        a = {'child': (0.5 - age) * 2, 'young': 1 - (0.5 - age) * 2, 'old': 0}
    else:
        a = {'child': 0, 'young': 1 - (age - 0.5) * 2, 'old': (age - 0.5) * 2}
    tiers = lambda v: (max(0, 1 - 2 * v), max(0, 2 * v - 1))
    mn, mx = tiers(muscle)
    m = {'minmuscle': mn, 'maxmuscle': mx, 'averagemuscle': 1 - mn - mx}
    mn, mx = tiers(poids)
    w = {'minweight': mn, 'maxweight': mx, 'averageweight': 1 - mn - mx}
    mn, mx = tiers(taille)
    h = {'minheight': mn, 'maxheight': mx}
    mn, mx = tiers(proportions)
    p = {'uncommonproportions': mn, 'idealproportions': mx}
    somme = african + asian + caucasian
    r = {'african': african / somme, 'asian': asian / somme, 'caucasian': caucasian / somme}
    sortie = {}
    for gk, gv in g.items():
        for ak, av in a.items():
            for rk, rv in r.items():
                sortie[f'macrodetails/{rk}-{gk}-{ak}'] = gv * av * rv
            for mk, mv in m.items():
                for wk, wv in w.items():
                    f = gv * av * mv * wv
                    sortie[f'macrodetails/universal-{gk}-{ak}-{mk}-{wk}'] = f
                    for hk, hv in h.items():
                        sortie[f'macrodetails/height/{gk}-{ak}-{mk}-{wk}-{hk}'] = f * hv
                    for pk, pv in p.items():
                        sortie[f'macrodetails/proportions/{gk}-{ak}-{mk}-{wk}-{pk}'] = f * pv
    return {k: v for k, v in sortie.items() if v > 1e-6}


def modeler(macro, details=None):
    """Positions (en décimètres, repère MakeHuman) de tous les points de la base."""
    _, t = base()
    pos = t['positions'].reshape(-1, 3).astype(np.float64).copy()
    for nom, w in {**poids_macro(**macro), **(details or {})}.items():
        if abs(w) < 1e-6:
            continue
        i, d = cible(nom)
        if not len(i):
            continue
        pos[i] += d * w
    return pos


def articulation(pos, nom):
    meta, _ = base()
    return pos[meta['joints'][nom]].mean(0)


def ajuster(pos, fichier):
    """Pose un accessoire (vêtement, cheveux, yeux…) sur le corps : renvoie positions, faces, uv."""
    meta, t = lire(fichier)
    n = meta['vertexCount']
    refs = t['refs'].reshape(n, 3)
    w = t['weights'].reshape(n, 3)
    o = t['offsets'].reshape(n, 3)
    ech = np.array([abs(pos[a][axe] - pos[b][axe]) / d for axe, (a, b, d) in enumerate(meta['scale'])]) if meta.get('scale') else np.ones(3)
    p = (pos[refs] * w[:, :, None]).sum(1) + o * ech
    return meta, t, p
