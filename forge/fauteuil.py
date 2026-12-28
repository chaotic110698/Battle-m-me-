"""Fauteuil de Stephen Hawking : base roulante, propulseur, siège, et deux bras robotiques dressés derrière le dossier.
Dessin original, sans marque. Il a son propre squelette et ses propres textures : c'est lui qui s'abîme, jamais l'homme.
usage : python fauteuil.py [apercu] [variante] [petit] [export]"""
import os

COTES = 'GD'
os.environ['SQUELETTE'] = ' '.join(['chassis: siege:chassis tuyere:chassis', *(' '.join(o + c + ':' + p for o, p in (
    ('capot', 'chassis'), ('roue', 'chassis'), ('fourche', 'chassis'), ('roulette', 'fourche' + c), ('tourelle', 'chassis'), ('bras', 'tourelle' + c), ('avant', 'bras' + c),
    ('tige1', 'avant' + c), ('tige2', 'tige1' + c), ('poignet', 'tige2' + c), ('doigt1', 'poignet' + c), ('doigt2', 'poignet' + c), ('doigt3', 'poignet' + c))) for c in COTES)])
from atelier_perso import *  # noqa: E402
from mecanique import *  # noqa: E402
import blessures  # noqa: E402

vider()
V = lambda *a: np.array(a, float)

# Repère de la forge : x vers sa gauche, y vers l'arrière, z vers le haut, en mètres.
EPAULE, COUDE, POIGNET = V(0.25, 0.36, 1.0), V(0.25, 0.36, 1.7), V(0.25, 0.36, 2.4)  # voir src/data/fauteuil.js ; bras dressés au repos
ROUE, RAYON = V(0.275, 0.20, 0.20), 0.20
ROULETTE, PIVOT = V(0.255, -0.42, 0.10), V(0.255, -0.47, 0.235)
TUYERE = V(0, -0.16, 0.335)
DOIGTS = [V(math.cos(a), math.sin(a), 0) for a in np.radians([90, 210, 330])]
ARTICULATIONS = dict(roue=ROUE, fourche=PIVOT, roulette=ROULETTE, capot=V(0.24, 0.36, 0.345), tourelle=EPAULE, bras=EPAULE, avant=COUDE, tige1=COUDE, tige2=COUDE, poignet=POIGNET,
                     **{f'doigt{k + 1}': POIGNET + e * 0.040 + V(0, 0, 0.056) for k, e in enumerate(DOIGTS)})
j = dict(chassis=V(0, 0, 0), siege=V(0, 0, 0.46), tuyere=TUYERE, **{n + c: p * [s, 1, 1] for n, p in ARTICULATIONS.items() for c, s in (('G', 1), ('D', -1))})

ASSISE = 0.552  # comme dans hawking.py : la coupe du pantalon s'y pose
dossier = lambda z: 0.235 + 0.115 * (np.asarray(z) - 0.60)


# ---------- motifs dessinés ----------
def police(taille, nom='DejaVuSans.ttf'):
    try:
        return ImageFont.truetype(nom, int(taille))
    except OSError:  # police absente de cet ordinateur
        return ImageFont.load_default(int(taille))


def formule(d, x, y, h, couleur):
    """Température d'un trou noir : T = ħc³ / 8πGMk, centrée en x."""
    grand, moyen = police(h * 0.62), police(h * 0.44)
    x -= (d.textlength('T = ', font=grand) + d.textlength('8πGMk', font=moyen)) / 2
    d.text((x, y), 'T =', font=grand, fill=couleur, anchor='lm')
    debut = x + d.textlength('T = ', font=grand)
    large = d.textlength('8πGMk', font=moyen)
    d.text((debut + large / 2, y - h * 0.06), 'ħc³', font=moyen, fill=couleur, anchor='mb')
    d.text((debut + large / 2, y + h * 0.04), '8πGMk', font=moyen, fill=couleur, anchor='mt')
    d.line([(debut - h * 0.04, y), (debut + large + h * 0.04, y)], fill=couleur, width=max(2, int(h * 0.03)))


def motifs():
    im = Image.new('L', (1024, 384), 0)
    d = ImageDraw.Draw(im)
    formule(d, 505, 188, 272, 255)
    d.rounded_rectangle((20, 20, 1003, 363), 40, outline=255, width=8)
    im.save(SORTIE + 'motif-formule.png')
    # Écran de synthèse vocale : un trou noir et sa formule.
    l, h = 1056, 624
    y, x = np.mgrid[0:h, 0:l].astype(float)
    dx, dy = x - 838, (y - 262)
    r = np.hypot(dx, dy)
    disque = np.exp(-((np.hypot(dx, dy * 3.6) - 132) / 26) ** 2) * (0.65 + 0.35 * dx / (np.abs(dx) + 60)) + np.exp(-((r - 88) / 6) ** 2)
    ombre = (r > 80) | (dy > 0) & (np.hypot(dx, dy * 3.6) > 100)
    fond = np.stack([0.02 + 0.02 * y / h, 0.05 + 0.03 * y / h, 0.09 + 0.05 * y / h], -1)
    a = fond + (disque * ombre)[..., None] * [1.0, 0.55, 0.18]
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    formule(d, 345, 262, 200, (214, 244, 240))
    d.rounded_rectangle((46, 470, 1010, 580), 18, outline=(70, 160, 150), width=4)
    d.text((76, 525), 'Bonjour à toutes et à tous', font=police(44), fill=(150, 226, 214), anchor='lm')
    d.rectangle((688, 500, 696, 550), fill=(150, 226, 214))
    d.text((60, 62), 'VOIX', font=police(36, 'DejaVuSans-Bold.ttf'), fill=(90, 190, 176), anchor='lm')
    im.save(SORTIE + 'motif-ecran.png')


motifs()


