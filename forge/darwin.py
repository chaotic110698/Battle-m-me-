"""Charles Darwin, vers soixante-cinq ans : longue redingote brune ouverte sur un gilet noir, nœud sombre, grande barbe blanche, sacoche de naturaliste en bandoulière.
Hommage : visage modelé à la main pour l'évoquer, sans photo ni relevé (voir visages.py).
usage : python darwin.py [apercu | visage | costume | buste | mains] [variante] [petit] [simuler | simuler-veste | simuler-pantalon] [export]"""
from civils import *
from poses import plier, unite
from appareils import *
import blessures
import visages

vider()
F = visages.DARWIN
F['expressions'] = 'caucasian'
C = Corps(F)
j = C.j
PEAU = peaux.melange('peau-darwin', *F['peau'])
RIDES = peaux.relief(PEAU, 'peau-darwin-rides')
VISAGE, COSTUME = 'visage' in sys.argv, 'costume' in sys.argv
moyen = C.poids[C.faces].mean(1)
part = lambda *noms: moyen[:, [INDICE[n] for n in noms]].sum(1)

# ---------- mains (doigts et pouce : voir poses.plier) ----------
PLIE = [(80, 100, 62), (84, 102, 64), (86, 102, 64), (88, 100, 62)]
PLIE = [tuple(np.cumsum(p)) for p in PLIE]
MAINS = {
    'poing': (PLIE, [(0.42, -0.42, 0.80), (-0.20, -0.74, 0.62), (-0.92, -0.20, 0.30)]),
    'ouverte': ([(3, 10, 16), (1, 8, 14), (4, 12, 18), (9, 18, 25)], [(0.74, -0.32, 0.60), (0.66, -0.22, 0.72), (0.52, -0.16, 0.84)]),
    # Pouce contre index, les autres doigts à demi repliés.
    'pince': ([(46, 84, 112), (30, 66, 90), (40, 80, 104), (52, 92, 116)], [(0.50, -0.56, 0.66), (0.24, -0.62, 0.75), (0.02, -0.52, 0.86)]),
    # Index tendu : il désigne ce qu'il observe.
    'index': ([(4, 9, 13), *PLIE[1:]], [(0.40, -0.52, 0.76), (-0.16, -0.76, 0.63), (-0.86, -0.32, 0.40)]),
}
FORMES = {(nom, c): plier(C, c, *MAINS[nom]) for nom in MAINS for c in 'GD'}

# ---------- peau : tête et mains ----------
A = j['tete'] + [0, 0.001, 0.0535]  # centre du crâne
# Limite entre la peau et les cheveux, selon la profondeur : il ne lui reste qu'une couronne, des tempes à la nuque.
PROFONDEUR = [-0.160, -0.120, -0.104, -0.096, -0.088, -0.078, -0.068, -0.058, -0.044, -0.030, -0.016, 0.005, 0.025, 0.060]
LISIERE = (np.array(PROFONDEUR), np.array([1.900, 1.880, 1.830, 1.800, 1.772, 1.738, 1.730, 1.772, 1.778, 1.750, 1.720, 1.698, 1.686, 1.680]))
SOMMET = (np.array([-0.120, -0.100, -0.080, -0.050, -0.010, 0.020, 0.045, 0.060]), np.array([1.780, 1.812, 1.822, 1.826, 1.830, 1.832, 1.826, 1.818]))  # au-dessus : le crâne nu


def cheveux_ici(v):
    """Part de cheveux en chaque point, puis distance au bord du bas."""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    oreille = marche(0.0765, 0.0800, x) * marche(1.704, 1.712, z) * marche(1.782, 1.774, z) * marche(-0.070, -0.060, y) * marche(-0.014, -0.024, y)
    bord, haut = z - np.interp(y, *LISIERE), np.interp(y, *SOMMET) - z
    return marche(-0.002, 0.003, bord) * marche(-0.010, 0.006, haut) * (1 - oreille), np.minimum(bord, haut + 0.008)


def volume_cheveux(v, masque, bord):
    """Épaisseur de la chevelure sous les mèches, en mètres."""
    rond = np.sqrt(1 - (1 - np.clip(bord / 0.030, 0, 1)) ** 2)
    return masque * (0.0004 + 0.0070 * rond)


# Barbe : des favoris au menton, puis sur la poitrine. Bord du haut sur la joue, selon la distance au milieu du visage.
JOUE = (np.array([0.0, 0.020, 0.026, 0.034, 0.044, 0.054, 0.064, 0.074, 0.090]), np.array([1.690, 1.690, 1.700, 1.703, 1.702, 1.706, 1.724, 1.754, 1.775]))


