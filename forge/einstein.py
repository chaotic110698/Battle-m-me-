"""Albert Einstein, vers soixante-dix ans : veste brune ouverte sur un pull de laine, col de chemise sans cravate, cheveux blancs en bataille.
Hommage : visage modelé à la main pour l'évoquer, sans photo ni relevé (voir visages.py).
usage : python einstein.py [apercu | visage | costume | buste | mains | grimaces] [variante] [petit] [simuler | simuler-veste | simuler-pantalon | simuler-pull] [export]"""
from civils import *
from mathutils import noise
from poses import plier, unite
import blessures
import visages

vider()
F = visages.EINSTEIN
F['expressions'] = 'caucasian'
C = Corps(F)
j = C.j
X, Y, Z = np.eye(3)
PEAU = peaux.melange('peau-einstein', *F['peau'])
RIDES = peaux.relief(PEAU, 'peau-einstein-rides')
VISAGE, COSTUME = 'visage' in sys.argv or 'grimaces' in sys.argv, 'costume' in sys.argv
moyen = C.poids[C.faces].mean(1)
part = lambda *noms: moyen[:, [INDICE[n] for n in noms]].sum(1)

# ---------- mains (doigts et pouce : voir poses.plier) ----------
PLIE = [(80, 100, 62), (84, 102, 64), (86, 102, 64), (88, 100, 62)]
PLIE = [tuple(np.cumsum(p)) for p in PLIE]
MAINS = {
    'poing': (PLIE, [(0.42, -0.42, 0.80), (-0.20, -0.74, 0.62), (-0.92, -0.20, 0.30)]),
    'ouverte': ([(4, 13, 20), (2, 10, 17), (5, 15, 22), (11, 21, 29)], [(0.74, -0.32, 0.60), (0.66, -0.22, 0.72), (0.52, -0.16, 0.84)]),
    # Pouce contre index, les autres doigts à demi repliés.
    'pince': ([(46, 84, 112), (30, 66, 90), (40, 80, 104), (52, 92, 116)], [(0.50, -0.56, 0.66), (0.24, -0.62, 0.75), (0.02, -0.52, 0.86)]),
    # Index tendu, comme pour demander l'attention.
    'index': ([(4, 9, 13), *PLIE[1:]], [(0.40, -0.52, 0.76), (-0.16, -0.76, 0.63), (-0.86, -0.32, 0.40)]),
}
FORMES = {(nom, c): plier(C, c, *MAINS[nom]) for nom in MAINS for c in 'GD'}

# ---------- peau : tête et mains ----------
A = j['tete'] + [0, -0.002, 0.0540]  # centre du crâne
# Limite entre le front (ou la tempe, l'oreille, la nuque) et les cheveux : hauteur selon la profondeur. Le front est très dégarni.
LISIERE = (np.array([-0.160, -0.140, -0.128, -0.118, -0.110, -0.100, -0.092, -0.084, -0.076, -0.068, -0.060, -0.048, -0.032, -0.020, -0.008, 0.012, 0.030, 0.050]),
           np.array([1.725, 1.718, 1.710, 1.701, 1.690, 1.664, 1.640, 1.616, 1.594, 1.578, 1.590, 1.606, 1.604, 1.580, 1.556, 1.530, 1.516, 1.508]))