# ---------- base roulante ----------
def base(A):
    fin = A.fin
    s = 4 if fin else 1

    def cote():
        A.ici('cadre', 'chassis')
        A.poutre((0.150, -0.40, 0.345), (0.150, 0.372, 0.345), (0.015, 0.0225), 0.005)
        A.tube([(0.150, -0.372, 0.345), (0.215, -0.440, 0.338), (0.255, -0.470, 0.290)], 0.0185, 9, 0.05)
        A.cylindre((0.255, -0.47, 0.236), (0.255, -0.47, 0.322), 0.0235, chanfrein=0.004)
        # Motoréducteur, et bras de suspension.
        A.cylindre((0.120, 0.20, 0.20), (0.236, 0.20, 0.20), 0.056, chanfrein=0.006, cotes=16)
        A.poutre((0.190, 0.20, 0.225), (0.178, -0.030, 0.330), (0.013, 0.022), 0.005)
        A.ici('acier')
        A.cylindre((0.255, -0.47, 0.320), (0.255, -0.47, 0.330), 0.014, chanfrein=0.003, bouts=(0, 1))
        A.cylindre((0.205, 0.105, 0.235), (0.205, 0.030, 0.345), 0.0085, bouts=(0, 0), cotes=8)
        # Ressort : une succession d'anneaux.
        a, b = V(0.205, 0.098, 0.245), V(0.205, 0.040, 0.330)
        t = np.linspace(0, 1, 7 * (12 if fin else 2) + 1)
        A.ici('peinture')
        A.tour(np.stack([0.0165 + 0.0055 * np.cos(t * 7 * 2 * np.pi), t * np.linalg.norm(b - a)], 1), a, b - a, 7)
        # Phare et feu arrière.
        A.ici('cadre')
        A.cylindre((0.108, -0.392, 0.345), (0.108, -0.424, 0.345), 0.020, chanfrein=0.004, bouts=(0, 0))
        A.ici('voyant')
        A.tour([(0.0165, 0), (0.012, 0.004), (0, 0.006)], (0.108, -0.421, 0.345), (0, -1, 0), 12)
        A.ici('alerte')
        A.bloc((0.108, 0.366, 0.297), (0.018, 0.004, 0.009), 0.003, simple=True)
        # Roulettes anti-bascule.
        A.ici('cadre')
        A.tube([(0.100, 0.335, 0.215), (0.100, 0.400, 0.185), (0.100, 0.432, 0.050)], 0.010, 7, 0.03)
        A.ici('caoutchouc')
        A.cylindre((0.084, 0.434, 0.042), (0.116, 0.434, 0.042), 0.030, chanfrein=0.007, cotes=12)
    A.jumeaux(cote)
    A.ici('cadre', 'chassis')
    A.tube([(-0.150, -0.385, 0.345), (0.150, -0.385, 0.345)], 0.015, 8)
    A.plaque(rectangle(0.166, 0.375, 0.030, s * 2), 0.010, (0, -0.008, 0.368), (1, 0, 0), (0, 1, 0), 0.002)
    A.ici('peinture')
    A.bloc((0, 0.178, 0.262), (0.128, 0.178, 0.098), 0.028)
    if fin:  # ouïes de refroidissement et vis, visibles de derrière
        A.ici('cadre')
        for k in range(6):
            A.bloc((0, 0.3565, 0.205 + 0.017 * k), (0.062, 0.0016, 0.0045), 0.001)
        A.ici('acier')
        for x in (-0.108, 0.108):
            for z in (0.190, 0.335):
                A.cylindre((x, 0.355, z), (x, 0.3595, z), 0.0050, chanfrein=0.001)


# ---------- propulseur ----------
def galbe(z):
    """Rayon de la tuyère, du col (z = 0,262) à la sortie (z = 0,095)."""
    return 0.030 + 0.074 * np.clip((0.262 - z) / 0.167, 0, 1) ** 0.62


def propulseur(A):
    fin = A.fin
    z = np.linspace(0.262, 0.095, 28 if fin else 7)
    A.ici('titane', 'tuyere')
    ici = (0, TUYERE[1], 0)
    A.tour(np.stack([galbe(z), z], 1)[::-1], ici, (0, 0, 1), 24)
    A.tour([(galbe(0.095) - 0.004, 0.0955), (galbe(0.095), 0.0950)], ici, (0, 0, 1), 24)
    A.ici('calamine')
    A.tour(np.stack([galbe(z) - 0.004, z + 0.0005], 1), ici, (0, 0, 1), 24)
    A.ici('foyer')
    A.tour([(0, 0.2560), (0.028, 0.2590)], ici, (0, 0, 1), 12)
    A.ici('acier')
    for h in (0.112, 0.150, 0.192):
        A.anneau((0, TUYERE[1], h), (0, 0, 1), galbe(h) - 0.004, galbe(h) + 0.0045, 0.0038, 0.0012, 24)
    # Chambre de combustion et anneau de cardan.
    A.ici('titane')
    A.tour([(0.030, 0.258), (0.050, 0.285), (0.050, 0.318), (0.034, 0.330)], ici, (0, 0, 1), 16, 0.008)
    A.ici('acier')
    A.anneau((0, TUYERE[1], 0.302), (0, 0, 1), 0.046, 0.056, 0.005, 0.0015, 16)
    A.ici('cadre', 'chassis')
    A.anneau((0, TUYERE[1], 0.350), (0, 0, 1), 0.030, 0.066, 0.018, 0.003, 18)

    def cote():
        A.ici('or', 'chassis')
        for y in (-0.262, -0.058):
            A.boule((0.106, y, 0.286), 0.050, 13)
        A.ici('acier')
        for y in (-0.262, -0.058):
            A.anneau((0.106, y, 0.286), (0, 0, 1), 0.047, 0.0525, 0.0045, 0.001, 13)
            A.cylindre((0.106, y, 0.330), (0.106, y, 0.348), 0.010, cotes=8, bouts=(0, 0))
        A.ici('cuivre')
        A.tube([(0.100, -0.215, 0.286), (0.086, -0.186, 0.300), (0.046, -0.172, 0.305)], 0.0065, 7, 0.02)
        A.tube([(0.100, -0.105, 0.286), (0.086, -0.134, 0.300), (0.046, -0.148, 0.305)], 0.0065, 7, 0.02)
        # Vérin qui oriente la tuyère.
        A.ici('chrome')
        A.cylindre((0.120, -0.160, 0.330), (0.066, -0.160, 0.196), 0.0055, cotes=7, bouts=(0, 0))
        A.ici('cadre')
        A.cylindre((0.124, -0.160, 0.340), (0.094, -0.160, 0.266), 0.0110, cotes=8)
        # Petites tuyères : l'une devant, l'autre derrière.
        for y, sens in ((-0.352, -1), (0.350, 1)):
            axe = unite((0, 0.86 * sens, -0.51))
            o = V(0.070, y, 0.300)
            A.ici('cadre')
            A.cylindre(o - axe * 0.030, o + axe * 0.012, 0.022, chanfrein=0.004, cotes=10)
            t = np.linspace(0, 1, 14 if fin else 4)
            A.ici('titane')
            A.tour(np.stack([0.012 + 0.024 * t ** 0.65, -0.012 - 0.066 * t], 1)[::-1], o, -axe, 12)
            A.ici('calamine')
            A.tour(np.stack([0.010 + 0.024 * t ** 0.65, -0.012 - 0.066 * t], 1), o, -axe, 12)
    A.jumeaux(cote)


# ---------- roues ----------
def etoile(branches, dedans, dehors, large, pointe, creux):
    """Contour d'une jante à branches."""
    c = []
    for k in range(branches):
        a = 2 * math.pi * k / branches
        r, t = V(math.cos(a), math.sin(a)), V(-math.sin(a), math.cos(a))
        b = a + math.pi / branches
        c += [r * dedans - t * large, r * dehors - t * pointe, r * dehors + t * pointe, r * dedans + t * large, V(math.cos(b), math.sin(b)) * creux]
    return np.array(c)


