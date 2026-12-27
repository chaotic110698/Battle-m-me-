"""Le culturiste : tout le corps à nu et huilé, en slip de compétition. Cheveux plaqués en arrière, barbe taillée net.
Visage original : du mème, il ne reprend que l'archétype (voir visages.py)."""
from atelier_perso import *
import commun
from tenues import attribut
import blessures
import peaux
import visages

vider()
F = visages.GIGACHAD
F['expressions'] = 'caucasian'
C = Corps(F)
j = C.j
PEAU = peaux.melange('peau-gigachad', *F['peau'])
COTES = (('G', 1), ('D', -1))

# ---------- mains ----------
# Doigts : angle de chaque phalange avec la paume ouverte, de l'index à l'auriculaire. Pouce : direction de ses trois
# os, comptée [vers le côté du pouce, vers le dos de la main, vers le bout des doigts].
PLIE = [(82, 176, 236), (84, 180, 240), (86, 182, 242), (88, 180, 238)]
POUCE_PLIE = [(0.42, -0.42, 0.80), (-0.20, -0.74, 0.62), (-0.92, -0.20, 0.30)]
MAINS = {
    'poing': (PLIE, POUCE_PLIE),
    'index': ([(3, 6, 9)] + PLIE[1:], POUCE_PLIE),  # l'index montre la direction
    'menton': ([(20, 38, 50)] + PLIE[1:], [(0.62, -0.38, 0.70), (0.52, -0.42, 0.74), (0.36, -0.44, 0.82)]),  # pouce et index sous le menton
}
unite = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def tourner_vers(a, b):
    """Rotation la plus courte de la direction a vers la direction b."""
    a, b = unite(a), unite(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def plier(cote, doigts, pouce):
    """Déplacement des points de la peau quand la main `cote` prend cette forme."""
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
                rot = tourner_vers(d, unite(np.array(pouce[k - 1]) @ m))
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


FORMES = {(nom, c): plier(c, *MAINS[nom]) for nom in MAINS for c in 'GD'}

# ---------- slip de compétition ----------
FOURCHE = C.arbre.ray_cast(Vector((0, 0.01, 0.6)), Vector((0, 0, 1)))[0].z


def slip(p):
    """Distance au bord du slip, positive dedans."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    dos = marche(-0.02, 0.07, y)
    devant_bas = np.interp(x, [0.0, 0.030, 0.050, 0.066, 0.10, 0.14, 0.18, 0.22], np.array([-0.014, -0.012, 0.000, 0.022, 0.075, 0.112, 0.138, 0.150]) + FOURCHE)
    dos_bas = np.interp(x, [0.0, 0.030, 0.060, 0.10, 0.15, 0.19, 0.22], np.array([-0.014, -0.012, 0.000, 0.020, 0.072, 0.120, 0.150]) + FOURCHE)
    haut = np.interp(x, [0.0, 0.06, 0.13, 0.20], np.array([0.176, 0.180, 0.196, 0.206]) + FOURCHE) + 0.014 * dos
    d = np.minimum((z - (devant_bas * (1 - dos) + dos_bas * dos)) * 0.75, haut - z)
    return np.where(x > 0.30, -1.0, d)  # les mains pendent à cette hauteur


def bombe(v, n):
    """Devant du slip : une surface lisse et tendue, qui ne laisse rien deviner."""
    zone = marche(-0.006, 0.020, slip(v)) * marche(0.12, 0.085, np.abs(v[:, 0])) * marche(0.03, -0.03, v[:, 1])
    bas, haut = FOURCHE - 0.010, FOURCHE + 0.19
    t = np.clip((v[:, 2] - bas) / (haut - bas), 0, 1)
    ventre = C.arbre.ray_cast(Vector((0, -0.6, haut)), Vector((0, 1, 0)))[0].y
    forme = np.interp(t, [0, 0.12, 0.35, 0.65, 1.0], [ventre + 0.072, ventre + 0.030, ventre + 0.004, ventre - 0.002, ventre - 0.004])
    return zone, forme + 3.6 * v[:, 0] ** 2


# ---------- peau ----------
# Limite entre le front (ou la tempe, l'oreille, la nuque) et les cheveux : hauteur selon la profondeur.
LISIERE = ([-0.150, -0.143, -0.125, -0.113, -0.105, -0.097, -0.089, -0.081, -0.066, -0.052, -0.037, -0.025, -0.010, 0.010, 0.030, 0.050],
           [1.868, 1.862, 1.866, 1.860, 1.845, 1.829, 1.811, 1.790, 1.790, 1.809, 1.792, 1.768, 1.748, 1.728, 1.716, 1.708])
AXE_TETE = np.array([0, -0.047, 1.80])


def zones_tete(v, w):
    """Cheveux, barbe et lèvres : des masques de 0 à 1, à bords nets."""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    tete = np.clip(w[:, INDICE['tete']] + w[:, INDICE['cou']], 0, 1)
    oreille = marche(0.0785, 0.0815, x) * marche(1.742, 1.750, z) * marche(1.813, 1.805, z) * marche(-0.078, -0.068, y) * marche(-0.020, -0.030, y)
    bord = z - np.interp(y, *LISIERE)
    cheveux = tete * marche(-0.0015, 0.0025, bord) * (1 - oreille)
    # Barbe : la ligne des joues part des pattes et rejoint la moustache ; en bas, elle s'arrête au-dessus de la pomme d'Adam.
    joue = np.interp(y, [-0.175, -0.150, -0.135, -0.115, -0.100, -0.088, -0.080, -0.062], [1.7490, 1.7445, 1.7400, 1.7450, 1.7570, 1.7760, 1.8000, 1.8000])
    cou = np.interp(y, [-0.175, -0.120, -0.100, -0.075, -0.050], [1.640, 1.648, 1.652, 1.668, 1.690])
    arriere = np.interp(z, [1.660, 1.690, 1.740, 1.765, 1.800], [-0.074, -0.060, -0.066, -0.070, -0.070])
    barbe = marche(0.0015, -0.0015, z - joue) * marche(-0.002, 0.002, z - cou) * marche(0.002, -0.002, y - arriere)
    # Dégagé sous le nez au milieu, autour des lèvres, et de chaque côté de la mouche.
    levres = np.exp(-((x / 0.0285) ** 4 + ((z - 1.7245 - 0.0022 * (x / 0.027) ** 2) / 0.0125) ** 4)) * marche(-0.135, -0.145, y)
    sillon = marche(0.0035, 0.0005, x) * marche(1.7375, 1.7440, z)
    creux = marche(1.0, 0.55, np.hypot((x - 0.0145) / 0.0085, (z - 1.7085) / 0.0060))
    barbe = tete * barbe * (1 - np.clip(levres * 1.6, 0, 1)) * (1 - 0.8 * sillon) * (1 - creux * 0.40) * marche(-0.040, -0.060, y)
    # Longueur du dégradé : court sur le front, long sur la nuque et derrière les oreilles.
    fondu = np.interp(y, [-0.075, -0.045, 0.0], [0.004, 0.012, 0.030])
    # La barbe est taillée net, mais en dégradé : plus rase près de ses contours.
    dense = 0.30 + 0.70 * np.clip(np.minimum.reduce([(joue - z) / 0.017, (z - cou) / 0.015, (arriere - y) / 0.014]), 0, 1) ** 0.75
    return dict(cheveux=cheveux, barbe=barbe, levres=tete * levres, bord=bord, court=np.clip(bord / fondu, 0, 1), dense=dense)


def epaisseur_poils(v, z_):
    """Hauteur des cheveux et de la barbe au-dessus de la peau, en mètres."""
    q = v - AXE_TETE
    tour = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2]))  # 0 au sommet, 90 au niveau des oreilles, 180 dans le cou
    haut = np.interp(tour, [0, 25, 48, 66, 90, 180], [1.0, 0.95, 0.55, 0.20, 0.12, 0.12])
    long_ = np.interp(v[:, 1], [-0.150, -0.120, -0.060, 0.010, 0.060], [0.018, 0.021, 0.017, 0.011, 0.007])
    rond = np.sqrt(1 - (1 - np.clip(z_['bord'] / 0.034, 0, 1)) ** 2)  # au-dessus du front, le volume naît en arrondi
    h = z_['cheveux'] * (0.0002 + 0.0010 * z_['court'] + haut * long_ * rond * z_['court'])
    return h + z_['barbe'] * (0.0002 + 0.0020 * z_['dense'])


def points_sourcils(nombre=60000):
    """Où poussent les sourcils : des points tirés au hasard sur leur maille, là où leur image n'est pas transparente."""
    _, t, p = C.accessoire(F['sourcils'])
    alpha = np.asarray(Image.open(TEX + F['sourcils'] + '.png').convert('RGBA'))[..., 3] / 255
    coins = np.concatenate([[0], np.cumsum(t['faceSizes'])[:-1]]).astype(int)
    tri = np.concatenate([np.stack([coins, coins + 1, coins + 2], 1), np.stack([coins, coins + 2, coins + 3], 1)[np.array(t['faceSizes']) > 3]])
    P_, U = p[np.array(t['faceVerts'], int)[tri]], np.array(t['uvs'], float).reshape(-1, 2)[np.array(t['faceUVs'], int)[tri]]
    aire = np.linalg.norm(np.cross(P_[:, 1] - P_[:, 0], P_[:, 2] - P_[:, 0]), axis=1)
    sort = np.random.default_rng(2)
    k = sort.choice(len(tri), nombre, p=aire / aire.sum())
    a, b = sort.random(nombre), sort.random(nombre)
    a, b = np.where(a + b > 1, 1 - a, a), np.where(a + b > 1, 1 - b, b)
    bary = np.stack([1 - a - b, a, b], 1)[..., None]
    uv = (U[k] * bary).sum(1).clip(0, 0.9999)
    dense = alpha[((1 - uv[:, 1]) * alpha.shape[0]).astype(int).clip(0, alpha.shape[0] - 1), (uv[:, 0] * alpha.shape[1]).astype(int)] > 0.55
    return (P_[k] * bary).sum(1)[dense]


def sourcils_peints(v):
    """La peau sous les sourcils est déjà brune : sans cela, leurs poils paraîtraient clairsemés."""
    pres = (v[:, 2] > 1.77) & (v[:, 2] < 1.85) & (v[:, 1] < -0.09)
    pts = points_sourcils()
    arbre = KDTree(len(pts))
    for i, q in enumerate(pts):
        arbre.insert(q, i)
    arbre.balance()
    d = np.zeros(len(v))
    d[pres] = [marche(0.0042, 0.0010, np.array(arbre.find(q)[2])) for q in v[pres]]
    return d


def decor_peau(v, w, n):
    x, y, z = v.T
    q = v - AXE_TETE
    d = {k: a for k, a in zones_tete(v, w).items()}
    d['sourcil'] = sourcils_peints(v)
    dedans = slip(v)
    ourlet = marche(0.0100, 0.0090, np.abs(dedans - 0.0045) + 0.0045)
    h = epaisseur_poils(v, d) + marche(0.0, 0.0016, dedans) * 0.0030 + 0.0010 * ourlet * marche(0.0, 0.0016, dedans)
    # Plis de l'étoffe, tendue d'une hanche à l'autre.
    plis = np.sin((z - FOURCHE) * 260 + 5 * np.sin(x * 26) + 40 * np.abs(x)) * marche(0.05, 0.13, np.abs(x))
    h += marche(0.006, 0.02, dedans) * 0.0007 * plis
    ve = muscles.veines(C, v, n, w, 1.25)
    d.update(slip=dedans, veine=np.clip(ve / 0.0014, 0, 1), tx=q[:, 0] / np.hypot(q[:, 0], q[:, 2]).clip(1e-4), tz=q[:, 2] / np.hypot(q[:, 0], q[:, 2]).clip(1e-4),
             main=w[:, [INDICE['mainG'], INDICE['mainD']]].sum(1), relief=h + ve * (1 - marche(0.0, 0.003, dedans)))
    return d


tout = np.ones(len(C.faces), bool)
FORCE, NET, FONDU = 1.55, 1.2, 1.8
commun.DOUCEUR = 0.62  # des muscles aussi gros paraîtraient posés sur la peau s'ils s'arrêtaient net

leger, ids = C.region(tout, 'peau-leger')
W = C.poids[ids]
v, n = C.v[ids], C.normales[ids]
zone, forme = bombe(v, n)
v[:, 1] = v[:, 1] * (1 - zone) + forme * zone
deplacer(leger, v)
n = normales_ob(leger)
etoffe = marche(-0.004, 0.012, slip(v))
relief = lambda v_, n_, w_, etoffe_: muscles.relief(C, v_, n_, w_, FORCE, NET, FONDU) * (1 - 0.75 * etoffe_)
detail = copie(leger, 'peau-detail')
for k in range(len(OS)):
    attribut(detail, 'w%d' % k, W[:, k])
base = v.copy()
deplacer(leger, v + n * (relief(v, n, W, etoffe) + epaisseur_poils(v, zones_tete(v, W)) + marche(0.0, 0.004, slip(v)) * 0.003)[:, None])
subdiviser(detail, 3 if TAILLE > 1024 else 2)
v, n = points(detail), normales_ob(detail)
w = np.stack([tenues.lire_attribut(detail, 'w%d' % k) for k in range(len(OS))], 1)
h = relief(v, n, w, marche(-0.004, 0.012, slip(v)))
d = decor_peau(v, w, n)
PLAT = 0.0022 * FORCE  # niveau de la peau là où il n'y a ni muscle ni sillon
creux = 0.25 * np.clip(-h / PLAT, 0, 1) + 0.75 * np.clip((-h - PLAT) / 0.004, 0, 1)
h = h + d.pop('relief')
deplacer(detail, v + n * h[:, None])
for nom, val in {'creux': creux, 'vx': v[:, 0], 'vy': v[:, 1], 'vz': v[:, 2], **d}.items():
    attribut(detail, nom, val)
dit('peau', len(leger.data.polygons), len(detail.data.polygons))

oeil_m, oeil_t, oeil_p = C.accessoire('eyes_low-poly')
yeux = maillage('yeux', oeil_p, oeil_t['faceSizes'], oeil_t['faceVerts'], oeil_t['uvs'], oeil_t['faceUVs'])
DENTS = 'teeth_teeth_shape03'
_, dent_t, dent_p = C.accessoire(DENTS)
dents = maillage('dents', dent_p, dent_t['faceSizes'], dent_t['faceVerts'], dent_t['uvs'], dent_t['faceUVs'])
seul = lambda ob, **p: melanger_poids(**{k: np.full(len(ob.data.vertices), x) for k, x in p.items()})


def densite(p):
    """Le visage d'abord ; les pieds et l'intérieur des poings, moins."""
    bouche = (np.abs(p[:, 0]) < 0.030) & (p[:, 1] > -0.150) & (p[:, 1] < -0.04) & (np.abs(p[:, 2] - 1.72) < 0.05)
    return np.where(bouche, 0.2, np.where(p[:, 2] > 1.66, 1.75, np.where(p[:, 2] < 0.10, 0.6, np.where(np.abs(p[:, 0]) > 0.56, 0.65, 1.0))))


# L'étoffe du slip ne se comporte pas comme la peau, ni les cheveux et la barbe.
zl = zones_tete(base, W)
peau_ = 1 - np.clip(marche(-0.002, 0.004, slip(base)) + zl['cheveux'] + 0.8 * zl['barbe'], 0, 1)
pieces = [
    Piece('peau', detail, leger, W, densite=densite, peau=peau_, uv_source=True, saillie=0.010),
    Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.5, peau=0.35, uv_source=True, saillie=0.002, ombre=0.6),
    Piece('dents', copie(dents, 'dents-detail'), dents, seul(dents, tete=1), 0.9, peau=0, uv_source=True, saillie=0.002, ombre=0.3),
]
infos = dict(semelle=0.0, mains={})
for c, _ in COTES:
    m = tenues.repere_main(C, c)
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.075)


