"""Petits objets que les personnages sortent en jeu. Chacun est un maillage sans articulations, posé autour de l'origine :
- bobine : la bobine de Tesla expérimentale, 31 cm de haut ; agrandie, c'est aussi celle qui se dresse derrière lui.
- montre : une montre à gousset, cadran vers la caméra ; les aiguilles sont à part, pour tourner.
- livre : un gros livre relié ; ses deux moitiés tournent autour du dos, il s'ouvre donc au milieu.
- violon : l'instrument, debout, table vers la caméra ; et l'archet, à part.
- tableau : un tableau noir d'école sur ses pieds ; et un bâton de craie, à part.
- ampoule : une ampoule à incandescence ; le verre et le filament sont à part.
- carnet : un carnet de terrain relié de cuir, qui s'ouvre comme le livre ; ses pages sont couvertes de notes et de croquis.
- naturaliste : ce que Darwin tire de sa sacoche : une loupe, une longue-vue, une ammonite, un sifflet de laiton, une feuille, un lorgnon.
- canne : la canne d'Isaac Newton, en bois sombre, sous un pommeau de laiton ; elle est dessinée depuis son pommeau.
- pomme : une pomme rouge, sa queue et sa feuille.
- prisme : un prisme de verre entre deux montures de laiton ; le verre est à part.
usage : python objets.py <bobine|montre|livre|violon|tableau|ampoule|carnet|naturaliste|canne|pomme|prisme> [apercu]"""
import os
import sys

os.environ['SQUELETTE'] = 'objet:'
from atelier_perso import *  # noqa: E402
from mecanique import *  # noqa: E402
from appareils import *  # noqa: E402
from tenues import attribut  # noqa: E402

CUIVRES = dict(cuir=(0.05, 0.026, 0.016), cable=(0.016, 0.013, 0.012), bois=(0.150, 0.045, 0.020))
O = np.zeros(3)
# Repère du jeu, plus commode pour dessiner : x vers l'avant, y vers le haut, z vers la caméra.
AV, HT, CAM = -Y, Z, -X
g = lambda x, y, z=0.0: np.stack(np.broadcast_arrays(-np.asarray(z, float), -np.asarray(x, float), np.asarray(y, float)), -1)


def bobine_experimentale(a):
    p = lambda x, y, z: np.array([x, y, z])
    a.ici('bois', 'objet').tour([(0, 0.006), (0.070, 0.006), (0.070, 0.016), (0.063, 0.020), (0.063, 0.026), (0, 0.026)], O, Z, 32, 0.002)
    for k in range(4):
        an = math.radians(45 + 90 * k)
        a.ici('laiton').cylindre(p(0.056 * math.cos(an), 0.056 * math.sin(an), 0), p(0.056 * math.cos(an), 0.056 * math.sin(an), 0.007), 0.0065, chanfrein=0.001, cotes=10, bouts=(1, 0))
    a.ici('laiton').anneau((0, 0, 0.027), Z, 0.0570, 0.0605, 0.0016, 0.0006, 32)
    # Primaire sur trois colonnettes de porcelaine.
    a.ici('cuivre').tube(spirale(O, 0.0435, 0.034, 0.080, 5.5, 60 if a.fin else 22), 0.0034, 7)
    for k in range(3):
        an = math.radians(90 + 120 * k)
        x, y = 0.0435 * math.cos(an), 0.0435 * math.sin(an)
        a.ici('porcelaine').cylindre(p(x, y, 0.026), p(x, y, 0.088), 0.0050, chanfrein=0.001, cotes=9, bouts=(0, 1))
        a.ici('laiton').boule(p(x, y, 0.091), 0.0042, 10, etages=6)
    # Secondaire, tore et boule.
    a.ici('porcelaine').tour([(0, 0.026), (0.0290, 0.026), (0.0290, 0.033), (0.0240, 0.034)], O, Z, 28, 0.001)
    a.ici('bobinage').tour([(0.0245, 0.032), (0.0245, 0.226)], O, Z, 32)
    a.ici('porcelaine').tour([(0.0240, 0.222), (0.0290, 0.224), (0.0290, 0.232), (0, 0.234)], O, Z, 28, 0.001)
    a.ici('laiton')
    a.cylindre(p(0, 0, 0.233), p(0, 0, 0.252), 0.0290, chanfrein=0.001, cotes=24, bouts=(0, 1))
    tore(a, p(0, 0, 0.249), 0.0440, 0.0150, 36, 12)
    a.cylindre(p(0, 0, 0.250), p(0, 0, 0.284), 0.0030, chanfrein=0, cotes=10, bouts=(0, 0))
    a.boule(p(0, 0, 0.294), 0.0120, 20, etages=12)
    # Deux bornes et leurs fils.
    for s in (1, -1):
        a.ici('laiton').cylindre(p(0, s * 0.0560, 0.026), p(0, s * 0.0560, 0.040), 0.0036, chanfrein=0.001, cotes=10)
        a.boule(p(0, s * 0.0560, 0.043), 0.0046, 10, etages=6)
        a.ici('cuivre').tube([p(0, s * 0.0560, 0.036), p(0.010, s * 0.0530, 0.050), p(0.006, s * 0.0435, 0.036 if s > 0 else 0.078)], 0.0014, 5, 0.008, bouts=False)


def boitier(a):
    face = lambda r, h: (r * 1.15, h * 1.15)
    a.ici('or', 'objet').tour([face(*q) for q in ((0, -0.0062), (0.0140, -0.0060), (0.0222, -0.0036), (0.0248, 0), (0.0241, 0.0034), (0.0224, 0.0052), (0.0208, 0.0044))], O, -X, 34, 0.0008, haut=Z)
    a.ici('cadran').tour([face(0.0212, 0.0040), face(0, 0.0041)], O, -X, 34, haut=Z)
    a.ici('or').cylindre((0, 0, 0.0275), (0, 0, 0.0335), 0.0040, chanfrein=0.0008, cotes=12)
    t = np.linspace(0, 2 * np.pi, 25 if a.fin else 15)
    a.tube(np.stack([0 * t, 0.0068 * np.sin(t), 0.0385 + 0.0068 * np.cos(t)], 1), 0.0013, 6, bouts=False)


def aiguille(longueur, large, hauteur):
    def faire(a):
        a.ici('bleui', 'objet').plaque(np.array([(-large * 0.7, -0.0045), (large * 0.7, -0.0045), (large, longueur * 0.30), (0, longueur), (-large, longueur * 0.30)]), 0.0004, (-hauteur, 0, 0), -Y, Z, 0)
        a.cylindre((-hauteur, 0, 0), (-hauteur - 0.0008, 0, 0), 0.0017, chanfrein=0, cotes=10, bouts=(0, 1))
    return faire


def matieres_montre(P):
    out = matieres_appareils(P)
    m = Matiere('bleui')
    out['bleui'] = m.finir((0.020, 0.032, 0.085), 0.24, 1)
    m = Matiere('cadran')  # émail blanc, douze traits, un petit cadran pour les secondes ; aucune marque
    dx, dz = m.y * -1, m.z
    loin = (dx * dx + dz * dz).puis(0.5)
    c = m.nuance((0.80, 0.77, 0.69), m.bruit(180, 4) * 0.12 + 0.93)
    encre = (0.014, 0.013, 0.014)
    for k in range(30):
        an = math.pi * k / 30
        u, v = math.sin(an), math.cos(an)
        long_ = 0.0168 if k % 5 == 0 else 0.0206
        c = m.mel(c, encre, (dx * v - dz * u).abs().seuil(*((0.00068, 0.00050) if k % 5 == 0 else (0.00028, 0.00016))) * loin.seuil(long_, long_ + 0.0003) * loin.seuil(0.0225, 0.0222))
    petit = (dx * dx + (dz + 0.0105) * (dz + 0.0105)).puis(0.5)
    c = m.mel(c, encre, (petit - 0.0052).abs().seuil(0.00034, 0.00020))
    c = m.mel(c, encre, dx.abs().seuil(0.00030, 0.00018) * (petit * 1.0).seuil(0.0046, 0.0044) * (dz + 0.0105).seuil(-0.0010, -0.0006))
    out['cadran'] = m.finir(c, 0.10)
    return out