def roues(A):
    fin = A.fin
    s = 5 if fin else 1
    # Roue motrice.
    flanc_ = 0.014 if fin else 0
    A.ici('caoutchouc', 'roueG')
    A.tour([(0.144, -0.031), (0.176, -0.040), (0.200, -0.028), (0.200, 0.028), (0.176, 0.040), (0.144, 0.031)], ROUE, (1, 0, 0), 32, [0, flanc_, 0.012, 0.012, flanc_, 0])
    A.ici('cadre')
    A.tour([(0, -0.024), (0.146, -0.030)], ROUE, (1, 0, 0), 24)
    A.tour([(0.140, 0.026), (0.128, 0.006), (0.040, 0.004)], ROUE, (1, 0, 0), 24)
    A.ici('acier')
    A.tour([(0.150, 0.029), (0.146, 0.035), (0.139, 0.035), (0.134, 0.016)], ROUE, (1, 0, 0), 28, [0, 0.002, 0.002, 0])
    A.plaque(arrondir(etoile(5, 0.052, 0.136, 0.020, 0.012, 0.040), 0.010 if fin else 0, 4, True), 0.014, ROUE + V(0.010, 0, 0), (0, 1, 0), (0, 0, 1), 0.003)
    A.cylindre(ROUE + V(0.020, 0, 0), ROUE + V(0.036, 0, 0), 0.036, 0.031, chanfrein=0.004, cotes=16, bouts=(0, 1))
    A.ici('voyant')
    A.anneau(ROUE + V(0.0255, 0, 0), (1, 0, 0), 0.030, 0.0385, 0.0018, 0.0005, 16)
    if fin:
        A.ici('acier')
        for a in np.linspace(0, 2 * np.pi, 5, endpoint=False):
            r = V(0, math.cos(a), math.sin(a))
            A.cylindre(ROUE + r * 0.048 + V(0.022, 0, 0), ROUE + r * 0.048 + V(0.028, 0, 0), 0.0052, chanfrein=0.001)
            A.cylindre(ROUE + r * 0.018 + V(0.034, 0, 0), ROUE + r * 0.018 + V(0.0385, 0, 0), 0.0040, chanfrein=0.001)
    # Garde-boue.
    A.ici('peinture', 'capotG')
    e = 0.005
    dehors = arrondir([(-0.056, 0), (0.042, 0), (0.056, -0.046)], 0.018, 5 if fin else 1)
    dedans = arrondir([(0.056 - e, -0.046), (0.042 - e, -e), (-0.056, -e)], 0.014, 5 if fin else 1)
    phi = np.radians(np.linspace(164, 22, 48 if fin else 10))
    A.extrusion(np.concatenate([dehors, dedans]), [(ROUE + V(0, -math.cos(f), math.sin(f)) * 0.224, (1, 0, 0), (0, -math.cos(f), math.sin(f)), 1.0) for f in phi])
    if fin:
        A.ici('acier')
        for f in np.radians((40, 95, 148)):
            r = V(0, -math.cos(f), math.sin(f))
            A.cylindre(ROUE + r * 0.224 + V(-0.03, 0, 0), ROUE + r * 0.2275 + V(-0.03, 0, 0), 0.0055, chanfrein=0.0012)
    # Roulette avant et sa fourche.
    A.ici('acier', 'fourcheG')
    A.cylindre(PIVOT + V(0, 0, -0.024), PIVOT + V(0, 0, 0.002), 0.026, chanfrein=0.004, cotes=12)
    A.ici('cadre')
    A.bloc(PIVOT + V(0, 0.004, -0.021), (0.038, 0.021, 0.008), 0.005)
    y, z = PIVOT[1], PIVOT[2]
    joue = arrondir([(y - 0.018, z - 0.014), (y - 0.012, z - 0.060), (ROULETTE[1] - 0.014, ROULETTE[2] - 0.012), (ROULETTE[1] + 0.014, ROULETTE[2] - 0.012), (ROULETTE[1] + 0.012, ROULETTE[2] + 0.02), (y + 0.026, z - 0.014)],
                    [0, 0.05, 0.013, 0.013, 0.03, 0], s, True)
    for x in (-0.037, 0.031):
        A.plaque(joue, 0.006, (PIVOT[0] + x, 0, 0), (0, 1, 0), (0, 0, 1), 0.0015)
    A.ici('acier')
    A.cylindre(ROULETTE + V(-0.041, 0, 0), ROULETTE + V(0.041, 0, 0), 0.008, chanfrein=0.002, cotes=8)
    A.ici('caoutchouc', 'rouletteG')
    A.tour([(0.064, -0.017), (0.088, -0.022), (0.100, -0.013), (0.100, 0.013), (0.088, 0.022), (0.064, 0.017)], ROULETTE, (1, 0, 0), 20, [0, flanc_ / 2, 0.007, 0.007, flanc_ / 2, 0])
    A.ici('acier')
    for sens in (1, -1):
        A.tour([(0.066, 0.017), (0.060, 0.016), (0.052, 0.006), (0.022, 0.007), (0.018, 0.022), (0, 0.022)], ROULETTE, (sens, 0, 0), 14, [0, 0.002, 0.002, 0.002, 0.002, 0])


# ---------- siège ----------
def assise(q):
    """Coussin : bord avant tombant, côtés à peine relevés."""
    haut = marche(-0.01, 0.035, q[:, 2])
    dz = -0.016 * marche(0.205, 0.285, -q[:, 1]) ** 1.5 + 0.012 * marche(0.180, 0.212, np.abs(q[:, 0]))
    return q + np.stack([0 * dz, 0 * dz, dz * haut], 1)