def barbe_ici(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    recul = np.interp(y, [-0.075, -0.045], [0.0, 1.0])
    bas = marche(1.612, 1.630, z - 0.25 * (y + 0.10))
    return marche(0.002, -0.004, z - np.interp(x, *JOUE)) * bas * (1 - recul)


def moustache_ici(x, z):
    """Moustache épaisse, qui se perd dans la barbe."""
    x = np.abs(x)
    axe, demi = np.interp(x, [0, 0.012, 0.024, 0.036], [1.6995, 1.6985, 1.6940, 1.6860]), np.interp(x, [0, 0.004, 0.016, 0.028, 0.037], [0.0060, 0.0080, 0.0090, 0.0080, 0.0040])
    return marche(1.15, 0.75, np.abs(z - axe) / demi) * marche(0.0385, 0.0355, x)


def decor_tete(v, w, n):
    """Couronne de cheveux, barbe, lèvres, sourcils et rides de l'âge."""
    x, y, z = v.T
    ax = np.abs(x)
    masque, bord = cheveux_ici(v)
    masque = masque * np.clip(w[:, INDICE['tete']] + w[:, INDICE['cou']], 0, 1)
    devant = marche(-0.075, -0.100, y)
    f, lat = np.stack([x, z], 1), np.stack([ax, z], 1)
    front = sum(k * ligne(f, [(-0.054, h - 0.005), (-0.034, h), (-0.014, h + 0.0015), (0.002, h + 0.0005), (0.018, h + 0.002), (0.036, h), (0.054, h - 0.005)], 0.0012)
                for h, k in ((1.8040, 0.70), (1.8150, 1.0), (1.8265, 0.9), (1.8385, 0.55)))
    pattes = sum(ligne(lat, pts, 0.0010) for pts in ([(0.0490, 1.7690), (0.0570, 1.7760), (0.0650, 1.7820)], [(0.0495, 1.7665), (0.0600, 1.7685), (0.0690, 1.7710)], [(0.0490, 1.7635), (0.0590, 1.7600), (0.0670, 1.7545)]))
    cernes = sum(k * ligne(lat, pts, 0.0013) for k, pts in ((1.0, [(0.0145, 1.7560), (0.0215, 1.7485), (0.0315, 1.7455), (0.0425, 1.7495)]), (0.7, [(0.0175, 1.7480), (0.0265, 1.7395), (0.0375, 1.7400)])))
    glabelle = ligne(lat, [(0.0060, 1.7760), (0.0072, 1.7920)], 0.0012)
    sillon = ligne(lat, [(0.0220, 1.7180), (0.0290, 1.7080), (0.0365, 1.6980)], 0.0016)
    joue = sum(ligne(lat, pts, 0.0011) for pts in ([(0.0480, 1.7120), (0.0530, 1.7000)], [(0.0560, 1.7230), (0.0610, 1.7110)]))
    rides = devant * (front + 0.8 * pattes + 0.9 * cernes + 0.9 * glabelle + 0.9 * sillon + 0.45 * joue)
    levres = np.exp(-((ax / 0.0270) ** 4 + ((z - 1.6880 - 0.0020 * (ax / 0.026) ** 2) / 0.0092) ** 4)) * marche(-0.120, -0.130, y)
    barbe_ = barbe_ici(v) * (1 - levres)
    mous = np.maximum(moustache_ici(x, z) * marche(-0.115, -0.125, y), barbe_)
    q = v - A
    r = np.hypot(q[:, 0], q[:, 2]).clip(1e-4)
    poches = np.exp(-(((ax - 0.031) / 0.0155) ** 2 + ((z - 1.7515) / 0.0055) ** 2)) * devant
    h = volume_cheveux(v, masque, bord) - 0.00085 * np.clip(rides, 0, 1.2) * (1 - masque) * (1 - barbe_) + 0.0020 * mous + 0.0009 * poches
    return dict(cheveux=masque, bord=bord, levres=levres * (1 - mous), rides=np.clip(rides, 0, 1) * (1 - barbe_), sourcil=sourcils_peints(C, v, 1.752, 1.822), moustache=mous, rasee=np.zeros(len(v)),
                main=np.zeros(len(v)), tx=q[:, 0] / r, tz=q[:, 2] / r, relief=h)


def decor_mains(v, w, n):
    ve = muscles.veines(C, v, n, w, 1.15)
    zeros = np.zeros(len(v))
    return dict(cheveux=zeros, bord=zeros - 1, main=zeros + 1, veine=np.clip(ve / 0.0014, 0, 1), relief=ve)


tete_ = (C.centres[:, 2] > 1.582) & (np.abs(C.centres[:, 0]) < 0.115)
leger, detail, W, ids = detailler(C, tete_, 'peau', 3, 0.30, 0.6, decor=decor_tete)
deplacer(leger, points(leger) + normales_ob(leger) * volume_cheveux(C.v[ids], *cheveux_ici(C.v[ids]))[:, None])
yeux, dents = yeux_et_dents(C)
dit('tête', len(leger.data.polygons))

# ---------- cheveux, barbe, sourcils ----------
oreilles = (np.abs(C.centres[:, 0]) > 0.0775) & (C.centres[:, 2] > 1.700) & (C.centres[:, 2] < 1.786)
coiffe = BVHTree.FromPolygons(points(leger).tolist(), [list(p.vertices) for p, o in zip(leger.data.polygons, oreilles[tete_]) if not o])
SOMBRE, CLAIR, BLANC = (176, 172, 166), (222, 218, 211), (244, 242, 238)
P2 = {} if COSTUME else poils.atlas(SORTIE + 'darwin-poils.png', 1024, {
    'meche': (poils.brins(300, 716, 330, 71, (122, 117, 111), CLAIR, epaisseur=(0.8, 1.7), effile=0.45, ondule=0.06, contraste=0.32, regroupe=0.35, flou=0.75, depart=0.14, gris=(BLANC, 0.30)), (0.0, 0.0, 0.29, 0.70)),
    'barbe': (poils.brins(300, 716, 300, 73, SOMBRE, (228, 225, 219), epaisseur=(0.8, 1.7), effile=0.40, ondule=0.11, contraste=0.24, regroupe=0.42, flou=0.80, depart=0.12, gris=(BLANC, 0.45)), (0.30, 0.0, 0.29, 0.70)),
    'boucle': (poils.brins(204, 716, 84, 75, (184, 180, 174), (232, 229, 224), epaisseur=(0.8, 1.5), effile=0.35, ondule=0.20, contraste=0.24, regroupe=0.50, flou=0.95, depart=0.10, gris=(BLANC, 0.50)), (0.60, 0.0, 0.20, 0.70)),
    'moustache': (poils.brins(144, 266, 86, 77, (128, 123, 117), (226, 223, 217), epaisseur=(0.9, 1.7), effile=0.50, ondule=0.08, contraste=0.30, regroupe=0.40, flou=0.75, depart=0.10, gris=(BLANC, 0.40)), (0.81, 0.0, 0.14, 0.26)),
    'sourcils': (poils.teinter(Image.open(TEX + F['sourcils'] + '.png'), (126, 120, 113)), (0.0, 0.73, 0.5, 0.25)),
    'cils': (poils.teinter(Image.open(TEX + 'eyelashes_eyelashes01.png'), (88, 80, 74)), (0.52, 0.73, 0.46, 0.23)),
})


def flux(p):
    """Peignés en arrière et vers le bas ; sur la nuque, ils tombent."""
    x, y, z = p - A
    arriere = marche(0.030, 0.085, y)
    cote = np.array([0.0, np.interp(y, [-0.08, -0.03, 0.05], [0.55, 0.85, 0.60]), -np.interp(y, [-0.08, -0.03, 0.05], [0.95, 0.70, 0.90])])
    return cote * (1 - arriere) + np.array([-x * 1.2, 0.0, -1.0]) * arriere


def couronne():
    coiffure = Coiffure(coiffe, A, flux, P2, np.random.default_rng(31))
    masque = lambda q: cheveux_ici(q)[0] > 0.5
    longueur = lambda q: np.interp(q[2], [-0.10, -0.03, 0.03, 0.07], [0.040, 0.056, 0.064, 0.060]) * np.interp(q[1], [-0.06, -0.02], [0.62, 1.0])
    coiffure.planter(coiffure.semis(760, masque), 0.0230, longueur, lambda q: 0.0075, 'meche', 6)
    coiffure.planter(coiffure.semis(520, masque), 0.0200, lambda q: longueur(q) * 1.2, lambda q: 0.0120, 'meche', 6)
    coiffure.planter(coiffure.semis(300, masque), 0.0170, lambda q: longueur(q) * 1.15, lambda q: 0.0150, 'boucle', 6)
    return coiffure.assembler(galbe=0.75)


def sur_visage(x, z, ecart_):
    lieu, nn, _, _ = C.arbre.ray_cast(Vector((x, -0.5, z)), Vector((0, 1, 0)))
    return np.array(lieu) + np.array([0, -1.0, 0]) * ecart_, np.array(nn)


def moustache():
    """Quatre rangs de mèches : du nez, elles couvrent la lèvre et s'écartent vers les joues, où la barbe les reprend."""
    alea, rubans = np.random.default_rng(4), []
    for bas, avance, large, l0 in ((0.0075, 0.0030, 0.0110, 0.0150), (0.0045, 0.0055, 0.0115, 0.0185), (0.0010, 0.0080, 0.0105, 0.0215), (-0.0015, 0.0100, 0.0090, 0.0205)):
        for s in (1, -1):
            for x0 in np.linspace(0.0015, 0.0330, 14):
                x0 = max(0.0006, x0 + alea.uniform(-0.0012, 0.0012))
                z0 = float(np.interp(x0, [0, 0.010, 0.022, 0.033], [1.7065, 1.7060, 1.7010, 1.6930])) - bas * 0.55 + alea.uniform(-0.0010, 0.0010)
                penche = np.interp(x0, [0, 0.012, 0.024, 0.032], [80, 64, 50, 46]) + alea.uniform(-11, 11)
                l = l0 * alea.uniform(0.85, 1.20)
                t = np.linspace(0, 1, 5)
                x, z = x0 + l * np.cos(np.radians(penche)) * t, z0 - l * np.sin(np.radians(penche)) * t
                lieux = [sur_visage(a * s, max(b, 1.6890), avance * math.sin(math.pi * min(1.0, 0.16 + 0.60 * c)) + 0.0012) for a, b, c in zip(x, z, t)]
                lieux = [(np.array([q[0], q[1], b]), n) for (q, n), b in zip(lieux, z)]
                rubans.append(poils.ruban([p for p, _ in lieux], [0.55 * n + 0.45 * np.array([0, -1.0, 0]) + alea.normal(0, 0.12, 3) for _, n in lieux], large * alea.uniform(0.8, 1.2) * np.array([0.8, 1.0, 1.0, 0.85, 0.55]), P2['moustache'], 0.16, 1))
    return poils.assembler(rubans, 'moustache')


# Barbe libre : au-dessous du menton, elle forme une masse qui s'affine jusqu'au haut de la poitrine. Demi-largeur et avancée selon la hauteur.
MASSE = (np.array([1.455, 1.470, 1.500, 1.540, 1.590, 1.640, 1.690, 1.740]), np.array([0.016, 0.034, 0.054, 0.066, 0.073, 0.077, 0.079, 0.084]), np.array([-0.150, -0.158, -0.168, -0.178, -0.186, -0.187, -0.178, -0.150]))


def enveloppe(x, z):
    """Surface de la barbe : une demi-colonne aplatie."""
    demi, avant = np.interp(z, MASSE[0], MASSE[1]), np.interp(z, MASSE[0], MASSE[2])
    u = min(1.0, abs(x) / demi)
    return np.array([np.clip(x, -demi, demi), avant + 0.078 * (1 - math.sqrt(max(0.0, 1 - u * u))) * min(1.0, demi / 0.07), z])


def barbe():
    """Des mèches plantées sur les joues et la mâchoire, qui descendent dans la masse ; les plus longues au menton."""
    alea, rubans = np.random.default_rng(6), []
    v, n = points(leger), normales_ob(leger)
    ou = np.flatnonzero(barbe_ici(v) > 0.45)
    tri = np.concatenate([[(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)] for f in (list(p.vertices) for p in leger.data.polygons)])
    tri = tri[np.isin(tri, ou).all(1)]
    aire = np.linalg.norm(np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]), axis=1)

    def racines(nombre):
        k = alea.choice(len(tri), nombre, p=aire / aire.sum())
        a, b = alea.random((2, nombre))
        a, b = np.where(a + b > 1, 1 - a, a), np.where(a + b > 1, 1 - b, b)
        poids = np.stack([1 - a - b, a, b], 1)[..., None]
        return (v[tri[k]] * poids).sum(1), (n[tri[k]] * poids).sum(1)
    for nombre, couche, large, case, libre in ((340, 0.30, 0.0300, 'barbe', 0.7), (340, 0.65, 0.0290, 'barbe', 0.9), (360, 1.0, 0.0260, 'barbe', 1.0), (150, 1.05, 0.0200, 'boucle', 1.3)):
        P_, N_ = racines(nombre)
        for p, d in sorted(zip(P_, N_), key=lambda c: c[0][2]):
            ax = abs(p[0])
            # Une mèche du menton descend loin ; un favori reste court et rejoint la masse.
            l = np.interp(ax, [0.0, 0.030, 0.055, 0.075], [0.178, 0.172, 0.140, 0.085]) * np.interp(p[2], [1.64, 1.70, 1.76], [1.0, 0.92, 0.70]) * alea.uniform(0.55, 1.05)
            t = np.linspace(0, 1, 7)
            ecart_ = alea.normal(0, 0.010)
            phase, onde = alea.uniform(0, 6.28), 0.0042 * libre
            chemin, dehors = [], []
            for u in t:
                z = p[2] - l * u
                serre = np.interp(z, MASSE[0], MASSE[1]) / 0.080
                m = enveloppe((p[0] * 1.10 + ecart_ * u) * min(1.0, serre + 0.10 * (1 - u)) + onde * math.sin(phase + u * 7) * u, z)
                m[1] = m[1] * couche + (1 - couche) * (m[1] + 0.034)
                suit = marche(0.02, 0.34, np.array(u))
                q = (p + d * 0.004 * min(1, u * 8)) * (1 - suit) + m * suit
                q[2] = z
                q[1] += onde * 0.6 * math.cos(phase + u * 9) * u
                chemin.append(q)
                e = np.array([q[0] * 9.0, -1.0, 0.25])
                dehors.append(unite(d * (1 - suit) + e / np.linalg.norm(e) * suit + alea.normal(0, 0.10, 3)))
            rubans.append(poils.ruban(chemin, dehors, large * alea.uniform(0.8, 1.2) * np.interp(t, [0, 0.12, 0.65, 1], [0.55, 1.0, 1.0, 0.50]), P2[case], 0.14, 1))
    ob = poils.assembler(rubans, 'barbe')
    # Éclairée comme une seule masse, et non mèche par mèche.
    q, nn = points(ob), normales_ob(ob)
    galbe = np.stack([q[:, 0] * 11, np.full(len(q), -1.0), 0.15 + (q[:, 2] - 1.55) * 1.5], 1)
    galbe /= np.linalg.norm(galbe, axis=1, keepdims=True)
    nn *= np.sign((nn * galbe).sum(1, keepdims=True))
    nn = nn * 0.35 + galbe * 0.65
    ob.data.normals_split_custom_set_from_vertices((nn / np.linalg.norm(nn, axis=1, keepdims=True)).tolist())
    return ob