# ---------- livre ----------
LARGE, HAUT_L, EPAIS = 0.158, 0.119, 0.0160  # largeur, demi-hauteur, demi-épaisseur des pages


def demi_livre(s):
    """Un plat et la moitié des pages ; s = 1 vers la caméra. Au creux du dos, la page plonge ; plus loin, elle bombe."""
    def faire(a):
        z0, z1 = sorted((s * EPAIS, s * (EPAIS + 0.0026)))
        a.ici('toile', 'objet').plaque([(-0.001, -HAUT_L - 0.004), (LARGE + 0.004, -HAUT_L - 0.004), (LARGE + 0.004, HAUT_L + 0.004), (-0.001, HAUT_L + 0.004)], 0.0026, g(0, 0, z0), AV, HT, 0.0011)
        x = LARGE * np.linspace(0, 1, 41 if a.fin else 8) ** 1.35
        creux = s * (0.0085 * np.exp(-(x / 0.010) ** 1.2) - 0.0042 * np.sin(np.pi * np.clip(x / 0.105, 0, 1)) ** 1.4)
        y = np.linspace(-HAUT_L, HAUT_L, 7 if a.fin else 2)
        a.ici('page')._grille(g(x[:, None], y[None], creux[:, None]), np.stack(np.broadcast_arrays(x[:, None], y[None]), -1), retourner=s > 0)
        w = np.sort(np.stack([creux, np.full(len(x), s * EPAIS)]), axis=0)
        a.ici('tranche')
        for haut in (1, -1):
            a._grille(g(x[None], haut * HAUT_L, w), np.stack(np.broadcast_arrays(x[None], w), -1), retourner=haut < 0)
        z = np.array([w[0, -1], w[1, -1]])
        a._grille(g(LARGE, y[:, None], z[None]), np.stack(np.broadcast_arrays(z[None], y[:, None]), -1))
    return faire


def dos_livre(a):
    t = np.linspace(-1, 1, 21 if a.fin else 7)
    arc = lambda r, creux: np.stack([t * r, 0.003 - creux * np.sqrt(np.clip(1 - (t * 0.97) ** 2, 0, 1))], 1)
    dehors, dedans = arc(EPAIS + 0.0030, 0.0105), arc(EPAIS + 0.0004, 0.0080)
    profil = np.concatenate([dehors, dedans[::-1]])
    a.ici('dos', 'objet').extrusion(profil, [(g(0, y, 0), CAM, AV, 1.0) for y in np.linspace(-HAUT_L - 0.004, HAUT_L + 0.004, 2)])
    if a.fin:  # nerfs
        for y in (-0.080, -0.036, 0.036, 0.080):
            nerf = np.concatenate([arc(EPAIS + 0.0042, 0.0122), dedans[::-1]])
            a.extrusion(nerf, [(g(0, y + d, 0), CAM, AV, e) for d, e in ((-0.0024, 0.95), (-0.0012, 1.0), (0.0012, 1.0), (0.0024, 0.95))])


def matieres_livre(P):
    out = {}
    lx, ly, lz = (lambda m: -1.0 * m.y), (lambda m: m.z), (lambda m: -1.0 * m.x)
    or_ = (0.86, 0.58, 0.20)
    m = Matiere('toile')  # toile bleu nuit, filets dorés, un motif de cercles ; aucun titre
    x, y = lx(m), ly(m)
    trame = (x * 5200).sin() * 0.5 + (y * 5200).sin() * 0.5
    c = m.nuance((0.012, 0.030, 0.062), m.bruit(26, 5) * 0.7 + 0.66)
    use = m.attr('arete') * 0.9 + m.bruit(18, 5, 0.7).seuil(0.60, 0.80) * 0.35
    c = m.mel(c, (0.060, 0.085, 0.110), use.borner())
    # Coins de cuir.
    coin = (x + y.abs() - (LARGE + 0.004 + HAUT_L + 0.004 - 0.040)).seuil(-0.0004, 0.0004)
    c = m.mel(c, m.nuance((0.085, 0.022, 0.014), m.bruit(60, 4) * 0.8 + 0.6), coin)
    cx, cy = x - 0.084, y
    r_ = (cx * cx + cy * cy).puis(0.5)
    trait_ = lambda d, e=0.00055: d.abs().seuil(e + 0.00025, e)
    bx, by = x - 0.080, y.abs()
    cadre = lambda a_, b_: trait_((bx.abs() - a_).max(by - b_))
    dore = cadre(0.066, 0.102).max(cadre(0.062, 0.098)).max(trait_(r_ - 0.040)).max(trait_(r_ - 0.0375, 0.0003)).max(trait_(r_ - 0.0125)).max(r_.seuil(0.0060, 0.0056))
    for k in range(3):  # trois orbites
        an = math.radians(60 * k + 30)
        u, v = cx * math.cos(an) + cy * math.sin(an), cy * math.cos(an) - cx * math.sin(an)
        dore = dore.max(trait_(((u * u) + (v * v) * 6.5).puis(0.5) - 0.0330, 0.0008))
    dore = dore * (m.v(1) - coin) * m.bruit(90, 4, 0.7).seuil(0.30, 0.46)
    out['toile'] = m.finir(m.mel(c, or_, dore), m.v(0.62) - dore * 0.34 - coin * 0.12, dore * 0.95, trame * 0.30 * (m.v(1) - coin) - dore * 0.8, 0.0004)

    m = Matiere('dos')  # cuir rouge brun, titres absents : seulement des filets
    y = ly(m)
    c = m.nuance((0.105, 0.026, 0.016), m.bruit(48, 5) * 0.9 + 0.55)
    c = m.mel(c, (0.23, 0.085, 0.045), m.attr('arete') * 0.8)
    dore = m.v(0)
    for q in (0.0290, 0.0430, 0.0730, 0.0870, 0.1130):
        dore = dore.max((y.abs() - q).abs().seuil(0.0009, 0.0006))
    dore = dore * m.bruit(110, 4, 0.7).seuil(0.32, 0.46)
    grain = m.cellules(520, bord=True).seuil(0.0, 0.10)
    out['dos'] = m.finir(m.mel(c, or_, dore), m.v(0.46) - dore * 0.20, dore * 0.95, grain * 0.6 - dore, 0.0004)

    m = Matiere('page')  # des lignes de caractères illisibles, une figure par page
    x, y, z = lx(m), ly(m), lz(m)
    c = m.nuance((0.72, 0.655, 0.52), m.bruit(30, 4) * 0.16 + 0.90)
    c = m.mel(c, (0.50, 0.40, 0.26), x.seuil(0.150, 0.160) * 0.45 + x.seuil(0.016, 0.002) * 0.70)
    page = lambda a_, b_, d_, e_: (x - a_).seuil(0, 0.0006) * (b_ - x).seuil(0, 0.0006) * (y - d_).seuil(0, 0.0006) * (e_ - y).seuil(0, 0.0006)
    rang = y / 0.0062
    ligne_ = (rang.frac() - 0.5).abs().seuil(0.24, 0.16)
    numero = (rang - rang.frac())
    mots = m.bruit(1, 1, 0.5, m.vec(x * 210, numero * 7.3)).seuil(0.40, 0.44)
    lettres = m.bruit(1, 2, 0.8, m.vec(x * 1500, y * 700, 3.0)).seuil(0.36, 0.52)
    fin_ = m.bruit(1, 0, 0.5, m.vec(numero * 3.7, 0.5)) * 0.10 + 0.095  # chaque ligne s'arrête où elle peut
    texte = ligne_ * mots * lettres * page(0.022, 0.142, -0.098, 0.098) * (fin_ - x).seuil(-0.0004, 0.0004)
    s_ = z.seuil(-0.0004, 0.0004)  # une figure différente de chaque côté : des cercles, des droites
    fx, fy = x - 0.082, y - 0.030
    f_ = (fx * fx + fy * fy).puis(0.5)
    libre = page(0.045, 0.119, -0.008, 0.068)
    t_ = lambda d: d.abs().seuil(0.0007, 0.0004)
    cercles = t_(f_ - 0.026).max(t_(f_ - 0.013)).max(t_(fx) * f_.seuil(0.034, 0.033)).max(t_(fy) * f_.seuil(0.034, 0.033)).max(f_.seuil(0.0024, 0.0020))
    cone = t_(fx.abs() - fy.abs()).max(t_(fx)).max(t_(fy + 0.0001)).max(t_(((fx * fx) + (fy.abs() - 0.024) * (fy.abs() - 0.024) * 9.0).puis(0.5) - 0.0225)) * (fx.abs() + fy.abs()).seuil(0.055, 0.054)
    figure_ = cercles * s_ + cone * (m.v(1) - s_)
    encre = (texte * (m.v(1) - libre)).max(figure_ * libre)
    out['page'] = m.finir(m.mel(c, (0.035, 0.028, 0.024), encre * 0.86), 0.82, 0, m.bruit(40, 3) * 0.4, 0.0004)

    m = Matiere('tranche')
    feuilles = m.bruit(1, 3, 0.8, m.vec(m.x * 2600, m.y * 18, m.z * 18))
    c = m.nuance((0.66, 0.57, 0.41), feuilles * 0.75 + 0.55)
    out['tranche'] = m.finir(m.mel(c, (0.34, 0.24, 0.13), m.bruit(16, 5).seuil(0.55, 0.80) * 0.4), 0.80, 0, feuilles, 0.0006)
    return out