def siege(A):
    fin = A.fin
    s = 5 if fin else 1
    etire = lambda v: (lambda t: dict(siege=t, chassis=1 - t))(np.clip((v[:, 2] - 0.380) / 0.070, 0, 1))
    # Colonne de levage, sous un soufflet.
    A.ici('caoutchouc', etire)
    n = 6 * (8 if fin else 2)
    h = np.linspace(0, 1, n + 1)
    A.extrusion(rectangle(0.118, 0.098, 0.030, 5 if fin else 2), [((0, 0.02, 0.380 + 0.070 * t), (1, 0, 0), (0, 1, 0), 0.955 + 0.045 * math.cos(t * 6 * 2 * math.pi)) for t in h], (False, False))
    A.ici('cadre', 'siege')
    A.bloc((0, -0.070, 0.461), (0.208, 0.268, 0.010), 0.004)
    A.ici('cuir')
    A.bloc((0, -0.075, 0.512), (0.222, 0.285, 0.040), 0.024, lignes=(6, 5, 1), deforme=assise)

    def cote():
        # Flanc, accoudoir et ses montants.
        A.ici('peinture', 'siege')
        A.plaque(arrondir([(-0.170, 0.482), (0.212, 0.482), (0.212, 0.655), (0.030, 0.655), (-0.150, 0.560)], [0.02, 0.02, 0.03, 0.08, 0.03], 6 if fin else 2, True), 0.007, (0.240, 0, 0), (0, 1, 0), (0, 0, 1), 0.002)
        A.ici('acier')
        A.tube([(0.258, 0.140, 0.470), (0.258, 0.140, 0.690), (0.298, 0.125, 0.748)], 0.0115, 8, 0.05)
        A.tube([(0.258, -0.050, 0.470), (0.258, -0.050, 0.690), (0.298, -0.065, 0.748)], 0.0095, 8, 0.05)
        A.ici('cadre')
        A.bloc((0.298, 0.035, 0.750), (0.024, 0.152, 0.0075), 0.003)
        A.ici('cuir')
        A.bloc((0.298, 0.035, 0.771), (0.034, 0.168, 0.017), 0.013)
        # Repose-pied : potence, plaque, tapis, butée des talons, coussinet de mollet.
        A.ici('cadre')
        A.tube([(0.112, -0.300, 0.462), (0.120, -0.392, 0.452), (0.136, -0.500, 0.128)], 0.0115, 8, 0.06)
        A.plaque(rectangle(0.088, 0.150, 0.022, 5 if fin else 2) + [0.125, -0.578], 0.009, (0, 0, 0.102), (1, 0, 0), (0, 1, 0), 0.002)
        A.tube([(0.052, -0.446, 0.108), (0.052, -0.436, 0.168), (0.198, -0.436, 0.168), (0.198, -0.446, 0.108)], 0.0055, 6, 0.02)
        A.tube([(0.124, -0.402, 0.420), (0.130, -0.318, 0.372)], 0.0075, 6)
        A.ici('caoutchouc')
        A.plaque(rectangle(0.078, 0.138, 0.016, 5 if fin else 1) + [0.125, -0.578], 0.008, (0, 0, 0.111), (1, 0, 0), (0, 1, 0), 0.0015)
        A.ici('cuir')
        A.bloc((0.130, -0.300, 0.362), (0.056, 0.014, 0.046), 0.011)
    A.jumeaux(cote)

    # Dossier : coussin à bourrelets, coque peinte derrière.
    def rembourre(q):
        z = q[:, 2] + 0.815
        devant = marche(0.010, -0.020, q[:, 1])
        ourlet = np.abs(np.sin((z - 0.575) / 0.098 * np.pi)) ** 0.5 * marche(0.158, 0.140, np.abs(q[:, 0])) if fin else 0.8
        joue_ = marche(0.150, 0.195, np.abs(q[:, 0]))
        return np.stack([q[:, 0], q[:, 1] + dossier(z) + 0.024 - devant * (0.004 * ourlet - 0.003 + 0.014 * joue_), q[:, 2]], 1)
    A.ici('cuir')
    A.bloc((0, 0, 0.815), (0.202, 0.023, 0.247), 0.018, lignes=(6, 1, 14 if fin else 4), deforme=rembourre)
    A.ici('peinture')
    A.bloc((0, 0, 0.820), (0.214, 0.008, 0.262), 0.007, lignes=(6, 1, 4), deforme=lambda q: np.stack([
        q[:, 0] * (1 - 0.10 * marche(0.02, 0.262, np.abs(q[:, 2] + 0.03))), q[:, 1] + dossier(q[:, 2] + 0.82) + 0.056 - 0.024 * (q[:, 0] / 0.214) ** 2, q[:, 2]], 1))
    # Appui-tête.
    A.ici('chrome')
    A.tube([(0, 0.341, 1.000), (0, 0.352, 1.160), (0, 0.310, 1.236)], 0.0085, 8, 0.05)
    A.ici('cadre')
    A.boule((0, 0.308, 1.240), 0.0185, 10)
    A.ici('cuir')
    A.bloc((0, 0.281, 1.256), (0.118, 0.019, 0.050), 0.017, lignes=(5, 1, 1), deforme=lambda q: q - np.stack([0 * q[:, 0], 2.3 * q[:, 0] ** 2, 0 * q[:, 0]], 1))

    # Commande au bout de l'accoudoir droit, sous sa paume : boîtier, manche, témoins.
    A.ici('cadre')
    A.bloc((-0.255, -0.148, 0.714), (0.040, 0.048, 0.019), 0.008)
    A.bloc((-0.288, -0.108, 0.737), (0.012, 0.018, 0.016), 0.003, simple=True)
    A.ici('caoutchouc')
    A.tour([(0.020, 0.732), (0.012, 0.740), (0.007, 0.748)], (-0.250, -0.150, 0), (0, 0, 1), 10)
    A.boule((-0.250, -0.150, 0.7585), 0.0125, 8, etages=4)
    A.ici('voyant')
    for k in range(3):
        A.bloc((-0.2952, -0.166 + 0.016 * k, 0.7165), (0.0012, 0.0048, 0.0032), 0.0004, simple=True)
    # Écran, sur une potence fixée à l'accoudoir gauche ; il regarde vers son visage.
    A.ici('cadre')
    A.tube([(0.300, -0.120, 0.756), (0.322, -0.215, 0.770), (0.330, -0.372, 0.885)], 0.0085, 7, 0.06)
    lieu = V(0.300, -0.402, 0.925)
    n_ = unite(V(-0.42, 0.72, 0.42))
    u_ = unite(np.cross((0, 0, 1), n_))
    v_ = np.cross(n_, u_)
    A.boule(V(0.330, -0.372, 0.885), 0.0135, 8)
    A.bloc(lieu, (0.100, 0.062, 0.0065), 0.005, base=np.stack([u_, v_, n_]))
    A.ici('ecran')
    A.plaque(rectangle(0.091, 0.0535, 0.004, 3), 0.0010, lieu + n_ * 0.0062, u_, v_, 0.0)


# ---------- portique et groupe hydraulique ----------
def portique(A):
    fin = A.fin

    def cote():
        A.ici('cadre', 'chassis')
        A.bloc((0.118, 0.386, 0.345), (0.026, 0.024, 0.034), 0.006)
        A.poutre((0.118, 0.394, 0.366), (0.118, 0.406, 0.985), (0.017, 0.024), 0.005)
        A.ici('acier')
        A.cylindre((0.150, 0.36, 1.0), (0.194, 0.36, 1.0), 0.050, chanfrein=0.005, cotes=18)
        if fin:
            for a in np.linspace(0, 2 * np.pi, 8, endpoint=False):
                r = V(0, math.cos(a), math.sin(a)) * 0.041
                A.cylindre(V(0.192, 0.36, 1.0) + r, V(0.199, 0.36, 1.0) + r, 0.0045, chanfrein=0.001)
        # Accumulateur et durites.
        A.ici('peinture')
        A.cylindre((0.158, 0.440, 0.590), (0.158, 0.440, 0.850), 0.0265, chanfrein=0.014, cotes=12)
        A.ici('acier')
        for z in (0.640, 0.800):
            A.anneau((0.158, 0.440, z), (0, 0, 1), 0.024, 0.0290, 0.006, 0.001, 12)
        A.ici('cable')
        A.tube([(0.158, 0.440, 0.846), (0.158, 0.442, 0.930), (0.190, 0.452, 1.010), (0.236, 0.412, 1.034)], 0.0085, 7, 0.05)
        A.tube([(0.066, 0.440, 0.860), (0.070, 0.446, 0.945), (0.150, 0.470, 1.060), (0.234, 0.400, 1.050)], 0.0070, 7, 0.06)
    A.jumeaux(cote)
    A.ici('cadre', 'chassis')
    A.tube([(-0.170, 0.36, 1.0), (-0.112, 0.402, 0.985), (0.112, 0.402, 0.985), (0.170, 0.36, 1.0)], 0.029, 12, 0.05)
    A.ici('blindage')
    A.bloc((0, 0.438, 0.735), (0.090, 0.040, 0.128), 0.016)
    A.ici('cadre')
    for k in range(6):
        A.bloc((0, 0.483, 0.640 + 0.018 * k), (0.060, 0.010, 0.0035), 0.0015, simple=True)
    A.ici('gravure')
    A.plaque(rectangle(0.064, 0.024, 0.005, 3), 0.0025, (0, 0.4775, 0.790), (-1, 0, 0), (0, 0, 1), 0.0008)
    A.ici('voyant')
    A.tour([(0.011, 0), (0.008, 0.003), (0, 0.004)], (-0.050, 0.4775, 0.838), (0, 1, 0), 10)
    A.ici('alerte')
    A.cylindre((0.050, 0.4765, 0.838), (0.050, 0.4900, 0.838), 0.0125, chanfrein=0.004, cotes=10, bouts=(0, 1))