def broussaille():
    """Sourcils épais, dont les poils dépassent."""
    alea, rubans = np.random.default_rng(9), []
    pts = points_sourcils(C, 9000)
    for p in pts[alea.choice(len(pts), 130, replace=False)]:
        s = np.sign(p[0])
        l = alea.uniform(0.009, 0.016)
        t = np.linspace(0, 1, 4)
        angle = math.radians(np.interp(abs(p[0]), [0.012, 0.030, 0.050], [58, 22, -16]) + alea.uniform(-16, 16))
        lieux = [sur_visage(p[0] + s * l * math.cos(angle) * u, p[2] - 0.0015 + l * math.sin(angle) * u, 0.0012 + 0.0042 * math.sin(math.pi * 0.7 * u)) for u in t]
        rubans.append(poils.ruban([q for q, _ in lieux], [n for _, n in lieux], 0.0056 * np.array([0.7, 1.0, 0.8, 0.4]), P2['moustache'], 0.10, 1))
    return poils.assembler(rubans, 'broussaille')


objs = [] if COSTUME else [couronne(), moustache(), barbe(), broussaille(), *poils_du_visage(C, P2)]
dit('cheveux', {o.name: len(o.data.polygons) for o in objs})


def poids_poils(ob):
    """La barbe suit la tête ; son bout, posé sur la poitrine, la suit un peu moins."""
    if ob.name != 'barbe':
        return seul(ob, tete=1)
    libre = marche(1.60, 1.42, points(ob)[:, 2]) * 0.55
    return melanger_poids(tete=1 - libre, torse=libre)


pieces = [
    Piece('peau', detail, leger, W, densite=2.0, peau=1 - 0.9 * cheveux_ici(C.v[ids])[0], uv_source=True, saillie=0.010),
    Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.9, peau=0.35, uv_source=True, saillie=0.002, ombre=0.6),
    Piece('dents', copie(dents, 'dents-detail'), dents, seul(dents, tete=1), 0.8, peau=0, uv_source=True, saillie=0.002, ombre=0.3),
]
poils_p = [Piece(o.name, o, o, poids_poils(o)) for o in objs]
dent_de = alleger_dents(dents)
pieces[2].poids = seul(dents, tete=1)


# ---------- costume ----------
COUTURE = 1.118  # taille de la redingote ; plus bas, ses pans sont une étoffe animée par le jeu
costume = Costume(C, 'darwin')
costume.decoudre('devant_d', 'devant_g')
# Bord de chaque devant selon la hauteur (angle depuis le milieu, en radians), et où il va quand la veste s'ouvre.
BORD_Z = [COUTURE, 1.26, 1.32, 1.40, 1.50, 1.58]
BORDS = {'devant_g': [-0.10, -0.08, -0.02, 0.07, 0.29, 0.67], 'devant_d': [0.11, 0.10, 0.01, 0.09, 0.29, 0.67]}
OUVERT = [0.50, 0.44, 0.40, 0.36, 0.43, 0.67]