# ---------- violon ----------
# Demi-largeur de la caisse le long de sa hauteur : grande hanche, coin, échancrure, coin, petite hanche.
CONTOUR = np.array([(0, 0), (0.0008, 0.018), (0.003, 0.036), (0.008, 0.056), (0.017, 0.075), (0.030, 0.090), (0.048, 0.100), (0.070, 0.104), (0.095, 0.1025), (0.118, 0.098), (0.135, 0.0945), (0.147, 0.0940), (0.1535, 0.0960),
                    (0.1555, 0.0885), (0.160, 0.078), (0.168, 0.067), (0.180, 0.0585), (0.195, 0.0555), (0.210, 0.057), (0.221, 0.063), (0.228, 0.071), (0.2310, 0.0800),
                    (0.236, 0.0772), (0.245, 0.0775), (0.262, 0.0815), (0.285, 0.084), (0.305, 0.0825), (0.322, 0.076), (0.335, 0.066), (0.345, 0.053), (0.351, 0.040), (0.3545, 0.025), (0.356, 0.013), (0.3562, 0)])
ECLISSE, BORD_V = 0.0150, 0.0040  # demi-hauteur des éclisses, épaisseur du bord
PONT = 0.195  # où se tient le chevalet


def voute(l, v):
    """Bombé de la table et du fond : nul au bord, avec une petite gorge avant de monter."""
    plein = np.clip(1 - np.abs(v) ** 1.6, 0, 1) ** 1.35
    fin_ = np.clip(l / 0.075, 0, 1), np.clip((0.3562 - l) / 0.065, 0, 1)
    return 0.0145 * plein * (np.sin(fin_[0] * np.pi / 2) * np.sin(fin_[1] * np.pi / 2)) ** 0.8


def violon(a):
    c = CONTOUR
    if a.fin:  # plus de points, sans adoucir les quatre coins
        c = np.concatenate([np.stack([np.interp(t, [0, 1], [p[0], q[0]]), np.interp(t, [0, 1], [p[1], q[1]])], 1) for p, q in zip(c, c[1:]) for t in [np.linspace(0, 1, 5)[:-1]]] + [c[-1:]])
        coins = np.isin(np.round(c[:, 0], 5), [0, 0.1535, 0.2310, 0.3562])
        c = lisser(c, np.stack([np.arange(len(c) - 1), np.arange(1, len(c))], 1), 6, 0.5, coins * 1.0)
    l, w = c[:, 0], c[:, 1]
    v = np.linspace(-1, 1, 41) if a.fin else np.array([-1, -0.88, -0.5, 0, 0.5, 0.88, 1])
    for face, nom in ((1, 'epicea'), (-1, 'erable')):
        z = face * (ECLISSE + BORD_V + voute(l[:, None], v[None]))
        p = g(w[:, None] * v[None], l[:, None], z)
        a.ici(nom, 'objet')._grille(p, np.stack(np.broadcast_arrays(w[:, None] * v[None], l[:, None]), -1), retourner=face > 0)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    haut = [(0, ECLISSE + BORD_V), (0, ECLISSE), (-0.0028, ECLISSE), (-0.0028, -ECLISSE), (0, -ECLISSE), (0, -ECLISSE - BORD_V)] if a.fin else [(0, ECLISSE + BORD_V), (0, -ECLISSE - BORD_V)]
    for cote in (1, -1):
        p = np.stack([g(cote * np.maximum(w + r_, 0), l, np.full(len(l), z)) for r_, z in haut], 1)
        q = np.array([z for _, z in haut]) + np.linspace(0, 0.004, len(haut))
        a.ici('erable')._grille(p, np.stack(np.broadcast_arrays(q[None], s[:, None]), -1), retourner=cote > 0)
    dessus = ECLISSE + BORD_V
    # Manche, cheviller, volute.
    demi_rond = lambda r, h: [(r * math.cos(t), -h * math.sin(t)) for t in np.linspace(0, np.pi, 9 if a.fin else 5)]
    st = [(0.340, 0.0165, 0.034), (0.352, 0.0150, 0.026), (0.372, 0.0140, 0.0145), (0.420, 0.0130, 0.0130), (0.468, 0.0122, 0.0125), (0.482, 0.0120, 0.0150)]
    pente = lambda y: dessus + 0.0065 - (y - 0.340) * 0.085  # le manche part un peu en arrière
    for (y0, r0, h0), (y1, r1, h1) in zip(st, st[1:]):
        k = np.linspace(0, 1, 4 if a.fin else 2)
        rang = []
        for t in k:
            y, r_, h = y0 + (y1 - y0) * t, r0 + (r1 - r0) * t, h0 + (h1 - h0) * t
            rang.append([g(x, y, pente(y) + z) for x, z in demi_rond(r_, h)])
        rang = np.array(rang)
        uv = np.stack(np.broadcast_arrays(np.linspace(0, 0.04, rang.shape[1])[None], (y0 + (y1 - y0) * k)[:, None]), -1)
        a.ici('erable')._grille(rang, uv, retourner=False)
    y0 = 0.482
    a.ici('erable')
    tete = [(g(0, y0, pente(y0) - 0.0065), 0.0120, 0.0095), (g(0, y0 + 0.030, pente(y0) - 0.0125), 0.0108, 0.0085), (g(0, y0 + 0.058, pente(y0) - 0.0200), 0.0090, 0.0070)]
    a.extrusion(rectangle(1, 1, 0.3, 2 if a.fin else 1), [(o, AV * u, CAM * v_, 1.0) for o, u, v_ in tete])
    t = np.linspace(0, 2 * np.pi * 1.55, 44 if a.fin else 15)  # la volute, une spirale qui se referme
    r_ = np.interp(t, [0, t[-1]], [0.0150, 0.0040])
    centre = g(0, y0 + 0.073, pente(y0) - 0.0285)
    a.tube(centre + HT * (np.cos(t + 2.6) * r_)[:, None] + CAM * (np.sin(t + 2.6) * r_)[:, None], np.interp(t, [0, t[-1]], [0.0062, 0.0050]), 7)
    for s_ in (1, -1):
        a.cylindre(centre, centre + AV * s_ * 0.0135, 0.0070, 0.0050, 0.001, 9, (0, 1))
    # Chevilles.
    for k in range(4):
        s_, y = (1, -1, 1, -1)[k], y0 + 0.012 + 0.011 * k
        o = g(0, y, pente(y0) - 0.0085 - 0.0032 * k)
        a.ici('ebene').cylindre(o - AV * s_ * 0.013, o + AV * s_ * 0.020, 0.0026, 0.0034, 0, 6, (0, 0))
        a.bloc(o + AV * s_ * 0.0265, (0.0072, 0.0068, 0.0022), 0.002, simple=True)
    # Touche, cordier, mentonnière, chevalet, cordes.
    for y0_, y1_, r0, r1, z0_, z1_, h in ((0.215, 0.482, 0.0208, 0.0120, dessus + 0.0205, pente(0.482) + 0.0050, 0.0030), (0.010, 0.122, 0.0090, 0.0205, dessus + 0.0105, dessus + 0.0225, 0.0055)):
        k = np.linspace(0, 1, 6 if a.fin else 2)
        coupe = np.array([[g(x, y0_ + (y1_ - y0_) * t, (z0_ + (z1_ - z0_) * t) + z) for x, z in [(e * (r0 + (r1 - r0) * t), d if abs(e) < 1.01 else 0) for e, d in [(1, -0.0045)] + [(x, h * (1 - x * x)) for x in np.linspace(1, -1, 9 if a.fin else 5)] + [(-1, -0.0045), (1, -0.0045)]]] for t in k])
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(coupe[-1], axis=0), axis=1))])
        a.ici('ebene')._grille(coupe, np.stack(np.broadcast_arrays(long[None], (y0_ + (y1_ - y0_) * k)[:, None]), -1), retourner=False)
        for q, sens in ((coupe[0][:-1], True), (coupe[-1][:-1], False)):
            a.ilot(q, [list(range(len(q)))[::-1 if sens else 1]], [np.stack([q @ AV, q @ CAM], 1)[::-1 if sens else 1]])
    a.tour([(0, 0), (0.030, 0.0025), (0.034, 0.0055), (0.031, 0.0085), (0, 0.0050)], g(-0.046, 0.026, dessus + 0.0105), CAM, 18, 0.001)
    a.ici('acier').cylindre(g(-0.046, 0.002, -ECLISSE), g(-0.046, 0.002, dessus + 0.012), 0.0022, chanfrein=0, cotes=6, bouts=(0, 0))
    pied = [(0.0205, 0), (0.0205, 0.004), (0.0165, 0.012), (0.0190, 0.022), (0.0195, 0.0275), (0.0100, 0.0325), (0, 0.0338), (-0.0100, 0.0325), (-0.0195, 0.0275), (-0.0190, 0.022), (-0.0165, 0.012), (-0.0205, 0.004), (-0.0205, 0), (-0.0120, 0), (-0.0080, 0.0055), (0.0080, 0.0055), (0.0120, 0)]
    base = float(dessus + voute(np.array(PONT), np.array(0.0)))
    a.ici('epicea').plaque(pied, 0.0032, g(0, PONT + 0.0016, base - 0.0010), AV, CAM, 0.0006)
    for k in range(4):
        x = (-0.0165, -0.0056, 0.0056, 0.0165)[k]
        dy = 0.0003
        pts = [g(x * 0.72, 0.112, dessus + 0.0265), g(x, PONT, base + 0.0330 - abs(x) * 0.12 + dy), g(x * 0.62, 0.484, pente(0.484) + 0.0086 - abs(x) * 0.05)]
        a.ici('acier').tube(pts, 0.0005 if a.fin else 0.0007, 4 if a.fin else 3, bouts=False)