# ---------- bras robotique ----------
def bras(A):
    fin = A.fin
    s = 5 if fin else 1
    x, y = EPAULE[0], EPAULE[1]
    ici = lambda dx, dy, dz, o=EPAULE: o + V(dx, dy, dz)

    # Épaule : couronne, anneau lumineux, rotule.
    A.ici('cadre', 'tourelleG')
    A.cylindre(ici(-0.056, 0, 0), ici(-0.034, 0, 0), 0.054, chanfrein=0.005, cotes=18)
    A.ici('voyant')
    A.anneau(ici(-0.0315, 0, 0), (1, 0, 0), 0.040, 0.0525, 0.0030, 0.0008, 18)
    A.ici('acier')
    A.boule(EPAULE, 0.060, 14, (1, 0, 0))
    A.ici('blindage')
    A.cylindre(ici(0.050, 0, 0), ici(0.072, 0, 0), 0.032, chanfrein=0.006, cotes=14, bouts=(0, 1))

    # Bras : pied tourné, longeron sombre, deux flancs clairs, vérin.
    A.ici('cadre', 'brasG')
    A.tour([(0.044, 0.044), (0.056, 0.060), (0.056, 0.084), (0.040, 0.104)], EPAULE, (0, 0, 1), 16, 0.004)
    A.poutre(ici(0, 0, 0.090), ici(0, 0, 0.655), (0.026, 0.030), 0.006, haut=(1, 0, 0), fin_=0.86)
    A.ici('blindage')
    flanc = arrondir([(-0.030, 0.108), (0.034, 0.108), (0.050, 0.170), (0.046, 0.400), (0.036, 0.585), (-0.026, 0.600), (-0.040, 0.450), (-0.046, 0.180)],
                     [0.012, 0.012, 0.05, 0.2, 0.02, 0.02, 0.2, 0.05], 5 if fin else 1, True)
    A.plaque(flanc + [y, EPAULE[2]], 0.013, (x + 0.025, 0, 0), (0, 1, 0), (0, 0, 1), 0.004)
    A.plaque(flanc * [-1, 1] + [-y, EPAULE[2]], 0.013, (x - 0.025, 0, 0), (0, -1, 0), (0, 0, 1), 0.004)
    A.ici('cadre')
    for dx in (0.036, -0.048):
        A.plaque(arrondir([(-0.030, 0.560), (0.030, 0.560), (0.041, 0.700), (0.0, 0.742), (-0.041, 0.700)], [0.01, 0.01, 0.041, 0.041, 0.041], 5 if fin else 1, True) + [y, EPAULE[2]], 0.012, (x + dx, 0, 0), (0, 1, 0), (0, 0, 1), 0.002)
    A.bloc(ici(0, 0.048, 0.140), (0.016, 0.022, 0.016), 0.004, simple=True)
    A.bloc(ici(0, 0.044, 0.612), (0.013, 0.018, 0.014), 0.004, simple=True)
    A.ici('acier')
    A.cylindre(ici(0, 0.066, 0.128), ici(0, 0.062, 0.420), 0.0200, chanfrein=0.004, cotes=12)
    A.anneau(ici(0, 0.0622, 0.408), (0, -0.0137, 1), 0.018, 0.0235, 0.010, 0.0015, 12)
    A.ici('chrome')
    A.cylindre(ici(0, 0.062, 0.418), ici(0, 0.0595, 0.622), 0.0095, cotes=9, bouts=(0, 1))
    A.ici('cable')
    A.tube([ici(0.012, -0.034, 0.100), ici(0.012, -0.050, 0.170), ici(0.012, -0.046, 0.520), ici(0.018, -0.034, 0.640)], 0.0065, 7, 0.05)
    if fin:
        A.ici('acier')
        for dy, dz in ((0.004, 0.150), (0.004, 0.350), (0.004, 0.545)):
            for dx in (0.037, -0.0415):
                A.cylindre(ici(dx, dy, dz), ici(dx + 0.0045, dy, dz), 0.0060, chanfrein=0.0012)

    # Coude, avant-bras et ses deux étages télescopiques.
    c = lambda dx, dy, dz: COUDE + V(dx, dy, dz)
    A.ici('acier', 'avantG')
    A.cylindre(c(-0.034, 0, 0), c(0.034, 0, 0), 0.046, chanfrein=0.004, cotes=16)
    A.ici('blindage')
    A.cylindre(c(0.046, 0, 0), c(0.062, 0, 0), 0.030, chanfrein=0.006, cotes=14, bouts=(0, 1))
    A.cylindre(c(-0.046, 0, 0), c(-0.062, 0, 0), 0.030, chanfrein=0.006, cotes=14, bouts=(0, 1))
    A.ici('voyant')
    A.anneau(c(0.0495, 0, 0), (1, 0, 0), 0.028, 0.0335, 0.0022, 0.0006, 14)
    A.ici('cadre')
    A.extrusion(rectangle(0.033, 0.036, 0.009, s), [(c(0, 0, h), (1, 0, 0), (0, 1, 0), e) for h, e in ((-0.140, 0.92), (-0.050, 1.0), (0.520, 1.0))])
    A.cylindre(c(0, 0, -0.138), c(0, 0, -0.188), 0.0225, chanfrein=0.005, cotes=12)
    A.extrusion(rectangle(0.043, 0.046, 0.011, s), [(c(0, 0, h), (1, 0, 0), (0, 1, 0), e) for h, e in ((0.494, 0.86), (0.504, 1.0), (0.522, 1.0))], (True, False))
    A.ici('alerte')
    A.extrusion(rectangle(0.043, 0.046, 0.011, s), [(c(0, 0, h), (1, 0, 0), (0, 1, 0), e) for h, e in ((0.522, 1.0), (0.556, 1.0), (0.560, 0.94))], (False, True))
    A.ici('blindage')
    plat = arrondir([(-0.020, 0.062), (0.020, 0.062), (0.031, 0.110), (0.031, 0.400), (0.022, 0.480), (-0.022, 0.480), (-0.031, 0.400), (-0.031, 0.110)], [0.01, 0.01, 0.04, 0.05, 0.01, 0.01, 0.05, 0.04], 5 if fin else 1, True)
    A.plaque(plat + [y, COUDE[2]], 0.012, (x + 0.0325, 0, 0), (0, 1, 0), (0, 0, 1), 0.004)
    A.plaque(plat * [-1, 1] + [-y, COUDE[2]], 0.012, (x - 0.0325, 0, 0), (0, -1, 0), (0, 0, 1), 0.004)
    A.plaque(plat * [0.72, 1] + [x, COUDE[2]], 0.010, (0, y - 0.0355, 0), (1, 0, 0), (0, 0, 1), 0.003)
    A.ici('chrome')
    for dx in (0.017, -0.017):
        A.cylindre(c(dx, 0.045, 0.060), c(dx, 0.045, 0.498), 0.0052, cotes=7, bouts=(0, 0))
    A.ici('cadre')
    for h in (0.060, 0.280):
        A.bloc(c(0, 0.042, h), (0.026, 0.011, 0.010), 0.003, simple=True)
    A.ici('acier', 'tige1G')
    A.extrusion(rectangle(0.0255, 0.0285, 0.006, s), [(c(0, 0, h), (1, 0, 0), (0, 1, 0), 1.0) for h in (-0.050, 0.590)])
    A.ici('cadre')
    A.extrusion(rectangle(0.0315, 0.0345, 0.008, s), [(c(0, 0, h), (1, 0, 0), (0, 1, 0), e) for h, e in ((0.572, 0.92), (0.578, 1.0), (0.602, 1.0), (0.608, 0.92))])
    A.ici('chrome', 'tige2G')
    A.cylindre(c(0, 0, -0.020), c(0, 0, 0.670), 0.0195, cotes=12, bouts=(1, 0))

    # Poignet, paume et foyer.
    w = lambda dx, dy, dz: POIGNET + V(dx, dy, dz)
    A.ici('cadre', 'poignetG')
    A.cylindre(w(0, 0, -0.052), w(0, 0, 0.012), 0.033, chanfrein=0.005, cotes=14, bouts=(1, 0))
    A.ici('voyant')
    A.anneau(w(0, 0, 0.0145), (0, 0, 1), 0.026, 0.0340, 0.0028, 0.0006, 14)
    A.ici('blindage')
    A.tour([(0.026, 0.0165), (0.040, 0.026), (0.046, 0.044), (0.044, 0.066), (0.030, 0.076), (0.0205, 0.076)], POIGNET, (0, 0, 1), 13, 0.004 if fin else 0)
    A.ici('foyer')
    A.tour([(0.0210, 0.0755), (0.015, 0.0825), (0, 0.0860)], POIGNET, (0, 0, 1), 12, [0, 0.004, 0])
    for k, e in enumerate(DOIGTS):
        t = np.cross((0, 0, 1), e)
        p = lambda r, h, dt=0.0: POIGNET + e * r + V(0, 0, h) + t * dt
        A.ici('cadre', 'poignetG')
        for dt in (0.0165, -0.0165):
            A.bloc(p(0.042, 0.054, dt), (0.013, 0.0035, 0.015), 0.003, base=np.stack([e, t, V(0, 0, 1)]), simple=True)
        A.ici('acier', f'doigt{k + 1}G')
        A.cylindre(p(0.040, 0.056, -0.0225), p(0.040, 0.056, 0.0225), 0.0072, cotes=8, chanfrein=0.0015)
        A.ici('cadre')
        doigt(A, [p(0.036, 0.050), p(0.072, 0.094), p(0.083, 0.142)], t, [(0.0110, 0.0100), (0.0110, 0.0095), (0.0095, 0.0085)])
        A.ici('acier')
        A.cylindre(p(0.082, 0.142, -0.0145), p(0.082, 0.142, 0.0145), 0.0110, cotes=9, chanfrein=0.002)
        A.ici('blindage')
        doigt(A, [p(0.081, 0.138), p(0.067, 0.184), p(0.046, 0.212), p(0.018, 0.232)], t, [(0.0095, 0.0090), (0.0098, 0.0095), (0.0085, 0.0078), (0.0048, 0.0040)])
        A.ici('caoutchouc')
        doigt(A, [p(0.056, 0.180), p(0.038, 0.202), p(0.017, 0.2225)], t, [(0.0072, 0.0045), (0.0068, 0.0045), (0.0036, 0.0030)], arrondi=False)


