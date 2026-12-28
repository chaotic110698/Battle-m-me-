"""Stephen Hawking, assis et en costume. Son fauteuil et ses deux bras robotiques sont dans fauteuil.py.
Hommage : visage modelé à la main pour l'évoquer, sans photo ni relevé (voir visages.py).
usage : python hawking.py [apercu | visage] [variante] [petit] [export]"""
from atelier_perso import *
from poses import *
from tenues import attribut, lire_attribut
import peaux
import visages

vider()
F = visages.HAWKING
F['expressions'] = 'caucasian'
C = Corps(F)
j = {n: p.copy() for n, p in C.j.items()}  # articulations debout
PEAU = peaux.melange('peau-hawking', *F['peau'])
RIDES = peaux.relief(PEAU, 'peau-hawking-rides')
COTES = (('G', 1), ('D', -1))
VISAGE = 'visage' in sys.argv
X, Y, Z = np.eye(3)

# ---------- mains au repos ----------
# La droite reste près de la manette du fauteuil, la gauche est posée sur les genoux.
MAINS = {
    'D': ([(26, 50, 66), (30, 58, 76), (34, 64, 84), (36, 66, 88)], [(0.62, -0.42, 0.66), (0.46, -0.48, 0.75), (0.30, -0.42, 0.86)]),
    'G': ([(12, 30, 44), (16, 38, 54), (20, 44, 62), (22, 46, 66)], [(0.66, -0.30, 0.69), (0.50, -0.32, 0.80), (0.38, -0.28, 0.88)]),
}
C.deformer(sum(plier(C, c, *MAINS[c]) for c in 'GD'))


# ---------- pose assise ----------
def asseoir():
    """Dos appuyé, tête un peu penchée sur le côté, avant-bras sur les accoudoirs."""
    penche = lambda avant, cote=0: tourner(Y, cote) @ tourner(X, avant)
    r = {'bassin': penche(-22), 'dos1': penche(-17), 'dos2': penche(-9), 'torse': penche(-1, -1), 'cou': penche(13, -4), 'tete': penche(4, -7)}
    gestes = {
        'G': dict(coude=(0.10, 0.02, -1), poignet=(-0.24, -0.94, -0.26), axe=(-0.16, -0.93, -0.33), dos=(0.05, -0.36, 0.93), genou=(0.03, -1, 0.02), cheville=(0.03, -0.24, -1)),
        'D': dict(coude=(-0.22, -0.06, -1), poignet=(-0.12, -1, -0.02), axe=(0.10, -0.96, -0.24), dos=(0, -0.24, 0.96), genou=(-0.05, -1, 0.02), cheville=(-0.02, -0.24, -1)),
    }
    for c, s in COTES:
        g = gestes[c]
        r['clavicule' + c] = r['torse'] @ tourner(Y, 6 * s)
        r['bras' + c] = r['brasV' + c] = viser(r['clavicule' + c] @ (j['avant' + c] - j['bras' + c]), g['coude']) @ r['clavicule' + c]
        base = tenues.repere_main(C, c)
        axe, dos = unite(g['axe']), np.asarray(g['dos'], float)
        dos = unite(dos - axe * (dos @ axe))
        pouce = np.cross(dos, axe) * np.sign(np.linalg.det(base))
        r['main' + c] = np.array([pouce, dos, axe]).T @ base
        # La torsion du poignet se répartit le long de l'avant-bras.
        r0 = viser(r['bras' + c] @ (j['main' + c] - j['avant' + c]), g['poignet']) @ r['bras' + c]
        a = unite(g['poignet'])
        u0, u1 = (x - a * (x @ a) for x in (r0 @ base[0], r['main' + c] @ base[0]))
        tord = math.degrees(math.atan2(np.cross(u0, u1) @ a, u0 @ u1))
        r['avant' + c], r['avantV' + c] = tourner(a, tord * 0.25) @ r0, tourner(a, tord * 0.7) @ r0
        r['cuisse' + c] = r['cuisseV' + c] = viser(j['tibia' + c] - j['cuisse' + c], g['genou'])
        r['tibia' + c] = viser(j['pied' + c] - j['tibia' + c], g['cheville'])
        r['pied' + c] = r['orteils' + c] = tourner(X, -6)
    return Pose(C, r, (0, 0.09, 0.63))


pose = asseoir()
R, P = pose.etape()
moyen = C.poids[C.faces].mean(1)
part = lambda *noms: moyen[:, [INDICE[n] for n in noms]].sum(1)
seul = lambda ob, **p: melanger_poids(**{k: np.full(len(ob.data.vertices), x) for k, x in p.items()})

# ---------- peau : tête et mains ----------
A = j['tete'] + [0, 0.001, 0.049]  # centre du crâne
# Limite entre le front (ou la tempe, l'oreille, la nuque) et les cheveux : hauteur selon la profondeur.
LISIERE = (np.array([-0.150, -0.143, -0.125, -0.108, -0.098, -0.088, -0.078, -0.066, -0.052, -0.037, -0.025, -0.010, 0.010, 0.030, 0.050]),
           np.array([1.697, 1.694, 1.691, 1.683, 1.662, 1.636, 1.612, 1.612, 1.637, 1.622, 1.592, 1.566, 1.545, 1.532, 1.526]))


def cheveux_ici(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    oreille = marche(0.0745, 0.0775, x) * marche(1.572, 1.580, z) * marche(1.644, 1.636, z) * marche(-0.076, -0.066, y) * marche(-0.014, -0.024, y)
    bord = z - np.interp(y, *LISIERE)
    return marche(-0.002, 0.003, bord) * (1 - oreille), bord


def volume_cheveux(v, masque, bord):
    """Épaisseur de la chevelure sous les mèches, en mètres."""
    q = v - A
    tour = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2]))
    haut = np.interp(tour, [0, 30, 60, 90, 180], [1.0, 0.95, 0.62, 0.40, 0.22])
    rond = np.sqrt(1 - (1 - np.clip(bord / 0.030, 0, 1)) ** 2)
    return masque * (0.0004 + 0.0125 * haut * rond)


def trait(p, pts, largeur):
    return ligne(p, pts, largeur)