def archet(a):
    """Tenu par la hausse, à l'origine ; la pointe en haut, le crin vers l'arrière de l'image (z < 0)."""
    y = np.linspace(-0.030, 0.690, 25 if a.fin else 7)
    galbe = -0.0085 * np.sin(np.pi * np.clip((y - 0.03) / 0.66, 0, 1))  # la baguette se creuse vers le crin
    a.ici('baguette', 'objet').tube(g(0, y, 0.004 + galbe), np.interp(y, [-0.03, 0.69], [0.0044, 0.0029]), 6)
    a.ici('baguette').plaque([(0.683, 0.0068), (0.699, 0.0062), (0.705, -0.0195), (0.694, -0.0200), (0.684, -0.0060)], 0.0075, g(-0.00375, 0, 0), HT, CAM, 0.0012)
    a.ici('ebene').bloc(g(0, 0.012, -0.0080), (0.0062, 0.0245, 0.0085), 0.0025, np.stack([AV, HT, CAM]))
    a.ici('acier').bloc(g(0, 0.0375, -0.0135), (0.0066, 0.0022, 0.0042), 0.001, np.stack([AV, HT, CAM]), simple=True)
    a.cylindre(g(0, -0.044, 0.004), g(0, -0.030, 0.004), 0.0046, chanfrein=0.0008, cotes=8)
    a.ici('cable').cylindre(g(0, 0.040, 0.0036), g(0, 0.092, 0.0022), 0.0050, 0.0046, 0, 8, (0, 0))
    a.ici('crin').bloc(g(0, 0.366, -0.0166), (0.0046, 0.3300, 0.0006), 0.0004, np.stack([AV, HT, CAM]), simple=True)


def matieres_violon(P):
    out = matieres_appareils(P)
    lx, ly = (lambda m: -1.0 * m.y), (lambda m: m.z)

    def vernis(nom, clair, fonce, table):
        m = Matiere(nom)
        x, y = lx(m), ly(m)
        if table:  # épicéa : des cernes droits et serrés
            fil = m.bruit(1, 3, 0.7, m.vec(m.x * 40, m.y * 620, m.z * 5))
            onde_ = m.v(0.5)
        else:  # érable ondé
            fil = m.bruit(1, 3, 0.7, m.vec(m.x * 200, m.y * 260, m.z * 16))
            onde_ = m.bruit(1, 3, 0.6, m.vec(m.x * 9, m.y * 12, m.z * 95), 0.5)
        c = m.mel(fonce, clair, (fil * 0.55 + onde_.seuil(0.30, 0.70) * 0.45).borner())
        bord_ = m.attr('bord')
        c = m.nuance(c, bord_.seuil(0.0, 0.055) * 0.42 + 0.60)  # le vernis s'assombrit vers les bords
        c = m.mel(c, (0.012, 0.008, 0.006), (bord_ - 0.0048).abs().seuil(0.0010, 0.0006))  # filet
        creux = m.v(0)
        if table:  # les ouïes : une hampe qui ondule, deux œils
            u = x.abs()
            t = (y - PONT) / 0.0335
            axe = m.v(0.0345) - t * 0.0125 + (t * math.pi).sin() * 0.0052
            hampe = ((u - axe).abs() - (m.v(0.0019) - t * t * 0.0010)).seuil(0.00035, -0.00035) * t.abs().seuil(1.02, 0.98)
            rond = lambda a_, b_, r_: (((u - a_) * (u - a_) + (y - b_) * (y - b_)).puis(0.5)).seuil(r_ + 0.0003, r_ - 0.0003)
            cran = (y - PONT).abs().seuil(0.0009, 0.0005) * (u - axe).abs().seuil(0.0050, 0.0046)
            creux = hampe.max(rond(0.0265, PONT + 0.0315, 0.0034)).max(rond(0.0425, PONT - 0.0320, 0.0044)).max(cran) * m.x.seuil(-0.012, -0.016)
            colophane = (y - 0.225).abs().seuil(0.026, 0.004) * x.abs().seuil(0.050, 0.010) * m.bruit(60, 4).seuil(0.30, 0.60)
            c = m.mel(c, (0.60, 0.50, 0.36), colophane * 0.30)
        c = m.mel(c, (0.006, 0.004, 0.003), creux)
        c = m.mel(c, m.nuance(clair, 1.35), m.attr('arete') * 0.45)
        out[nom] = m.finir(c, m.v(0.17) + creux * 0.7 + m.bruit(40, 4) * 0.12, 0, fil * 0.12 - creux * 3.0, 0.0006)
    vernis('epicea', (0.43, 0.150, 0.036), (0.24, 0.062, 0.014), True)
    vernis('erable', (0.36, 0.096, 0.024), (0.130, 0.026, 0.008), False)
    m = Matiere('ebene')
    fil = m.bruit(1, 4, 0.7, m.vec(m.x * 300, m.y * 300, m.z * 22))
    out['ebene'] = m.finir(m.mel((0.010, 0.008, 0.007), (0.034, 0.025, 0.020), fil), m.v(0.26) + fil * 0.18, 0, fil * 0.3, 0.0004)
    m = Matiere('baguette')
    fil = m.bruit(1, 4, 0.7, m.vec(m.x * 260, m.y * 260, m.z * 12))
    out['baguette'] = m.finir(m.mel((0.085, 0.018, 0.008), (0.27, 0.075, 0.030), fil), 0.24, 0, fil * 0.2, 0.0004)
    m = Matiere('crin')
    fil = m.bruit(1, 2, 0.8, m.vec(m.x * 900, m.y * 3200, m.z * 4))
    out['crin'] = m.finir(m.mel((0.46, 0.42, 0.34), (0.80, 0.77, 0.68), fil), 0.55, 0, fil, 0.0004)
    return out