def cheveux_ici(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    oreille = marche(0.0745, 0.0775, x) * marche(1.532, 1.540, z) * marche(1.614, 1.606, z) * marche(-0.070, -0.060, y) * marche(-0.014, -0.024, y)
    bord = z - np.interp(y, *LISIERE)
    return marche(-0.002, 0.003, bord) * (1 - oreille), bord


def volume_cheveux(v, masque, bord):
    """Épaisseur de la chevelure sous les mèches, en mètres."""
    rond = np.sqrt(1 - (1 - np.clip(bord / 0.034, 0, 1)) ** 2)
    return masque * (0.0006 + 0.0130 * rond)


def moustache_ici(x, z):
    """Moustache épaisse : du nez jusque sur la lèvre, plus large que la bouche."""
    x = np.abs(x)
    axe, demi = np.interp(x, [0, 0.012, 0.024, 0.036], [1.5350, 1.5345, 1.5305, 1.5235]), np.interp(x, [0, 0.004, 0.016, 0.028, 0.037], [0.0070, 0.0092, 0.0098, 0.0078, 0.0030])
    return marche(1.15, 0.75, np.abs(z - axe) / demi) * marche(0.0385, 0.0355, x)


def decor_tete(v, w, n):
    """Cheveux, moustache, lèvres, sourcils et rides de l'âge."""
    x, y, z = v.T
    ax = np.abs(x)
    masque, bord = cheveux_ici(v)
    masque = masque * np.clip(w[:, INDICE['tete']] + w[:, INDICE['cou']], 0, 1)
    devant = marche(-0.070, -0.095, y)
    f, lat = np.stack([x, z], 1), np.stack([ax, z], 1)
    # Front : des plis qui montent au milieu, là où les sourcils se lèvent.
    front = sum(k * ligne(f, [(-0.052, h - 0.007), (-0.034, h - 0.001), (-0.014, h + 0.002), (0.002, h + 0.0012), (0.018, h + 0.0028), (0.036, h), (0.052, h - 0.006)], 0.0012)
                for h, k in ((1.6330, 0.75), (1.6435, 1.0), (1.6545, 1.0), (1.6660, 0.8), (1.6780, 0.5)))
    pattes = sum(ligne(lat, pts, 0.0010) for pts in ([(0.0480, 1.6010), (0.0565, 1.6085), (0.0640, 1.6150)], [(0.0485, 1.5985), (0.0590, 1.6005), (0.0680, 1.6030)], [(0.0480, 1.5955), (0.0580, 1.5920), (0.0660, 1.5865)], [(0.0470, 1.5930), (0.0555, 1.5855), (0.0620, 1.5780)]))
    cernes = sum(k * ligne(lat, pts, 0.0013) for k, pts in ((1.0, [(0.0140, 1.5880), (0.0210, 1.5805), (0.0310, 1.5775), (0.0420, 1.5815)]), (0.7, [(0.0170, 1.5800), (0.0260, 1.5715), (0.0370, 1.5720)]), (0.5, [(0.0180, 1.5915), (0.0300, 1.5875), (0.0400, 1.5895)])))
    glabelle = ligne(lat, [(0.0055, 1.6030), (0.0066, 1.6170)], 0.0011)
    sillon = ligne(lat, [(0.0215, 1.5530), (0.0285, 1.5435), (0.0360, 1.5330), (0.0405, 1.5215)], 0.0016)  # du nez à la joue
    joue = sum(ligne(lat, pts, 0.0011) for pts in ([(0.0470, 1.5420), (0.0520, 1.5290), (0.0530, 1.5150)], [(0.0560, 1.5520), (0.0610, 1.5400), (0.0620, 1.5280)]))
    cou_ = marche(1.492, 1.480, z) * marche(-0.030, -0.055, y) * (np.exp(-(((z - 1.4650 + 5 * x ** 2) / 0.0022) ** 2)) + 0.8 * np.exp(-(((z - 1.4480 + 6 * x ** 2) / 0.0022) ** 2)))
    rides = devant * (front + 0.8 * pattes + 0.9 * cernes + 0.8 * glabelle + 0.9 * sillon + 0.45 * joue) + 0.6 * cou_
    levres = np.exp(-((ax / 0.0275) ** 4 + ((z - 1.5255 - 0.0020 * (ax / 0.026) ** 2) / 0.0095) ** 4)) * marche(-0.115, -0.125, y)
    mous = moustache_ici(x, z) * marche(-0.110, -0.120, y)
    rasee = 0.55 * marche(1.565, 1.535, z + np.maximum(0, 0.100 + y) * 0.9) * marche(-0.028, -0.068, y) * marche(1.445, 1.465, z) * (1 - levres)
    q = v - A
    r = np.hypot(q[:, 0], q[:, 2]).clip(1e-4)
    poches = np.exp(-(((ax - 0.030) / 0.0155) ** 2 + ((z - 1.5835) / 0.0055) ** 2)) * devant  # sous les yeux, la peau gonfle un peu
    h = volume_cheveux(v, masque, bord) - 0.00085 * np.clip(rides, 0, 1.2) * (1 - masque) + 0.0030 * mous + 0.0009 * poches
    return dict(cheveux=masque, bord=bord, levres=levres * (1 - mous), rides=np.clip(rides, 0, 1), sourcil=sourcils_peints(C, v, 1.595, 1.665), moustache=mous, rasee=rasee,
                main=np.zeros(len(v)), tx=q[:, 0] / r, tz=q[:, 2] / r, relief=h)


def decor_mains(v, w, n):
    ve = muscles.veines(C, v, n, w, 1.25)
    zeros = np.zeros(len(v))
    return dict(cheveux=zeros, bord=zeros - 1, main=zeros + 1, veine=np.clip(ve / 0.0014, 0, 1), relief=ve)


tete_ = ((C.centres[:, 2] > j['cou'][2] - 0.045) & (np.abs(C.centres[:, 0]) < 0.115)) | ((C.centres[:, 2] > 1.335) & (np.abs(C.centres[:, 0]) < 0.060) & (C.centres[:, 1] < 0))  # et le haut du torse, dans le col ouvert
leger, detail, W, ids = detailler(C, tete_, 'peau', 3, 0.30, 0.6, decor=decor_tete)
deplacer(leger, points(leger) + normales_ob(leger) * volume_cheveux(C.v[ids], *cheveux_ici(C.v[ids]))[:, None])
yeux, dents = yeux_et_dents(C)
LANGUE = 'tongue_tongue01'
_, t_, p_ = C.accessoire(LANGUE)
langue = maillage('langue', p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs'])
dit('tête', len(leger.data.polygons), 'langue', len(langue.data.polygons))

# ---------- cheveux : longs, blancs, en bataille ----------
oreilles = (np.abs(C.centres[:, 0]) > 0.0755) & (C.centres[:, 2] > 1.530) & (C.centres[:, 2] < 1.618)
coiffe = BVHTree.FromPolygons(points(leger).tolist(), [list(p.vertices) for p, o in zip(leger.data.polygons, oreilles[tete_]) if not o])  # les mèches passent par-dessus les oreilles
SOMBRE, CLAIR, BLANC = (152, 149, 145), (218, 215, 209), (242, 240, 236)
P2 = {} if COSTUME else poils.atlas(SORTIE + 'einstein-poils.png', 1024, {
    'meche': (poils.brins(320, 716, 330, 61, SOMBRE, CLAIR, epaisseur=(0.8, 1.7), effile=0.45, ondule=0.075, contraste=0.30, regroupe=0.35, flou=0.75, depart=0.12, gris=(BLANC, 0.35)), (0.0, 0.0, 0.32, 0.70)),
    'epi': (poils.brins(224, 716, 74, 63, (140, 137, 133), CLAIR, epaisseur=(0.8, 1.4), effile=0.40, ondule=0.16, contraste=0.25, regroupe=0.45, flou=0.95, depart=0.10, gris=(BLANC, 0.45)), (0.34, 0.0, 0.22, 0.70)),
    'moustache': (poils.brins(144, 266, 86, 65, (96, 92, 88), (222, 219, 213), epaisseur=(0.9, 1.7), effile=0.50, ondule=0.08, contraste=0.30, regroupe=0.40, flou=0.75, depart=0.10, gris=(BLANC, 0.40)), (0.58, 0.0, 0.14, 0.26)),
    'sourcils': (poils.teinter(Image.open(TEX + F['sourcils'] + '.png'), (150, 145, 139)), (0.0, 0.73, 0.5, 0.25)),
    'cils': (poils.teinter(Image.open(TEX + 'eyelashes_eyelashes01.png'), (88, 80, 74)), (0.52, 0.73, 0.46, 0.23)),
})


def coiffer(p):
    """Direction des cheveux en chaque point du crâne : en arrière sur le dessus, vers le dehors sur les côtés, en bas sur la nuque."""
    x, y, z = p - A
    cote = np.sign(x) * marche(0.0, 0.045, abs(x))
    dessus = marche(0.020, 0.080, z)
    d_dessus = np.array([cote * 0.75, np.interp(y, [-0.09, -0.02, 0.05], [0.55, 0.75, 0.90]), 0.10])
    d_cote = np.array([cote * 0.55, np.interp(y, [-0.07, 0.0, 0.05], [0.75, 0.60, 0.40]), -0.30])
    d_nuque = np.array([cote * 0.45, 0.35, -0.85])
    bas = marche(-0.030, -0.075, z)
    return d_dessus * dessus + (1 - dessus) * (d_cote * (1 - bas) + d_nuque * bas)


class Bataille(Coiffure):
    """Mèches libres : elles jaillissent du crâne, ondulent, puis retombent sous leur poids. Des voisines partent et ondulent ensemble :
    elles forment des touffes. `soufflees` : les mêmes, bien plus en désordre."""

    def __init__(self, *a):
        super().__init__(*a)
        self.soufflees = []

    def mener(self, p, n, longueur, elan, poids, onde, segments):
        """Chemin d'une mèche : départ entre la normale (`elan`) et le peigne, ondulation `onde`, chute `poids`."""
        a = self.alea
        touffe = np.array(noise.noise_vector(Vector(p * 21)))
        d = unite(n * elan + coiffer(p) * (1 - elan) + 0.55 * touffe + a.normal(0, 0.07, 3))
        e = unite(np.cross(d, np.array(noise.noise_vector(Vector(p * 13 + [5, 0, 0]))) + a.normal(0, 0.12, 3)))
        phase, tour, pas = 9 * noise.noise(Vector(p * 17 + [0, 7, 0])) + a.uniform(-0.5, 0.5), a.uniform(0.8, 1.3), longueur / segments
        chemin, q = [p - n * 0.0015], np.array(p)
        for i in range(1, segments + 1):
            t = i / segments
            d = unite(d + np.array([0, 0, -poids]) * t / segments * 3 + e * onde * math.cos(phase + t * tour * 6.28) / segments * 3)
            q = q + d * pas
            lieu, m, _, _ = self.coiffe.find_nearest(Vector(q))  # jamais dans le crâne, ni collée dessus
            lieu, m = np.array(lieu), np.array(m)
            h, mini = (q - lieu) @ m, 0.004 + 0.010 * t
            if h < mini:
                q = q + m * (mini - h)
                d = unite(d - m * min(0, d @ m))
            chemin.append(np.array(q))
        return np.array(chemin)

    def jaillir(self, lieux, large, longueur, elan, case, segments=5, poids=0.5, onde=0.35, tourne=35):
        a = self.alea
        for p in lieux:
            n = np.array(self.coiffe.find_nearest(Vector(p))[1])
            l = longueur(p - self.centre) * a.uniform(0.75, 1.25)
            t = np.linspace(0, 1, segments + 1)
            formes = [self.mener(p, n, l, elan, poids, onde, segments), self.mener(p, n, l * a.uniform(1.0, 1.25), min(0.95, elan + a.uniform(0.15, 0.45)), poids * a.uniform(-0.3, 0.5), onde * 2.2, segments)]
            roule = math.radians(a.uniform(-tourne, tourne))
            largeurs = large * a.uniform(0.75, 1.25) * np.interp(t, [0, 0.15, 0.7, 1], [0.70, 1.0, 0.95, 0.55])
            for chemin, sortie in zip(formes, (self.rubans, self.soufflees)):
                tangente = np.gradient(chemin, axis=0)
                dehors = []
                for q, u in zip(chemin, tangente):
                    r = unite(q - self.centre + [0, 0, 0.02])
                    dehors.append(r * math.cos(roule) + unite(np.cross(u, r)) * math.sin(roule))
                sortie.append(poils.ruban(chemin, dehors, largeurs, self.cases[case], 0.14, 1))


def chevelure():
    coiffure = Bataille(coiffe, A, None, P2, np.random.default_rng(29))
    jaillir, semis = coiffure.jaillir, coiffure.semis
    masque = lambda q: cheveux_ici(q)[0] > 0.6

    def longueur(q):
        """Plus longs sur les côtés et la nuque ; courts au bord du front et devant l'oreille."""
        l = np.interp(q[2], [-0.10, -0.05, 0.02, 0.06, 0.09], [0.058, 0.082, 0.092, 0.080, 0.066])
        bord = float(cheveux_ici((q + A)[None])[1][0])
        return l * np.interp(bord, [0.0, 0.020], [0.62, 1.0])
    jaillir(semis(620, masque), 0.0290, longueur, 0.34, 'meche', 5, 0.60, 0.75, 25)
    jaillir(semis(430, masque), 0.0240, lambda q: longueur(q) * 1.12, 0.48, 'meche', 6, 0.75, 1.05, 40)
    jaillir(semis(360, masque), 0.0180, lambda q: longueur(q) * 1.26, 0.54, 'epi', 6, 0.70, 1.35, 60)
    ob = coiffure.assembler('meches', 0.80)
    autre = np.concatenate([np.array(v) for v, _, _ in coiffure.soufflees])
    return ob, autre - np.concatenate([np.array(v) for v, _, _ in coiffure.rubans])


def sur_visage(x, z, ecart_):
    lieu, nn, _, _ = C.arbre.ray_cast(Vector((x, -0.5, z)), Vector((0, 1, 0)))
    return np.array(lieu) + np.array([0, -1.0, 0]) * ecart_, np.array(nn)


def moustache():
    """Quatre rangs de mèches épaisses : du nez, elles retombent sur la lèvre en s'écartant vers les joues."""
    alea, rubans = np.random.default_rng(4), []
    for rang, (bas, avance, large, l0) in enumerate(((0.0075, 0.0030, 0.0110, 0.0125), (0.0045, 0.0050, 0.0110, 0.0150), (0.0010, 0.0072, 0.0100, 0.0175), (-0.0015, 0.0088, 0.0085, 0.0165))):
        for s in (1, -1):
            for x0 in np.linspace(0.0015, 0.0315, 13):
                x0 = max(0.0006, x0 + alea.uniform(-0.0012, 0.0012))
                z0 = float(np.interp(x0, [0, 0.010, 0.022, 0.032], [1.5440, 1.5435, 1.5385, 1.5305])) - bas * 0.55 + alea.uniform(-0.0010, 0.0010)
                penche = np.interp(x0, [0, 0.012, 0.024, 0.032], [80, 66, 48, 40]) + alea.uniform(-11, 11)
                l = l0 * np.interp(x0, [0, 0.012, 0.032], [0.92, 1.0, 0.95]) * alea.uniform(0.85, 1.20)
                t = np.linspace(0, 1, 5)
                x = x0 + l * np.cos(np.radians(penche)) * t
                z = z0 - l * np.sin(np.radians(penche)) * t
                lieux = [sur_visage(a * s, max(b, 1.5265), avance * math.sin(math.pi * min(1.0, 0.16 + 0.60 * c)) + 0.0012) for a, b, c in zip(x, z, t)]
                lieux = [(np.array([q[0], q[1], b]), n) for (q, n), b in zip(lieux, z)]  # elle dépasse sur la lèvre sans la suivre
                rubans.append(poils.ruban([p for p, _ in lieux], [0.55 * n + 0.45 * np.array([0, -1.0, 0]) + alea.normal(0, 0.12, 3) for _, n in lieux], large * alea.uniform(0.8, 1.2) * np.array([0.8, 1.0, 1.0, 0.85, 0.55]), P2['moustache'], 0.16, 1))
    return poils.assembler(rubans, 'moustache')


def broussaille():
    """Quelques poils plus longs dans les sourcils."""
    alea, rubans = np.random.default_rng(9), []
    pts = points_sourcils(C, 9000)
    for p in pts[alea.choice(len(pts), 46, replace=False)]:
        s = np.sign(p[0])
        l = alea.uniform(0.007, 0.012)
        t = np.linspace(0, 1, 4)
        angle = math.radians(np.interp(abs(p[0]), [0.012, 0.030, 0.050], [62, 26, -8]) + alea.uniform(-14, 14))
        lieux = [sur_visage(p[0] + s * l * math.cos(angle) * u, p[2] - 0.001 + l * math.sin(angle) * u, 0.0010 + 0.0026 * math.sin(math.pi * 0.7 * u)) for u in t]
        rubans.append(poils.ruban([q for q, _ in lieux], [n for _, n in lieux], 0.0042 * np.array([0.7, 1.0, 0.8, 0.4]), P2['moustache'], 0.10, 1))
    return poils.assembler(rubans, 'broussaille')


objs, SOUFFLE = [], None
if not COSTUME:
    meches, SOUFFLE = chevelure()
    objs = [meches, moustache(), broussaille(), *poils_du_visage(C, P2)]
dit('cheveux', {o.name: len(o.data.polygons) for o in objs})

pieces = [
    Piece('peau', detail, leger, W, densite=2.0, peau=1 - 0.9 * cheveux_ici(C.v[ids])[0], uv_source=True, saillie=0.010),
    Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.9, peau=0.35, uv_source=True, saillie=0.002, ombre=0.6),
    Piece('dents', copie(dents, 'dents-detail'), dents, seul(dents, tete=1), 0.8, peau=0, uv_source=True, saillie=0.002, ombre=0.3),
    Piece('langue', copie(langue, 'langue-detail'), langue, seul(langue, tete=1), 1.2, peau=1, uv_source=True, saillie=0.002, ombre=0.2),
]
poils_p = [Piece(o.name, o, o, seul(o, tete=1)) for o in objs]
dent_de = alleger_dents(dents)
pieces[2].poids = seul(dents, tete=1)


# ---------- costume ----------
COUTURE = 1.000  # bas de la partie de la veste qui suit le corps ; ses pans, plus bas, sont une étoffe animée par le jeu
costume = Costume(C, 'einstein')
costume.decoudre('devant_d', 'devant_g')
# Bord de chaque devant selon la hauteur (angle depuis le milieu, en radians), et où il va quand la veste s'ouvre.
BORD_Z = [COUTURE, 1.11, 1.16, 1.21, 1.26, 1.31, 1.36, 1.41, 1.44]
BORDS = {'devant_g': [-0.11, -0.09, -0.055, 0.006, 0.084, 0.177, 0.311, 0.52, 0.68], 'devant_d': [0.11, 0.077, 0.044, 0.025, 0.105, 0.184, 0.28, 0.525, 0.64]}
OUVERT = [0.66, 0.60, 0.57, 0.54, 0.51, 0.50, 0.53, 0.60, 0.68]
arbre_de = lambda *obs: BVHTree.FromPolygons(np.concatenate([points(o) for o in obs]).tolist(), [[i + k for i in p.vertices] for o, k in zip(obs, np.cumsum([0] + [len(o.data.vertices) for o in obs])) for p in o.data.polygons])
tour = lambda v: np.arctan2(v[:, 0], -(v[:, 1] - 0.012))  # angle autour du buste : 0 devant, positif vers sa gauche


def cadre(a, b, demi_a, demi_b, rond):
    """Distance au bord d'un rectangle aux coins arrondis, positive dedans."""
    qa, qb = np.abs(a) - demi_a + rond, np.abs(b) - demi_b + rond
    return rond - np.hypot(np.maximum(qa, 0), np.maximum(qb, 0)) - np.minimum(np.maximum(qa, qb), 0)


# Pull de laine à col en V et, dans son encolure, le devant de la chemise : la peau du buste, lissée et écartée.
OURLET, BORD_COTE = 0.932, 0.056
ECHANCRURE = (np.array([1.236, 1.29, 1.35, 1.41, 1.47]), np.array([0.0, 0.022, 0.044, 0.061, 0.068]))  # demi-largeur du col en V, selon la hauteur
DEBOUTONNE = (np.array([1.372, 1.41, 1.45]), np.array([0.0, 0.016, 0.034]))  # de même pour la chemise, dont le premier bouton est défait
BOUTONS = [1.343, 1.268]


def bord_en_v(v, table, pente=0.93):
    """Distance à une encolure en V : positive sur le vêtement, négative dans l'ouverture."""
    ax, z, z0 = np.abs(v[:, 0]), v[:, 2], table[0][0]
    return np.where(z > z0, (ax - np.interp(z, *table)) * pente, np.hypot(ax, z0 - z))


bord_pull = lambda v: bord_en_v(v, ECHANCRURE)
bord_chemise = lambda v: bord_en_v(v, DEBOUTONNE)


def ampleur_pull(v):
    """Distance à la peau : la chemise, puis la laine, qui blouse un peu au-dessus de son bord-côte."""
    d = bord_pull(v)
    return 0.0032 + marche(0.0030, 0.0066, d) * (0.0070 + 0.0125 * np.exp(-((v[:, 2] - 1.018) / 0.032) ** 2) + 0.0022 * marche(0.024, 0.008, d))


def decor_pull(v, w, n):
    x, y, z = v.T
    d = bord_pull(v)
    laine_ = marche(0.0040, 0.0048, d)
    col_ = laine_ * marche(0.0228, 0.0218, d)
    bas = np.clip(OURLET + BORD_COTE - z, -0.05, 0.05)  # distance au haut du bord-côte
    patte = np.abs(np.abs(x + 0.0015) - 0.0145)  # bords de la patte de boutonnage
    boutons = np.max([marche(0.0056, 0.0048, np.hypot(x + 0.0015, z - h)) for h in BOUTONS], 0) * marche(0, -0.03, y) * (1 - laine_)
    h = -0.0011 * laine_ * np.exp(-((d - 0.0232) / 0.0012) ** 2)
    h += (1 - laine_) * (0.0022 * boutons - 0.0006 * np.exp(-(patte / 0.0010) ** 2))
    return dict(laine=laine_, encolure=col_, bas=bas, tour=tour(v) * 0.150, long=np.where(z > ECHANCRURE[0][0], z / 0.93, z / 0.93), patte=patte, boutons=boutons, relief=h)


def plisser(objs, modele, nom, epingle, reglages, gonfle=0.004, part=lambda v: 1.0):
    """Fait retomber une copie de l'étoffe, puis donne ses plis à toutes ses versions. Gardé d'une fois sur l'autre."""
    avant, fichier = points(modele), SORTIE + f'einstein-{nom}.npz'
    if os.path.exists(fichier) and not {'simuler', 'simuler-' + nom} & set(sys.argv) and len(np.load(fichier)['d']) == len(avant):
        delta = np.load(fichier)['d']
    else:
        corps_, _ = C.region(np.ones(len(C.faces), bool), 'obstacle')
        deplacer(corps_, points(corps_) + normales_ob(corps_) * gonfle)
        retirer_faces(corps_, globals()['part'](*[n + c for n in ('bras', 'brasV', 'avant', 'avantV', 'main') for c in 'GD']) > 0.35)
        tenues.simuler(modele, epingle(avant), 32, corps_, qualite=7, **reglages)
        bpy.data.objects.remove(corps_)
        delta = lisser(points(modele) - avant, voisins(modele), 3, 0.5)
        np.savez(fichier, d=delta)
        dit(nom, 'simulé', len(avant), 'plis de', round(float(np.linalg.norm(delta, axis=1).max()) * 1000, 1), 'mm')
    arbre = KDTree(len(avant))
    for i, q in enumerate(avant):
        arbre.insert(q, i)
    arbre.balance()
    for ob in objs:
        v = points(ob)
        for k, q in enumerate(v):
            pres = arbre.find_n(q, 4)
            p = np.array([1 / (e + 1e-5) for _, _, e in pres])
            v[k] = q + (delta[[i for _, i, _ in pres]] * (p / p.sum())[:, None]).sum(0) * part(q)
        deplacer(ob, v)
    bpy.data.objects.remove(modele)


def par_dessus(ob, dessous, marge, ou=lambda v: 1.0, tours=3):
    """Écarte un vêtement de ce qu'il recouvre : `marge` au moins entre les deux."""
    a = voisins(ob)
    for _ in range(tours):
        v = points(ob)
        manque = np.zeros(len(v))
        for i, q in enumerate(v):
            lieu, n, _, _ = dessous.find_nearest(Vector(q), 0.05)
            if lieu is not None:
                manque[i] = max(0.0, marge - (Vector(q) - lieu).dot(n))
        doux = lisser(manque[:, None], a, 4, 0.5)[:, 0]
        deplacer(ob, v + normales_ob(ob) * (np.maximum(manque * 0.7, doux) * ou(v))[:, None])


def tailler_pull():
    cx, cy, cz = C.centres.T
    ang = np.arctan2(np.abs(cx), -(cy - 0.012))
    tronc = part('bassin', 'dos1', 'dos2', 'torse', 'cou', 'claviculeG', 'claviculeD', 'cuisseG', 'cuisseD') > 0.55
    zone = tronc & (cz > OURLET - 0.030) & (np.abs(cx) < 0.172) & ((cz < 1.100) | (ang < 1.15)) & (cz < 1.455)
    leger_, detail_, _, _ = detailler(C, zone, 'pull', 3, 0.0, 0.0, ampleur_pull, 40, decor_pull)
    essai = copie(leger_, 'pull-essai')
    subdiviser(essai, 2)
    bord_ = tenues.bords(essai)
    epingle = lambda v: np.clip(np.maximum.reduce([marche(0.012, 0.0, bord_pull(v)) * (v[:, 1] < 0), marche(1.33, 1.38, v[:, 2]), marche(OURLET + BORD_COTE + 0.012, OURLET + BORD_COTE - 0.010, v[:, 2]), bord_ * 1.0]), 0.0, 1)
    plisser([leger_, detail_], essai, 'pull', epingle, dict(retrait=-0.050, pliure=0.45, raideur=13, masse=0.22))
    peau_ = arbre_de(detail)
    for ob, portee in ((detail_, 0.0026), (leger_, 0.0105)):
        par_dessus(ob, peau_, 0.0022, lambda v: (v[:, 1] < 0) * marche(1.30, 1.33, v[:, 2]), 2)
        suivre_bord(ob, lambda v: bord_pull(v) - 0.0048, portee, ampleur_pull)
        attribut(ob, 'laine', np.clip(0.5 + (bord_pull(points(ob)) - 0.0044) / 0.0030, 0, 1))
        suivre_bord(ob, bord_chemise, portee)
        v = points(ob)
        ouvert = np.array([bord_chemise(v[list(p.vertices)].mean(0)[None])[0] < 0 and p.center.y < 0 for p in ob.data.polygons])
        retirer_faces(ob, ouvert)
        v = points(ob)
        a, r_ = tour(v), np.hypot(v[:, 0], v[:, 1] - 0.012)
        k = np.flatnonzero(v[:, 2] < 1.06)
        r_[k] = np.maximum(r_[k], r_[k] + (costume.distance(a[k], v[k, 2]) + 0.0140 - r_[k]) * marche(1.06, 1.02, v[k, 2]))
        # Sous la veste, l'emmanchure se creuse : elle percerait l'étoffe dès que le bras recule.
        r_ -= 0.016 * marche(0.082, 0.112, np.abs(v[:, 0])) * marche(1.07, 1.14, v[:, 2])
        deplacer(ob, np.stack([np.sin(a) * r_, 0.012 - np.cos(a) * r_, v[:, 2]], 1))
        bm = bmesh.new()  # le bas, coupé net
        bm.from_mesh(ob.data)
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=0.0008, plane_co=(0, 0, OURLET), plane_no=(0, 0, 1), clear_inner=True)
        bm.to_mesh(ob.data)
        bm.free()
    return leger_, detail_, lisser_poids(leger_, C.poids_proches(points(leger_)), 4)