# ---------- matières ----------
def matieres(P):
    out = {}
    m = Matiere('peau')
    tex, _ = m.image(PEAU, uv='source')
    vx, vy, vz = m.attr('vx'), m.attr('vy'), m.attr('vz')
    corps_ = m.attr('main').seuil(0.6, 0.2)
    c = m.nuance(tex, m.bruit(9, 4) * 0.16 + 0.84)
    # La peau de départ rougit des bras aux pieds : le hâle est ramené partout à celui du torse.
    c = m.fois(c, m.mel((1, 1, 1), (1.05, 1.15, 1.18), vx.abs().seuil(0.24, 0.40)))
    c = m.fois(c, m.mel((1, 1, 1), (1.20, 1.32, 1.30), vz.seuil(1.04, 0.86)))
    c = m.fois(c, m.mel((1, 1, 1), (1.28, 1.48, 1.52), vz.seuil(0.64, 0.42)))
    c = m.fois(c, P['hale'])
    c = m.mel(c, m.fois(c, (1.0, 0.80, 0.70)), m.bruit(24, 4, 0.6).seuil(0.48, 0.72) * 0.4)
    c = m.mel(c, m.fois(c, (0.45, 0.34, 0.28)), m.cellules(10).seuil(0.026, 0.016) * 0.7)
    c = m.mel(c, m.fois(c, (0.60, 0.40, 0.34)), m.attr('creux') * 0.55)
    c = m.mel(c, m.fois(c, (0.82, 0.88, 0.90)), m.attr('veine') * 0.4)
    levres, cheveux, barbe = m.attr('levres'), m.attr('cheveux'), m.attr('barbe')
    c = m.mel(c, m.fois(c, (0.74, 0.55, 0.53)), levres * 0.75)

    # Cheveux plaqués au gel : de longs brins, réunis en mèches, qui filent vers l'arrière.
    tour = lambda k, l: m.vec(m.attr('tx') * k, m.attr('tz') * k, vy * l)
    brin, fin, meche = m.bruit(1, 4, 0.6, tour(70, 9)), m.bruit(1, 2, 0.6, tour(210, 14)), m.bruit(1, 3, 0.5, tour(13, 7), distorsion=0.4)
    c_cheveux = m.mel(P['cheveux'][0], P['cheveux'][1], (brin * 0.55 + fin * 0.45).seuil(0.36, 0.72) * (meche * 0.9 + 0.25))
    # Au bord, les racines laissent voir la peau.
    racine = (m.attr('bord') + (fin - 0.5) * 0.010).seuil(-0.0015, 0.0045) * (m.attr('court') * 0.75 + (fin - 0.5) * 0.9 + 0.32).seuil(0.0, 1.0)
    c = m.mel(c, c_cheveux, cheveux * (racine * 0.93 + 0.07))

    # Barbe courte et dense, aux contours rasés de près.
    poil = m.bruit(1, 2, 0.75, m.vec(vx * 620, vy * 620, vz * 210))
    touffe = m.bruit(1, 3, 0.6, m.vec(vx * 150, vy * 150, vz * 90))
    c_barbe = m.mel(P['barbe'][0], P['barbe'][1], poil.seuil(0.40, 0.72) * (touffe * 0.7 + 0.45))
    dense = m.attr('dense')
    c = m.mel(c, c_barbe, barbe * ((poil + dense * 0.66).seuil(0.58, 0.86) * 0.66 + dense * 0.32))

    c = m.mel(c, m.nuance(P['cheveux'][0], poil * 1.6 + 0.9), m.attr('sourcil') * (poil.seuil(0.25, 0.60) * 0.35 + 0.50))

    # Slip : étoffe tendue, bordée d'un ourlet doré.
    d_slip = m.attr('slip')
    slip_ = d_slip.seuil(0.0, 0.0008)
    ourlet = slip_ * d_slip.seuil(0.0098, 0.0090)
    pli = m.bruit(1, 4, 0.6, m.vec(vx * 14, vy * 14, vz * 60), distorsion=0.8)
    fil = (vx * 3000 + vz * 3000).sin() * 0.5 + 0.5
    c_slip = m.nuance(P['slip'], pli * 0.45 + 0.76)
    c_slip = m.mel(c_slip, m.nuance(P['liseré'], pli * 0.15 + 0.90), ourlet)
    c = m.mel(c, c_slip, slip_)

    # Huile : une pellicule inégale, plus épaisse sur le galbe des muscles, avec quelques perles.
    film = m.bruit(6, 5, 0.62, distorsion=0.5).seuil(0.32, 0.68)
    perle = m.cellules(95).seuil(0.16, 0.10) * m.bruit(14, 3).seuil(0.55, 0.68) * corps_ * vz.seuil(1.66, 1.60)
    rug = m.v(0.36) - film * 0.12 + m.attr('creux') * 0.05 + (m.bruit(300, 2) - 0.5) * 0.10 - perle * 0.12 + levres * 0.10
    rug = rug * (m.v(1) - cheveux) + (m.v(0.40) - brin * 0.10) * cheveux
    rug = rug * (m.v(1) - barbe) + barbe * 0.62
    rug = rug * (m.v(1) - slip_) + (pli * 0.14 + 0.42 + ourlet * 0.04) * slip_
    pores = m.bruit(760, 2, 0.6) * 0.5 + m.cellules(430) * 0.5
    nu = (m.v(1) - cheveux) * (m.v(1) - barbe) * (m.v(1) - slip_)
    haut = nu * (pores * 0.16 + m.bruit(130, 3) * 0.22 + perle * 0.35)
    haut = haut + cheveux * (brin * 1.5 + fin * 0.7 + meche * 1.6) + barbe * (poil * 1.1 + touffe * 0.6) + slip_ * (pli * 0.7 + fil * 0.05)
    out['peau'] = m.finir(c, rug, 0, haut, 0.0011, sss=0.10)

    m = Matiere('yeux')
    tex, _ = m.image(F['yeux'], uv='source')
    out['yeux'] = m.finir(m.nuance(tex, 0.88), 0.07)
    m = Matiere('dents')
    tex, _ = m.image(DENTS + '.png', uv='source')
    out['dents'] = m.finir(m.nuance(tex, 1.15), 0.16)
    return out