def decor_tete(v, w, n):
    """Cheveux, lèvres, sourcils et rides d'expression."""
    x, y, z = v.T
    ax = np.abs(x)
    masque, bord = cheveux_ici(v)
    masque = masque * np.clip(w[:, INDICE['tete']] + w[:, INDICE['cou']], 0, 1)
    devant = marche(-0.075, -0.100, y)
    f = np.stack([x, z], 1)
    front = sum(k * ligne(f, [(-0.046, h - 0.004), (-0.022, h + 0.0015), (0.0, h - 0.0005), (0.024, h + 0.002), (0.046, h - 0.003)], 0.0011) for h, k in ((1.6600, 0.8), (1.6690, 1.0), (1.6785, 0.8)))
    lat = np.stack([ax, z], 1)
    pattes = sum(ligne(lat, pts, 0.0009) for pts in ([(0.0500, 1.6215), (0.0580, 1.6290), (0.0650, 1.6350)], [(0.0505, 1.6190), (0.0600, 1.6205), (0.0680, 1.6225)], [(0.0500, 1.6165), (0.0580, 1.6120), (0.0640, 1.6060)]))
    cernes = sum(k * ligne(lat, pts, 0.0012) for k, pts in ((1.0, [(0.0165, 1.6085), (0.0240, 1.6010), (0.0340, 1.5985), (0.0440, 1.6025)]), (0.6, [(0.0200, 1.6010), (0.0290, 1.5940), (0.0400, 1.5945)])))
    glabelle = ligne(lat, [(0.0055, 1.6400), (0.0065, 1.6500)], 0.0010)
    cou_ = marche(1.535, 1.525, z) * np.exp(-(((z - 1.500 + 6 * x ** 2) / 0.0020) ** 2)) * marche(-0.02, -0.05, y)
    rides = devant * (front + 0.8 * pattes + 0.7 * cernes + 0.6 * glabelle) + 0.7 * cou_
    levres = np.exp(-((ax / 0.0290) ** 4 + ((z - 1.5535 - 0.0030 * (ax / 0.027) ** 2) / 0.0110) ** 4)) * marche(-0.115, -0.125, y)
    q = v - A
    r = np.hypot(q[:, 0], q[:, 2]).clip(1e-4)
    h = volume_cheveux(v, masque, bord) - 0.00065 * np.clip(rides, 0, 1.2) * (1 - masque)
    return dict(cheveux=masque, bord=bord, levres=levres, rides=np.clip(rides, 0, 1), sourcil=sourcils_peints(v), main=np.zeros(len(v)), tx=q[:, 0] / r, tz=q[:, 2] / r, relief=h)


def decor_mains(v, w, n):
    ve = muscles.veines(C, v, n, w, 1.35)
    zeros = np.zeros(len(v))
    return dict(cheveux=zeros, bord=zeros - 1, levres=zeros, rides=zeros, sourcil=zeros, main=zeros + 1, tx=zeros, tz=zeros, veine=np.clip(ve / 0.0014, 0, 1), relief=ve)


def points_sourcils(nombre=60000):
    """Où poussent les sourcils : des points tirés au hasard sur leur maille, là où leur image n'est pas transparente."""
    _, t, p = C.accessoire(F['sourcils'])
    alpha = np.asarray(Image.open(TEX + F['sourcils'] + '.png').convert('RGBA'))[..., 3] / 255
    return poils.semer(t, p, alpha, nombre, 0.55)


def sourcils_peints(v):
    """La peau sous les sourcils est déjà brune : sans cela, leurs poils paraîtraient clairsemés."""
    pres = (v[:, 2] > 1.61) & (v[:, 2] < 1.69) & (v[:, 1] < -0.09)
    pts = points_sourcils()
    arbre = KDTree(len(pts))
    for i, q in enumerate(pts):
        arbre.insert(q, i)
    arbre.balance()
    d = np.zeros(len(v))
    d[pres] = [marche(0.0040, 0.0010, np.array(arbre.find(q)[2])) for q in v[pres]]
    return d


tete_ = (C.centres[:, 2] > j['cou'][2] - 0.055) & (np.abs(C.centres[:, 0]) < 0.115)
leger, detail, W, ids = detailler(C, tete_, 'peau', 3, 0.30, 0.6, decor=decor_tete)
deplacer(leger, points(leger) + normales_ob(leger) * volume_cheveux(C.v[ids], *cheveux_ici(C.v[ids]))[:, None])
proche = np.min([np.linalg.norm(C.centres - (j['main' + c] * 0.72 + j['avant' + c] * 0.28), axis=1) + (np.sign(C.centres[:, 0]) != s) for c, s in COTES], 0)
mains_ = (part('mainG', 'mainD') > 0.5) | ((part('mainG', 'mainD', 'avantVG', 'avantVD') > 0.5) & (proche < 0.075))
m_leger, m_detail, m_W, _ = detailler(C, mains_, 'mains', 3, 0.45, 0.7, decor=decor_mains)
base_m = points(m_leger)
modifier(m_leger, 'DECIMATE', ratio=0.55)
dit('peau', len(leger.data.polygons), 'mains', len(m_leger.data.polygons))

oeil_m, oeil_t, oeil_p = C.accessoire('eyes_low-poly')
yeux = maillage('yeux', oeil_p, oeil_t['faceSizes'], oeil_t['faceVerts'], oeil_t['uvs'], oeil_t['faceUVs'])
DENTS = 'teeth_teeth_shape03'
_, dent_t, dent_p = C.accessoire(DENTS)
dents = maillage('dents', dent_p, dent_t['faceSizes'], dent_t['faceVerts'], dent_t['uvs'], dent_t['faceUVs'])


# ---------- cheveux : raie à gauche, frange peignée vers la droite, un peu longs sur les côtés ----------
RAIE = 0.034
oreilles = (np.abs(C.centres[:, 0]) > 0.0755) & (C.centres[:, 2] > 1.560) & (C.centres[:, 2] < 1.655)
coiffe = BVHTree.FromPolygons(points(leger).tolist(), [list(p.vertices) for p, o in zip(leger.data.polygons, oreilles[tete_]) if not o])  # les mèches passent par-dessus les oreilles


def flux(p):
    """Direction du peigne en chaque point du crâne."""
    x, y, z = p - A
    y += 0.040
    dessus = marche(0.030, 0.072, z)
    front = marche(-0.070, -0.098, y) * marche(0.088, 0.060, z)
    sens = 1 if x > RAIE else -1
    d_dessus = np.array([sens * 0.9, np.interp(y, [-0.11, -0.04, 0.02, 0.07], [-0.80, -0.35, 0.30, 0.95]), -0.35])
    d_front = np.array([-0.86 if x < RAIE + 0.012 else 0.55, 0.0, -0.62])
    d_cote = np.array([0.0, np.interp(y, [-0.10, -0.05, 0.02, 0.06], [0.10, 0.42, 0.28, 0.0]), -1.0])
    d_arriere = np.array([-x * 3.0, 0.0, -1.0])
    arriere = marche(0.045, 0.080, y)
    bas = d_cote * (1 - arriere) + d_arriere * arriere
    return (d_dessus * dessus + bas * (1 - dessus)) * (1 - front) + d_front * front