def bande(nom, fin, table, haut, dessous, profil, pres_, ecart_, retrait):
    """Bande posée le long d'un col en V, d'un côté à l'autre : elle cache le bord de l'étoffe. `profil` : (distance au bord, part de `loin`, relief)
    de l'intérieur vers l'extérieur ; `pres_`, `ecart_` : distances au bord où l'on mesure la profondeur de l'étoffe, près puis loin de lui ;
    `retrait` : saillie, au moins, sur ce qui se trouve dans le col."""
    n_cote, n_fond = (90, 26) if fin else (22, 7)
    zs = np.linspace(haut, table[0][0], n_cote)
    bord_ = np.stack([np.interp(zs, *table), zs], 1)
    t_ = np.gradient(bord_, axis=0)
    n_ = np.stack([-t_[:, 1], t_[:, 0]], 1) / np.linalg.norm(t_, axis=1, keepdims=True)
    n_ = lisser(n_, np.stack([np.arange(n_cote - 1), np.arange(1, n_cote)], 1), 6 if fin else 0, 0.5)
    angle = math.atan2(n_[-1, 1], n_[-1, 0])
    eventail = np.linspace(angle, -math.pi - angle, n_fond + 2)[1:-1]  # au fond du V, la bande tourne autour de la pointe
    A = np.concatenate([bord_, np.repeat(bord_[-1:], n_fond, 0), (bord_ * [-1, 1])[::-1]])
    N = np.concatenate([n_, np.stack([np.cos(eventail), np.sin(eventail)], 1), (n_ * [-1, 1])[::-1]])
    fil = np.stack([np.arange(len(A) - 1), np.arange(1, len(A))], 1)

    def profondeur(loin, passes):
        y = np.array([dessous.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)))[0].y for x, z in A + N * loin]) - (0 if fin else 0.0026)
        return lisser(y[:, None], fil, passes if fin else 2, 0.5)[:, 0]
    fond, pres, loin = profondeur(-0.0035, 10), profondeur(pres_, 30), profondeur(ecart_, 30)
    pres = np.minimum(pres, fond - retrait)
    if not fin:
        # Son bord est une vraie paroi : elle coupe franchement les facettes de l'étoffe, où qu'elles passent.
        profil = [(profil[0][0], None, 0.0045), *(profil[k] for k in sorted({1, 2, len(profil) // 2, len(profil) - 2, len(profil) - 1}))]
    rangs = [np.stack([(A + N * d)[:, 0], (fond if f is None else pres * (1 - f) + loin * f) + e, (A + N * d)[:, 1]], 1) for d, f, e in profil]
    v, nv, nu = np.array(rangs), len(A), len(rangs)
    faces = [[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(nu - 1) for k in range(nv - 1)]
    ob = maillage(nom + ('' if fin else '-leger'), v.reshape(-1, 3), np.full(len(faces), 4), np.array(faces).ravel())
    # Longueur le long de la bande, prise au milieu : les côtes la traversent.
    milieu = A + N * profil[-1][0] / 2
    attribut(ob, 'long', np.tile(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(milieu, axis=0), axis=1))]), nu))
    attribut(ob, 'large', np.repeat([d for d, _, _ in profil], nv))
    return tenues.orienter_dehors(ob, (0, 0.10, 1.34))


BORD_COTE_V = [(-0.0030, None, 0.0010), (-0.0030, 0.0, -0.0004), (-0.0004, 0.0, -0.0030), (0.0060, 0.25, -0.0046), (0.0120, 0.55, -0.0046), (0.0175, 0.8, -0.0042), (0.0208, 0.95, -0.0024), (0.0222, 1.0, 0.0006)]
GANSE = [(-0.0016, None, -0.0004), (-0.0018, 0.0, -0.0010), (0.0002, 0.0, -0.0020), (0.0050, 0.5, -0.0019), (0.0085, 1.0, -0.0014), (0.0096, 1.0, 0.0004)]
encolure = lambda fin, pull: bande('encolure', fin, ECHANCRURE, 1.445 if fin else 1.368, pull, BORD_COTE_V, 0.0095, 0.0225, 0.0035 if fin else 0.0050)
ganse = lambda fin, pull: bande('ganse', fin, DEBOUTONNE, 1.450, pull, GANSE, 0.0030, 0.0095, 0.0)


def tailler_veste(dessous):
    ob = costume.morceaux(['devant_g', 'devant_d', 'dos', 'manches', 'boutons_manches', 'bouton_devant', 'poignets'], 'veste', costume.hauteurs(np.mean) > COUTURE)
    attribut(ob, 'devant_g', np.maximum(lire_attribut(ob, 'devant_g'), lire_attribut(ob, 'bouton_devant')))
    attribut(ob, 'boutons_manches', np.maximum(lire_attribut(ob, 'boutons_manches'), lire_attribut(ob, 'bouton_devant')))
    v = points(ob)
    bas = tenues.bords(ob) & (v[:, 2] < COUTURE + 0.022) & (np.abs(v[:, 0]) < 0.26)
    v[bas, 2] = COUTURE
    dedans = ~bas & (np.abs(v[:, 0]) < 0.26)
    v[dedans, 2] = np.maximum(v[dedans, 2], COUTURE + 0.007)
    deplacer(ob, lisser(v, voisins(ob), 3, 0.4, 1 - marche(COUTURE + 0.04, COUTURE + 0.01, v[:, 2]) * dedans))
    modele = Costume(Corps(visages.TESLA))
    modele.decoudre('devant_d', 'devant_g')
    au_bord, dessus = revers(ob, modele.p[lire_attribut(ob, 'point').astype(int)])
    attribut(ob, 'revers', au_bord)
    deplacer(ob, points(ob) + normales_ob(ob) * (0.0022 * dessus)[:, None])
    costume.ouvrir(ob, BORD_Z, BORDS, OUVERT, 1.428, 1.185)
    if 'mesurer' in sys.argv:
        v = points(ob)
        for i in np.flatnonzero(tenues.bords(ob) & (v[:, 2] < COUTURE + 0.03) & (np.abs(v[:, 0]) < 0.26)):
            print('BAS', round(float(tour(v[i:i + 1])[0]), 3), v[i].round(4).tolist(), round(float(np.hypot(v[i, 0], v[i, 1] - 0.012)), 4), round(float(costume.distance(tour(v[i:i + 1]), v[i:i + 1, 2])[0]), 4))
    par_dessus(ob, dessous, 0.0065, lambda v: marche(0.215, 0.185, np.abs(v[:, 0])) * marche(1.40, 1.36, v[:, 2]))
    v = points(ob)  # en bas, elle tombe droit : l'étoffe du jeu prend la suite
    a, r_ = tour(v), np.hypot(v[:, 0], v[:, 1] - 0.012)
    k = np.flatnonzero((v[:, 2] < 1.10) & (np.abs(v[:, 0]) < 0.26))
    large = costume.distance(a[k], np.full(len(k), COUTURE)) + 0.034
    r_[k] += (np.maximum(r_[k], large) - r_[k]) * marche(1.10, 1.02, v[k, 2])
    v[k, 0], v[k, 1] = np.sin(a[k]) * r_[k], 0.012 - np.cos(a[k]) * r_[k]
    deplacer(ob, v)
    return ob


def decouper_veste(ob):
    """Distances aux détails cousus sur la veste : poches, martingale, coudières ; la matière en fait des bords nets."""
    v = points(ob)
    a = tour(v)
    r_ = np.hypot(v[:, 0], v[:, 1] - 0.012)
    cote = np.abs(a)
    buste = np.abs(v[:, 0]) < 0.24
    poches = np.where(buste, cadre((cote - 1.06) * 0.175, v[:, 2] - 1.040 - 0.03 * (cote - 1.06), 0.062, 0.0235, 0.006), -0.05)
    martingale = np.where(buste, cadre((np.pi - cote) * 0.140, v[:, 2] - 1.060, 0.102, 0.0195, 0.016), -0.05)
    coudieres = np.full(len(v), -0.05)
    for c, s_ in COTES:
        e = j['avant' + c]
        axe = unite(j['main' + c] - j['bras' + c])
        arriere = -((j['bras' + c] + j['main' + c]) / 2 - e)
        arriere = unite(arriere - axe * (arriere @ axe))
        q = v - e
        t, s = q @ axe, q @ np.cross(axe, arriere)
        ici = (q @ arriere > 0) & (np.abs(t) < 0.12) & (v[:, 0] * s_ > 0.2)
        coudieres = np.where(ici, (1 - np.hypot(t / 0.062, s / 0.043)) * 0.048, coudieres)
    for nom, val in dict(poches=poches, martingale=martingale, coudieres=coudieres).items():
        attribut(ob, nom, np.maximum(val, -0.05))
    libre = tenues.bords(ob) & (v[:, 2] > COUTURE + 0.002)
    arbre = KDTree(int(libre.sum()))
    for i, q in enumerate(v[libre]):
        arbre.insert(q, i)
    arbre.balance()
    attribut(ob, 'bord', np.minimum([arbre.find(q)[2] for q in v], 0.05))


# Col de chemise : il suit le cou, qui penche en avant.
COL_O, COL_INCLINE = j['cou'] + [0, -0.020, -0.018], math.radians(19)
COL_E = np.array([X, [0, math.cos(COL_INCLINE), math.sin(COL_INCLINE)], [0, -math.sin(COL_INCLINE), math.cos(COL_INCLINE)]])  # côté, arrière, haut


def col_chemise(fin, dessous, dessus):
    """Col ouvert et mou : il se dresse derrière la nuque, se replie, et ses pointes s'écartent sur le pull."""
    demi = 0.36  # demi-ouverture devant, en radians
    n_int, n_ext, nv = (6, 16, 170) if fin else (2, 6, 66)
    phi = np.linspace(demi, 2 * np.pi - demi, nv)
    p_, sens = np.minimum(phi, 2 * np.pi - phi), np.where(phi < np.pi, 1.0, -1.0)
    courbe_ = lambda *k: np.interp(p_, k[0], k[1])
    haut = courbe_([demi, 0.70, 1.2, 1.8, np.pi], [-0.040, -0.008, 0.016, 0.030, 0.041])
    dehors = np.sin(phi)[:, None] * COL_E[0] - np.cos(phi)[:, None] * COL_E[1]
    axe = COL_O + haut[:, None] * COL_E[2]
    rayon = np.array([C.arbre.ray_cast(Vector(o), Vector(d), 0.3)[3] or 0.06 for o, d in zip(axe, dehors)])
    fil = np.stack([np.arange(nv - 1), np.arange(1, nv)], 1)
    fixe = np.zeros(nv)
    fixe[[0, -1]] = 1
    rayon = lisser(rayon[:, None], fil, 40 if fin else 2, 0.5, fixe)[:, 0] + 0.0070
    pli = axe + dehors * rayon[:, None]
    dedans = courbe_([demi, 0.9, np.pi], [0.0015, 0.018, 0.028])
    rangs = [pli - COL_E[2] * (dedans * u)[:, None] - dehors * (0.0040 * min(1.0, 3 * u)) for u in np.linspace(1, 0, n_int, endpoint=False)]
    rangs.append(pli + COL_E[2] * 0.0012)
    longueur = courbe_([demi, 0.62, 1.0, 1.7, np.pi], [0.064, 0.058, 0.045, 0.030, 0.022])
    sens_ = np.stack([sens * courbe_([demi, 0.8, 1.57, 2.2, np.pi], [0.60, 0.72, 0.85, 0.50, 0.0]), courbe_([demi, 1.57, np.pi], [-0.25, 0.0, 0.45]), -courbe_([demi, 0.8, 1.57, np.pi], [0.80, 0.70, 0.55, 0.95])], 1)
    sens_ /= np.linalg.norm(sens_, axis=1, keepdims=True)
    p, normale = pli + dehors * 0.0030, dehors.copy()
    for k in range(1, n_ext + 1):
        s = k / n_ext
        p = p + sens_ * (longueur / n_ext)[:, None]
        for i in range(nv):
            lieu, n, _, _ = dessous.find_nearest(Vector(p[i]))
            n = np.array(n)
            h, voulu = (p[i] - np.array(lieu)) @ n, 0.0055 - 0.0025 * s + (0 if fin else 0.0014)
            p[i] += n * (max(0.0, voulu - h) - 0.45 * max(0.0, h - voulu - 0.004) * min(1.0, 2 * s))
            normale[i] = unite(normale[i] * 0.6 + n * 0.4)
        p = lisser(p, fil, 1, 0.3, fixe)
        rangs.append(p.copy())
    # La veste passe par-dessus : à son bord, et un centimètre avant, le col est déjà rentré.
    P = np.array(rangs[-n_ext:]).reshape(-1, 3)
    h = (P - COL_O) @ COL_E[2]
    d = P - COL_O - h[:, None] * COL_E[2]
    r_ = np.linalg.norm(d, axis=1)
    d /= r_[:, None]
    mur = np.full(len(P), 1.0)
    for dh in (-0.010, -0.005, 0.0):
        for da in (-0.10, -0.05, 0.0, 0.05, 0.10):
            d2 = d * math.cos(da) + np.cross(COL_E[2], d) * math.sin(da)
            mur = np.minimum(mur, [dessus.ray_cast(Vector(COL_O + COL_E[2] * (a + dh)), Vector(b), 0.3)[3] or 1.0 for a, b in zip(h, d2)])
    trop = np.maximum(0, r_ - mur + 0.0045)
    trop = np.maximum(trop, lisser(trop[:, None], grille_voisins(n_ext, nv), 10 if fin else 1, 0.5)[:, 0])
    P -= d * trop[:, None]
    P = lisser(P, grille_voisins(n_ext, nv), 4 if fin else 0, 0.4, np.tile(fixe, n_ext))
    for i, q in enumerate(P):
        o = COL_O + COL_E[2] * ((q - COL_O) @ COL_E[2])
        mur_ = dessus.ray_cast(Vector(o), Vector(q - o), 0.3)[3]
        if mur_ and np.linalg.norm(q - o) > mur_ - 0.0030:
            P[i] = o + unite(q - o) * (mur_ - 0.0030)
    for i in np.flatnonzero((P[:, 1] < -0.02) & (P[:, 2] < 1.43)):  # devant, ses pointes passent par-dessus les côtes du pull
        lieu = dessous.ray_cast(Vector((P[i, 0], -0.6, P[i, 2])), Vector((0, 1, 0)))[0]
        if lieu is not None:
            P[i, 1] = min(P[i, 1], lieu.y - (0.0024 if fin else 0.0036))
    rangs[-n_ext:] = list(P.reshape(n_ext, nv, 3))
    rangs += [rangs[-1] - normale * 0.0020, rangs[-2] - normale * 0.0024]  # le bord a une épaisseur
    v = np.array(rangs)
    nu = len(v)
    faces = [[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(nu - 1) for k in range(nv - 1)]
    ob = maillage('col' + ('' if fin else '-leger'), v.reshape(-1, 3), np.full(len(faces), 4), np.array(faces).ravel())
    if not fin:
        ajuster(ob, dessous, dessus)
    return tenues.orienter_dehors(ob, COL_O)


def ajuster(ob, dessous, dessus, tours=8):
    """Sur la poitrine, aucune facette du col, même loin de ses points, ne passe derrière le pull ni devant les revers de la veste."""
    faces = [list(p.vertices) for p in ob.data.polygons]
    u = np.array([(a, b) for a in np.linspace(0, 1, 5) for b in np.linspace(0, 1, 5)])
    coins = np.stack([(1 - u[:, 0]) * (1 - u[:, 1]), u[:, 0] * (1 - u[:, 1]), u[:, 0] * u[:, 1], (1 - u[:, 0]) * u[:, 1]], 1)
    devant = lambda arbre, e: arbre.ray_cast(Vector((e[0], -0.6, e[2])), Vector((0, 1, 0)))[0]
    for tour_ in range(tours):
        v = points(ob)
        avance, recul = np.zeros(len(v)), np.zeros(len(v))
        for f in faces:
            q = v[f]
            if q[:, 1].max() > 0.0 or q[:, 2].min() > 1.47:
                continue
            for w, e in zip(coins, coins @ q):
                pull_, veste_ = devant(dessous, e), devant(dessus, e)
                if veste_ is not None and veste_.y > e[1] + 0.02:  # le dos de la veste : rien devant le col
                    veste_ = None
                if veste_ is not None and e[1] < veste_.y + 0.0016:
                    recul[f] = np.maximum(recul[f], (veste_.y + 0.0016 - e[1]) * (w > 0.2))
                elif veste_ is None and pull_ is not None and e[2] < 1.43 and e[1] > pull_.y - 0.0016:
                    avance[f] = np.maximum(avance[f], (e[1] - pull_.y + 0.0016) * (w > 0.2))
        if not avance.any() and not recul.any():
            break
        v[:, 1] += np.where(avance > 0, -avance, recul * 0.8)
        deplacer(ob, v)
    print('  col :', int((avance > 0).sum()), 'points derrière le pull,', int((recul > 0).sum()), 'devant la veste')


def grille_voisins(n, m):
    k = np.arange(n * m).reshape(n, m)
    return np.concatenate([np.stack([k[:-1].ravel(), k[1:].ravel()], 1), np.stack([k[:, :-1].ravel(), k[:, 1:].ravel()], 1)])


def hors_des_chaussures(fin, leger_, chaussures):
    """Le bas du pantalon casse sur le cou-de-pied : il passe autour de la chaussure, jamais dedans. La version du jeu suit l'autre."""
    arbre = arbre_de(chaussures)

    def mesurer(v, marge):
        manque, dehors = np.zeros(len(v)), np.zeros((len(v), 3))
        for c, s in COTES:
            axe = j['pied' + c]
            for i in np.flatnonzero((v[:, 2] < 0.135) & (v[:, 0] * s > 0)):
                d = np.array([v[i, 0] - axe[0], v[i, 1] - axe[1], 0])
                r_ = np.linalg.norm(d)
                d /= r_
                lieu = arbre.ray_cast(Vector((axe[0], axe[1], v[i, 2])) + Vector(d) * 0.30, Vector(-d), 0.30)[0]
                if lieu is not None:
                    manque[i] = max(0.0, np.hypot(lieu.x - axe[0], lieu.y - axe[1]) + marge - r_)
                dehors[i] = d
        return manque, dehors
    v = points(fin)
    manque, dehors = mesurer(v, 0.0045)
    print('  pantalon dans la chaussure :', int((manque > 0).sum()), 'points, jusqu’à', round(float(manque.max()), 4), 'm')
    pousse = dehors * np.maximum(manque, lisser(manque[:, None], voisins(fin), 6, 0.5)[:, 0])[:, None]
    deplacer(fin, v + pousse)
    proches = KDTree(len(v))
    for i, q in enumerate(v):
        proches.insert(q, i)
    proches.balance()
    q = points(leger_)
    for k in np.flatnonzero(q[:, 2] < 0.25):
        pres = proches.find_n(q[k], 4)
        p = np.array([1 / (e + 1e-5) for _, _, e in pres])
        q[k] += (pousse[[i for _, i, _ in pres]] * (p / p.sum())[:, None]).sum(0)
    manque, dehors = mesurer(q, 0.0065)  # ses facettes coupent les arrondis : un peu plus de marge
    deplacer(leger_, q + dehors * manque[:, None])


def poids_dessous(ob, dessous, W, ou=lambda v: 1.0):
    """Les poids de l'étoffe qu'il recouvre : les deux bougent d'un bloc, et ne se traversent jamais. `ou` : jusqu'où, de 0 à 1."""
    arbre, faces, places, v = arbre_de(dessous), [list(p.vertices) for p in dessous.data.polygons], points(dessous), points(ob)
    w = np.zeros((len(v), W.shape[1]))
    for k, q in enumerate(v):
        lieu, _, f, _ = arbre.find_nearest(Vector(q))
        p = 1 / (np.linalg.norm(places[faces[f]] - np.array(lieu), axis=1) + 1e-5)
        w[k] = (W[faces[f]] * (p / p.sum())[:, None]).sum(0)
    part = (ou(v) * np.ones(len(v)))[:, None]
    return lisser_poids(ob, w * part + C.poids_proches(v) * (1 - part), 2)


def pan_de_chemise(fin):
    """Pan de chemise sorti du pantalon : un arrondi de popeline qui pend sous le pull, devant à sa gauche.
    Rend aussi sa place cachée, sous le pull et le pantalon."""
    nu, nv = (26, 90) if fin else (4, 12)
    a, b = np.meshgrid(np.linspace(0.22, 1.62, nv), np.linspace(0, 1, nu))
    a, b = a.ravel(), b.ravel()
    bas = 0.878 - 0.034 * np.sin(np.pi * np.clip((a - 0.22) / 1.40, 0, 1)) ** 0.7 - 0.008 * np.sin(a * 5 + 1)
    z = 0.978 + (bas - 0.978) * b
    r_ = costume.distance(a, z)
    r_ = lisser(r_[:, None], grille_voisins(nu, nv), 12 if fin else 1, 0.5)[:, 0]
    plis = np.sin(a * 17 + 1.3 * np.sin(b * 3)) * 0.6 + np.sin(a * 31 + 2.0) * 0.4
    place = lambda r_, z: np.stack([np.sin(a) * r_, 0.012 - np.cos(a) * r_, z], 1)
    sorti = place(r_ + 0.0062 + (0.0100 + 0.0045 * plis) * marche(0.930, 0.885, z), z)
    z2 = 0.944 + (z - 0.840) * (0.980 - 0.944) / 0.138
    cache = place(costume.distance(a, z2) - 0.020, z2)  # bien au fond : rien n'en dépasse
    faces = [[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(nu - 1) for k in range(nv - 1)]
    ob = maillage('pan' + ('' if fin else '-leger'), sorti, np.full(len(faces), 4), np.array(faces).ravel())
    return tenues.orienter_dehors(ob, (0, 0.012, 0.92)), cache - sorti


if not VISAGE:
    pul_l, pul_d, pul_w = tailler_pull()
    dit('pull', len(pul_l.data.polygons))
    lainage, chemise_ = arbre_de(pul_d), arbre_de(pul_d, detail)
    enc_d, gan_d = encolure(True, lainage), ganse(True, chemise_)
    veste = tailler_veste(arbre_de(pul_d, enc_d))
    au_buste = lambda v: np.abs(v[:, 0]) < 0.26
    epingle_veste = lambda v: np.clip(np.maximum.reduce([
        marche(1.255, 1.345, v[:, 2]) * au_buste(v), marche(COUTURE + 0.03, COUTURE, v[:, 2]) * au_buste(v),
        marche(0.396, 0.416, np.abs(v[:, 0])), 0.85 * marche(0.135, 0.105, np.abs(v[:, 0])) * (v[:, 1] < 0)]), 0.02, 1)
    ves_l, ves_w = costume.retomber(veste, 1, epingle_veste, lambda v: marche(COUTURE + 0.05, COUTURE + 0.004, v[:, 2]) * au_buste(v), 0.012, True, 8, retrait=-0.045, pliure=0.50, raideur=15, masse=0.20)
    # En bas, la veste tient au même os que ses pans.
    k = (marche(COUTURE + 0.075, COUTURE + 0.012, points(ves_l)[:, 2]) * au_buste(points(ves_l)))[:, None]
    ves_w = ves_w * (1 - k) + melanger_poids(dos1=np.ones(len(ves_w))) * k
    pantalon = costume.morceaux(['pantalon'], 'pantalon', costume.hauteurs(np.max) < 0.968)
    costume.serrer(pantalon, 0.840, 0.920, 0.0040, 0.97)
    chaussures = chaussures_de_ville(C)
    pan_l, pan_w = costume.retomber(pantalon, 2, lambda v: marche(0.885, 0.925, v[:, 2]), lambda v: marche(0.89, 0.935, v[:, 2]), 0.003, False, 10, retrait=-0.024, pliure=0.40, raideur=14, masse=0.18)
    for ob in (veste, pantalon):
        subdiviser(ob, 1)
    hors_des_chaussures(pantalon, pan_l, chaussures)
    decouper_veste(veste)
    # Ce que montre le jeu est plus anguleux : là aussi, chaque épaisseur doit rester au-dessus de la précédente.
    enc_l, gan_l = encolure(False, arbre_de(pul_d, pul_l)), ganse(False, arbre_de(pul_d, detail, pul_l, leger))
    col_d = col_chemise(True, arbre_de(detail, pul_d, enc_d, gan_d), arbre_de(veste))
    col_l = col_chemise(False, arbre_de(leger, pul_l, enc_l, gan_l), arbre_de(veste, ves_l))
    cha_d = copie(chaussures, 'chaussures-detail')
    subdiviser(cha_d, 2)
    modifier(chaussures, 'DECIMATE', ratio=0.5)
    cha_w = melanger_poids(**{'pied' + c: (points(chaussures)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    (liq_d, _), (liq_l, LIQUETTE) = pan_de_chemise(True), pan_de_chemise(False)
    for ob in (liq_d, liq_l):
        avant = points(ob)
        par_dessus(ob, arbre_de(pantalon), 0.0035, lambda v: marche(0.945, 0.925, v[:, 2]))
        if ob is liq_l:
            LIQUETTE = LIQUETTE + avant - points(ob)
    m_leger, m_detail, m_W, m_ids = detailler(C, faces_mains(C, part), 'mains', 3, 0.40, 0.8, decor=decor_mains)
    doux = lambda ob, n=8: lisser_poids(ob, C.poids_proches(points(ob)), n)
    pieces += [
        Piece('pull', pul_d, pul_l, pul_w, 1.10, uv_source=True, saillie=0.008),
        Piece('encolure', enc_d, enc_l, poids_dessous(enc_l, pul_l, pul_w), 1.2, saillie=0.010),
        Piece('veste', veste, ves_l, ves_w, 1.0, uv_source=True, saillie=0.012),
        Piece('pantalon', pantalon, pan_l, pan_w, 0.55, uv_source=True, saillie=0.012),
        Piece('chaussures', cha_d, chaussures, cha_w, 0.60, uv_source=True, saillie=0.006),
        Piece('col', col_d, col_l, poids_dessous(col_l, pul_l, pul_w, lambda v: marche(1.445, 1.415, v[:, 2]) * (v[:, 1] < 0)), 1.1, saillie=0.009),
        Piece('ganse', gan_d, gan_l, poids_dessous(gan_l, pul_l, pul_w), 1.1, saillie=0.007),
        Piece('pan', liq_d, liq_l, doux(liq_l), 0.7, saillie=0.006, seule=True),
        Piece('mains', m_detail, m_leger, m_W, 1.05, peau=1, uv_source=True, saillie=0.006),
    ]
    dit('costume', {p.nom: len(p.leger.data.polygons) for p in pieces})


# ---------- matières ----------
def matieres(P):
    out = matieres_peau(PEAU, RIDES, P, taches=0.9, veines=1.0)
    out['yeux'], out['dents'] = matiere_yeux(C, (1.0, 0.90, 0.80), 0.10), matiere_dents((1.0, 0.94, 0.82))
    m = Matiere('langue')
    tex, _ = m.image(LANGUE + '.jpg', uv='source')
    out['langue'] = m.finir(m.fois(tex, (0.95, 0.80, 0.80)), 0.32, 0, m.bruit(700, 3) * 0.6, 0.0005, sss=0.05)
    if VISAGE:
        return out

    m = Matiere('veste')
    c, rug, haut, a, b = laine(m, P['veste'], 0.95)
    # Tweed : des chevrons ton sur ton, et quelques fils plus clairs.
    rayure = (a * 70).frac()
    chevron = ((b * 900 + (rayure - 0.5).abs() * 26).sin() * 0.5 + 0.5)
    c = m.nuance(c, chevron * 0.20 + 0.88)
    c = m.mel(c, P['fils'], m.bruit(1, 2, 0.8, m.vec(a * 900, b * 260)).seuil(0.62, 0.78) * 0.35)
    haut = haut * 0.7 + chevron * 0.5
    c = m.mel(c, m.nuance(c, 0.93), m.attr('revers').seuil(-0.0004, 0.0006))
    # Coutures : un point régulier, à quelques millimètres des bords.
    bord, poches, martingale = m.attr('bord'), m.attr('poches'), m.attr('martingale')
    piqure = lambda d, loin: d.seuil(loin - 0.0012, loin) * d.seuil(loin + 0.0012, loin)
    points_ = ((m.x + m.y + m.z) * 1500).sin().seuil(-0.5, 0.2)
    cousu = piqure(bord, 0.0065).max(piqure(m.attr('revers'), 0.0060)).max(piqure(poches, 0.0055)).max(piqure(martingale, 0.0050))
    creux = cousu + poches.seuil(-0.0022, 0.0) * poches.seuil(0.0010, 0.0) + martingale.seuil(-0.0022, 0.0) * martingale.seuil(0.0010, 0.0)
    c = m.nuance(c, m.v(1) - creux * 0.38)
    haut = haut + poches.seuil(0.0, 0.0016) * 2.2 + martingale.seuil(0.0, 0.0016) * 2.2 - cousu * points_ * 1.0
    # Coudières de daim.
    coude = m.attr('coudieres')
    dedans = coude.seuil(0.0, 0.0012)
    daim = m.nuance(P['daim'], m.bruit(60, 4) * 0.5 + m.bruit(900, 2) * 0.3 + 0.60)
    c = m.mel(c, m.nuance(daim, m.v(1) - piqure(coude, 0.0045) * points_ * 0.5), dedans)
    haut = haut * (m.v(1) - dedans * 0.75) + dedans * 1.6 - piqure(coude, 0.0045) * 1.2
    rug = rug * (m.v(1) - dedans) + dedans * 0.92
    # Manchettes de la chemise, boutons de cuir tressé.
    linge = m.attr('poignets').seuil(0.4, 0.6)
    popeline = (a * 2600).sin() * (b * 2600).sin()
    c = m.mel(c, m.nuance(P['chemise'], popeline * 0.05 + 0.95), linge)
    bouton = m.attr('boutons_manches').seuil(0.4, 0.6)
    c = m.mel(c, m.nuance(P['boutons'], m.cellules(420) * 1.2 + 0.6), bouton)
    rug = rug * (m.v(1) - linge) + linge * 0.72
    rug = rug * (m.v(1) - bouton) + bouton * 0.38
    out['veste'] = m.finir(c, rug, 0, haut * (m.v(1) - linge) * (m.v(1) - bouton) + popeline * linge * 0.15, 0.0007)

    m = Matiere('pantalon')
    c, rug, haut, a, b = laine(m, P['pantalon'], 0.70)
    out['pantalon'] = m.finir(c, rug, 0, haut, 0.0006)

    m = Matiere('pull')
    vx, vz, t = m.attr('vx'), m.attr('vz'), m.attr('tour')
    lainage, encolure, bas, bt = m.attr('laine').seuil(0.42, 0.58), m.attr('encolure').seuil(0.4, 0.6), m.attr('bas').seuil(-0.0004, 0.0004), m.attr('boutons').seuil(0.35, 0.65)
    # Jersey : des colonnes de mailles en V ; bords en côtes.
    colonne = (t / 0.0062).frac() - 0.5
    maille = ((vz / 0.0046 + colonne.abs() * 1.25) * math.pi).sin().abs() * (m.v(1) - (colonne * colonne * 4).puis(2))
    cote_v = ((m.attr('long') / 0.0078) * math.pi).sin().abs()
    cote_b = ((t / 0.0082) * math.pi).sin().abs()
    tricot = maille * (m.v(1) - encolure) * (m.v(1) - bas) + cote_v * encolure * (m.v(1) - bas) + cote_b * bas
    chine = m.bruit(420, 3, 0.8) * 0.5 + m.bruit(60, 3) * 0.3 + m.bruit(9, 3) * 0.2
    rentre = m.attr('bas').seuil(-0.0050, 0.0) * m.attr('bas').seuil(0.0020, 0.0)  # le bord-côte serre : un léger creux au-dessus
    tricot = tricot - rentre * 0.8
    laine_c = m.nuance(P['pull'], (chine - 0.5) * 0.55 + tricot * 0.34 + 0.76)
    # Chemise : popeline un peu froissée.
    froisse = m.bruit(38, 4, 0.6, m.vec(vx * 1.0, 0.0, vz * 0.45))
    trame = (vx * 4200).sin() * (vz * 4200).sin()
    lin = m.nuance(P['chemise'], trame * 0.04 + froisse * 0.14 + 0.88)
    lin = m.nuance(lin, m.v(1) - m.attr('patte').seuil(0.0016, 0.0004) * 0.30)
    c = m.mel(m.mel(lin, laine_c, lainage), P['nacre'], bt)
    rug = (m.v(0.72) * (m.v(1) - lainage) + m.v(0.93) * lainage) * (m.v(1) - bt) + bt * 0.25
    out['pull'] = m.finir(c, rug, 0, (tricot * 1.15 + chine * 0.35) * lainage + (froisse * 1.6 + trame * 0.08) * (m.v(1) - lainage), 0.0009)

    m = Matiere('encolure')
    cote_ = ((m.attr('long') / 0.0072) * math.pi).sin().abs()
    chine = m.bruit(420, 3, 0.8) * 0.5 + m.bruit(60, 3) * 0.3 + m.bruit(9, 3) * 0.2
    maille = ((m.attr('large') / 0.0040) * math.pi).sin().abs()
    out['encolure'] = m.finir(m.nuance(P['pull'], (chine - 0.5) * 0.55 + cote_ * 0.40 + maille * 0.10 + 0.62), 0.93, 0, cote_ * 1.8 + maille * 0.3 * cote_ + chine * 0.3, 0.0010)

    for nom in ('col', 'ganse', 'pan'):
        m = Matiere(nom)
        froisse = m.bruit(34, 4, 0.6)
        trame = (m.x * 3800).sin() * (m.z * 3800).sin()
        out[nom] = m.finir(m.nuance(P['chemise'], froisse * 0.16 + 0.88), 0.68, 0, trame * 0.08 + froisse * (1.2 if nom == 'col' else 2.6), 0.0009)
    m = Matiere('chaussures')
    out['chaussures'] = cuir_noir(m, P['chaussures'])
    return out


CHEVEUX = ((0.230, 0.222, 0.212), (0.640, 0.625, 0.595))
PALETTES = {
    'couleur': dict(peau=(0.90, 0.976, 1.036), mains=(0.86, 0.878, 0.896), cheveux=CHEVEUX, couvre=0.92, veste=(0.122, 0.067, 0.036), fils=(0.300, 0.205, 0.120), daim=(0.075, 0.042, 0.024), pantalon=(0.044, 0.027, 0.017), pull=(0.400, 0.365, 0.310),
                    chemise=(0.68, 0.67, 0.63), nacre=(0.70, 0.68, 0.62), boutons=(0.050, 0.026, 0.014), chaussures=(0.060, 0.031, 0.017)),
    # Deuxième tenue : veste ardoise, pull bordeaux.
    'cible': dict(peau=(0.90, 0.976, 1.036), mains=(0.86, 0.878, 0.896), cheveux=CHEVEUX, couvre=0.92, veste=(0.078, 0.088, 0.104), fils=(0.190, 0.200, 0.215), daim=(0.034, 0.036, 0.042), pantalon=(0.034, 0.035, 0.040), pull=(0.215, 0.040, 0.044),
                  chemise=(0.76, 0.75, 0.72), nacre=(0.70, 0.68, 0.62), boutons=(0.026, 0.024, 0.024), chaussures=(0.026, 0.021, 0.018)),
    # Veste, pull, pantalon.
    'zones': dict(veste=(0, 1.0), fils=(0, 2.6), daim=(0, 0.62), pull=(1, 1.0), pantalon=(2, 1.0)),
}

if VISAGE and 'grimaces' not in sys.argv:
    c = np.array([0, -0.05, A[2] - 0.010])
    vues = [('face', c + [0, -1.40, 0.0], c, 90, 560, 660), ('trois', c + [-0.95, -1.05, 0.03], c, 90, 560, 660), ('profil', c + [-1.40, -0.02, 0.02], c, 90, 560, 660), ('nuque', c + [0.85, 1.05, 0.10], c, 90, 560, 660)]
    vues = [v for v in vues if v[0] in sys.argv] or vues
    apercu('einstein', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], vues)
    sys.exit()

if os.environ.get('CACHER'):  # aperçu sans certaines pièces, pour voir dessous
    for p in pieces:
        if p.nom in os.environ['CACHER'].split(','):
            for ob in p.detail + [p.leger]:
                bpy.data.objects.remove(ob)
    pieces = [p for p in pieces if p.nom not in os.environ['CACHER'].split(',')]
if os.environ.get('ARGILE'):  # aperçu des formes seules
    m = Matiere('argile')
    argile = m.finir(m.mel((0.55, 0.55, 0.55), (0.70, 0.12, 0.10), m.attr('revers').seuil(-0.0004, 0.0006)), 0.55)
    matieres = lambda P: {p.nom: argile for p in pieces}
VUES = [('trois', (-2.6, -4.6, 1.30), (0, 0, 0.88), 75, 760, 1100), ('face', (0, -5.2, 1.1), (0, 0, 0.88), 75, 760, 1100), ('dos', (2.6, 4.6, 1.35), (0, 0, 0.88), 75, 760, 1100)]
if COSTUME:
    VUES = [('face', (0, -3.4, 1.28), (0, 0, 1.17), 90, 640, 800), ('trois', (-1.9, -2.9, 1.38), (0, 0, 1.17), 90, 640, 800), ('dos', (1.7, 3.0, 1.45), (0, 0, 1.17), 90, 640, 800), ('profil', (3.4, -0.2, 1.3), (0, 0, 1.17), 90, 640, 800),
            ('torse', (0, -2.2, 1.36), (0, 0, 1.28), 115, 800, 800), ('torse3', (-1.3, -1.8, 1.42), (0, 0, 1.28), 115, 800, 800), ('coin', (-1.2, -1.5, 1.12), (-0.12, -0.08, 1.05), 170, 640, 640), ('ourlet', (-0.5, -1.6, 1.05), (-0.04, -0.15, 0.96), 260, 700, 640), ('col', (-0.9, -1.5, 1.62), (0, -0.03, 1.42), 190, 700, 640), ('hanche', (1.3, -1.6, 1.15), (0.03, 0, 0.95), 95, 640, 640), ('coude', (1.7, 0.9, 1.45), (0.30, 0, 1.20), 95, 640, 640)]
if 'buste' in sys.argv:
    VUES = [('buste', (-1.0, -2.3, 1.48), (0.0, -0.05, 1.28), 85, 900, 900), ('gros', (-0.35, -1.45, 1.52), (0.0, -0.08, 1.40), 95, 900, 900)]
if APERCU or COSTUME or 'buste' in sys.argv:
    apercu('einstein', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], [v for v in VUES if v[0] in sys.argv] or VUES)
    sys.exit()

# ---------- expressions ----------
accroches = {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01', 'dents': DENTS}
PLUS = {
    'sourire': {'mouth-corner-puller': 1.30, 'mouth-part-later': 0.10, 'mouth-upward-retraction': 0.15, 'eye-left-slit': 0.45, 'eye-right-slit': 0.45, 'eyebrows-left-up': 0.25, 'eyebrows-right-up': 0.25},
    'langue': {'mouth-open': 0.72, 'mouth-corner-puller': 0.30, 'eyebrows-left-up': 0.70, 'eyebrows-right-up': 0.70, 'eyebrows-left-inner-up': 0.20, 'eyebrows-right-inner-up': 0.20, 'eye-left-opened-up': 0.45, 'eye-right-opened-up': 0.45},
    'sourcil': {'eyebrows-right-up': 1.0, 'eyebrows-right-extern-up': 0.6, 'eyebrows-right-inner-up': 0.25, 'eyebrows-left-down': 0.35, 'eye-right-opened-up': 0.35, 'mouth-corner-puller': 0.15},
}


def tirer_langue(v):
    """Place de chaque point de la langue quand elle est tirée : sa ligne médiane passe entre les lèvres, puis retombe."""
    s = np.clip((v[:, 1].max() - v[:, 1]) / np.ptp(v[:, 1]), 0, 1)
    pas = np.linspace(0, 1, 12)
    milieu = np.array([v[np.abs(s - p) < 0.09, 2].mean() for p in pas])
    cle = [0.0, 0.25, 0.45, 0.62, 0.76, 0.88, 1.0]
    y = [v[:, 1].max(), -0.092, -0.119, -0.140, -0.1535, -0.1605, -0.1620]
    z = [milieu[0], 1.5165, 1.5150, 1.5150, 1.5105, 1.5010, 1.4875]
    fin_ = np.linspace(0, 1, 200)
    ligne_ = lisser(np.stack([np.interp(fin_, cle, y), np.interp(fin_, cle, z)], 1), np.stack([np.arange(199), np.arange(1, 200)], 1), 60, 0.5, np.isin(np.arange(200), [0, 199]) * 1.0)
    tg = np.gradient(ligne_, axis=0)
    tg /= np.linalg.norm(tg, axis=1, keepdims=True)
    lu = lambda c: np.interp(s, fin_, c)
    epais = (v[:, 2] - np.interp(s, pas, milieu)) * np.interp(s, [0, 0.35, 0.6, 0.85, 1.0], [1.0, 0.75, 0.55, 0.45, 0.42])
    creux_ = 0.0016 * np.exp(-(v[:, 0] / 0.0035) ** 2) * marche(0.45, 0.65, s)  # le sillon du milieu
    epais = epais - creux_ * (epais > 0)
    n = np.stack([lu(tg[:, 1]), -lu(tg[:, 0])], 1)  # vers le haut de la langue
    return np.stack([v[:, 0] * np.interp(s, [0, 0.5, 0.75, 1.0], [1.0, 0.92, 0.95, 1.05]), lu(ligne_[:, 0]) + n[:, 0] * epais, lu(ligne_[:, 1]) + n[:, 1] * epais], 1)


visage_ = expressions_visage(C, ids, accroches, ('moustache', 'broussaille'), PLUS)
morphes = {k: (lambda d, f=f: f(dict(d, ids=dent_de[d['ids']]) if d['nom'] == 'dents' else d)) for k, f in visage_.items()}
TIREE = tirer_langue(points(langue)) - points(langue)
morphes['langue'] = lambda d, f=morphes['langue']: TIREE[d['ids']] if d['nom'] == 'langue' else f(d)
morphes['ebouriffe'] = lambda d: SOUFFLE[d['ids']] if d['nom'] == 'meches' else np.zeros((len(d['p']), 3))

if 'grimaces' in sys.argv:  # aperçu des expressions, sur la version du jeu
    poser(pieces, matieres(PALETTES['couleur']))
    eclairage(1.0, 0.35)
    habiller(leger, matiere('peau-simple', (0.45, 0.28, 0.19), 0.45))
    leger.modifiers.new('lisse', 'SUBSURF').render_levels = 1
    habiller(langue, matiere('langue-simple', (0.42, 0.10, 0.10), 0.35))
    habiller(dents, matiere('dents-simples', (0.75, 0.70, 0.60), 0.2))
    mp = matiere('poils-simples', (0.62, 0.60, 0.57), 0.6)
    for p in poils_p:
        habiller(p.leger, mp)
    for p in pieces:
        for d in p.detail:
            d.hide_render = p.nom != 'yeux'
        p.leger.hide_render = p.nom == 'yeux'
    repos = {p.nom: points(p.leger) for p in pieces + poils_p}
    c = np.array([0, -0.06, A[2] - 0.045])
    for nom in [n for n in morphes if n in sys.argv] or ['cligne', 'effort', 'douleur', 'sourire', 'langue', 'sourcil']:
        for p in pieces + poils_p:
            deplacer(p.leger, repos[p.nom] + morphes[nom](dict(nom=p.nom, ids=np.arange(len(repos[p.nom])), p=repos[p.nom])))
        for k, o in enumerate(((0, -1.40, 0.0), (-0.95, -1.05, 0.03))):
            if bpy.context.scene.camera:
                bpy.data.objects.remove(bpy.context.scene.camera)
            camera(c + np.array(o), c, 130)
            rendre(SORTIE + f'grimace-{nom}-{k}.png', 360, 400, 10)
    sys.exit()

# ---------- jeu : poings, mains, pan de chemise, bas de la veste ----------
POIGNET = {c: tenues.repere_main(C, c) for c, _ in COTES}
infos = dict(semelle=round(float(-points(chaussures)[:, 2].min()), 4), mains={c: dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.075) for c, m in POIGNET.items()})
for nom in ('ouverte', 'pince', 'index'):  # au repos, les poings sont fermés ; les textures sont cuites mains ouvertes
    for c in 'GD':
        morphes[nom + c] = forme_main((FORMES[nom, c] - FORMES['poing', c])[m_ids])
# Le pan sort de face ; sur le côté il reste dans le pantalon, sinon son coin traverserait la veste.
COTE_PAN = marche(0.78, 0.98, tour(points(liq_l)))[:, None]
morphes['pan'] = lambda d: (-LIQUETTE * (1 - COTE_PAN))[d['ids']] if d['nom'] == 'pan' else np.zeros((len(d['p']), 3))


def bas_de_veste(nombre=9):
    """Points auxquels s'accrochent les pans de la veste : son bord, du devant au milieu du dos puis du dos au devant."""
    v = points(ves_l)
    v = v[tenues.bords(ves_l) & (np.abs(v[:, 2] - COUTURE) < 0.004) & au_buste(v)]
    pans = []
    for s in (1, -1):
        a = np.where(tour(v) * s < -2.6, tour(v) * s + 2 * np.pi, tour(v) * s)  # le côté choisi, et un peu au-delà du milieu du dos
        k = np.flatnonzero((a > 0) & (a < np.pi + 0.14))
        k = k[np.argsort(a[k])]
        q = v[k]
        r_ = np.hypot(q[:, 0], q[:, 1] - 0.012) + 0.0022
        a_ = a[k]
        fin_ = np.linspace(a_[0], a_[-1], 300)
        ligne_ = np.stack([np.sin(fin_) * s * np.interp(fin_, a_, r_), 0.012 - np.cos(fin_) * np.interp(fin_, a_, r_), np.full(300, COUTURE + 0.006)], 1)
        l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ligne_, axis=0), axis=1))])
        pris = np.stack([np.interp(np.linspace(0, l[-1], nombre), l, ligne_[:, i]) for i in range(3)], 1)
        pans.append(jeu(pris if s == 1 else pris[::-1]).round(4).tolist())
    return pans