def reculer_manches(ob):
    """Les manches, un peu resserrées, laissent voir la manchette."""
    v = points(ob)
    for c, s_ in COTES:
        m = tenues.repere_main(C, c)[2]
        k = np.flatnonzero((v[:, 0] * s_ > 0.28) & (v[:, 2] < 1.45))
        q = v[k] - j['main' + c]
        t = q @ m
        rad = q - t[:, None] * m
        avance = marche(-0.215, 0.02, t)
        v[k] = j['main' + c] + (t - 0.012 * avance)[:, None] * m + rad * (1 - 0.06 * marche(-0.20, -0.03, t))[:, None]
    deplacer(ob, v)


def tailler_veste():
    ob = costume.morceaux(['devant_g', 'devant_d', 'dos', 'manches', 'boutons_manches', 'bouton_devant', 'poignets'], 'veste', costume.hauteurs(np.mean) > COUTURE)
    attribut(ob, 'devant_g', np.maximum(lire_attribut(ob, 'devant_g'), lire_attribut(ob, 'bouton_devant')))
    attribut(ob, 'boutons_manches', np.maximum(lire_attribut(ob, 'boutons_manches'), lire_attribut(ob, 'bouton_devant')))
    v = points(ob)
    bas = tenues.bords(ob) & (v[:, 2] < COUTURE + 0.022) & (np.abs(v[:, 0]) < 0.30)
    v[bas, 2] = COUTURE
    deplacer(ob, lisser(v, voisins(ob), 2, 0.4, 1 - marche(COUTURE + 0.03, COUTURE, v[:, 2]) * (np.abs(v[:, 0]) < 0.30) * ~bas))
    au_bord, dessus = revers(ob, points(ob))
    attribut(ob, 'revers', au_bord > 0)  # garnis de velours
    deplacer(ob, points(ob) + normales_ob(ob) * (0.0016 * dessus)[:, None])  # un peu relevés, pour que leur ombre se voie
    costume.ouvrir(ob, BORD_Z, BORDS, OUVERT, 1.585, 1.33)
    costume.serrer(ob, 1.24, COUTURE - 0.001, 0.0215)  # taille marquée
    reculer_manches(ob)
    return ob


# Gilet et plastron de chemise : la peau du buste, lissée et écartée.
OUVERTURE = (np.array([1.372, 1.44, 1.52, 1.62]), np.array([0.0, 0.026, 0.046, 0.062]))  # demi-largeur du col du gilet, selon la hauteur
BOUTONS = [1.352 - 0.054 * i for i in range(6)]
POCHES = (((0.062, 1.196), (0.112, 1.206)), ((0.066, 1.082), (0.122, 1.094)))


def bas_gilet(x, y):
    """Bas du gilet : deux pointes devant, de part et d'autre du milieu ; droit derrière."""
    devant = np.interp(np.abs(x), [0.0, 0.012, 0.045, 0.075, 0.12, 0.17, 0.25], [1.040, 1.026, 0.992, 1.004, 1.024, 1.036, 1.044])
    return devant + (1.038 - devant) * marche(-0.02, 0.03, y)


def bord_gilet(v):
    """Distance au col en V du gilet : positive sur le gilet, négative sur la chemise."""
    ax, z = np.abs(v[:, 0]), v[:, 2]
    return np.where(z > OUVERTURE[0][0], (ax - np.interp(z, *OUVERTURE)) * 0.92, np.hypot(ax, OUVERTURE[0][0] - z))


def ampleur_gilet(v):
    return 0.0030 + 0.0060 * marche(-0.0002, 0.0030, bord_gilet(v)) + 0.0012 * marche(1.30, 1.08, v[:, 2])


def decor_gilet(v, w, n):
    x, y, z = v.T
    ax = np.abs(x)
    d = bord_gilet(v)
    gilet = marche(-0.0004, 0.0004, d)
    lat = np.stack([ax, z], 1)
    # Petits revers le long du col, avec leur cran.
    large = np.interp(z, [1.372, 1.42, 1.49, 1.60], [0.004, 0.026, 0.034, 0.026])
    cran = marche(0.004, 0.0, np.abs(z - 1.512 + 0.35 * (d - 0.02))) * marche(0.012, 0.016, d)
    revers = gilet * marche(large + 0.0004, large - 0.0004, d) * marche(1.374, 1.384, z) * (1 - cran)
    milieu = np.exp(-(((x + 0.0085) / 0.0010) ** 2)) * marche(1.372, 1.366, z) * gilet  # bord du devant gauche, qui croise sur le droit
    boutons = np.max([marche(0.0068, 0.0058, np.hypot(x, z - h)) for h in BOUTONS], 0) * marche(0, -0.03, y)
    boutonnieres = np.max([ligne(np.stack([x, z], 1), [(-0.0065, h), (0.010, h)], 0.0008) for h in BOUTONS], 0)
    poches = np.max([ligne(lat, p, 0.0045) for p in POCHES], 0) * gilet * marche(0, -0.02, y)
    plis_c = (1 - gilet) * np.sin(ax * 720) * marche(0.006, 0.010, ax)  # plastron finement plissé
    tire = np.sin(z * 210 + 4 * np.sin(ax * 38)) * np.exp(-((ax - 0.05) / 0.045) ** 2) * gilet
    h = 0.0012 * revers - 0.0008 * milieu + 0.0026 * boutons * gilet - 0.0005 * boutonnieres * (1 - boutons) + 0.0011 * poches + 0.00035 * plis_c + 0.0005 * tire
    return dict(revers=revers, boutons=boutons * gilet, poches=poches, dos=marche(0.02, 0.06, y), relief=h)


def tailler_gilet():
    cx, cy, cz = C.centres.T
    ang = np.arctan2(np.abs(cx), -(cy - 0.012))
    tronc = part('bassin', 'dos1', 'dos2', 'torse', 'cou', 'claviculeG', 'claviculeD', 'cuisseG', 'cuisseD') > 0.55
    zone = tronc & (cz > 0.985) & (np.abs(cx) < 0.215) & ((cz < 1.165) | (ang < 1.05)) & (cz < 1.612)
    leger_, detail_, w_, _ = detailler(C, zone, 'gilet', 3, 0.0, 0.0, ampleur_gilet, 40, decor_gilet)
    suivre_bord(detail_, bord_gilet, 0.0026, ampleur_gilet)
    suivre_bord(leger_, bord_gilet, 0.0110, ampleur_gilet)
    d = bord_gilet(points(detail_))
    attribut(detail_, 'gilet', np.clip(0.5 + (d + 0.0006) / 0.0030, 0, 1))
    for ob in (leger_, detail_):  # le bas remonte jusqu'à sa coupe ; à la taille, il passe par-dessus le pantalon
        v = points(ob)
        z0 = np.where(tenues.bords(ob) & (v[:, 2] < 1.04), 0.985, v[:, 2])
        b = bas_gilet(v[:, 0], v[:, 1])
        z = np.where(z0 < 1.085, b + (z0 - 0.985) * (1.085 - b) / 0.100, z0)
        ang, r_ = np.arctan2(v[:, 0], -(v[:, 1] - 0.012)), np.hypot(v[:, 0], v[:, 1] - 0.012)
        k = np.flatnonzero(z < 1.16)
        aise = r_[k] - costume.distance(ang[k], v[k, 2])
        r_[k] = costume.distance(ang[k], z[k]) + aise + np.maximum(0, 0.0105 - aise) * marche(1.16, 1.10, z[k])
        # Sous la veste, l'emmanchure se creuse : elle percerait l'étoffe dès que le bras recule.
        r_ -= 0.018 * marche(0.100, 0.135, np.abs(v[:, 0])) * marche(1.20, 1.27, z)
        deplacer(ob, np.stack([np.sin(ang) * r_, 0.012 - np.cos(ang) * r_, z], 1))
    return leger_, detail_, lisser_poids(leger_, w_, 3)