def doigt(A, chemin, large, tailles, arrondi=True):
    """Phalange : section rectangulaire qui suit un chemin, `large` donnant son travers."""
    p = np.array(chemin)
    if A.fin:
        q = arrondir(p, 0.03, 6)
        s = lambda z: np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(z, axis=0), axis=1))])
        tailles = np.stack([np.interp(s(q) / s(q)[-1], s(p) / s(p)[-1], np.array(tailles)[:, k]) for k in (0, 1)], 1)
        p = q
    sens = np.gradient(p, axis=0)
    P = []
    for o, d, (a, b) in zip(p, sens, tailles):
        d = unite(d)
        v = unite(np.cross(d, large))
        P.append((o, np.asarray(large) * a, v * b, 1.0))
    A.extrusion(rectangle(1, 1, 0.42 if arrondi or A.fin else 0, 4 if A.fin else 1), P)


def construire(fin):
    A = Assemblage(fin)
    base(A)
    propulseur(A)
    siege(A)
    portique(A)
    A.jumeaux(lambda: (roues(A), bras(A)))
    return A


# ---------- matières ----------
PALETTES = {
    'couleur': dict(peinture=(0.0050, 0.0400, 0.0520), filet=(0.30, 0.78, 0.70), blindage=(0.56, 0.57, 0.57), voyant=(0.16, 1.0, 0.86), foyer=(1.0, 0.44, 0.13), cuir=(0.021, 0.020, 0.020)),
    'cible': dict(peinture=(0.1150, 0.0085, 0.0140), filet=(0.80, 0.62, 0.34), blindage=(0.46, 0.41, 0.34), voyant=(0.42, 0.66, 1.0), foyer=(0.52, 0.72, 1.0), cuir=(0.060, 0.030, 0.016)),
    # Peinture, voyants et filets, foyer du propulseur.
    'zones': dict(peinture=(0, 1.0), voyant=(1, 1.0), filet=(1, 0.8), foyer=(2, 1.0)),
}
ALU = (0.60, 0.61, 0.63)


