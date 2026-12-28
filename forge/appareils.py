"""Appareils d'un laboratoire d'électricité de la fin du XIXe siècle : acier, laiton, cuivre bobiné, verre, bois verni.
Ce que porte Nikola Tesla (tesla.py) et ce qu'il manipule (objets.py) partagent ces formes et ces matières."""
from mecanique import *
from nuances import Matiere
from civils import patron

X, Y, Z = np.eye(3)


def spirale(centre, rayon, bas, haut, tours, pas, depart=0.0):
    a = np.linspace(0, 2 * np.pi * tours, int(tours * pas) + 1)
    return np.stack([centre[0] + rayon * np.cos(a + depart), centre[1] + rayon * np.sin(a + depart), np.linspace(bas, haut, len(a))], 1)


def tore(a, centre, grand, petit, cotes=0, etages=8):
    t = np.linspace(-np.pi, np.pi, (etages * 3 if a.fin else etages) + 1)
    a.tour(np.stack([grand + petit * np.cos(t), petit * np.sin(t)], 1), centre, Z, cotes)


def ampoule(a, bas, haut, rayon):
    """Tube de verre aux deux bouts arrondis."""
    bas, haut = np.asarray(bas, float), np.asarray(haut, float)
    l = np.linalg.norm(haut - bas)
    t = np.linspace(0, np.pi / 2, 5 if a.fin else 3)
    a.tour([(rayon * math.sin(x), rayon * (1 - math.cos(x))) for x in t] + [(rayon * math.cos(x), l - rayon * (1 - math.sin(x))) for x in t], bas, haut - bas)


def bouteille(a, pied, os_='torse', echelle=1.0):
    """Bouteille de Leyde : un condensateur, verre et feuille d'étain."""
    e, o = echelle, np.asarray(pied, float)
    p = lambda z: o + [0, 0, z * e]
    a.ici('acier', os_).cylindre(p(0), p(0.034), 0.0131 * e, chanfrein=0.0012 * e, cotes=10, bouts=(1, 1))
    a.ici('verre').cylindre(p(0.034), p(0.061), 0.0125 * e, chanfrein=0.003 * e, cotes=10, bouts=(0, 1))
    a.ici('laiton').cylindre(p(0.061), p(0.067), 0.0085 * e, chanfrein=0.0012 * e, cotes=8, bouts=(0, 1))
    a.cylindre(p(0.067), p(0.080), 0.0016 * e, chanfrein=0, cotes=5, bouts=(0, 0))
    a.boule(p(0.083), 0.0048 * e, 7, etages=5)


# La bobine que Tesla porte comme un sac à dos : 32 cm de large, 54 de haut, 21 de profondeur.
DOS, BAS = 0.114, 1.175  # dos de la veste, dessous de la caisse
CADRAN, AXE = (-0.086, 0.062, 0.034), 0.105  # voltmètre : x, hauteur, rayon ; distance du dos à l'axe de la bobine