infos['basques'] = bas_de_veste()

if 'mains' in sys.argv:  # aperçu des formes de la main
    poser(pieces, matieres(PALETTES['couleur']))
    eclairage(1.0, 0.35)
    m_detail.hide_render = True
    habiller(m_leger, matiere('peau-simple', (0.45, 0.28, 0.19), 0.4))
    m_leger.modifiers.new('lisse', 'SUBSURF').render_levels = 2
    for p in pieces:
        if p.nom != 'mains':
            p.leger.hide_render = True
    centre, repos = j['mainG'] + POIGNET['G'][2] * 0.06, points(m_leger)
    for nom in MAINS:
        deplacer(m_leger, repos + FORMES[nom, 'G'][m_ids])
        for k, d in enumerate(((0.1, -0.5, 0.25), (0.45, 0.1, 0.25), (-0.2, -0.35, -0.42))):
            if bpy.context.scene.camera:
                bpy.data.objects.remove(bpy.context.scene.camera)
            camera(centre + np.array(d), centre, 85)
            rendre(SORTIE + f'mains-{nom}-{k}.png', 320, 320, 10)
    sys.exit()

print('basques', infos['basques'])
print('triangles', {p.nom: sum(len(f.vertices) - 2 for f in p.leger.data.polygons) for p in pieces + poils_p}, sum(sum(len(f.vertices) - 2 for f in p.leger.data.polygons) for p in pieces + poils_p))
for p in poils_p:
    p.leger.hide_render = True  # mèches et moustache laisseraient des ombres noires sous elles


def au_repos():
    """Poings fermés, chemise rentrée dans le pantalon."""
    deplacer(m_leger, points(m_leger) + (FORMES['poing', 'G'] + FORMES['poing', 'D'])[m_ids])
    deplacer(liq_l, points(liq_l) + LIQUETTE)


fabriquer('einstein', C, pieces, poils_p, matieres, PALETTES, infos, morphes, getattr(blessures, 'einstein', None), avant_export=au_repos)