def matieres(P):
    out = {}

    def patron(m):
        """Place sur le patron du morceau, en mètres."""
        n, s = m.noeud('ShaderNodeUVMap', uv_map='source'), m.noeud('ShaderNodeSeparateXYZ')
        m.arbre.links.new(n.outputs[0], s.inputs[0])
        return [((X(m, s.outputs[k]) / CASE + 0.5).frac() - 0.5) * CASE for k in (0, 1)]

    def user(m, c, r, me, dessous=ALU, force=1.0):
        """Peinture partie sur les arêtes, micro-rayures, poussière en bas."""
        arete = m.attr('arete').seuil(0.35, 0.9) * m.bruit(34, 5, 0.75).seuil(0.56, 0.64) * force
        rayure = m.bruit(22, 6, 0.85, distorsion=1.8).seuil(0.690, 0.705) * 0.5 * force
        t = arete.max(rayure)
        c, r, me = m.mel(c, dessous, t), r * (m.v(1) - t) + t * 0.34, me * (m.v(1) - t) + t
        sale = m.z.seuil(0.34, 0.04) * m.bruit(19, 5, 0.65).seuil(0.42, 0.72) * 0.55
        return m.mel(c, (0.105, 0.088, 0.068), sale), r * (m.v(1) - sale) + sale * 0.9, me * (m.v(1) - sale), t

    m = Matiere('peinture')
    paillette = m.cellules(2600).seuil(0.25, 0.05)
    c = m.nuance(P['peinture'], m.bruit(7, 3) * 0.24 + paillette * 0.35 + 0.80)
    # Filet clair le long des garde-boue et des flancs.
    ray = ((m.y - ROUE[1]) * (m.y - ROUE[1]) + (m.z - ROUE[2]) * (m.z - ROUE[2])).puis(0.5)
    filet = (ray - 0.2065).abs().seuil(0.0024, 0.0018) * m.x.abs().seuil(0.322, 0.324) * m.z.seuil(0.12, 0.13)
    filet = filet.max((m.z - 0.500).abs().seuil(0.0022, 0.0016) * m.x.abs().seuil(0.2462, 0.2466) * m.x.abs().seuil(0.262, 0.258))
    c = m.mel(c, P['filet'], filet)
    c, r, me, t = user(m, c, m.v(0.24) + m.bruit(60, 4) * 0.10, m.v(0.35) * (m.v(1) - filet), force=0.8)
    out['peinture'] = m.finir(c, r, me, m.bruit(700, 2) * 0.05 - t * 0.6, 0.0004)

    m = Matiere('cadre')
    c = m.nuance((0.030, 0.032, 0.036), m.bruit(9, 4) * 0.5 + 0.75)
    c, r, me, t = user(m, c, m.v(0.44) + m.bruit(90, 4) * 0.14, m.v(0.35))
    out['cadre'] = m.finir(c, r, me, m.bruit(1100, 2) * 0.35 - t * 0.5, 0.0004)

    m = Matiere('blindage')
    c = m.nuance(P['blindage'], m.bruit(6, 4) * 0.16 + 0.90)
    c, r, me, t = user(m, c, m.v(0.30) + m.bruit(50, 4) * 0.12, m.v(0.0), dessous=(0.30, 0.30, 0.31), force=0.8)
    out['blindage'] = m.finir(c, r, me, m.bruit(900, 2) * 0.12 - t * 0.6, 0.0004)

    for nom, teinte, rugosite in (('acier', (0.50, 0.51, 0.53), 0.30), ('chrome', (0.74, 0.75, 0.77), 0.09), ('cuivre', (0.74, 0.40, 0.25), 0.22)):
        m = Matiere(nom)
        brosse = m.bruit(120, 4, 0.7, vec=m.vec(m.x * 5, m.y * 0.5, m.z * 0.5))
        fines = m.bruit(30, 6, 0.8, distorsion=1.3).seuil(0.66, 0.70)
        huile = m.bruit(16, 5, 0.7).seuil(0.60, 0.80) * (0.5 if nom == 'acier' else 0.25)
        c = m.nuance(teinte, brosse * 0.30 + 0.84)
        c = m.mel(c, (0.05, 0.042, 0.034), huile)
        out[nom] = m.finir(c, brosse * 0.12 + rugosite - 0.06 + huile * 0.16 + fines * 0.06, 1.0, brosse * 0.10 - fines * 0.12, 0.0004)

    # Tuyère : le métal chauffé garde ses couleurs de recuit, du col à la sortie.
    m = Matiere('titane')
    h = m.z + (m.bruit(16, 3) - 0.5) * 0.016
    c = m.mel((0.46, 0.43, 0.39), (0.60, 0.40, 0.17), h.seuil(0.110, 0.150))
    c = m.mel(c, (0.33, 0.15, 0.30), h.seuil(0.165, 0.205))
    c = m.mel(c, (0.10, 0.17, 0.40), h.seuil(0.205, 0.245))
    c = m.mel(c, (0.36, 0.37, 0.40), h.seuil(0.258, 0.285))
    c = m.mel(c, (0.030, 0.026, 0.024), m.z.seuil(0.116, 0.096) * m.bruit(40, 5, 0.7).seuil(0.30, 0.62) * 0.8)
    angle = (m.y - TUYERE[1])._op('ARCTAN2', m.x)
    cote = ((angle * 26).sin() * 0.5 + 0.5) * m.z.seuil(0.262, 0.255)
    out['titane'] = m.finir(m.nuance(c, m.bruit(70, 4) * 0.4 + 0.78), m.bruit(60, 4) * 0.16 + 0.22, 1.0, cote * 1.2 + m.bruit(300, 3) * 0.1, 0.0010)
    m = Matiere('calamine')
    out['calamine'] = m.finir(m.nuance((0.030, 0.025, 0.022), m.bruit(60, 5, 0.7) * 1.2 + 0.4), 0.72, 0.4, m.bruit(160, 4), 0.0006)
    m = Matiere('or')  # réservoirs sous leur couverture dorée, froissée
    pli = m.cellules(46, bord=True).seuil(0.0, 0.16) * 0.7 + m.bruit(90, 4, 0.6) * 0.5
    out['or'] = m.finir(m.nuance((1.0, 0.62, 0.22), pli * 0.30 + 0.66), 0.20, 1.0, pli, 0.0022)

    m = Matiere('caoutchouc')
    def pneu(cy, cz, dents, large, pente):
        """Sculptures en chevrons, sur la bande de roulement seulement."""
        a = (m.z - cz)._op('ARCTAN2', m.y - cy) / (2 * math.pi) * dents
        r_ = ((m.y - cy) * (m.y - cy) + (m.z - cz) * (m.z - cz)).puis(0.5)
        x_ = m.x.abs() - (ROUE[0] if cy > 0 else ROULETTE[0])
        chevron = ((a + x_.abs() * pente).frac() - 0.5).abs().seuil(0.17, 0.12)
        gorge = x_.abs().seuil(0.0040, 0.0025)
        return chevron.max(gorge) * r_.seuil(large - 0.012, large - 0.006)
    creux = pneu(ROUE[1], ROUE[2], 34, RAYON, 26) * m.y.seuil(-0.1, 0.0) * m.x.abs().seuil(0.22, 0.23)
    creux = creux.max(pneu(ROULETTE[1], ROULETTE[2], 26, 0.10, 30) * m.y.seuil(-0.25, -0.3) * m.x.abs().seuil(0.22, 0.23) * m.z.seuil(0.23, 0.21))
    tapis = ((m.x + m.y) * 110).frac().seuil(0.35, 0.5).min(((m.x - m.y) * 110).frac().seuil(0.35, 0.5)) * m.z.seuil(0.1183, 0.1188) * m.z.seuil(0.121, 0.120) * m.y.seuil(-0.40, -0.42)
    c = m.nuance((0.024, 0.023, 0.023), m.bruit(30, 4) * 0.5 + 0.72)
    c = m.mel(c, m.nuance(c, 0.35), creux)
    poudre = m.bruit(14, 5, 0.65).seuil(0.36, 0.72) * m.z.seuil(0.42, 0.36) * 0.35
    c = m.mel(c, (0.115, 0.098, 0.078), poudre)
    out['caoutchouc'] = m.finir(c, m.v(0.78) + m.bruit(120, 3) * 0.12, 0.0, m.bruit(500, 3) * 0.10 - creux * 1.6 + tapis * 0.5, 0.0028)

    m = Matiere('cuir')
    grain = m.cellules(330, vec=m.vec(m.x + m.bruit(60, 2) * 0.006, m.y, m.z))
    ride = m.bruit(26, 5, 0.62, distorsion=0.8)
    dessus = m.z.seuil(0.520, 0.530) * m.z.seuil(0.585, 0.575) * m.y.seuil(0.19, 0.17)
    dos_ = m.z.seuil(0.590, 0.600) * m.z.seuil(1.055, 1.045) * m.x.abs().seuil(0.215, 0.205) * m.y.seuil(0.05, 0.10)
    def couture(d, le_long):
        """Pli piqué : un sillon, et des points de fil."""
        return d.abs().seuil(0.0050, 0.0), d.abs().seuil(0.0011, 0.0006) * (le_long * 620).sin().seuil(-0.3, 0.1)
    s1, f1 = couture(m.x.abs() - 0.160, m.y)
    s2, f2 = couture(m.x.abs() - 0.151, m.z)
    s3, f3 = couture(m.y + 0.262, m.x)
    sillon = (s1.max(s3 * m.x.abs().seuil(0.162, 0.158)) * dessus).max(s2 * dos_)
    fil = (f1.max(f3 * m.x.abs().seuil(0.162, 0.158)) * dessus).max(f2 * dos_)
    c = m.nuance(P['cuir'], grain * 0.5 + ride * 0.5 + 0.55)
    use = m.attr('arete') * 0.0 + ride.seuil(0.56, 0.74) * 0.25
    c = m.mel(m.mel(c, m.nuance(P['cuir'], 2.6), use), P['filet'], fil * 0.75)
    out['cuir'] = m.finir(c, m.v(0.40) + ride * 0.16 + sillon * 0.2, 0.0, grain * 0.30 + ride * 0.35 - sillon * 1.8 + fil * 0.6, 0.0011)

    m = Matiere('cable')
    u, v = patron(m)
    tresse = ((u * 700 + v * 520).sin() * (u * 700 - v * 520).sin()) * 0.5 + 0.5
    out['cable'] = m.finir(m.nuance((0.050, 0.051, 0.055), tresse * 0.9 + 0.35), 0.46, 0.35, tresse, 0.0005)

    m = Matiere('alerte')
    u, v = patron(m)
    raie = ((u + v) * 34).frac().seuil(0.47, 0.50) * ((u + v) * 34).frac().seuil(1.0, 0.97)
    c = m.mel((0.70, 0.40, 0.012), (0.018, 0.018, 0.018), raie * m.z.seuil(1.9, 2.0))
    c = m.mel(c, (0.55, 0.014, 0.012), m.z.seuil(1.2, 1.1))  # en bas : bouton d'arrêt et feux arrière
    c, r, me, t = user(m, c, m.v(0.36), m.v(0.0), force=1.0)
    out['alerte'] = m.finir(c, r, me)

    m = Matiere('gravure')
    u, v = patron(m)
    creux, _ = m.image(SORTIE + 'motif-formule.png', m.vec(u / 0.128 + 0.5, v / 0.048 + 0.5), couleur=False, prolonge='CLIP')
    c = m.mel(m.nuance(ALU, m.bruit(200, 3, vec=m.vec(m.x * 0.4, m.y, m.z * 6)) * 0.4 + 0.75), (0.016, 0.018, 0.020), creux)
    out['gravure'] = m.finir(c, m.v(0.30) + creux * 0.3, m.v(1) - creux * 0.8, creux * -1.0, 0.0010)

    m = Matiere('ecran')
    u, v = patron(m)
    c, _ = m.image(SORTIE + 'motif-ecran.png', m.vec(u / 0.182 + 0.5, v / 0.107 + 0.5), prolonge='EXTEND')
    out['ecran'] = m.finir(c, 0.12)
    m = Matiere('voyant')
    out['voyant'] = m.finir(P['voyant'], 0.25)
    m = Matiere('foyer')
    d = ((m.x.abs() - EPAULE[0]) * (m.x.abs() - EPAULE[0]) + (m.y - EPAULE[1]) * (m.y - EPAULE[1])).puis(0.5)
    out['foyer'] = m.finir(m.mel((1.0, 0.90, 0.74), P['foyer'], d.seuil(0.002, 0.016)), 0.12)
    return out