CHATAIN = dict(cheveux=((0.014, 0.0085, 0.0055), (0.150, 0.088, 0.050)), barbe=((0.018, 0.0105, 0.0065), (0.155, 0.090, 0.050)))
PALETTES = {
    'couleur': dict(hale=(0.72, 0.555, 0.425), slip=(0.012, 0.011, 0.013), **CHATAIN, **{'liseré': (0.78, 0.47, 0.10)}),
    'cible': dict(hale=(0.60, 0.45, 0.34), slip=(0.42, 0.012, 0.020), **CHATAIN, **{'liseré': (0.74, 0.72, 0.68)}),
}

# ---------- mèches, sourcils, cils ----------
def teinter(im, couleur):
    """Garde la forme des poils, change leur couleur."""
    im = im.convert('RGBA')
    return Image.merge('RGBA', [Image.new('L', im.size, c) for c in couleur] + [im.getchannel('A')])


P2 = poils.atlas(SORTIE + 'gigachad-poils.png', 1024, {
    'meche': (poils.brins(256, 716, 360, 21, (38, 26, 17), (134, 96, 66), epaisseur=(1.0, 2.2), effile=0.55, ondule=0.06, contraste=0.6, regroupe=0.45, flou=0.85, depart=0.16), (0.0, 0.0, 0.25, 0.70)),
    'epi': (poils.brins(256, 716, 150, 33, (38, 26, 17), (142, 102, 70), epaisseur=(0.9, 1.9), effile=0.45, ondule=0.09, contraste=0.6, regroupe=0.7, flou=0.95, depart=0.2), (0.26, 0.0, 0.25, 0.70)),
    'sourcils': (teinter(Image.open(TEX + F['sourcils'] + '.png'), (60, 42, 29)), (0.0, 0.73, 0.5, 0.25)),
    'cils': (Image.open(TEX + 'eyelashes_eyelashes01.png'), (0.52, 0.73, 0.46, 0.23)),
})
coiffe = BVHTree.FromPolygons(points(leger).tolist(), [list(p.vertices) for p in leger.data.polygons])