def marquer_violon(fins):
    """Distance de chaque point au contour de la caisse : le filet et l'ombre du vernis la suivent."""
    arbre = KDTree(4000)
    t = np.linspace(0, 1, 2000)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(CONTOUR, axis=0), axis=1))])
    l, w = np.interp(t * s[-1], s, CONTOUR[:, 0]), np.interp(t * s[-1], s, CONTOUR[:, 1])
    for i, (a_, b_) in enumerate(zip(np.concatenate([w, -w]), np.concatenate([l, l]))):
        arbre.insert((a_, b_, 0), i)
    arbre.balance()
    for nom in ('epicea', 'erable'):
        if nom in fins:
            v = points(fins[nom][0])
            d = np.array([arbre.find((-q[1], q[2], 0))[2] for q in v])
            dedans = (v[:, 2] < 0.3562) & (np.abs(v[:, 0]) > ECLISSE)
            attribut(fins[nom][0], 'bord', np.where(dedans, d, 0.05))


# ---------- carnet de terrain ----------
def matieres_carnet(P):
    """Le livre, relié de cuir fauve et rempli à la main : aucun titre, rien de doré."""
    out = {k: v for k, v in matieres_livre(P).items() if k == 'tranche'}
    lx, ly, lz = (lambda m: -1.0 * m.y), (lambda m: m.z), (lambda m: -1.0 * m.x)
    for nom_, teinte in (('toile', (0.150, 0.062, 0.024)), ('dos', (0.085, 0.034, 0.015))):
        m = Matiere(nom_)
        x, y = lx(m), ly(m)
        c = m.nuance(teinte, m.bruit(34, 5) * 0.9 + 0.55)
        use = m.attr('arete') * 0.9 + m.bruit(20, 5, 0.7).seuil(0.58, 0.80) * 0.45
        c = m.mel(c, (0.34, 0.19, 0.095), use.borner())
        grain = m.cellules(460, bord=True).seuil(0.0, 0.10)
        filet = ((x - 0.080).abs() - 0.068).max(y.abs() - 0.106).abs().seuil(0.0011, 0.0006) if nom_ == 'toile' else m.v(0)  # repoussé dans le cuir
        out[nom_] = m.finir(m.mel(c, (0.045, 0.018, 0.008), filet * 0.7), m.v(0.56) - use * 0.10, 0, grain * 0.6 - filet, 0.0005)
    m = Matiere('page')
    x, y, z = lx(m), ly(m), lz(m)
    c = m.nuance((0.74, 0.67, 0.53), m.bruit(26, 4) * 0.22 + 0.86)
    c = m.mel(c, (0.46, 0.35, 0.21), m.bruit(9, 4, 0.6).seuil(0.62, 0.72) * 0.35 + x.seuil(0.016, 0.002) * 0.70)
    # Une écriture penchée, en lignes un peu tremblées.
    yy = y + m.bruit(1, 2, 0.5, m.vec(x * 22, y * 9)) * 0.0022
    rang = yy / 0.0088
    numero = rang - rang.frac()
    boucles = ((x + yy * 0.5) * 1750).sin() * 0.5 + 0.5
    trait = (rang.frac() - 0.5 + (boucles - 0.5) * 0.34).abs().seuil(0.13, 0.06)
    mots = m.bruit(1, 1, 0.5, m.vec(x * 150, numero * 7.3)).seuil(0.38, 0.43)
    dans = (x - 0.020).seuil(0, 0.0006) * (0.146 - x).seuil(0, 0.0006) * (0.100 - y.abs()).seuil(0, 0.0006)
    s_ = z.seuil(-0.0004, 0.0004)
    # À gauche, un arbre qui se ramifie ; à droite, un bec, trois fois.
    t_ = lambda d, e=0.0008: d.abs().seuil(e + 0.0004, e)
    branche = lambda x0, y0, x1, y1: (lambda ax, ay, l: t_((ax * (y1 - y0) - ay * (x1 - x0)) * (1 / l)) * ((ax * (x1 - x0) + ay * (y1 - y0)) * (1 / l ** 2) - 0.5).abs().seuil(0.505, 0.500))(x - x0, y - y0, math.hypot(x1 - x0, y1 - y0))
    traits = [(0.083, -0.012, 0.083, 0.018), (0.083, 0.018, 0.060, 0.044), (0.083, 0.018, 0.106, 0.040), (0.060, 0.044, 0.050, 0.070), (0.060, 0.044, 0.070, 0.072), (0.106, 0.040, 0.094, 0.066), (0.106, 0.040, 0.120, 0.062)]
    arbre = branche(*traits[0])
    for q in traits[1:]:
        arbre = arbre.max(branche(*q))
    bec = m.v(0)
    for k, large in enumerate((0.007, 0.011, 0.016)):
        fx, fy = x - 0.052 - 0.032 * k, y - 0.030
        bec = bec.max(t_((fx * fx + fy * fy).puis(0.5) - 0.0115)).max(t_(fy.abs() + (fx - 0.011) * (large / 0.030) - large * 0.5) * (fx - 0.019).abs().seuil(0.0105, 0.0100))
    libre = (x - 0.040).seuil(0, 0.0006) * (0.134 - x).seuil(0, 0.0006) * (y + 0.016).seuil(0, 0.0006) * (0.076 - y).seuil(0, 0.0006)
    croquis = arbre * s_ + bec * (m.v(1) - s_)
    encre = (trait * mots * dans * (m.v(1) - libre)).max(croquis * libre)
    out['page'] = m.finir(m.mel(c, (0.060, 0.038, 0.026), encre * 0.84), 0.84, 0, m.bruit(40, 3) * 0.5, 0.0004)
    return out


# ---------- ce que contient la sacoche d'un naturaliste ----------
def loupe(a):
    a.ici('laiton', 'objet').anneau(g(0, 0.078), CAM, 0.0345, 0.0385, 0.0036, 0.0012, 30 if a.fin else 18)
    a.cylindre(g(0, 0.026), g(0, 0.041), 0.0046, 0.0040, 0.001, 9)
    a.ici('cuir').cylindre(g(0, -0.056), g(0, 0.027), 0.0078, 0.0058, 0.0022, 10)