def sac_bobine(a):
    """Caisse d'acajou, grand bobinage, tore de laiton derrière la nuque, deux bouteilles de Leyde, armature d'acier.
    Tout est rigide et suit le haut du dos. Renvoie les points d'où partent les éclairs."""
    p = lambda x, y, z: np.array([x, DOS + y, BAS + z])
    bout = lambda x, y, z, r, l, d=Y, matiere='laiton': a.ici(matiere).cylindre(p(x, y, z), p(x, y, z) + np.asarray(d) * l, r, chanfrein=0.001, cotes=8, bouts=(0, 1))
    # Contre le dos : un coussin de cuir et l'armature, un tube d'acier plié en arceau.
    a.ici('cuir', 'torse').plaque(rectangle(0.150, 0.092, 0.030, 4 if a.fin else 2), 0.014, p(0, -0.006, 0.235), Z, X, 0.004)
    a.ici('acier').tube([p(0.128, 0.015, 0.010), p(0.128, 0.015, 0.392), p(-0.128, 0.015, 0.392), p(-0.128, 0.015, 0.010)], 0.0072, 7, [0, 0.060, 0.060, 0], pas=4)
    for z in (0.175, 0.300):
        a.cylindre(p(-0.128, 0.015, z), p(0.128, 0.015, z), 0.0046, chanfrein=0, cotes=6, bouts=(0, 0))
    # La caisse et ses coins de malle.
    a.ici('bois').bloc(p(0, AXE, 0.062), (0.160, 0.088, 0.058), 0.007)
    for sx in (1, -1):
        for y in (0.017, 0.193):
            for z in (0.004, 0.120):
                a.ici('laiton').bloc(p(sx * 0.1475, y + (0.0125 if y < 0.1 else -0.0125), z + (0.0125 if z < 0.06 else -0.0125)), (0.0145, 0.0145, 0.0145), 0.005)
        for z in (0.0605, 0.1217):  # ferrures le long des arêtes
            if a.fin:
                a.ici('laiton').bloc(p(sx * 0.1585, AXE, z), (0.003, 0.070, 0.006), 0.001)
    # Voltmètre, éclateur et interrupteur à couteau, sur la face visible.
    x, z, r_ = CADRAN
    a.ici('laiton').tour([(r_, 0), (r_ + 0.007, 0), (r_ + 0.007, 0.010), (r_, 0.012)], p(x, 0.193, z), Y, 18, 0.002)
    a.ici('porcelaine').tour([(r_ + 0.001, 0), (0, 0.0004)], p(x, 0.199, z), Y, 18)
    a.ici('acier')
    d = unite((0.42, 0, 0.91))
    a.bloc(p(x, 0.2015, z - 0.008) + d * 0.013, (0.0012, 0.0008, 0.019), 0.0006, [np.cross(Y, d), Y, d], simple=True)
    bout(x, 0.199, z - 0.008, 0.0045, 0.004)
    a.ici('porcelaine').bloc(p(0.092, 0.196, 0.062), (0.024, 0.004, 0.042), 0.003, simple=True)
    for z in (0.036, 0.074):
        a.ici('laiton').bloc(p(0.092, 0.206, z), (0.009, 0.007, 0.005), 0.0015, simple=True)
    d = unite((0, 0.55, 0.84))  # la lame, à demi levée
    a.ici('cuivre').bloc(p(0.092, 0.209, 0.036) + d * 0.027, (0.0055, 0.0013, 0.029), 0.0008, [X, np.cross(d, X), d], simple=True)
    a.ici('bois').cylindre(p(0.092, 0.209, 0.036) + d * 0.052, p(0.092, 0.209, 0.036) + d * 0.076, 0.0070, chanfrein=0.002, cotes=7)
    for s in (1, -1):
        a.ici('porcelaine').cylindre(p(s * 0.030, 0.193, 0.062), p(s * 0.030, 0.212, 0.062), 0.0085, 0.0060, 0.002, 8, (0, 1))
        a.ici('laiton').cylindre(p(s * 0.016, 0.219, 0.062), p(s * 0.041, 0.219, 0.062), 0.0036, chanfrein=0.001, cotes=6)
        a.boule(p(s * 0.0155, 0.219, 0.062), 0.0115, 10, X, 6)
    # Primaire : une spirale de gros tube de cuivre, évasée, sur quatre appuis de porcelaine.
    t = np.linspace(0, 1, 100 if a.fin else 62)
    an = t * 2 * np.pi * 4.0
    a.ici('cuivre').tube(p(0, AXE, 0.137) + np.stack([(0.056 + 0.030 * t) * np.cos(an), (0.056 + 0.030 * t) * np.sin(an), 0.026 * t], 1), 0.0050, 6)
    for k in range(4):
        d = np.array([math.cos(math.radians(45 + 90 * k)), math.sin(math.radians(45 + 90 * k)), 0])
        a.ici('porcelaine').bloc(p(0, AXE, 0.1335) + d * 0.072, (0.021, 0.004, 0.0145), 0.002, [d, np.cross(Z, d), Z], simple=True)
    # Secondaire : le grand bobinage, entre deux joues de porcelaine.
    axe = p(0, AXE, 0)
    a.ici('porcelaine').tour([(0, 0.118), (0.053, 0.118), (0.053, 0.132), (0.045, 0.134)], axe, Z, 20, 0.002)
    a.ici('bobinage').tour([(0.0455, 0.128), (0.0455, 0.404)], axe, Z, 24)
    a.ici('porcelaine').tour([(0.045, 0.398), (0.053, 0.400), (0.053, 0.412), (0.030, 0.416), (0.030, 0.426)], axe, Z, 20, 0.002)
    # Tore et boule du sommet.
    a.ici('laiton')
    tore(a, p(0, AXE, 0.456), 0.079, 0.0285, 26, 10)
    a.tour([(0.030, 0.424), (0.074, 0.440), (0.074, 0.472), (0, 0.474)], axe, Z, 20, 0.002)
    a.cylindre(p(0, AXE, 0.470), p(0, AXE, 0.506), 0.0058, chanfrein=0, cotes=8, bouts=(0, 0))
    a.boule(p(0, AXE, 0.520), 0.0185, 14, etages=8)
    # Cerceau de garde : il tient la bobine par un isolateur.
    t = np.linspace(0, np.pi, 28 if a.fin else 15)
    cerceau = np.stack([0.133 * np.cos(t), 0.015 + 0.178 * np.sin(t) ** 0.85, np.full(len(t), 0.338)], 1) + p(0, 0, 0)
    a.ici('laiton').tube(cerceau, 0.0048, 6, bouts=False)
    a.ici('porcelaine').tour([(0.0055, 0), (0.0100, 0.004), (0.0065, 0.010), (0.0115, 0.015), (0.0070, 0.022), (0.0125, 0.027), (0.0075, 0.034), (0.0075, 0.048)], p(0, 0.196, 0.338), -Y, 9)
    # Bouteilles de Leyde, reliées au primaire ; bornes des câbles qui descendent vers les poignets.
    for s in (1, -1):
        bouteille(a, p(s * 0.1235, 0.122, 0.119), 'torse', 2.25)
        haut = p(s * 0.1235, 0.122, 0.119 + 0.083 * 2.25)
        a.ici('cuivre').tube([haut, haut + [-s * 0.030, 0.004, 0.012], p(s * 0.078, 0.128, 0.215), p(s * 0.080, 0.122, 0.166)], 0.0026, 5, 0.030)
        a.ici('laiton').anneau(p(s * 0.128, 0.015, 0.338), Z, 0.0070, 0.0125, 0.010, 0.002, 9)
        bout(s * 0.128, 0.022, 0.338, 0.0050, 0.014)
    return dict(sommet=p(0, AXE, 0.520), tore=p(0, AXE, 0.456), eclateur=p(0, 0.219, 0.062), primaire=p(0, AXE, 0.150),
                bornes=[p(s * 0.1235, 0.122, 0.119 + 0.083 * 2.25) for s in (1, -1)], cables=[p(s * 0.128, 0.036, 0.338) for s in (1, -1)], cerceau=cerceau[::3])