def semis(nombre, garde):
    """Points répartis sur le crâne, du plus bas au plus haut, là où `garde` le veut."""
    k = np.arange(nombre) + 0.5
    z, a = 1 - 2 * k / nombre, np.pi * (1 + 5 ** 0.5) * k
    d = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
    lieux = []
    for q in d:
        l = coiffe.ray_cast(Vector(A + q * 0.35), Vector(-q), 0.35)[0]
        if l is not None:
            lieux.append(l)
    lieux = np.array(lieux)
    lieux = lieux[garde(lieux)]
    return lieux[np.argsort(lieux[:, 2])]


BRUN, CLAIR, GRIS = (54, 39, 28), (116, 88, 64), (150, 140, 128)
P2 = poils.atlas(SORTIE + 'hawking-poils.png', 1024, {
    'meche': (poils.brins(320, 716, 560, 41, BRUN, CLAIR, epaisseur=(0.8, 1.5), effile=0.60, ondule=0.035, contraste=0.45, regroupe=0.25, flou=0.55, depart=0.16, gris=(GRIS, 0.16)), (0.0, 0.0, 0.32, 0.70)),
    'epi': (poils.brins(224, 716, 150, 43, BRUN, CLAIR, epaisseur=(0.8, 1.4), effile=0.45, ondule=0.07, contraste=0.45, regroupe=0.60, flou=0.95, depart=0.18, gris=(GRIS, 0.22)), (0.34, 0.0, 0.22, 0.70)),
    'sourcils': (poils.teinter(Image.open(TEX + F['sourcils'] + '.png'), (112, 90, 70)), (0.0, 0.73, 0.5, 0.25)),
    'cils': (Image.open(TEX + 'eyelashes_eyelashes01.png'), (0.52, 0.73, 0.46, 0.23)),
})
alea = np.random.default_rng(8)


def chevelure():
    rubans = []

    def planter(lieux, large, long_, monte, case, segments=6):
        for p in lieux:
            q = p - A
            l = long_(q) * alea.uniform(0.85, 1.18)
            chemin, dehors = poils.pousser(coiffe, p, flux, l, monte(q) * alea.uniform(0.6, 1.3), segments)
            t = np.linspace(0, 1, segments + 1)
            rubans.append(poils.ruban(chemin, dehors, large * alea.uniform(0.8, 1.25) * np.interp(t, [0, 0.15, 0.7, 1], [0.75, 1.0, 0.95, 0.45]), P2[case], 0.10, 1))

    masque = lambda q: cheveux_ici(q)[0] > 0.6
    def longueur(q):
        l = np.interp(q[2], [-0.09, -0.03, 0.03, 0.07], [0.036, 0.054, 0.072, 0.095])
        tempe = marche(0.058, 0.070, abs(q[0])) * marche(0.035, 0.015, q[1]) * marche(-0.055, -0.040, q[1])  # devant et sur l'oreille : coupé à mi-hauteur
        l = l * (1 - tempe) + max(0.020, q[2] + 0.022) * tempe
        patte = marche(0.040, 0.055, abs(q[0])) * marche(-0.040, -0.060, q[1])  # tempes : rien ne tombe sur la joue
        return min(l, max(0.018, q[2] + 0.030)) if patte > 0.3 else l
    epais = lambda q: np.interp(q[2], [-0.09, 0.0, 0.05, 0.08], [0.0022, 0.0034, 0.0048, 0.0058])
    planter(semis(560, masque), 0.0300, longueur, epais, 'meche', 5)
    # Frange : elle part de la raie et balaie le front, des mèches les plus lointaines aux plus proches de la raie.
    def rangee(x0, x1, nombre):
        l = [coiffe.ray_cast(Vector((alea.uniform(x0, x1), alea.uniform(-0.140, -0.095), 1.80)), Vector((0, 0, -1)), 0.3)[0] for _ in range(nombre)]
        return np.array([q for q in l if q is not None])
    fr = rangee(-0.044, RAIE + 0.002, 32)
    planter(fr[np.argsort(fr[:, 0])], 0.0260, lambda q: np.interp(q[0], [-0.055, -0.035, -0.005], [0.040, 0.066, 0.088]), lambda q: 0.0070, 'meche', 7)
    planter(rangee(-0.030, RAIE, 16), 0.0120, lambda q: alea.uniform(0.070, 0.098), lambda q: 0.0095, 'epi', 7)
    planter(rangee(RAIE + 0.002, RAIE + 0.018, 9), 0.0230, lambda q: 0.060, lambda q: 0.0060, 'meche', 5)
    # Quelques épis fins sur le dessus et les côtés.
    planter(semis(230, lambda q: masque(q) & (q[:, 2] > A[2] - 0.03)), 0.0130, longueur, lambda q: epais(q) * 1.25, 'epi', 5)
    return rubans