def longuevue(a):
    tube = [(0, -0.110), (0.0125, -0.110), (0.0125, -0.103), (0.0105, -0.100), (0.0105, -0.045), (0.0125, -0.044), (0.0125, -0.038)]
    a.ici('laiton', 'objet').tour(tube + [(0.0135, -0.036), (0.0135, 0.030), (0.0155, 0.031), (0.0155, 0.038), (0.0165, 0.040)], O, HT, 18, 0.0008)
    a.ici('cuir').tour([(0.0165, 0.040), (0.0172, 0.044), (0.0180, 0.126), (0.0172, 0.130)], O, HT, 18, 0.0008)
    a.ici('laiton').tour([(0.0172, 0.130), (0.0205, 0.131), (0.0205, 0.148), (0.0172, 0.148), (0.0165, 0.138), (0, 0.138)], O, HT, 18, 0.0008)


def fossile(a):
    """Une ammonite : deux tours et demi de spirale, côtelés."""
    t = np.linspace(0, 1, 90 if a.fin else 34)
    an, r = t * 2.6 * 2 * np.pi, 0.0075 * np.exp(1.62 * t)
    chemin = g(r * np.cos(an), r * np.sin(an))
    rayons = r * 0.47 * (1 + (0.10 * np.sin(an * 11) if a.fin else 0))
    a.ici('pierre', 'objet')
    for s in range(0, len(t) - 1):
        a.cylindre(chemin[s], chemin[s + 1], rayons[s], rayons[s + 1], 0, 10 if a.fin else 7, (1, 1) if s in (0, len(t) - 2) else (0, 0))


def sifflet(a):
    a.ici('laiton', 'objet').tour([(0, -0.030), (0.0050, -0.030), (0.0060, -0.027), (0.0060, 0.016), (0.0042, 0.020), (0.0042, 0.034), (0, 0.034)], O, HT, 12, 0.0006)
    a.anneau(g(0, -0.034), CAM, 0.0026, 0.0042, 0.0010, 0.0004, 10)


def feuille(a):
    t = np.linspace(0, 1, 19 if a.fin else 9)
    large = 0.026 * np.sin(np.pi * t ** 0.72) ** 0.9
    contour = np.concatenate([np.stack([large, t * 0.100], 1), np.stack([-large, t * 0.100], 1)[::-1][1:-1]])
    a.ici('feuille', 'objet').plaque(contour, 0.0008, g(0, -0.020, 0), AV, HT, 0)
    a.tube([g(0, -0.046, 0), g(0.001, -0.032, 0), g(0, -0.018, 0)], 0.0013, 5)


def lorgnon(a):
    """Un lorgnon de lecture : deux cercles fins et leur pont."""
    a.ici('laiton', 'objet')
    for s in (1, -1):
        a.anneau(g(0, 0, s * 0.032), AV, 0.0195, 0.0212, 0.0009, 0.0004, 24 if a.fin else 16)
    a.tube([g(0, 0.004, -0.0115), g(0.003, 0.010, 0), g(0, 0.004, 0.0115)], 0.0010, 5)


def matieres_naturaliste(P):
    out = {k: v for k, v in matieres_appareils(dict(P, cuir=(0.110, 0.046, 0.018))).items() if k in ('laiton', 'cuir')}
    m = Matiere('pierre')
    c = m.nuance((0.30, 0.235, 0.165), m.bruit(60, 5) * 0.8 + 0.6)
    c = m.mel(c, (0.10, 0.075, 0.055), m.bruit(150, 4).seuil(0.52, 0.70) * 0.6)
    out['pierre'] = m.finir(m.mel(c, (0.52, 0.44, 0.33), m.attr('arete') * 0.7), 0.78, 0, m.bruit(240, 4), 0.0006)
    m = Matiere('feuille')
    x, y = -1.0 * m.y, m.z
    nervure = x.abs().seuil(0.0011, 0.0005).max(((y - x.abs() * 0.9) * 420).sin().seuil(0.93, 0.99))
    out['feuille'] = m.finir(m.mel(m.nuance((0.085, 0.170, 0.035), m.bruit(70, 4) * 0.7 + 0.65), (0.26, 0.36, 0.13), nervure * 0.8), 0.55, 0, nervure, 0.0004)
    return out


# ---------- ce que porte Isaac Newton ----------
CANNE = 0.90  # m, du centre du pommeau au bout


def canne(a):
    boule = [(0.022 * math.cos(u), 0.022 * math.sin(u)) for u in np.linspace(-0.98, math.pi / 2, 26 if a.fin else 9)]
    a.ici('laiton', 'objet').tour([(0.0108, -0.0630), (0.0126, -0.0615), (0.0126, -0.0575), (0.0112, -0.0560), (0.0112, -0.0285), (0.0135, -0.0265), (0.0135, -0.0225), (0.0105, -0.0200)] + boule, O, HT, 28 if a.fin else 16, 0.0006)
    y = np.linspace(-0.062, 0.050 - CANNE, 60 if a.fin else 7)
    noeuds = sum(0.0011 * np.exp(-((y + k) / 0.009) ** 2) for k in (0.21, 0.37, 0.52, 0.68)) if a.fin else 0
    a.ici('bois').tour(np.stack([np.interp(y, [0.05 - CANNE, -0.062], [0.0070, 0.0108]) + noeuds, y], 1)[::-1], O, HT, 14 if a.fin else 9)
    a.ici('laiton').tour([(0, -CANNE), (0.0052, -CANNE), (0.0062, 0.004 - CANNE), (0.0080, 0.051 - CANNE), (0.0066, 0.053 - CANNE)], O, HT, 12, 0.0005)


def pomme(a):
    an = np.linspace(0, math.pi, 41 if a.fin else 13)
    r = 0.041 * np.sin(an) * (1.02 + 0.07 * np.cos(an))
    y = -0.0375 * np.cos(an) + 0.0085 * np.exp(-(an / 0.34) ** 2) - 0.0135 * np.exp(-((math.pi - an) / 0.42) ** 2)
    a.ici('peau_pomme', 'objet').tour(np.stack([np.maximum(r, 0), y], 1), O, HT, 36 if a.fin else 18)
    a.ici('tige').tube([g(0, 0.022, 0), g(0.001, 0.036, 0.001), g(0.006, 0.048, 0.002)], 0.0016, 6)
    t = np.linspace(0, 1, 15 if a.fin else 7)
    large = 0.0115 * np.sin(np.pi * t ** 0.75) ** 0.9
    contour = np.concatenate([np.stack([large, t * 0.040], 1), np.stack([-large, t * 0.040], 1)[::-1][1:-1]])
    u = np.array(g(0.86, 0.50, 0.10))
    u = u / np.linalg.norm(u)
    v = np.cross(u, np.array(g(0.0, 0.0, 1.0)))
    a.ici('feuille').plaque(contour, 0.0007, g(0.003, 0.041, 0.001), np.cross(v, u) / np.linalg.norm(v), u, 0)


COTE_P, LONG_P = 0.021, 0.052  # rayon du triangle, demi-longueur du prisme


def triangle(r):
    return [(r * math.cos(math.radians(90 + 120 * k)), r * math.sin(math.radians(90 + 120 * k))) for k in range(3)]


def monture(a):
    a.ici('laiton', 'objet')
    for s in (1, -1):
        bas = min(s * LONG_P, s * (LONG_P + 0.008))
        a.plaque(triangle(COTE_P * 1.22), 0.008, g(0, bas, 0), CAM, AV, 0.0010)
        a.boule(g(0, s * (LONG_P + 0.011), 0), 0.0050, 12, etages=7)