# Le col droit suit le cou, qui penche en avant : plus haut sur la nuque que sous le menton.
COL_O, COL_INCLINE, COL_HAUT = np.array([0, -0.034, 1.611]), math.radians(19), 0.046
COL_E = np.array([X, [0, math.cos(COL_INCLINE), math.sin(COL_INCLINE)], [0, -math.sin(COL_INCLINE), math.cos(COL_INCLINE)]])  # côté, arrière, haut


def col_montant(fin):
    """Col droit amidonné, ouvert devant, aux deux pointes cassées."""
    demi, pli = math.radians(8), 0.024  # demi-ouverture ; hauteur où commence la cassure
    nu, nv = (14, 180) if fin else (3, 34)
    monde = lambda a, r, h: COL_O + (np.sin(a) * r)[..., None] * COL_E[0] - (np.cos(a) * r)[..., None] * COL_E[1] + (h * np.ones_like(a))[..., None] * COL_E[2]
    ang = np.linspace(demi, 2 * np.pi - demi, nv)
    rs = np.max([[C.arbre.ray_cast(Vector(COL_O + COL_E[2] * h), Vector(COL_E[0] * math.sin(a) - COL_E[1] * math.cos(a)), 0.3)[3] or 0.06 for a in ang] for h in (0.012, 0.022, 0.032, 0.042)], 0)
    rs = np.minimum(rs, 0.0735)
    rs = lisser(rs[:, None], np.stack([np.arange(nv - 1), np.arange(1, nv)], 1), 60 if fin else 3, 0.5)[:, 0] + 0.0045
    s_ = np.minimum(ang - demi, 2 * np.pi - demi - ang) * rs  # longueur depuis l'ouverture
    haut = np.minimum(COL_HAUT, pli + s_ * 1.05)  # au-devant, le bord suit la cassure
    dehors = [monde(ang, rs + 0.0020 * u, haut * u) for u in np.linspace(0, 1, nu)]
    dedans = [monde(ang, rs + 0.0020 * u - 0.0022, haut * u) for u in np.linspace(1, 0, nu)]  # l'envers, visible au-dessus de la nuque
    v = np.array(dehors + dedans)
    f = [[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(len(v) - 1) for k in range(nv - 1)]
    vs, fs, base = [v.reshape(-1, 3)], [*f], v.size // 3
    # Pointes : le coin du col, retourné vers l'extérieur le long de la cassure.
    P0, P1, bout = np.array([0.0, pli]), np.array([(COL_HAUT - pli) / 1.05, COL_HAUT]), np.array([0.0235, 0.0170])
    m = 9 if fin else 3
    for sens in (1, -1):
        idx, pts = {}, []
        for i in range(m + 1):
            for k in range(m + 1 - i):
                a, b = i / m, k / m
                l, h = P0 * (1 - a - b) + P1 * a + bout * b
                an = demi + l / rs[0]
                idx[i, k] = base + len(pts)
                pts.append(monde(np.array(an * sens), np.interp(an, ang, rs) + 0.0030 + 0.0050 * b ** 0.8, h))
        for i in range(m):
            for k in range(m - i):
                fs.append([idx[i, k], idx[i + 1, k], idx[i, k + 1]][::sens])
                if k < m - i - 1:
                    fs.append([idx[i + 1, k], idx[i + 1, k + 1], idx[i, k + 1]][::sens])
        vs.append(np.array(pts))
        base += len(pts)
    ob = maillage('col' + ('' if fin else '-leger'), np.concatenate(vs), np.array([len(g) for g in fs]), np.concatenate([np.array(g) for g in fs]))
    modifier(ob, 'WELD', merge_threshold=2e-4)
    activer(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool))
    return ob


def grille_voisins(n, m):
    k = np.arange(n * m).reshape(n, m)
    return np.concatenate([np.stack([k[:-1].ravel(), k[1:].ravel()], 1), np.stack([k[:, :-1].ravel(), k[:, 1:].ravel()], 1)])


def cravate(gilet):
    """Cravate de soie sombre : un nœud serré sous le col, un pan bombé qui plonge dans le gilet."""
    zs = np.linspace(1.355, 1.625, 28)
    xs = np.linspace(-0.045, 0.045, 13)
    arbre = BVHTree.FromPolygons(points(gilet).tolist(), [list(p.vertices) for p in gilet.data.polygons])
    g = np.empty((len(zs), len(xs)))
    for i, z in enumerate(zs):
        for k, x in enumerate(xs):  # la chemise, même là où le gilet la cache
            l = arbre.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)))[0]
            g[i, k] = l.y + ampleur_gilet(np.array([[x, l.y, z]]))[0] - 0.0030 if l is not None else np.nan
    for i in np.flatnonzero(np.isnan(g).any(1)):  # au-dessus du col du plastron : le cou
        g[i] = costume.devant(xs, np.full(len(xs), zs[i])) - 0.003
    g = lisser(g.reshape(-1, 1), grille_voisins(*g.shape), 6, 0.5).reshape(g.shape)

    def fond(x, z):
        i, k = np.interp(z, zs, np.arange(len(zs))), np.interp(x, xs, np.arange(len(xs)))
        a, b = i.astype(int).clip(0, len(zs) - 2), k.astype(int).clip(0, len(xs) - 2)
        u, t = i - a, k - b
        return (g[a, b] * (1 - u) * (1 - t) + g[a + 1, b] * u * (1 - t) + g[a, b + 1] * (1 - u) * t + g[a + 1, b + 1] * u * t)
    yn = float(fond(np.array([0.0]), np.array([1.602]))[0])

    def f(q):
        x, y, z = q.T
        demi = np.interp(z, [1.355, 1.42, 1.50, 1.575, 1.60], [0.0335, 0.0320, 0.0240, 0.0125, 0.0100])
        creux_ = 0.0030 * np.exp(-(x / 0.004) ** 2) * marche(1.52, 1.575, z)  # pli sous le nœud
        avance = np.interp(z, [1.372, 1.430, 1.460, 1.500, 1.540], [-0.0030, -0.0015, 0.0015, 0.0055, 0.0075])
        bombe = np.interp(z, [1.40, 1.45, 1.50, 1.55, 1.60], [0.0, 0.0020, 0.0050, 0.0050, 0.0])
        milieu = fond(x, z) - avance - bombe * (1 - (x / demi).clip(-1, 1) ** 2) + creux_
        pan = np.maximum(np.maximum(np.abs(x) - demi, np.abs(y - milieu) - 0.0032), np.maximum(z - 1.592, 1.356 - z)) - 0.0008
        noeud_l = np.interp(z, [1.576, 1.612], [0.0105, 0.0185])
        noeud = ellipsoide(q, (0, yn - 0.0125, 1.5945), (0.020, 0.0125, 0.0205))
        noeud = np.maximum(noeud, np.abs(x) - noeud_l)
        return union(pan, noeud, 0.0035)
    fin = surface(f, [-0.040, g.min() - 0.022, 1.350], [0.040, yn + 0.012, 1.620], 0.0016, 'cravate')
    deplacer(fin, lisser(points(fin), voisins(fin), 3, 0.5))
    leger_ = copie(fin, 'cravate-leger')
    modifier(leger_, 'DECIMATE', ratio=230 / len(fin.data.polygons))
    leger_.data.polygons.foreach_set('use_smooth', np.ones(len(leger_.data.polygons), bool))
    return fin, leger_