def sur_coiffe(a, b):
    """Point des cheveux dans la direction (a, b) : a d'une oreille à l'autre, b du front (négatif) à l'arrière du crâne."""
    rayon = lambda a, b: np.array([math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)])
    d = rayon(a, b)
    lancer = lambda d: coiffe.ray_cast(Vector(AXE_TETE + d * 0.35), Vector(-d), 0.35)
    # Direction de la peau, adoucie sur deux centimètres.
    n = sum(np.array(lancer(rayon(a + i, b + k))[1]) for i, k in ((0, 0), (0.12, 0), (-0.12, 0), (0, 0.12), (0, -0.12)))
    return np.array(lancer(d)[0]), n / np.linalg.norm(n)


def lisiere(a):
    """Angle où commencent les cheveux, du front vers l'arrière."""
    for b in np.radians(np.arange(-86, 0, 0.5)):
        p, _ = sur_coiffe(a, b)
        if p[2] > np.interp(p[1], *LISIERE) + 0.002:
            return b
    return -0.8


alea = np.random.default_rng(5)
rubans = []
for nombre, large, couvre, monte, case, ecarte, recul in ((46, 0.0165, (1.1, 1.7), 0.0022, 'meche', 80, (-0.045, 0.01)), (36, 0.0150, (0.9, 1.5), 0.0042, 'meche', 60, (-0.03, 0.12)), (22, 0.0110, (0.7, 1.3), 0.0060, 'epi', 46, (0.0, 0.16))):
    for k in range(nombre):
        a = math.radians(np.interp(k + alea.uniform(-0.4, 0.4), [0, nombre - 1], [-ecarte, ecarte]))
        cote = min(1.0, abs(a) / math.radians(75))
        b0 = lisiere(a) + alea.uniform(*recul)
        t = np.linspace(0, 1, 7)
        b = b0 + alea.uniform(*couvre) * (1 - 0.25 * cote) * t
        tangue, monte_ = alea.uniform(-0.16, 0.16), monte * (1 - 0.95 * cote ** 0.8) * alea.uniform(0.6, 1.2)
        chemin, dehors = [], []
        for i, (b_, u) in enumerate(zip(b, t)):
            p, d_ = sur_coiffe(a + tangue * math.sin(2.6 * u) * (1 - 0.6 * cote), min(b_, 1.45))
            # La racine sort de la peau, la mèche se gonfle au-dessus du front, puis se couche.
            h = monte_ * (0.25 + 0.75 * math.sin(math.pi * min(1, u * 1.25 + 0.10)) ** 0.8) + 0.0005
            chemin.append(p + d_ * (h if i else -0.0010))
            dehors.append(d_)
        rubans.append(poils.ruban(chemin, dehors, large * alea.uniform(0.8, 1.25) * np.interp(t, [0, 0.15, 0.7, 1], [0.8, 1.0, 0.9, 0.35]), P2[case], 0.10))