def verre_prisme(a):
    a.ici('verre', 'objet').plaque(triangle(COTE_P), 2 * LONG_P, g(0, -LONG_P, 0), CAM, AV, 0.0008)


def matieres_canne(P):
    return {k: v for k, v in matieres_appareils(dict(P, bois=(0.030, 0.014, 0.008))).items() if k in ('laiton', 'bois')}


def matieres_pomme(P):
    out = {k: v for k, v in matieres_naturaliste(P).items() if k == 'feuille'}
    m = Matiere('peau_pomme')
    x, y, z = -1.0 * m.y, m.z, -1.0 * m.x
    # Rouge sombre flammé, plus jaune du côté de l'ombre et près de la queue ; de petits points clairs.
    flammes = m.bruit(1, 4, 0.6, m.vec(x * 150, y * 14, z * 150))
    c = m.mel((0.330, 0.014, 0.014), (0.115, 0.004, 0.008), flammes.seuil(0.42, 0.66))
    c = m.mel(c, (0.52, 0.25, 0.045), (z * -14 + 0.1 + (flammes - 0.5) * 1.4).borner() * 0.55)
    creux = (x * x + z * z).puis(0.5).seuil(0.016, 0.006) * y.seuil(0.0, 0.006)
    c = m.mel(c, (0.33, 0.23, 0.05), creux * 0.8)
    c = m.mel(c, (0.62, 0.34, 0.16), m.cellules(330).seuil(0.16, 0.09) * 0.5)
    out['peau_pomme'] = m.finir(c, 0.26, 0, m.bruit(60, 3) * 0.4, 0.0004)
    m = Matiere('tige')
    out['tige'] = m.finir(m.nuance((0.075, 0.042, 0.020), m.bruit(300, 4) * 0.8 + 0.6), 0.8)
    return out


def matieres_prisme(P):
    return {k: v for k, v in matieres_appareils(P).items() if k in ('laiton', 'verre')}


# ---------- tableau noir ----------
CADRE_T = (0.98, 0.55, 1.42)  # demi-largeur, demi-hauteur et hauteur du centre de l'ardoise


def tableau(a):
    l, h, y0 = CADRE_T
    base = np.stack([AV, HT, CAM])
    a.ici('ardoise', 'objet').bloc(g(0, y0, 0), (l, h, 0.010), 0.001, base, simple=True)
    for s in (1, -1):
        a.ici('chene').bloc(g(0, y0 + s * (h + 0.026), 0), (l + 0.055, 0.030, 0.019), 0.005, base)
        a.bloc(g(s * (l + 0.026), y0, 0), (0.030, h, 0.019), 0.005, base)
        x = s * (l + 0.088)
        a.bloc(g(x, 0.93, 0), (0.024, 0.885, 0.030), 0.005, base)
        a.bloc(g(x, 0.052, 0), (0.026, 0.036, 0.300), 0.008, base)  # pied
        for d in (1, -1):
            a.poutre(g(x, 0.075, d * 0.215), g(x, 0.33, d * 0.022), (0.016, 0.013), 0.004, AV)
        a.ici('laiton').cylindre(g(s * (l + 0.108), y0, 0), g(s * (l + 0.135), y0, 0), 0.020, chanfrein=0.004, cotes=12)
    a.ici('chene').bloc(g(0, 0.24, 0), (l + 0.066, 0.034, 0.014), 0.004, base)
    a.bloc(g(0, y0 - h - 0.052, 0.050), (l * 0.86, 0.007, 0.040), 0.003, base)  # rigole
    a.bloc(g(0, y0 - h - 0.040, 0.087), (l * 0.86, 0.012, 0.005), 0.002, base, simple=True)
    a.ici('feutre').bloc(g(0.46, y0 - h - 0.027, 0.048), (0.066, 0.016, 0.024), 0.005, base)
    for x, r_, t in ((-0.30, 0.035, 0.1), (-0.22, 0.022, -0.3), (0.05, 0.030, 0.2)):
        d = unite(AV * math.cos(t) + CAM * math.sin(t))
        a.ici('craie').cylindre(g(x, y0 - h - 0.0395, 0.045) - d * r_, g(x, y0 - h - 0.0395, 0.045) + d * r_, 0.0055, chanfrein=0.001, cotes=7)


def craie(a):
    a.ici('craie', 'objet').cylindre(g(0, -0.036, 0), g(0, 0.036, 0), 0.0056, 0.0050, 0.0012, 9)


def matieres_tableau(P):
    out = {k: v for k, v in matieres_appareils(P).items() if k == 'laiton'}
    m = Matiere('ardoise')  # vert presque noir, voilé de craie mal effacée
    x, y = -1.0 * m.y, m.z
    c = m.nuance((0.017, 0.030, 0.026), m.bruit(30, 4) * 0.4 + 0.8)
    passe = m.bruit(1, 4, 0.6, m.vec(x * 2.2 + y * 1.6, y * 9 - x * 3.0), 0.8)
    voile = passe.seuil(0.42, 0.85) * 0.065 + m.bruit(3.4, 5, 0.6).seuil(0.45, 0.80) * 0.05
    c = m.mel(c, (0.50, 0.53, 0.51), voile)
    out['ardoise'] = m.finir(c, m.v(0.58) + voile * 1.6, 0, m.bruit(420, 3) * 0.5, 0.0006)
    m = Matiere('chene')
    # Le fil suit chaque pièce : vertical dans les montants, couché dans les traverses.
    debout = (x_ := m.y.abs()).seuil(CADRE_T[0] - 0.006, CADRE_T[0] - 0.004)
    fil = lambda a_, b_, c_: m.bruit(1, 5, 0.62, m.vec(m.x * a_, m.y * b_, m.z * c_), 0.5)
    veine = fil(60, 5, 60) * (m.v(1) - debout) + fil(60, 60, 5) * debout
    pore = m.bruit(1, 2, 0.7, m.vec(m.x * 420, m.y * 34, m.z * 420)) * (m.v(1) - debout) + m.bruit(1, 2, 0.7, m.vec(m.x * 420, m.y * 420, m.z * 34)) * debout
    c = m.nuance((0.260, 0.130, 0.054), veine * 1.3 + 0.42)
    c = m.mel(c, (0.075, 0.034, 0.014), pore.seuil(0.56, 0.72) * 0.7)
    c = m.mel(c, (0.42, 0.25, 0.13), m.attr('arete') * 0.5)
    out['chene'] = m.finir(c, m.v(0.44) + pore.seuil(0.56, 0.72) * 0.2, 0, m.v(0) - pore.seuil(0.56, 0.72), 0.0006)
    m = Matiere('craie')
    out['craie'] = m.finir(m.nuance((0.86, 0.85, 0.81), m.bruit(260, 4) * 0.2 + 0.86), 0.95, 0, m.bruit(700, 3), 0.0004)
    m = Matiere('feutre')
    c = m.mel((0.16, 0.10, 0.060), (0.080, 0.080, 0.082), m.z.seuil(CADRE_T[2] - CADRE_T[1] - 0.026, CADRE_T[2] - CADRE_T[1] - 0.028))
    out['feutre'] = m.finir(m.mel(c, (0.5, 0.5, 0.48), m.bruit(120, 4).seuil(0.55, 0.75) * 0.35), 0.9, 0, m.bruit(900, 3), 0.0006)
    return out


# ---------- ampoule ----------
def culot(a):
    a.ici('laiton', 'objet')
    a.tour([(0, -0.064), (0.0060, -0.063), (0.0060, -0.060)], O, HT, 12, 0.001)
    y = np.linspace(-0.0565, -0.0385, 45 if a.fin else 2)
    a.tour([(0.0130, -0.0580)] + [(0.0133 + (0.0009 * math.sin(2 * np.pi * (q + 0.0565) / 0.0036) if a.fin else 0), q) for q in y] + [(0.0148, -0.0360), (0.0160, -0.0310)], O, HT, 16)
    a.ici('ebene').tour([(0.0060, -0.0605), (0.0130, -0.0580)], O, HT, 14)