rubans = chevelure()
objs = [poils.assembler(rubans, 'meches')]
for f_, nom in ((F['sourcils'], 'sourcils'), ('eyelashes_eyelashes01', 'cils')):
    _, t_, p_ = C.accessoire(f_)
    objs.append(poils.rattacher(maillage(nom, p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs']), P2[nom]))
dit('cheveux', [len(o.data.polygons) for o in objs])


# ---------- lunettes : monture fine en métal ----------
def tube(chemin, rayon, cotes=8, ferme=False):
    """Fil de métal le long d'un chemin. Renvoie sommets et faces."""
    p = np.asarray(chemin, float)
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0) if ferme else np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    e = np.cross(t, (0.31, 0.17, 0.93))
    e /= np.linalg.norm(e, axis=1, keepdims=True)
    f = np.cross(t, e)
    a = np.linspace(0, 2 * np.pi, cotes, endpoint=False)
    v = p[:, None] + (e[:, None] * np.cos(a)[None, :, None] + f[:, None] * np.sin(a)[None, :, None]) * np.broadcast_to(np.asarray(rayon, float), len(p))[:, None, None]
    n = len(p)
    rangs = range(n if ferme else n - 1)
    faces = [[i * cotes + k, i * cotes + (k + 1) % cotes, (i + 1) % n * cotes + (k + 1) % cotes, (i + 1) % n * cotes + k] for i in rangs for k in range(cotes)]
    return v.reshape(-1, 3), faces


def reunir(morceaux, nom):
    v, f = [], []
    for v_, f_ in morceaux:
        f += [[i + sum(map(len, v)) for i in g] for g in f_]
        v.append(np.asarray(v_, float))
    return maillage(nom, np.concatenate(v), np.array([len(g) for g in f]), np.concatenate([np.array(g) for g in f]))


OEIL = np.array([0.0315, 0, 1.6195])
verre_y = lambda x: -0.1600 + 2.4 * np.maximum(np.abs(x) - 0.012, 0) ** 2 + 0.05 * np.maximum(np.abs(x) - 0.05, 0)


def contour(cote, n, retrait=0.0):
    """Bord d'un verre : rectangle aux coins très arrondis, un peu plus étroit en bas."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    e = 2 / 3.4
    u, h = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** e, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** e
    x = cote * (OEIL[0] + (0.0262 - retrait) * u * (1 + 0.05 * h) + 0.0008)
    return np.stack([x, verre_y(x) - 0.004 * h, OEIL[2] - 0.0030 + (0.0186 - retrait) * h], 1)


def branche(cote, n):
    """De la charnière au-dessus de l'oreille, puis derrière elle."""
    y = np.array([-0.1555, -0.1500, -0.1300, -0.1050, -0.0800, -0.0620, -0.0500, -0.0400, -0.0320, -0.0270])
    z = np.array([1.6270, 1.6275, 1.6285, 1.6300, 1.6325, 1.6345, 1.6350, 1.6300, 1.6200, 1.6100])
    x = []
    for y_, z_ in zip(y, z):
        l = C.arbre.ray_cast(Vector((cote * 0.2, y_, z_)), Vector((-cote, 0, 0)), 0.2)[0]
        x.append(abs(l.x) + 0.0022 if l is not None else 0.06)
    x = np.array(x)
    x[:2] = 0.0605, 0.0625
    x[2:7] = np.maximum(x[2:7], np.interp(y[2:7], [-0.150, -0.050], [0.0630, 0.0700]))
    x[7:] = np.minimum(x[7:], x[6])
    s = np.linspace(0, 1, n)
    k = np.linspace(0, 1, len(y))
    return np.stack([cote * np.interp(s, k, x), np.interp(s, k, y), np.interp(s, k, z)], 1)


def monture(fin):
    n, c = (72, 10) if fin else (26, 5)
    parts = [tube(contour(s, n), 0.00125, c, True) for s in (1, -1)]
    t = np.linspace(-1, 1, 15 if fin else 6)
    pont = np.stack([0.0072 * t, verre_y(0) - 0.0022 * (1 - t ** 2), OEIL[2] + 0.0060 + 0.0022 * (1 - t ** 2)], 1)
    parts.append(tube(pont, 0.00115, c))
    for s in (1, -1):
        b = branche(s, 40 if fin else 12)
        parts.append(tube(b, np.interp(np.linspace(0, 1, len(b)), [0, 0.6, 0.75, 1], [0.0012, 0.0011, 0.0021, 0.0021]), c))
        coin = np.array([s * 0.0578, verre_y(0.0578) + 0.0005, 1.6262])
        parts.append(tube(np.array([coin, (coin + b[0]) / 2, b[0]]), 0.0014, c))
        plaquette = np.array([[s * 0.0100, -0.1480, 1.6090], [s * 0.0105, -0.1530, 1.6140], [s * 0.0085, -0.1575, 1.6170]])
        parts.append(tube(plaquette, 0.0008, c))
    return reunir(parts, 'monture' + ('' if fin else '-leger'))


def verres():
    v, f = [], []
    for s in (1, -1):
        c = contour(s, 24, 0.0010)
        b = len(v)
        centre = c.mean(0)
        centre[1] -= 0.0012
        v += [centre, *c]
        f += [[b, b + 1 + k, b + 1 + (k + 1) % 24][::-s] for k in range(24)]
    ob = maillage('verres', np.array(v), np.full(len(f), 3), np.array(f).ravel())
    ob.data.uv_layers.new(name='atlas')
    return ob


lun_d, lun_l, verre = monture(True), monture(False), verres()

# ---------- costume ----------
_, tc, pc = C.accessoire('outfit_male_elegantsuit01')
tc = {k: np.array(v).astype(np.int64) if k != 'uvs' else np.array(v, float).reshape(-1, 2) for k, v in tc.items()}
debut = np.concatenate([[0], np.cumsum(tc['faceSizes'])[:-1]])


def ilots_costume():
    """Numéro du morceau de patron de chaque face."""
    par = np.arange(len(tc['uvs']))

    def racine(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for d, k in zip(debut, tc['faceSizes']):
        for q in range(1, k):
            a, b = racine(tc['faceUVs'][d]), racine(tc['faceUVs'][d + q])
            if a != b:
                par[a] = b
    return np.unique([racine(a) for a in tc['faceUVs'][debut]], return_inverse=True)[1]


PATRON = dict(pantalon=[0, 1], devant=[2, 21], dos=[3], manches=[10, 11, 14, 15], boutons=[4, 5, 6, 7, 8, 9, 20, 22], poignets=[12, 13, 16, 17], chemise=[18], col=[19])
num = ilots_costume()


def morceaux(noms, nom):
    """Pièces du costume, debout. Chaque nom devient un attribut : 1 sur les points de cette pièce."""
    garde = np.isin(num, sum((PATRON[n] for n in noms), []))
    if nom == 'pantalon':  # ce que la veste cache
        garde &= np.array([pc[tc['faceVerts'][d:d + k], 2].max() for d, k in zip(debut, tc['faceSizes'])]) < 1.035
    tailles = tc['faceSizes'][garde]
    coins = np.concatenate([np.arange(d, d + k) for d, k in zip(debut[garde], tailles)])
    u, inv = np.unique(tc['faceVerts'][coins], return_inverse=True)
    ob = maillage(nom, pc[u], tailles, inv, tc['uvs'], tc['faceUVs'][coins])
    for n in noms:
        z = np.zeros(len(u))
        z[inv[np.repeat(np.isin(num[garde], PATRON[n]), tailles)]] = 1
        attribut(ob, n, z)
    return ob


ASSISE, SIEGE_ARRIERE = 0.552, 0.235  # dessus du coussin ; le dossier commence là, puis s'incline
dossier = lambda z: SIEGE_ARRIERE + 0.115 * (z - 0.60)


def ecraser(v, veste):
    """L'étoffe s'aplatit contre le coussin et le dossier."""
    v = v.copy()
    pres = marche(-0.30, -0.26, v[:, 1])
    v[:, 2] = np.where(v[:, 2] < ASSISE, v[:, 2] * (1 - pres) + ASSISE * pres, v[:, 2])
    v[:, 1] = np.where(v[:, 2] > 0.5, np.minimum(v[:, 1], dossier(v[:, 2])), v[:, 1])
    return v


def habiller_assis(ob, niveaux, epingle, gonfle, sans_bras, passes, **reglages):
    """Vêtement cousu debout, porté assis, puis qui retombe. Le résultat est gardé d'une fois sur l'autre."""
    w = lisser(C.poids_proches(points(ob)), voisins(ob), passes, 0.5)
    w /= w.sum(1, keepdims=True)
    leger = copie(ob, ob.name + '-leger')
    for k in range(len(OS)):
        attribut(ob, 'w%d' % k, w[:, k])
    subdiviser(ob, niveaux)
    v = points(ob)
    attribut(ob, 'vz', v[:, 2])
    fichier = SORTIE + f'hawking-{ob.name}.npz'
    if os.path.exists(fichier) and 'simuler' not in sys.argv and len(np.load(fichier)['v']) == len(v):
        deplacer(ob, np.load(fichier)['v'])
    else:
        wd = np.stack([lire_attribut(ob, 'w%d' % k) for k in range(len(OS))], 1)
        corps = copie(nu, 'obstacle')
        deplacer(corps, points(nu) + normales_ob(nu) * gonfle)
        bras = part(*[n + c for n in (('bras', 'brasV', 'avant', 'avantV', 'main') if sans_bras else ('avant', 'avantV', 'main')) for c in 'GD']) > 0.35
        retirer_faces(corps, bras)
        relacher(ob, pose.suivre(v, wd), corps, epingle(v, lambda n: lire_attribut(ob, n)), 40, qualite=7, **reglages)
        net = retirer_faces(copie(nu, 'net'), part(*[n + c for n in (('bras', 'brasV', 'avant', 'avantV', 'main') if sans_bras else ('main',)) for c in 'GD']) > 0.35)
        sortir(ob, net, 0.004 + gonfle * 0.5)
        if sans_bras:
            sortir(ob, cha_d, 0.008, 8)
        for o in (corps, net):
            bpy.data.objects.remove(o)
        deplacer(ob, lisser(ecraser(points(ob), not sans_bras), voisins(ob), 2, 0.4))
        np.savez(fichier, v=points(ob))
        dit(ob.name, 'simulé', len(v))
    nl = len(leger.data.vertices)
    deplacer(leger, points(ob)[:nl])  # la subdivision garde les points d'origine en tête
    return leger, w


def face_de(ob, nom):
    """Faces dont tous les points portent l'attribut `nom`."""
    a = lire_attribut(ob, nom) > 0.5
    return np.array([a[list(p.vertices)].all() for p in ob.data.polygons])


def ouverture(v):
    """Revers et bord de la veste : ils restent en place sur la chemise."""
    return marche(0.115, 0.075, np.abs(v[:, 0]) - 0.55 * (v[:, 2] - 1.12)) * marche(1.08, 1.14, v[:, 2]) * marche(0, -0.04, v[:, 1])


pieces = [
    Piece('peau', detail, leger, W, densite=2.0, peau=1 - 0.9 * cheveux_ici(C.v[ids])[0], uv_source=True, saillie=0.010),
    Piece('mains', m_detail, m_leger, None, densite=1.0, peau=1, uv_source=True, saillie=0.006),
    Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.9, peau=0.35, uv_source=True, saillie=0.002, ombre=0.6),
    Piece('dents', copie(dents, 'dents-detail'), dents, seul(dents, tete=1), 0.8, peau=0, uv_source=True, saillie=0.002, ombre=0.3),
    Piece('monture', lun_d, lun_l, seul(lun_l, tete=1), 1.6, saillie=0.0012, ombre=0.5),
]
poils_p = [Piece(o.name, o, o, seul(o, tete=1)) for o in objs]
modifier(dents, 'DECIMATE', ratio=0.16)
pieces[3].poids = seul(dents, tete=1)
pieces[1].poids = C.poids_proches(points(m_leger))
verres_p = Piece('verres', verre, verre, seul(verre, tete=1))

if not VISAGE:
    nu, _ = C.region(np.ones(len(C.faces), bool), 'corps')
    deplacer(nu, pose.suivre(C.v, C.poids))
    # Chaussures, déjà à leur place : le pantalon retombe dessus.
    _, ts, ps = C.accessoire('shoes_shoes01')
    chaussures = maillage('chaussures', ps, ts['faceSizes'], ts['faceVerts'], ts['uvs'], ts['faceUVs'])
    tige_ = np.array([ps[list(p.vertices), 2].mean() for p in chaussures.data.polygons])
    retirer_faces(chaussures, tige_ > 0.118)  # la chaussette disparaît sous le pantalon
    cha_d = copie(chaussures, 'chaussures-detail')
    subdiviser(cha_d, 2)
    pieds = lambda ob: melanger_poids(**{'pied' + c: (points(ob)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    modifier(chaussures, 'DECIMATE', ratio=0.5)
    for ob in (cha_d, chaussures):
        deplacer(ob, pose.suivre(points(ob), pieds(ob)))

    pantalon = morceaux(['pantalon'], 'pantalon')
    pan_l, pan_w = habiller_assis(pantalon, 2, lambda v, a: marche(0.95, 1.0, v[:, 2]), 0.0, True, 10, retrait=-0.03, pliure=0.35, raideur=14, masse=0.18)
    NOMS = ['devant', 'dos', 'manches', 'boutons', 'poignets', 'chemise', 'col']
    veste = morceaux(NOMS, 'veste')
    epingle = lambda v, a: np.clip(np.maximum.reduce([a('chemise'), a('col'), a('poignets'), a('boutons'), ouverture(v), marche(1.32, 1.42, v[:, 2]), a('manches')]), 0, 1)
    ves_l, ves_w = habiller_assis(veste, 1, epingle, 0.008, False, 16, retrait=-0.02, pliure=0.8, raideur=16, masse=0.22)
    bpy.data.objects.remove(nu)
    sous = BVHTree.FromObject(pantalon, bpy.context.evaluated_depsgraph_get())
    for ob in (cha_d, chaussures):  # le cuir caché sous l'ourlet
        retirer_faces(ob, np.array([sous.ray_cast(p.center + p.normal * 0.0005, p.normal, 0.09)[0] is not None and p.center.z > 0.140 for p in ob.data.polygons]))
    cha_w = melanger_poids(**{'pied' + c: (points(chaussures)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    for ob in (pantalon, veste):
        subdiviser(ob, 1)
    pieces += [Piece('veste', veste, ves_l, ves_w, 1.0, uv_source=True, saillie=0.010), Piece('pantalon', pantalon, pan_l, pan_w, 0.62, uv_source=True, saillie=0.010),
               Piece('chaussures', cha_d, chaussures, cha_w, 0.55, uv_source=True, saillie=0.006)]

    # Ceinture du fauteuil, sanglée sur les cuisses.
    def ceinture(pas, rangs):
        # Dessus de l'habit, vu de l'extérieur : la sangle le suit d'une hanche à l'autre.
        o, haut = np.array([0, 0.055, 0.630]), unite((0, -0.62, 0.78))
        travers = np.cross(X, haut)
        tronc = retirer_faces(copie(ves_l, 'tronc'), face_de(ves_l, 'manches') | face_de(ves_l, 'poignets'))
        habit = [BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get()) for ob in (tronc, pantalon)]
        bpy.data.objects.remove(tronc)
        v = []
        for d in np.linspace(-0.0225, 0.0225, rangs):
            rang = []
            for a in np.linspace(math.radians(-4), math.radians(184), pas):
                dir_ = X * math.cos(a) + haut * math.sin(a)
                q = o + travers * d
                r = max([(np.array(l[0]) - q) @ dir_ for l in (h.ray_cast(Vector(q + dir_ * 0.40), Vector(-dir_), 0.40) for h in habit) if l[0] is not None] or [0.17])
                rang.append(r)
            v.append(rang)
        r = np.array(v)
        for _ in range(3):  # une sangle tendue passe au-dessus des creux
            doux = r.copy()
            for _ in range(14):
                doux[:, 1:-1] = doux[:, 1:-1] * 0.5 + 0.25 * (doux[:, 2:] + doux[:, :-2])
            r = np.maximum(r, doux)
        r = r.max(0, keepdims=True) * 0.6 + r * 0.4 + 0.0035
        a = np.linspace(math.radians(-4), math.radians(184), pas)
        dirs = X[None] * np.cos(a)[:, None] + haut[None] * np.sin(a)[:, None]
        lignes = [o + travers * d + dirs * r[i][:, None] for i, d in enumerate(np.linspace(-0.0225, 0.0225, rangs))]
        lignes = [lignes[0] - dirs * 0.0030] + lignes + [lignes[-1] - dirs * 0.0030]
        q = np.array(lignes)
        nb = len(q)
        f = [[i * pas + k, i * pas + k + 1, (i + 1) * pas + k + 1, (i + 1) * pas + k] for i in range(nb - 1) for k in range(pas - 1)]
        ob = tenues.orienter_dehors(maillage('ceinture', q.reshape(-1, 3), np.full(len(f), 4), np.array(f).ravel()), o)
        attribut(ob, 'long', np.tile(a, nb))
        attribut(ob, 'large', np.repeat(np.array([-0.0235, *np.linspace(-0.0225, 0.0225, rangs), 0.0235]), pas))
        k = int(pas * 0.40)
        return ob, q[nb // 2, k], unite(dirs[k]), travers

    cei_d, lieu, dehors, travers = ceinture(160, 9)
    cei_l = ceinture(34, 3)[0]
    pieces.append(Piece('ceinture', cei_d, cei_l, seul(cei_l, bassin=1), 0.8, saillie=0.006))

    def boucle(fin):
        long_ = unite(np.cross(travers, dehors))
        l = lambda q: np.stack([(q - lieu) @ long_, (q - lieu) @ travers, (q - lieu) @ dehors], 1)
        f = lambda q: np.minimum(np.maximum(boite(l(q), (0, 0, 0.004), (0.026, 0.029, 0.0065), 0.004), 0.0015 - np.linalg.norm((l(q) - [0.0, 0, 0.0145]) * [1, 1, 1.6], axis=1) + 0.0055), boite(l(q), (0, 0, 0.0080), (0.0105, 0.0125, 0.0035), 0.0028))
        ob = surface(f, lieu - 0.045, lieu + 0.045, 0.0011 if fin else 0.0030, 'boucle' + ('' if fin else '-leger'))
        q = l(points(ob))
        attribut(ob, 'bouton', marche(0.0002, -0.0004, boite(q, (0, 0, 0.0080), (0.0112, 0.0132, 0.0060), 0.0028)))
        return ob
    bou_d, bou_l = boucle(True), boucle(False)
    modifier(bou_l, 'DECIMATE', ratio=0.30)
    pieces.append(Piece('boucle', bou_d, bou_l, seul(bou_l, bassin=1), 1.2, saillie=0.004))
    dit('costume', len(ves_l.data.polygons), len(pan_l.data.polygons), 'chaussures', len(chaussures.data.polygons))


# ---------- matières ----------
def masque_cravate():
    """Contour de la cravate sur le patron du costume (image de 2048 points de côté)."""
    bord_ = [(372, 655), (480, 588), (546, 610), (562, 690), (556, 765), (540, 806), (492, 850), (480, 925), (442, 1040), (402, 1130), (302, 1255), (236, 1345), (150, 1440),
             (170, 1280), (194, 1170), (212, 1030), (220, 985), (262, 930), (320, 800), (316, 745), (336, 690)]
    im = Image.new('L', (4096, 4096), 0)
    ImageDraw.Draw(im).polygon([(1400 + x / 2, 40 + y / 2) for x, y in bord_], fill=255)
    im.resize((2048, 2048), Image.LANCZOS).save(SORTIE + 'motif-cravate.png')


masque_cravate()


def matieres(P_):
    out = {}
    for nom in ('peau', 'mains'):
        m = Matiere(nom)
        tex, _ = m.image(PEAU, uv='source')
        ride, _ = m.image(RIDES, couleur=False, uv='source')
        vx, vy, vz, main = m.attr('vx'), m.attr('vy'), m.attr('vz'), m.attr('main')
        c = m.nuance(tex, m.bruit(11, 4) * 0.18 + 0.82)
        c = m.fois(c, m.mel(P_['peau'], P_['mains'], main))
        # Teint vivant : joues, nez et oreilles plus rouges, quelques taches de soleil.
        rose = m.bruit(26, 4, 0.6).seuil(0.42, 0.70) * 0.5 + 0.18
        c = m.mel(c, m.fois(c, (1.05, 0.80, 0.75)), rose * 0.50)
        c = m.mel(c, m.fois(c, (0.70, 0.55, 0.42)), m.cellules(26).seuil(0.085, 0.055) * m.bruit(9, 3).seuil(0.48, 0.60) * 0.40)
        c = m.mel(c, m.fois(c, (0.66, 0.46, 0.40)), m.attr('creux') * 0.45 + m.attr('rides') * 0.42)
        c = m.mel(c, m.fois(c, (0.74, 0.80, 0.92)), (m.attr('veine') * 0.5 if nom == 'mains' else m.v(0)))
        levres, cheveux = m.attr('levres'), m.attr('cheveux')
        c = m.mel(c, m.fois(c, (0.88, 0.60, 0.58)), levres * 0.65)
        # Cuir chevelu : des brins qui descendent du sommet, presque entièrement recouverts par les mèches.
        dessus = lambda k, l: m.vec(vy * k, m.attr('tx') * l, m.attr('tz') * l)  # peignés de la raie vers les côtés
        nuque = lambda k, l: m.vec(vx * k, vz * l, 7.0)
        t_ = vy.seuil(0.010, 0.030)
        brin = m.bruit(1, 4, 0.6, dessus(620, 0.8)) * (m.v(1) - t_) + m.bruit(1, 4, 0.6, nuque(620, 9)) * t_
        fin = m.bruit(1, 2, 0.6, dessus(1900, 1.2)) * (m.v(1) - t_) + m.bruit(1, 2, 0.6, nuque(1900, 14)) * t_
        c_cheveux = m.mel(P_['cheveux'][0], P_['cheveux'][1], (brin * 0.55 + fin * 0.45).seuil(0.38, 0.72) * 0.9)
        racine = (m.attr('bord') + (fin - 0.5) * 0.014).seuil(-0.0020, 0.0060)
        c = m.mel(c, c_cheveux, cheveux * racine * 0.94)
        poil = m.bruit(1, 2, 0.75, m.vec(vx * 620, vy * 620, vz * 210))
        c = m.mel(c, m.nuance(P_['cheveux'][0], poil * 1.6 + 0.9), m.attr('sourcil') * (poil.seuil(0.25, 0.60) * 0.18 + 0.12))
        rug = m.v(0.48) - levres * 0.12 + m.attr('creux') * 0.06 + (m.bruit(240, 2) - 0.5) * 0.12
        rug = rug * (m.v(1) - cheveux) + (m.v(0.50) - brin * 0.10) * cheveux
        pores = m.bruit(760, 2, 0.6) * 0.5 + m.cellules(430) * 0.5
        haut = (m.v(1) - cheveux) * (pores * 0.10 + m.bruit(150, 3) * 0.12 + ride * 1.5 - 0.75) + cheveux * (brin * 1.5 + fin * 0.7)
        out[nom] = m.finir(c, rug, 0, haut, 0.0011, sss=0.10)

    m = Matiere('yeux')
    tex, _ = m.image(F['yeux'], uv='source')
    out['yeux'] = m.finir(m.fois(m.mel(tex, m.vec(tex, tex, tex), 0.45), (0.92, 0.88, 0.86)), 0.07)  # bleu-gris
    m = Matiere('dents')
    tex, _ = m.image(DENTS + '.png', uv='source')
    out['dents'] = m.finir(m.fois(m.nuance(tex, 1.0), (1.0, 0.95, 0.86)), 0.2)
    m = Matiere('monture')
    out['monture'] = m.finir(m.nuance(P_['monture'], m.bruit(160, 3) * 0.2 + 0.88), 0.26, 1.0)

    # Laine peignée : fils fins et réguliers, un peu chinés ; le patron du costume donne le sens de l'étoffe.
    def laine(m, teinte, chine):
        u = m.noeud('ShaderNodeUVMap', uv_map='source')
        s = m.noeud('ShaderNodeSeparateXYZ')
        m.arbre.links.new(u.outputs[0], s.inputs[0])
        a, b = X_(m, s.outputs[0]), X_(m, s.outputs[1])
        fil = (a * 3400 + b * 3400).sin() * 0.5 + 0.5
        grain = m.bruit(620, 3, 0.75, m.vec(a, b * 0.45)) * 0.6 + m.bruit(1500, 2, 0.8, m.vec(a, b)) * 0.4
        c = m.nuance(teinte, grain * chine + (1.0 - chine * 0.5) + fil * 0.05)
        c = m.nuance(c, m.bruit(7, 4) * 0.22 + 0.89)
        return c, m.v(0.86) - grain * 0.10, fil * 0.10 + grain * 0.8, a, b

    if VISAGE:
        return out
    m = Matiere('veste')
    c, rug, haut, a, b = laine(m, P_['veste'], 0.75)
    chemise = m.attr('chemise').max(m.attr('col')).max(m.attr('poignets')).seuil(0.4, 0.6)
    soie, _ = m.image(SORTIE + 'motif-cravate.png', couleur=False, uv='source')
    soie = soie.seuil(0.35, 0.65) * chemise
    popeline = (a * 2600).sin() * (b * 2600).sin()
    c = m.mel(c, m.nuance(P_['chemise'], popeline * 0.05 + 0.95), chemise)
    # Cravate de soie semée d'étoiles, comme un ciel.
    ciel = m.vec(a * 1.0, b * 1.0)
    etoile = m.cellules(150, ciel).seuil(0.16, 0.08) * m.bruit(60, 2, 0.5, ciel).seuil(0.40, 0.52)
    voie = m.bruit(24, 5, 0.65, ciel).seuil(0.46, 0.72)
    c_cravate = m.mel(m.mel(P_['cravate'][0], P_['cravate'][1], voie * 0.65), (0.90, 0.92, 1.0), etoile)
    c = m.mel(c, c_cravate, soie)
    bouton = m.attr('boutons').seuil(0.4, 0.6)
    c = m.mel(c, P_['boutons'], bouton)
    rug = rug * (m.v(1) - chemise) + chemise * 0.72
    rug = rug * (m.v(1) - soie) + soie * 0.40
    rug = rug * (m.v(1) - bouton) + bouton * 0.30
    out['veste'] = m.finir(c, rug, 0, haut * (m.v(1) - chemise) * (m.v(1) - bouton) + popeline * chemise * 0.15 * (m.v(1) - soie), 0.0006)

    m = Matiere('pantalon')
    c, rug, haut, a, b = laine(m, P_['pantalon'], 0.60)
    out['pantalon'] = m.finir(c, rug, 0, haut, 0.0006)

    m = Matiere('chaussures')
    tex, _ = m.image('outfit_shoes01.jpg', uv='source')
    gris = tex * 1.0
    c = m.nuance(P_['chaussures'], gris * 4.2 + 0.25)
    out['chaussures'] = m.finir(c, m.v(0.46) - gris * 0.5 + m.bruit(30, 4) * 0.16, 0, gris * 3.0 + m.bruit(420, 3) * 0.12, 0.0008)

    m = Matiere('ceinture')
    long_, large = m.attr('long'), m.attr('large')
    trame = (long_ * 520).sin() * 0.5 + 0.5
    cote = (large * 1700).sin() * 0.5 + 0.5
    lisere = (large.abs() - 0.0165).abs().seuil(0.0018, 0.0010)
    c = m.nuance((0.022, 0.022, 0.025), trame * 0.35 + cote * 0.35 + 0.55)
    c = m.mel(c, (0.16, 0.16, 0.17), lisere * 0.7)
    out['ceinture'] = m.finir(c, 0.62, 0, trame * 0.5 + cote * 0.6, 0.0006)
    m = Matiere('boucle')
    bt = m.attr('bouton').seuil(0.3, 0.7)
    c = m.mel(m.nuance((0.020, 0.020, 0.022), m.bruit(90, 3) * 0.3 + 0.85), (0.55, 0.020, 0.015), bt)
    out['boucle'] = m.finir(c, m.v(0.40) - bt * 0.08, 0, m.bruit(500, 2) * 0.3, 0.0004)
    return out


from nuances import X as X_

CHEVEUX = ((0.020, 0.012, 0.0075), (0.125, 0.080, 0.050))
PALETTES = {
    'couleur': dict(peau=(0.82, 0.70, 0.65), mains=(0.78, 0.62, 0.55), cheveux=CHEVEUX, monture=(0.62, 0.60, 0.56), veste=(0.0225, 0.0265, 0.0370), chemise=(0.52, 0.62, 0.78),
                    cravate=((0.010, 0.016, 0.060), (0.045, 0.050, 0.190)), pantalon=(0.070, 0.073, 0.082), boutons=(0.020, 0.018, 0.017), chaussures=(0.030, 0.021, 0.016)),
    'cible': dict(peau=(0.82, 0.70, 0.65), mains=(0.78, 0.62, 0.55), cheveux=CHEVEUX, monture=(0.70, 0.50, 0.22), veste=(0.088, 0.062, 0.040), chemise=(0.76, 0.72, 0.62),
                  cravate=((0.080, 0.008, 0.012), (0.230, 0.030, 0.035)), pantalon=(0.060, 0.050, 0.042), boutons=(0.070, 0.036, 0.018), chaussures=(0.055, 0.026, 0.014)),
}

# ---------- expressions ----------
accroches = {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01'}
SOURIRE = {'mouth-corner-puller': 0.55, 'mouth-part-later': 0.25, 'mouth-upward-retraction': 0.12, 'eye-left-slit': 0.25, 'eye-right-slit': 0.25}


def penchee(f):
    """Expression calculée debout, tournée comme la tête assise."""
    def g(d):
        e = f(d)
        return sum(d['w'][:, i:i + 1] * (e @ R[n].T) for n, i in INDICE.items() if d['w'][:, i].any())
    return g


morphes = {} if VISAGE or APERCU else {k: penchee(f) for k, f in expressions_visage(C, ids, accroches, plus={'sourire': SOURIRE}).items()}


# ---------- il s'assied ----------
def suivre(ob, poids):
    deplacer(ob, pose.suivre(points(ob), poids))


if not VISAGE:
    for p in pieces[:2]:
        for d in p.detail:
            suivre(d, np.stack([lire_attribut(d, 'w%d' % k) for k in range(len(OS))], 1))
        suivre(p.leger, p.poids)
    for p in pieces[2:5] + poils_p + [verres_p]:
        for ob in {o.name: o for o in p.detail + [p.leger]}.values():
            suivre(ob, seul(ob, tete=1))
    C.j = {**C.j, **P}
    # Points du jeu utiles au fauteuil, qui le reçoit.
    print('assis :', {n: P[n].round(3).tolist() for n in ('bassin', 'torse', 'tete', 'mainG', 'mainD', 'tibiaG', 'piedG')})

if VISAGE:
    c = np.array([0, -0.05, A[2] - 0.010])
    vues = [('face', c + [0, -1.40, 0.02], c, 105, 560, 660), ('trois', c + [-0.95, -1.05, 0.05], c, 105, 560, 660), ('profil', c + [-1.40, -0.02, 0.02], c, 105, 560, 660), ('nuque', c + [0.85, 1.05, 0.10], c, 105, 560, 660)]
elif 'buste' in sys.argv:
    vues = [('buste', (-1.35, -2.2, 1.35), (0, -0.04, 1.10), 80, 900, 900), ('gros', (-0.75, -1.35, 1.38), (-0.02, 0.03, 1.27), 95, 900, 900)]
else:
    vues = [('trois', (-2.6, -3.0, 1.3), (0, -0.05, 0.76), 78, 900, 1000), ('face', (0, -4, 1.1), (0, -0.05, 0.76), 78, 900, 1000), ('profil', (-4, 0, 1.0), (0, -0.15, 0.76), 78, 900, 1000), ('dos', (2.4, 3.2, 1.4), (0, 0, 0.80), 78, 900, 1000)]
if VISAGE or APERCU or 'buste' in sys.argv:
    vitre = matiere('vitre', (0.9, 0.95, 1.0), 0.02)
    b_ = vitre.node_tree.nodes['Principled BSDF']
    b_.inputs['Transmission Weight'].default_value, b_.inputs['Alpha'].default_value = 1, 0.25
    habiller(verre, vitre)
    apercu('hawking', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], vues)
else:
    fabriquer('hawking', C, pieces, poils_p, matieres, PALETTES, dict(assis=True), morphes, plus={'verres': [verres_p]})