if not VISAGE:
    gil_l, gil_d, gil_w = tailler_gilet()
    dit('gilet', len(gil_l.data.polygons))
    veste = tailler_veste()
    vb = points(veste)
    epingle_veste = lambda v: np.clip(np.maximum.reduce([
        marche(1.40, 1.50, v[:, 2]) * (np.abs(v[:, 0]) < 0.30), marche(COUTURE + 0.03, COUTURE, v[:, 2]) * (np.abs(v[:, 0]) < 0.30),
        marche(0.478, 0.498, np.abs(v[:, 0])), 0.85 * marche(0.115, 0.085, np.abs(v[:, 0])) * (v[:, 1] < 0)]), 0.02, 1)
    ves_l, ves_w = costume.retomber(veste, 1, epingle_veste, lambda v: marche(COUTURE + 0.05, COUTURE + 0.004, v[:, 2]) * (np.abs(v[:, 0]) < 0.30), 0.006, True, 8, retrait=-0.035, pliure=0.55, raideur=15, masse=0.20)
    pantalon = costume.morceaux(['pantalon'], 'pantalon', costume.hauteurs(np.max) < 1.085)
    costume.serrer(pantalon, 0.900, 1.010, 0.0040, 1.09)
    pan_l, pan_w = costume.retomber(pantalon, 2, lambda v: marche(0.90, 0.95, v[:, 2]), lambda v: marche(0.80, 0.945, v[:, 2]), 0.0, False, 10, retrait=-0.018, pliure=0.30, raideur=14, masse=0.18)
    for ob in (veste, pantalon):
        subdiviser(ob, 1)
    chaussures = chaussures_de_ville(C)
    cha_d = copie(chaussures, 'chaussures-detail')
    subdiviser(cha_d, 2)
    modifier(chaussures, 'DECIMATE', ratio=0.5)
    cha_w = melanger_poids(**{'pied' + c: (points(chaussures)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    col_d, col_l = col_montant(True), col_montant(False)
    cra_d, cra_l = cravate(gil_d)
    dit('costume', len(ves_l.data.polygons), len(pan_l.data.polygons), len(chaussures.data.polygons), len(col_l.data.polygons), len(cra_l.data.polygons))
    cou_w = lambda ob: lisser_poids(ob, C.poids_proches(points(ob)), 8)
    pieces += [
        Piece('gilet', gil_d, gil_l, gil_w, 1.15, uv_source=True, saillie=0.008),
        Piece('veste', veste, ves_l, ves_w, 1.0, uv_source=True, saillie=0.012),
        Piece('pantalon', pantalon, pan_l, pan_w, 0.55, uv_source=True, saillie=0.012),
        Piece('chaussures', cha_d, chaussures, cha_w, 0.55, uv_source=True, saillie=0.006),
        Piece('col', col_d, col_l, cou_w(col_l), 1.1, saillie=0.004),
        Piece('cravate', cra_d, cra_l, cou_w(cra_l), 1.3, saillie=0.005),
    ]

    # ---------- sacoche, sangle, chaîne et sifflet ----------
    m_leger, m_detail, m_W, m_ids = detailler(C, faces_mains(C, part), 'mains', 3, 0.40, 0.7, decor=decor_mains)
    pieces.append(Piece('mains', m_detail, m_leger, m_W, 1.05, peau=1, uv_source=True, saillie=0.006))
    arbre_de = lambda ob: BVHTree.FromPolygons(points(ob).tolist(), [list(p.vertices) for p in ob.data.polygons])
    etoffe, soie = arbre_de(veste), arbre_de(gil_d)
    # Redingote et gilet d'un seul tenant : la sangle passe de l'un à l'autre, là où la redingote s'ouvre.
    habits, decale = [points(veste), points(gil_d)], len(veste.data.vertices)
    tenue = BVHTree.FromPolygons(np.concatenate(habits).tolist(), [list(p.vertices) for p in veste.data.polygons] + [[i + decale for i in p.vertices] for p in gil_d.data.polygons])
    POIGNET = tenues.repere_main(C, 'G')
    noms_os = [n for n, _ in OS]

    def comme(ob, w):
        """Ce qui est posé sur une étoffe bouge avec elle."""
        def os_(v):
            p = tenues.poids_comme(ob, w, v)
            p /= p.sum(1, keepdims=True)
            return {n: c for n, c in zip(noms_os, p.T) if c.max() > 1e-4}
        return os_
    SAC = np.array([-0.240, 0.018, 0.905])  # la sacoche bat la hanche droite ; sa face regarde vers l'extérieur
    LARGE, HAUTE, EPAISSE = 0.118, 0.090, 0.034  # demi-dimensions

    def galbe(y, z):
        """De combien la face de la sacoche, pleine à craquer, se bombe."""
        return 0.014 * max(0.0, 1 - (y / 0.135) ** 2) * max(0.0, 1 - (z / 0.115) ** 2)

    def sacoche(a):
        def gonfler(v, y0=0.0, z0=0.0):
            v = np.array(v)
            v[:, 0] -= [galbe(y + y0, z + z0) * (1 if x < 0 or y0 or z0 else 0.2) for x, y, z in v]
            return v
        sur = lambda y, z, e=0.0: SAC + [-EPAISSE - galbe(y, z) - e, y, z]
        a.ici('cuir', 'bassin').bloc(SAC, (EPAISSE, LARGE, HAUTE), 0.018, lignes=(1, 4, 4), deforme=gonfler)
        # Le rabat, puis ce qui le ferme : deux pattes et leurs boucles.
        a.bloc(SAC + [-EPAISSE - 0.0035, 0, 0.026], (0.0042, LARGE + 0.005, 0.068), 0.0035, lignes=(1, 4, 4), deforme=lambda v: gonfler(v, 1e-9, 0.026))
        a.bloc(SAC + [-0.003, 0, HAUTE + 0.002], (EPAISSE + 0.002, LARGE + 0.005, 0.0042), 0.0035)
        for y in (-0.062, 0.062):
            z = np.linspace(0.092, -0.072, 9 if a.fin else 5)
            chemin = np.array([sur(y, h, 0.0085 if h > -0.040 else 0.003) for h in z])
            laniere(a.ici('cuir_sombre'), chemin, np.tile([-1.0, 0, 0], (len(z), 1)), 0.022, 0.0030)
            a.ici('laiton')
            boucle(a, sur(y, -0.030, 0.0115), np.array([-1.0, 0, 0]), np.array([0, 0, 1.0]), 0.024, 0.011, 0.0021)
            a.ici('cuir_sombre')
        for s_ in (1, -1):  # anneaux de la sangle
            a.ici('laiton').anneau(SAC + [0, s_ * (LARGE + 0.004), HAUTE - 0.004], X, 0.0100, 0.0135, 0.0017, 0.001, 12)
        # Ce qui en dépasse : des feuilles de notes et le manche d'une loupe.
        for dy, dz, penche in ((-0.046, 0.012, 0.16), (-0.020, 0.018, -0.10), (0.006, 0.010, 0.07)):
            u = np.array([0, math.cos(penche), math.sin(penche)])
            a.ici('papier').plaque(rectangle(0.040, 0.050), 0.0011, SAC + [-0.006 + dy * 0.15, dy, HAUTE - 0.026 + dz], u, np.cross(X, u), 0)
        pied, haut = SAC + [0.004, 0.066, HAUTE - 0.010], SAC + [-0.006, 0.090, HAUTE + 0.058]
        a.ici('cuir_sombre').cylindre(pied, haut, 0.0068, 0.0052, 0.002, 8, (0, 1))
        a.ici('laiton').cylindre(haut, haut + unite(haut - pied) * 0.009, 0.0062, chanfrein=0.001, cotes=8)

    def equiper(fin):
        a = Assemblage(fin)
        sacoche(a)
        souple = comme(ves_l, ves_w)
        # La sangle : de la hanche droite, par la poitrine, sur l'épaule gauche, puis en travers du dos.
        devant_, derriere = SAC + [-0.002, -LARGE - 0.004, HAUTE + 0.008], SAC + [-0.002, LARGE + 0.004, HAUTE + 0.008]
        tour_ = courbe([devant_, (-0.205, -0.125, 1.100), (-0.120, -0.175, 1.230), (-0.020, -0.180, 1.360), (0.062, -0.150, 1.480), (0.112, -0.085, 1.580), (0.126, -0.005, 1.630),
                        (0.100, 0.085, 1.565), (0.010, 0.130, 1.420), (-0.105, 0.130, 1.250), (-0.195, 0.120, 1.110), derriere], 0.008 if fin else 0.032)
        t = np.linspace(0, 1, len(tour_))
        q, n = coucher(tenue, tour_, 0.0026, marche(0.05, 0.16, t) * marche(0.95, 0.84, t), 10)

        def os_sangle(v):  # ses deux bouts tiennent à la sacoche
            w = souple(v)
            s_ = np.clip(1 - np.minimum(np.linalg.norm(v - devant_, axis=1), np.linalg.norm(v - derriere, axis=1)) / 0.17, 0, 1) ** 0.7
            w = {k: x * (1 - s_) for k, x in w.items()}
            w['bassin'] = w.get('bassin', 0) + s_
            return w
        a.ici('cuir_sombre', os_sangle)
        laniere(a, q, n, 0.032, 0.0034)
        k = int(np.argmin(np.linalg.norm(q - [-0.070, -0.170, 1.300], axis=1)))
        a.ici('laiton')
        boucle(a, q[k] + n[k] * 0.002, n[k], q[k + 1] - q[k - 1], 0.034, 0.018, 0.0022)
        # Sur le gilet, une chaîne de laiton ; à son bout, le sifflet du Beagle.
        suit = comme(gil_l, gil_w)
        bout = np.array([0.070, -0.165, 1.205])
        q, _ = coucher(soie, courbe([(0.003, -0.170, 1.243), (0.022, -0.170, 1.216), (0.048, -0.168, 1.208), bout], 0.0025 if fin else 0.012), 0.0018)
        a.ici('laiton', suit).tube(q, 0.0016, 5, bouts=False)
        q, n, _, _ = soie.find_nearest(Vector(bout))
        q, n = np.array(q), np.array(n)
        bas = unite(np.array([0.10, 0, -1.0]) - n * (n @ [0.10, 0, -1.0]))
        pose = q + n * 0.0075
        a.cylindre(pose, pose + bas * 0.036, 0.0058, chanfrein=0.001, cotes=9)
        a.cylindre(pose + bas * 0.036, pose + bas * 0.050, 0.0042, 0.0030, 0.001, 8)
        a.anneau(pose - bas * 0.003, np.cross(bas, n), 0.0026, 0.0042, 0.0008, 0.0004, 8)
        q, n, _, _ = soie.find_nearest(Vector((0.0, -0.17, 1.243)))
        a.boule(np.array(q) + np.array(n) * 0.003, 0.0032, 7, etages=4)
        return a
    ap_l, ap_d = equiper(False).objets('-leger'), equiper(True).objets()
    DENSITES = dict(cuir=0.9, cuir_sombre=0.7, laiton=0.9, papier=0.7)
    pieces += [Piece(n, ap_d[n][0], ob, w, DENSITES[n], 0, uv_source=True, saillie=0.004) for n, (ob, w) in ap_l.items()]
    dit('équipement', {n: len(ob.data.polygons) for n, (ob, _) in ap_l.items()})


# ---------- matières ----------
def matieres(P):
    out = matieres_peau(PEAU, RIDES, P, taches=1.0, veines=1.0)
    out['yeux'], out['dents'] = matiere_yeux(C, (0.62, 0.62, 0.62), 0.45), matiere_dents()
    if VISAGE:
        return out

    m = Matiere('veste')
    c, rug, haut, a, b = laine(m, P['veste'], 0.75)
    # Revers de velours, manchettes de la chemise et boutons.
    soie = m.attr('revers').seuil(0.35, 0.65)
    satin = (b * 5200).sin() * 0.5 + 0.5
    c = m.mel(c, m.nuance(P['revers'], satin * 0.03 + m.bruit(14, 3) * 0.2 + 0.88), soie)
    rug = rug * (m.v(1) - soie) + (m.v(0.78) + satin * 0.02) * soie
    haut = haut * (m.v(1) - soie) + satin * soie * 0.02
    linge = m.attr('poignets').seuil(0.4, 0.6)
    popeline = (a * 2600).sin() * (b * 2600).sin()
    c = m.mel(c, m.nuance(P['chemise'], popeline * 0.05 + 0.95), linge)
    bouton = m.attr('boutons_manches').seuil(0.4, 0.6)
    c = m.mel(c, P['boutons'], bouton)
    rug = rug * (m.v(1) - linge) + linge * 0.72
    rug = rug * (m.v(1) - bouton) + bouton * 0.30
    out['veste'] = m.finir(c, rug, 0, haut * (m.v(1) - linge) * (m.v(1) - bouton) + popeline * linge * 0.15, 0.0006)

    m = Matiere('pantalon')
    c, rug, haut, a, b = laine(m, P['pantalon'], 0.60)
    out['pantalon'] = m.finir(c, rug, 0, haut, 0.0006)

    m = Matiere('gilet')
    vx, vz = m.attr('vx'), m.attr('vz')
    g, revers, bt, poche, dos = m.attr('gilet').seuil(0.42, 0.58), m.attr('revers').seuil(0.4, 0.6), m.attr('boutons').seuil(0.35, 0.65), m.attr('poches'), m.attr('dos')
    # Brocart : un semis de losanges ton sur ton, tissé dans la soie.
    losange = ((vx * 330 + vz * 330).sin() * (vx * 330 - vz * 330).sin()).seuil(0.25, 0.60)
    fil = (vz * 5200).sin() * 0.5 + 0.5
    soie = m.nuance(P['gilet'], losange * 0.30 + m.bruit(9, 4) * 0.25 + 0.72 + fil * 0.05)
    soie = m.mel(soie, m.nuance(P['gilet'], m.bruit(30, 3) * 0.2 + 0.60), dos.max(revers * 0.7))
    lin = m.nuance(P['chemise'], (vx * 4200).sin() * (vz * 4200).sin() * 0.04 + 0.96)
    c = m.mel(m.mel(lin, soie, g), P['boutons'], bt)
    c = m.mel(c, m.nuance(c, 0.45), poche.seuil(0.30, 0.05) * poche.seuil(0.02, 0.10))
    rug = (m.v(0.74) * (m.v(1) - g) + (m.v(0.80) - losange * 0.08) * g) * (m.v(1) - bt) + bt * 0.28
    out['gilet'] = m.finir(c, rug, 0, losange * g * 0.18 + fil * 0.08, 0.0004)

    m = Matiere('col')
    out['col'] = m.finir(m.nuance(P['chemise'], m.bruit(40, 3) * 0.05 + 0.97), 0.55, 0, (m.x * 3800).sin() * (m.z * 3800).sin() * 0.10, 0.0004)
    m = Matiere('cravate')
    trame = ((m.x + m.z) * 2400).sin() * 0.5 + 0.5
    semis = m.cellules(130, m.vec(m.x, 0.0, m.z)).seuil(0.20, 0.13)
    c = m.mel(m.nuance(P['cravate'][0], trame * 0.25 + 0.85), P['cravate'][1], semis * 0.8)
    out['cravate'] = m.finir(c, m.v(0.40) - semis * 0.08, 0, trame * 0.25 + semis * 0.4 + m.bruit(26, 3) * 0.6, 0.0006)
    m = Matiere('chaussures')
    out['chaussures'] = cuir_noir(m, P['chaussures'])
    autres = matieres_appareils(dict(P, cable=(0.05, 0.05, 0.05), bois=(0.1, 0.05, 0.03)))
    out['laiton'], out['cuir'] = autres['laiton'], autres['cuir']
    out['cuir_sombre'] = matieres_appareils(dict(P, cuir=P['sangle'], cable=(0.05, 0.05, 0.05), bois=(0.1, 0.05, 0.03)))['cuir']
    m = Matiere('papier')  # des pages couvertes d'écriture
    a, b = patron(m)
    encre = (b * 900).sin().seuil(0.2, 0.5) * m.bruit(1, 2, 0.6, m.vec(a * 260, b * 140)).seuil(0.42, 0.52)
    out['papier'] = m.finir(m.mel((0.66, 0.58, 0.42), (0.16, 0.11, 0.08), encre * 0.8), 0.85)
    return out


CHEVEUX = ((0.27, 0.25, 0.23), (0.66, 0.63, 0.59))
PALETTES = {
    'couleur': dict(peau=(0.90, 0.80, 0.74), mains=(0.88, 0.76, 0.69), cheveux=CHEVEUX, couvre=0.55, veste=(0.062, 0.034, 0.019), revers=(0.036, 0.019, 0.011), pantalon=(0.026, 0.022, 0.020), gilet=(0.0150, 0.0135, 0.0130), chemise=(0.78, 0.75, 0.67),
                    cravate=((0.014, 0.013, 0.013), (0.050, 0.042, 0.036)), boutons=(0.030, 0.018, 0.011), chaussures=(0.030, 0.016, 0.010), cuir=(0.165, 0.075, 0.030), sangle=(0.080, 0.036, 0.016)),
    # Deuxième tenue : drap vert bouteille, gilet tabac.
    'cible': dict(peau=(0.90, 0.80, 0.74), mains=(0.88, 0.76, 0.69), cheveux=CHEVEUX, couvre=0.55, veste=(0.022, 0.040, 0.027), revers=(0.013, 0.024, 0.017), pantalon=(0.060, 0.052, 0.042), gilet=(0.150, 0.088, 0.036), chemise=(0.78, 0.74, 0.64),
                  cravate=((0.060, 0.016, 0.014), (0.180, 0.120, 0.050)), boutons=(0.090, 0.055, 0.022), chaussures=(0.040, 0.022, 0.013), cuir=(0.120, 0.060, 0.028), sangle=(0.055, 0.028, 0.014)),
    # Redingote, gilet et cravate, pantalon.
    'zones': dict(veste=(0, 1.0), revers=(0, 0.58), gilet=(1, 1.0), cravate=((1, 0.9), (1, 1.6)), pantalon=(2, 1.0)),
}

if VISAGE:
    c = np.array([0, -0.05, A[2] - 0.020])
    vues = [('face', c + [0, -1.40, 0.0], c, 100, 560, 660), ('trois', c + [-0.95, -1.05, 0.03], c, 100, 560, 660), ('profil', c + [-1.40, -0.02, 0.02], c, 100, 560, 660), ('nuque', c + [0.85, 1.05, 0.10], c, 100, 560, 660)]
    vues = [v for v in vues if v[0] in sys.argv] or vues
    apercu('darwin', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], vues)
    sys.exit()

if os.environ.get('CACHER'):  # aperçu sans certaines pièces, pour voir dessous
    for p in pieces:
        if p.nom in os.environ['CACHER'].split(','):
            for ob in p.detail + [p.leger]:
                bpy.data.objects.remove(ob)
    pieces = [p for p in pieces if p.nom not in os.environ['CACHER'].split(',')]
VUES = [('trois', (-2.6, -4.6, 1.35), (0, 0, 0.96), 70, 760, 1100), ('face', (0, -5.2, 1.2), (0, 0, 0.96), 70, 760, 1100), ('dos', (2.6, 4.6, 1.45), (0, 0, 0.96), 70, 760, 1100)]
if os.environ.get('ARGILE'):  # aperçu des formes seules
    m = Matiere('argile')
    argile = m.finir(m.mel((0.55, 0.55, 0.55), (0.70, 0.12, 0.10), m.attr('revers').seuil(0.35, 0.65)), 0.55)
    matieres = lambda P: {p.nom: argile for p in pieces}
if COSTUME:
    VUES = [('face', (0, -3.4, 1.42), (0, 0, 1.30), 85, 640, 800), ('trois', (-1.9, -2.9, 1.52), (0, 0, 1.20), 75, 640, 800), ('dos', (1.7, 3.0, 1.60), (0, 0, 1.30), 85, 640, 800), ('sac', (-1.5, -0.7, 1.25), (-0.2, 0, 0.98), 85, 640, 800)]
if 'buste' in sys.argv:
    VUES = [('buste', (-1.0, -2.3, 1.62), (0.0, -0.05, 1.42), 85, 900, 900), ('gros', (-0.35, -1.45, 1.66), (0.0, -0.08, 1.53), 95, 900, 900)]
if APERCU or COSTUME or 'buste' in sys.argv:
    apercu('darwin', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], [v for v in VUES if v[0] in sys.argv] or VUES)
    sys.exit()

# ---------- jeu : poings, mains ouvertes, visage ----------
infos = dict(semelle=round(float(-points(chaussures)[:, 2].min()), 4), mains={})
for c, s_ in COTES:
    m = tenues.repere_main(C, c)
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.075)
accroches = {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01', 'dents': DENTS}
SOURIRE = {'mouth-corner-puller': 0.60, 'mouth-part-later': 0.10, 'mouth-upward-retraction': 0.05, 'eye-left-slit': 0.25, 'eye-right-slit': 0.25}
morphes = {k: (lambda d, f=f: f(dict(d, ids=dent_de[d['ids']]) if d['nom'] == 'dents' else d)) for k, f in expressions_visage(C, ids, accroches, ('moustache', 'barbe', 'broussaille'), {'sourire': SOURIRE}).items()}


for nom in ('ouverte', 'pince', 'index'):  # au repos, les poings sont fermés ; les textures sont cuites mains ouvertes
    for c in 'GD':
        morphes[nom + c] = forme_main((FORMES[nom, c] - FORMES['poing', c])[m_ids])

if 'mains' in sys.argv:  # aperçu des formes de la main
    poser(pieces, matieres(PALETTES['couleur']))
    eclairage(1.0, 0.35)
    for ob in m_detail if isinstance(m_detail, list) else [m_detail]:
        ob.hide_render = True
    habiller(m_leger, matiere('peau-simple', (0.45, 0.28, 0.19), 0.4))
    m_leger.modifiers.new('lisse', 'SUBSURF').render_levels = 2
    for p in pieces:
        if p.nom != 'mains':
            p.leger.hide_render = True
    centre, repos = j['mainG'] + POIGNET[2] * 0.06, points(m_leger)
    for nom in MAINS:
        deplacer(m_leger, repos + FORMES[nom, 'G'][m_ids])
        for k, d in enumerate(((0.1, -0.5, 0.25), (0.45, 0.1, 0.25), (0.05, 0.45, 0.3), (-0.2, -0.35, -0.42))):
            if bpy.context.scene.camera:
                bpy.data.objects.remove(bpy.context.scene.camera)
            camera(centre + np.array(d), centre, 85)
            rendre(SORTIE + f'mains-{nom}-{k}.png', 360, 360, 12)
    sys.exit()

print('triangles', {p.nom: sum(len(f.vertices) - 2 for f in p.leger.data.polygons) for p in pieces + poils_p}, sum(sum(len(f.vertices) - 2 for f in p.leger.data.polygons) for p in pieces + poils_p))
for p in poils_p:
    p.leger.hide_render = True  # mèches et moustache laisseraient des ombres noires sous elles
fabriquer('darwin', C, pieces, poils_p, matieres, PALETTES, infos, morphes, blessures.darwin,
          avant_export=lambda: deplacer(m_leger, points(m_leger) + (FORMES['poing', 'G'] + FORMES['poing', 'D'])[m_ids]))