def verre_ampoule(a):
    profil = courbe([(0.0146, -0.0330, 0), (0.0158, -0.0245, 0), (0.0225, -0.0120, 0), (0.0310, 0.0030, 0), (0.0350, 0.0180, 0), (0.0318, 0.0335, 0), (0.0215, 0.0450, 0), (0.0100, 0.0495, 0), (0.0, 0.0505, 0)], 0.0015 if a.fin else 0.0085)
    a.ici('verre', 'objet').tour(np.maximum(profil[:, :2], [0, -1]), O, HT, 20)


def filament(a):
    a.ici('acier', 'objet')
    for s in (1, -1):
        a.tube([g(s * 0.0035, -0.034), g(s * 0.0045, -0.012), g(s * 0.0120, 0.012)], 0.0007, 4, bouts=False)
    a.ici('verre').cylindre(g(0, -0.034), g(0, -0.010), 0.0045, 0.0030, 0.001, 8)
    x = np.linspace(-1, 1, 41 if a.fin else 13)
    a.ici('incandescent').tube(g(x * 0.0120, 0.012 + 0.0125 * (1 - x * x) + 0.0014 * np.sin(x * 19)), 0.0010, 5)


def matieres_ampoule(P):
    out = {k: v for k, v in matieres_appareils(P).items() if k in ('laiton', 'acier', 'verre')}
    m = Matiere('ebene')
    out['ebene'] = m.finir((0.012, 0.012, 0.013), 0.3)
    m = Matiere('incandescent')
    out['incandescent'] = m.finir((0.9, 0.55, 0.2), 0.6)
    return out


# nom : (pièces, matières, côté des images, épaisseur de cuisson)
OBJETS = {
    'livre': (dict(gauche=demi_livre(1), droite=demi_livre(-1), dos=dos_livre), matieres_livre, 768, 0.0012),
    'carnet': (dict(gauche=demi_livre(1), droite=demi_livre(-1), dos=dos_livre), matieres_carnet, 768, 0.0012),
    'naturaliste': (dict(loupe=loupe, longuevue=longuevue, fossile=fossile, sifflet=sifflet, feuille=feuille, lorgnon=lorgnon), matieres_naturaliste, 768, 0.0012),
    'canne': (dict(canne=canne), matieres_canne, 512, 0.0012),
    'pomme': (dict(pomme=pomme), matieres_pomme, 512, 0.0012),
    'prisme': (dict(monture=monture, verre=verre_prisme), matieres_prisme, 256, 0.0010),
    'violon': (dict(violon=violon, archet=archet), matieres_violon, 768, 0.0035),
    'tableau': (dict(tableau=tableau, craie=craie), matieres_tableau, 768, 0.004),
    'ampoule': (dict(culot=culot, verre=verre_ampoule, filament=filament), matieres_ampoule, 256, 0.0015),
    'bobine': (dict(bobine=bobine_experimentale), matieres_appareils, 1024, 0.003),
    'montre': (dict(montre=boitier, heures=aiguille(0.0125, 0.0013, 0.0052), minutes=aiguille(0.0200, 0.0010, 0.0060)), matieres_montre, 512, 0.0008),
}
DENSITES = dict(bobinage=1.4, bois=0.8, porcelaine=0.8, cadran=1.6, bleui=1.0, tranche=0.6, dos=1.2, ebene=0.7, acier=0.5, crin=0.4, baguette=0.7, chene=0.8, craie=2.0, feutre=1.4)
BRILLE = dict(bobinage=-0.45, incandescent=-1)  # s'éclaire quand le courant passe
MARQUES = dict(violon=marquer_violon)  # ce qu'il faut mesurer sur la version fine avant de la peindre

nom = next(n for n in sys.argv[1:] if n in OBJETS)
parties, matieres, cote, saillie = OBJETS[nom]
vider()
groupes = {}
for partie, faire in parties.items():
    fin, leger = Assemblage(True), Assemblage(False)
    faire(fin)
    faire(leger)
    fins, legers = fin.objets(f'-{partie}'), leger.objets(f'-{partie}-leger')
    if nom in MARQUES:
        MARQUES[nom](fins)
    groupes[partie] = [Piece(n, fins[n][0], ob, w, DENSITES.get(n, 1.0), BRILLE.get(n, 0), uv_source=True, saillie=saillie) for n, (ob, w) in legers.items()]
pieces = [p for lot in groupes.values() for p in lot]
print({partie: sum(len(f.vertices) - 2 for p in lot for f in p.leger.data.polygons) for partie, lot in groupes.items()}, 'triangles')
if APERCU:
    if 'ouvert' in sys.argv:
        for partie, s in (('gauche', 1), ('droite', -1)):
            an = math.radians(-82 * s)
            for p in groupes[partie]:
                for ob in p.detail:
                    v = points(ob)
                    x, y, z = -v[:, 1], v[:, 2], -v[:, 0]
                    deplacer(ob, g(x * math.cos(an) + z * math.sin(an), y, z * math.cos(an) - x * math.sin(an)))
    vues = {'bobine': [('trois', (-0.55, -0.62, 0.42), (0, 0, 0.150), 70, 700, 900)], 
            'montre': [('face', (-0.30, 0.02, 0.05), (0, 0, 0.004), 120, 700, 800), ('trois', (-0.22, -0.20, 0.06), (0, 0, 0.004), 120, 700, 800)],
            'livre': [('face', (-1.0, -0.45, 0.30), (0, -0.075, 0), 110, 500, 600), ('dos', (-0.7, 0.8, 0.35), (0, -0.06, 0), 110, 500, 600), ('ouvert', (0, -1.1, 0.25), (0, 0, 0), 100, 700, 600)],
            'carnet': [('face', (-1.0, -0.45, 0.30), (0, -0.075, 0), 110, 500, 600), ('ouvert', (0, -1.1, 0.25), (0, 0, 0), 100, 700, 600)],
            'naturaliste': [('face', (-0.9, -0.5, 0.30), (0, 0, 0.02), 95, 700, 700)],
            'canne': [('face', (-2.4, -0.6, -0.30), (0, 0, -0.44), 110, 300, 900), ('gros', (-0.5, -0.25, 0.12), (0, 0, -0.03), 110, 600, 600)],
            'pomme': [('face', (-0.45, -0.25, 0.20), (0, 0, 0.004), 120, 600, 600)],
            'prisme': [('face', (-0.50, -0.30, 0.15), (0, 0, 0), 110, 500, 700)],
            'violon': [('face', (-2.4, 0.0, 0.30), (0, 0, 0.29), 115, 500, 900), ('trois', (-1.9, -1.4, 0.6), (0, 0, 0.29), 115, 600, 900), ('gros', (-0.9, -0.5, 0.5), (0, 0, 0.18), 100, 700, 700)],
            'tableau': [('trois', (-4.6, -2.4, 2.0), (0, 0, 0.98), 60, 900, 700)],
            'ampoule': [('trois', (-0.55, -0.30, 0.10), (0, 0, -0.005), 120, 500, 700)]}
    choix = [v for v in vues[nom] if v[0] in sys.argv]
    apercu(nom, pieces, [], matieres, CUIVRES, choix or vues[nom])
else:
    etaler(pieces, 0.004)
    poser(pieces, matieres(CUIVRES))
    cuire(pieces, 'objet-' + nom, cote)
    rapprocher(pieces)
    exporter(SORTIE + f'objet-{nom}.glb', dict(objet=O), [(partie, [dict(donnees(p), nom=p.nom) for p in lot]) for partie, lot in groupes.items()], {})
    dit('export', os.path.getsize(SORTIE + f'objet-{nom}.glb') // 1024, 'Ko')