# ---------- pièces ----------
DENSITES = dict(caoutchouc=0.72, cuir=0.95, cadre=0.82, or_=1.0, calamine=0.45, ecran=1.7, gravure=1.7, voyant=0.7, foyer=0.8, cable=0.8, chrome=0.7)
BRILLE = dict(voyant=-2, ecran=-2, foyer=-1)  # -2 : toujours allumé ; -1 : quand il puise de l'énergie

if __name__ == '__main__':
    legers, fins = construire(False).objets('-leger'), construire(True).objets()
    dit('construit', sum(len(o.data.polygons) for o, _ in fins.values()), 'faces fines')
    pieces = [Piece(n, fins[n][0], ob, w, DENSITES.get(n, 1.0), BRILLE.get(n, 0), saillie=0.006) for n, (ob, w) in legers.items()]
    for p in pieces:
        p.leger.data.calc_loop_triangles()
    print('  ', {p.nom: len(p.leger.data.loop_triangles) for p in pieces}, sum(len(p.leger.data.loop_triangles) for p in pieces), 'triangles')
    if APERCU:
        vues = [('trois', (-2.9, -3.3, 1.55), (0, 0.02, 1.22), 58, 1000, 1400), ('profil', (-4.4, -0.55, 0.95), (0, -0.05, 0.62), 80, 1300, 1100),
                ('dos', (2.1, 3.3, 1.45), (0, 0.10, 0.80), 62, 1000, 1200), ('dessous', (-1.9, -2.0, 0.42), (0, -0.08, 0.32), 70, 1300, 900), ('pince', (-1.5, -0.9, 2.45), (-0.24, 0.36, 2.36), 80, 1000, 1200)]
        apercu('fauteuil', pieces, [], matieres, PALETTES['cible' if VARIANTE else 'couleur'], [v for v in vues if v[0] in sys.argv] or vues)
    else:
        etaler(pieces)
        dit('patrons rangés')
        if ZONES:
            cuire_zones('hawking-fauteuil', pieces, poser, matieres, PALETTES)
            sys.exit()
        if 'export' not in sys.argv:
            poser(pieces, matieres(PALETTES['couleur']))
            cuire(pieces, 'hawking-fauteuil', TAILLE)
            poser(pieces, matieres(PALETTES['cible']))
            cuire(pieces, 'hawking-fauteuil', TAILLE // 2, ('couleur',), base='cible')
            dit('cuit')
        rapprocher(pieces)
        lots = [dict(donnees(p), nom=p.nom) for p in pieces]
        carte(lots, 1024, blessures.fauteuil(pieces), SORTIE + 'hawking-fauteuil-degats.png')
        dit('carte des dégâts')
        exporter(SORTIE + 'hawking-fauteuil.glb', j, [('fauteuil', lots)], {})
        dit('export', os.path.getsize(SORTIE + 'hawking-fauteuil.glb') // 1024, 'Ko')