def cadre_poignet(j, R):
    """Repère du poignet gauche : x vers le petit doigt, y vers le dos de la main, z vers les doigts."""
    base = np.stack([-R[0], R[1], R[2]])
    rond = lambda v: j['mainG'] + (np.asarray(v, float) * [1, 0.84, 1]) @ base  # un poignet est plus large qu'épais
    droit = lambda v: j['mainG'] + np.asarray(v, float) @ base
    return rond, droit


def dispositif(a, j, R):
    """Dispositif électromagnétique du poignet gauche. Renvoie ses points utiles."""
    rond, droit = cadre_poignet(j, R)
    a.place = rond
    a.ici('cuir', 'avantVG').anneau((0, 0, -0.018), Z, 0.0265, 0.0301, 0.0145, 0.0015, 14)  # doublure
    a.ici('acier').anneau((0, 0, -0.018), Z, 0.0300, 0.0336, 0.0165, 0.0012, 18)
    for z in (-0.0335, -0.0025):
        a.ici('laiton').anneau((0, 0, z), Z, 0.0302, 0.0360, 0.0024, 0.0010, 18)
    a.ici('bobinage').tour([(0.0330, -0.0262), (0.0362, -0.0252), (0.0368, -0.018), (0.0362, -0.0108), (0.0330, -0.0098)], (0, 0, 0), Z, 18, 0.0008)
    for an in (20, 160, 215, 325):
        c, s = math.cos(math.radians(an)), math.sin(math.radians(an))
        a.ici('laiton').bloc((c * 0.0372, s * 0.0372, -0.018), (0.0014, 0.0032, 0.0135), 0.0008, base=[(c, s, 0), (-s, c, 0), (0, 0, 1)], simple=True)
    a.place = droit
    y = 0.0305
    a.ici('laiton').bloc((0, y, -0.018), (0.0130, 0.0024, 0.0150), 0.0010, simple=True)
    a.ici('verre')
    ampoule(a, (0, y + 0.0072, -0.0285), (0, y + 0.0072, -0.0075), 0.0046)
    for z0, z1 in ((-0.0315, -0.0262), (-0.0098, -0.0045)):
        a.ici('laiton').cylindre((0, y + 0.0072, z0), (0, y + 0.0072, z1), 0.0053, chanfrein=0.0008, cotes=8)
    for s in (1, -1):
        a.ici('cuivre').tour([(0.0, -0.026), (0.0036, -0.026), (0.0036, -0.010), (0.0, -0.010)], (s * 0.0095, y + 0.0050, 0), Z, 7)
        a.ici('laiton').cylindre((s * 0.0095, y + 0.0050, -0.010), (s * 0.0095, y + 0.0050, 0.0035), 0.0012, chanfrein=0, cotes=5, bouts=(0, 0))
        a.boule((s * 0.0095, y + 0.0050, 0.0050), 0.0031, 6, etages=4)
    # Languette de laiton sur le dos de la main, terminée par un contact de cuivre.
    chemin = np.array([(0, 0.0300, -0.004), (0, 0.0278, 0.010), (0, 0.0222, 0.030), (0, 0.0172, 0.046)])
    if a.fin:
        chemin = arrondir(chemin, 0.05, 5)
    t = np.gradient(chemin, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    a.ici('laiton', 'mainG').extrusion(rectangle(0.0060, 0.0009, 0.0006, 2), [(q, X, np.cross(d, X), 1.0) for q, d in zip(chemin, t)])
    n = unite((0, 0.96, 0.26))
    c = np.array([0, 0.0152, 0.053])
    a.ici('cuivre').tour([(0, 0), (0.0105, 0), (0.0105, 0.0022), (0.0072, 0.0030), (0, 0.0030)], c, n, 12, 0.0006)
    a.ici('laiton').boule(c + n * 0.0036, 0.0034, 8, n, 4)
    a.place = None
    return dict(boules=[droit((s * 0.0095, y + 0.0050, 0.0050)).tolist() for s in (1, -1)], contact=droit(c + n * 0.004).tolist(), ampoule=droit((0, y + 0.0072, -0.018)).tolist(), cable=droit((0.0, y + 0.0060, -0.033)))


# ---------- ce qui court sur l'étoffe ----------
def courbe(controles, pas):
    """Courbe souple passant par des points, découpée tous les `pas` mètres."""
    c = np.asarray(controles, float)
    c = np.concatenate([[2 * c[0] - c[1]], c, [2 * c[-1] - c[-2]]])
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    fins = [0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t ** 2 + (-a + 3 * b - 3 * d + e) * t ** 3) for a, b, d, e in zip(c, c[1:], c[2:], c[3:])]
    q = np.concatenate([*fins, c[-2:-1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    u = np.linspace(0, s[-1], max(2, int(round(s[-1] / pas)) + 1))
    return np.stack([np.interp(u, s, q[:, k]) for k in range(3)], 1)


def coucher(arbre, pts, marge, colle=None, passes=6):
    """Pose une courbe sur une étoffe, à `marge` au-dessus. `colle` : 0 = reste libre, 1 = touche. Renvoie points et normales."""
    p, colle = np.array(pts), np.ones(len(pts)) if colle is None else colle
    aretes = np.stack([np.arange(len(p) - 1), np.arange(1, len(p))], 1)
    fixe = np.zeros(len(p))
    fixe[[0, -1]] = 1
    for _ in range(3):
        n = np.zeros_like(p)
        for i, q in enumerate(p):
            l, nn, _, _ = arbre.find_nearest(Vector(q))
            nn = np.array(nn)
            n[i] = nn
            p[i] = q + (np.array(l) + nn * marge - q) * colle[i]
        p = lisser(p, aretes, passes, 0.5, fixe)
    n = lisser(n, aretes, 10, 0.5)
    return p, n / np.linalg.norm(n, axis=1, keepdims=True)


def laniere(a, p, n, largeur, epaisseur=0.0026):
    """Bande plate le long d'un chemin posé sur une étoffe."""
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    st = []
    for q, nn, d in zip(p, n, t):
        v = unite(nn - d * (nn @ d))
        st.append((q, np.cross(v, d), v, 1.0))
    a.extrusion(rectangle(largeur / 2, epaisseur / 2, epaisseur * 0.4, 2 if a.fin else 0), st)


def boucle(a, p, n, d, large, long_=0.015, fil=0.0017):
    """Boucle rectangulaire de laiton : au point p, normale n, courroie dans la direction d."""
    d = unite(d)
    n = unite(n - d * (n @ d))
    u = np.cross(n, d)  # u × n × d : repère droit
    base = np.stack([u, n, np.cross(u, n)])
    for s in (1, -1):
        a.bloc(p + u * s * (large / 2 + fil), (fil, fil * 1.1, long_), fil * 0.8, base, simple=True)
        a.bloc(p + d * s * long_, (large / 2, fil * 1.1, fil), fil * 0.8, base, simple=True)
    a.bloc(p + n * 0.001, (0.0011, 0.0011, long_), 0.0006, base, simple=True)


# ---------- matières ----------
def matieres_appareils(P):
    """`P` : couleurs `cuir`, `cable`, `bois`."""
    out = {}

    def metal(nom, teinte, terne, rug, usure=0.5):
        m = Matiere(nom)
        voile = m.bruit(38, 5, 0.65).seuil(0.42, 0.74)
        raye = m.bruit(1, 2, 0.7, m.vec(m.x * 900, m.y * 900, m.z * 70))
        c = m.mel(teinte, terne, voile * 0.75)
        c = m.mel(c, m.nuance(teinte, 1.25), m.attr('arete') * usure)
        out[nom] = m.finir(c, m.v(rug) + voile * 0.20 + (raye - 0.5) * 0.12, 1, m.bruit(260, 3) * 0.35 + raye * 0.10, 0.0004)
    metal('acier', (0.40, 0.41, 0.43), (0.17, 0.165, 0.16), 0.30)
    metal('laiton', (0.74, 0.50, 0.19), (0.34, 0.20, 0.075), 0.24)
    metal('cuivre', (0.80, 0.37, 0.21), (0.36, 0.135, 0.075), 0.26)
    metal('or', (0.90, 0.62, 0.22), (0.55, 0.32, 0.09), 0.20)

    m = Matiere('bobinage')  # fil de cuivre verni, spire contre spire
    a, b = patron(m)
    sac = m.x.abs().seuil(0.32, 0.30)  # sur le dos, le fil est plus gros qu'aux poignets
    spires = lambda pas: (b * (2 * math.pi / pas) + m.bruit(30, 2, 0.5, m.vec(a, b)) * 0.8).sin() * 0.5 + 0.5
    fil = spires(0.0017) * (m.v(1) - sac) + spires(0.0046) * sac
    ton = m.bruit(1, 3, 0.7, m.vec(a * 3, b * 420))
    c = m.mel((0.16, 0.040, 0.016), (0.80, 0.30, 0.13), fil.seuil(0.12, 0.75) * (ton * 0.5 + 0.6))
    out['bobinage'] = m.finir(c, m.v(0.26) + (m.v(1) - fil) * 0.35, 0.9, fil * 1.2, 0.0007)

    m = Matiere('verre')  # les ampoules et les bouteilles : verre pâle, dont le jeu fait varier la lueur
    out['verre'] = m.finir(m.nuance((0.115, 0.185, 0.245), m.bruit(60, 3) * 0.3 + 0.85), 0.05, 0)
    m = Matiere('porcelaine')
    c = m.nuance((0.74, 0.71, 0.63), m.bruit(50, 4) * 0.25 + 0.86)
    # Voltmètre : une graduation noire en éventail, le dernier tiers en rouge.
    cx, cz, r_ = CADRAN
    dx, dz = m.x - cx, m.z - (BAS + cz - 0.008)
    loin = (dx * dx + dz * dz).puis(0.5)
    couronne = loin.seuil(r_ * 0.80, r_ * 0.82) * loin.seuil(r_ * 1.02, r_ * 1.00) * m.y.seuil(DOS + 0.1965, DOS + 0.1975)
    for k in range(9):
        an = math.radians(150 - 15 * k)
        u, v = math.cos(an), math.sin(an)
        trait_ = (dx * v - dz * u).abs().seuil(0.0011, 0.0007) * (dx * u + dz * v).seuil(0, 0.002) * couronne
        c = m.mel(c, (0.42, 0.02, 0.015) if k < 3 else (0.02, 0.018, 0.016), trait_)
    out['porcelaine'] = m.finir(c, 0.20, 0, m.bruit(90, 2) * 0.2, 0.0004)

    m = Matiere('bois')  # acajou verni
    veine = m.bruit(1, 5, 0.62, m.vec(m.x * 14, m.y * 170, m.z * 150), 0.4)
    pore = m.bruit(1, 2, 0.7, m.vec(m.x * 60, m.y * 1100, m.z * 1100))
    c = m.nuance(P['bois'], veine * 1.5 + 0.35)
    c = m.mel(c, m.nuance(P['bois'], 0.30), pore.seuil(0.58, 0.72) * 0.7)
    out['bois'] = m.finir(c, m.v(0.20) + pore.seuil(0.55, 0.75) * 0.20, 0, m.v(0) - pore.seuil(0.55, 0.75) * 0.6, 0.0004)

    m = Matiere('cuir')
    grain = m.cellules(620, bord=True).seuil(0.0, 0.10)
    a, b = patron(m)
    c = m.nuance(P['cuir'], m.bruit(22, 5) * 0.8 + 0.62)
    c = m.mel(c, m.nuance(P['cuir'], 2.4), m.attr('arete') * 0.55)
    out['cuir'] = m.finir(m.nuance(c, grain * 0.25 + 0.75), m.v(0.50) - grain * 0.10 + m.bruit(40, 3) * 0.12, 0, grain * 0.5 + m.bruit(60, 3) * 0.5, 0.0006)

    m = Matiere('cable')  # gaine de coton tressé
    a, b = patron(m)
    tresse = ((a * 2300 + b * 1500).sin() * (a * 2300 - b * 1500).sin())
    c = m.mel(P['cable'], m.nuance(P['cable'], 2.6), tresse.seuil(-0.1, 0.5))
    out['cable'] = m.finir(c, 0.80, 0, tresse * 0.6, 0.0006)
    return out