objs = [poils.assembler(rubans, 'meches')]
for f_, nom in ((F['sourcils'], 'sourcils'), ('eyelashes_eyelashes01', 'cils')):
    _, t_, p_ = C.accessoire(f_)
    objs.append(poils.rattacher(maillage(nom, p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs']), P2[nom]))
poils_p = [Piece(o.name, o, o, seul(o, tete=1)) for o in objs]
dit('cheveux', [len(o.data.polygons) for o in objs])


# ---------- déformations ----------
def gonfler(v, n, w):
    """Muscles bandés : ce que la peau gagne, en mètres, quand il prend la pose."""
    poids = lambda *noms: sum(w[:, INDICE[a]] for a in noms)
    h = np.zeros(len(v))
    for c, s in COTES:
        a, b, m_ = j['bras' + c], j['avant' + c], j['main' + c]
        t, ang, _ = repere_membre(v, a, b, m_ - b)
        ang = ang * s
        bras = np.clip(poids('bras' + c, 'brasV' + c, 'clavicule' + c) + 0.4 * poids('avant' + c), 0, 1)
        h += bras * np.maximum.reduce([0.0150 * dome(t - 0.60, ecart(ang, 4), 0.27, 52, 2.2, 0.6), 0.0070 * dome(t - 0.46, ecart(ang, -140), 0.34, 46), 0.0070 * dome(t - 0.50, ecart(ang, 142), 0.36, 46), 0.0060 * dome(t - 0.10, ecart(ang, -88), 0.40, 80)])
        t, ang, _ = repere_membre(v, b, m_, a - b)
        h += poids('avant' + c, 'avantV' + c) * 0.0045 * np.interp(t, [0, 0.22, 0.6, 1], [0.3, 1, 0.2, 0])
        t, ang, _ = repere_membre(v, j['cuisse' + c], j['tibia' + c], (0, -1, 0))
        h += np.clip(poids('cuisse' + c, 'cuisseV' + c), 0, 1) * 0.0055 * dome(t - 0.6, ecart(ang * s, -10), 0.42, 85) * (1 - marche(-0.03, 0.01, slip(v)))
        t, ang, _ = repere_membre(v, j['tibia' + c], j['pied' + c], (0, -1, 0))
        h += poids('tibia' + c) * 0.0050 * dome(t - 0.26, ecart(ang, 180), 0.24, 90)
    ex, ez = j['brasG'][0] / 0.217, (j['brasG'][2] - j['cuisseG'][2]) / 0.454
    x, z = np.abs(v[:, 0]) / ex, 0.93 + (v[:, 2] - j['cuisseG'][2]) / ez
    tronc = np.clip(poids('dos1', 'dos2', 'torse', 'claviculeG', 'claviculeD'), 0, 1)
    dos, flanc = marche(-0.1, 0.45, n[:, 1]), marche(0.25, 0.75, np.abs(n[:, 0]))
    h += tronc * np.maximum.reduce([0.0120 * dome(x - 0.120, z - 1.25, 0.075, 0.115, 2.2, 0.7, -16) * np.clip(dos + flanc, 0, 1),  # grand dorsal
                                    0.0085 * dome(x - 0.055, z - 1.42, 0.10, 0.060, 2.0, 0.7, 14) * np.clip(dos + marche(0.3, 0.8, n[:, 2]), 0, 1),  # trapèze
                                    0.0060 * dome(x - 0.095, z - 1.33, 0.085, 0.070, 2.4, 0.6, 14) * marche(-0.15, 0.4, -n[:, 1])])  # pectoral
    return h


v0, n0 = points(leger), normales_ob(leger)
delta_muscle = n0 * gonfler(base, n0, W)[:, None]
accroches = {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01', 'dents': DENTS}
SOURIRE = {'mouth-corner-puller': 0.85, 'mouth-part-later': 0.22, 'mouth-upward-retraction': 0.18, 'eye-left-slit': 0.3, 'eye-right-slit': 0.3}
morphes = expressions_visage(C, ids, accroches, plus={'sourire': SOURIRE})


def sur_la_peau(valeurs):
    return lambda d: valeurs[d['ids']] if d['nom'] == 'peau' else np.zeros((len(d['p']), 3))


morphes['contracte'] = sur_la_peau(delta_muscle)
# Au repos, les poings sont fermés ; les textures sont cuites mains ouvertes, pour atteindre toute la peau.
for nom in ('index', 'menton'):
    for c in 'GD':
        morphes[nom + c] = sur_la_peau((FORMES[nom, c] - FORMES['poing', c])[ids])

if 'mains' in sys.argv:  # aperçu des formes de la main : poing fermé, index tendu, doigts du menton
    poser(pieces, matieres(PALETTES['couleur']))
    eclairage(1.0, 0.35)
    leger.hide_render = True
    deplacer(detail, points(detail))
    centre = j['mainG'] + unite(j['mainG'] - j['avantG']) * 0.07
    habiller(leger, matiere('peau-simple', (0.45, 0.28, 0.19), 0.4))
    detail.hide_render = True
    leger.hide_render = False
    repos = points(leger)
    subdiviser(copie(leger, 'x'), 0)
    leger.modifiers.new('lisse', 'SUBSURF').render_levels = 2
    for nom in MAINS:
        deplacer(leger, repos + FORMES[nom, 'G'][ids])
        for k, (dx, dy, dz) in enumerate(((0.1, -0.5, 0.25), (0.45, 0.1, 0.25), (0.05, 0.45, 0.3), (-0.2, -0.35, -0.42))):
            if bpy.context.scene.camera:
                bpy.data.objects.remove(bpy.context.scene.camera)
            camera(centre + [dx, dy, dz], centre, 85)
            rendre(SORTIE + f'mains-{nom}-{k}.png', 360, 360, 12)
    sys.exit()

VUES = None
if 'visage' in sys.argv:
    VUES = [('face', (0, -1.35, 1.80), (0, -0.05, 1.775), 105, 600, 720), ('trois', (-0.95, -1.05, 1.84), (0, -0.05, 1.775), 105, 600, 720), ('profil', (-1.4, -0.06, 1.80), (0, -0.05, 1.775), 105, 600, 720), ('nuque', (-0.85, 1.05, 1.85), (0, -0.05, 1.775), 105, 600, 720)]
elif 'corps' in sys.argv or APERCU:
    VUES = [('corps', (-2.7, -5.1, 1.45), (0, 0, 0.98), 70, 900, 1200), ('buste', (-1.2, -2.6, 1.80), (0.0, -0.05, 1.50), 75, 1000, 1000), ('dos', (2.7, 5.1, 1.45), (0, 0, 0.98), 70, 900, 1200)]
if VUES:
    apercu('gigachad', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], VUES)
    sys.exit()

for p in poils_p:
    p.leger.hide_render = True  # mèches et sourcils laisseraient des ombres noires sous eux
fabriquer('gigachad', C, pieces, poils_p, matieres, PALETTES, infos, morphes, blessures.gigachad,
          avant_export=lambda: deplacer(leger, points(leger) + (FORMES['poing', 'G'] + FORMES['poing', 'D'])[ids]))
