"""Où et dans quel ordre les corps s'abîment.
Un « seuil » est le niveau de dégâts, de 0 à 1, à partir duquel un point est touché ; à 1, il ne l'est jamais."""
from decor import fbm3
from fabrique import *


class Plaies:
    """Champ de seuils : des foyers posés sur la peau, qui s'élargissent avec les dégâts."""

    def __init__(self, C, foyers, dent=0.15, graine=0):
        """foyers : (centre approximatif, demi-axes en mètres, seuil au centre, seuil gagné au bout des demi-axes)."""
        self.foyers = []
        self.dent, self.graine = dent, graine
        for centre, axes, debut, etendue in foyers:
            lieu, nn, _, _ = C.arbre.find_nearest(Vector(centre))
            self.foyers.append((np.array(lieu), np.asarray(axes, float), debut, etendue))

    def __call__(self, p):
        # Le contour est déchiqueté : le bruit déplace les points avant de mesurer leur distance.
        q = p + np.stack([fbm3(p, 26, 3, 0.55, self.graine + k * 7) for k in range(3)], 1) * 0.016
        s = np.full(len(p), 2.0)
        for centre, axes, debut, etendue in self.foyers:
            d = np.linalg.norm((q - centre) / axes, axis=1)
            s = np.minimum(s, debut + etendue * d ** 1.15)
        pointes = fbm3(p, 58, 3, 0.6, self.graine + 31, crete=True)
        return s - self.dent * (pointes * 0.75 + fbm3(p, 150, 2, 0.5, self.graine + 43) * 0.25)


# ---------- Boxeur : la peau de synthèse s'arrache et découvre le robot ----------
# x > 0 : côté gauche du personnage ; y < 0 : devant. En jeu, on voit surtout ses flancs : l'épaule et la hanche tournées vers la caméra.
FOYERS_BOXEUR = [
    # Visage : l'œil et la pommette droits, puis la mâchoire gauche et le front.
    ((-0.050, -0.125, 1.606), (0.036, 0.048, 0.043), 0.22, 0.36), ((-0.030, -0.150, 1.640), (0.026, 0.03, 0.022), 0.40, 0.40),
    ((0.055, -0.105, 1.558), (0.036, 0.046, 0.032), 0.40, 0.38), ((0.046, -0.120, 1.668), (0.030, 0.038, 0.030), 0.52, 0.40),
    ((-0.066, -0.010, 1.560), (0.036, 0.046, 0.046), 0.56, 0.40), ((0.060, 0.030, 1.590), (0.036, 0.046, 0.046), 0.58, 0.38),
    # Buste : pectoral droit, puis le cœur, le ventre et les côtes.
    ((-0.110, -0.150, 1.335), (0.078, 0.09, 0.054), 0.16, 0.38), ((0.005, -0.150, 1.338), (0.052, 0.06, 0.062), 0.38, 0.38),
    ((0.125, -0.140, 1.300), (0.056, 0.08, 0.072), 0.44, 0.40), ((0.040, -0.140, 1.140), (0.048, 0.06, 0.080), 0.26, 0.40),
    ((-0.125, -0.050, 1.160), (0.050, 0.09, 0.090), 0.28, 0.38), ((0.140, -0.010, 1.190), (0.050, 0.09, 0.095), 0.32, 0.38),
    ((-0.040, -0.130, 1.045), (0.045, 0.06, 0.036), 0.54, 0.40),
    # Dos : la colonne puis les omoplates.
    ((0.012, 0.120, 1.240), (0.042, 0.07, 0.125), 0.30, 0.38), ((-0.105, 0.120, 1.350), (0.066, 0.08, 0.060), 0.40, 0.40),
    ((0.110, 0.110, 1.300), (0.060, 0.08, 0.066), 0.48, 0.40), ((-0.075, 0.110, 1.100), (0.05, 0.08, 0.060), 0.56, 0.38),
    # Bras : le dehors des épaules, puis les biceps et les avant-bras.
    ((-0.300, -0.005, 1.410), (0.075, 0.075, 0.062), 0.24, 0.38), ((0.300, -0.005, 1.410), (0.075, 0.075, 0.062), 0.30, 0.38),
    ((0.235, -0.060, 1.400), (0.058, 0.065, 0.048), 0.20, 0.40), ((-0.240, -0.055, 1.370), (0.055, 0.065, 0.055), 0.40, 0.40),
    ((0.305, -0.075, 1.300), (0.060, 0.055, 0.060), 0.36, 0.40), ((-0.320, -0.060, 1.280), (0.065, 0.06, 0.065), 0.34, 0.40),
    ((0.440, -0.120, 1.160), (0.066, 0.070, 0.060), 0.28, 0.40), ((-0.430, -0.110, 1.170), (0.066, 0.070, 0.060), 0.18, 0.40),
    ((-0.250, 0.040, 1.340), (0.06, 0.06, 0.06), 0.48, 0.40), ((0.270, 0.040, 1.330), (0.06, 0.06, 0.06), 0.42, 0.40),
    ((0.420, 0.030, 1.220), (0.070, 0.06, 0.06), 0.46, 0.40), ((-0.420, 0.030, 1.220), (0.070, 0.06, 0.06), 0.42, 0.40),
    # Jambes, entre le short et les bottines.
    ((0.150, -0.100, 0.560), (0.055, 0.06, 0.062), 0.22, 0.40), ((-0.140, -0.100, 0.640), (0.055, 0.06, 0.075), 0.32, 0.40),
    ((-0.230, -0.010, 0.590), (0.060, 0.075, 0.085), 0.26, 0.38), ((0.230, -0.010, 0.600), (0.060, 0.075, 0.085), 0.34, 0.38),
    ((-0.230, 0.000, 0.420), (0.055, 0.070, 0.070), 0.38, 0.40), ((0.230, 0.020, 0.420), (0.055, 0.070, 0.070), 0.30, 0.40),
    ((0.120, 0.060, 0.650), (0.055, 0.06, 0.062), 0.48, 0.40), ((-0.150, 0.060, 0.560), (0.055, 0.06, 0.062), 0.48, 0.40),
]


def boxeur(C):
    champ = Plaies(C, FOYERS_BOXEUR, 0.15, 3)
    def seuil(p):
        s = champ(p)
        # La crête tient bon : elle est vissée au crâne.
        crete = marche(0.040, 0.026, np.abs(p[:, 0])) * marche(1.655, 1.675, p[:, 2]) * marche(-0.150, -0.135, p[:, 1])
        return np.clip(s + crete, 0.045, 1)
    return seuil


# ---------- Stick Man : la combinaison s'ouvre sur des plaies, le casque se fêle, et le sang coule ----------
# Le bas, vu de chaque os dans le repère du corps au repos, quand Stick Man est en garde : le sang descend de ce côté-là.
BAS = {
    'torse': (0, -0.17, -0.99), 'dos2': (0, -0.12, -0.99), 'dos1': (0, -0.07, -1), 'claviculeG': (0.07, -0.17, -0.98), 'claviculeD': (-0.10, -0.17, -0.98),
    'brasG': (0.58, 0.26, -0.77), 'brasVG': (0.56, 0.25, -0.79), 'avantG': (0.29, 0.78, -0.55), 'avantVG': (0.12, 0.73, -0.67), 'mainG': (-0.06, 0.66, -0.75),
    'brasD': (-0.63, -0.17, -0.76), 'brasVD': (-0.65, -0.17, -0.74), 'avantD': (-0.43, 0.66, -0.61), 'avantVD': (-0.28, 0.63, -0.72), 'mainD': (-0.12, 0.57, -0.81),
    'cuisseG': (0.01, 0.45, -0.89), 'cuisseVG': (0.08, 0.46, -0.88), 'tibiaG': (0.12, -0.27, -0.95), 'cuisseD': (0.06, -0.30, -0.95), 'cuisseVD': (0.09, -0.27, -0.96), 'tibiaD': (0.09, -0.67, -0.74),
}
PAS = 0.006  # longueur d'un segment de trait, en mètres
OUVRE = 0.42  # niveau gagné entre l'apparition d'une plaie et sa taille finale

# Centre approximatif, direction, demi-longueur, demi-largeur, niveau où elle s'ouvre, nombre de filets de sang et leur longueur.
# x < 0 : côté droit, celui qu'on voit quand il regarde vers la droite.
ENTAILLES = [
    ((-0.17, -0.04, 1.17), (0.25, -0.75, -0.60), 0.085, 0.019, 0.09, 3, 0.30), ((0.17, -0.03, 1.14), (-0.2, -0.6, 0.75), 0.080, 0.018, 0.11, 3, 0.30),
    ((-0.375, -0.04, 1.30), (-0.4, -0.7, -0.45), 0.055, 0.014, 0.13, 2, 0.18), ((0.375, -0.04, 1.30), (0.5, -0.5, -0.6), 0.055, 0.014, 0.10, 2, 0.18),
    ((-0.467, -0.15, 1.175), (0.5, 0.4, 0.5), 0.045, 0.012, 0.32, 2, 0.10), ((0.467, -0.15, 1.175), (0.5, -0.5, 0.4), 0.045, 0.012, 0.26, 2, 0.10),
    ((-0.21, -0.03, 0.60), (0.1, -0.8, 0.5), 0.070, 0.018, 0.11, 3, 0.42), ((0.21, -0.03, 0.62), (0, -0.9, -0.35), 0.070, 0.018, 0.15, 3, 0.42),
    ((-0.14, -0.15, 0.84), (0.7, 0, -0.7), 0.070, 0.017, 0.34, 2, 0.26), ((0.15, -0.15, 0.80), (0.8, 0, 0.5), 0.065, 0.017, 0.40, 2, 0.24),
    ((-0.21, 0.00, 0.34), (0.2, -0.7, 0.6), 0.055, 0.014, 0.28, 2, 0.22), ((0.21, 0.00, 0.36), (0.1, -0.8, -0.5), 0.055, 0.014, 0.33, 2, 0.24),
    # Dedans des jambes : c'est ce qu'on voit de celle qui est du côté du décor.
    ((0.085, -0.07, 0.62), (0.2, -0.7, 0.5), 0.060, 0.016, 0.20, 2, 0.40), ((-0.085, -0.07, 0.60), (-0.2, -0.7, -0.5), 0.060, 0.016, 0.24, 2, 0.40),
    ((0.11, -0.04, 0.36), (0, -0.7, -0.6), 0.050, 0.013, 0.38, 2, 0.22), ((-0.11, -0.04, 0.34), (0, -0.7, 0.6), 0.050, 0.013, 0.42, 2, 0.22),
    # Devant : une grande balafre en travers de la poitrine, puis le ventre et les clavicules.
    ((-0.02, -0.18, 1.300), (0.78, 0, -0.62), 0.130, 0.020, 0.17, 4, 0.32), ((0.04, -0.15, 1.09), (0.9, 0, 0.35), 0.065, 0.016, 0.38, 3, 0.30),
    ((-0.16, -0.10, 1.40), (0.6, -0.3, -0.7), 0.050, 0.014, 0.44, 2, 0.20), ((0.13, -0.12, 1.41), (0.7, -0.2, -0.6), 0.050, 0.014, 0.30, 2, 0.24),
    # Dos et arrière des membres.
    ((0.01, 0.17, 1.27), (-0.7, 0, 0.7), 0.130, 0.019, 0.22, 4, 0.34), ((0.07, 0.14, 1.08), (0.8, 0, -0.5), 0.060, 0.015, 0.46, 2, 0.30),
    ((-0.15, 0.10, 0.60), (0.8, 0, 0.5), 0.055, 0.015, 0.42, 2, 0.34), ((0.15, 0.10, 0.58), (0.8, 0, -0.5), 0.055, 0.015, 0.48, 2, 0.34),
    ((-0.31, 0.06, 1.28), (0.6, 0, -0.6), 0.045, 0.012, 0.44, 1, 0.14), ((0.31, 0.06, 1.28), (0.6, 0, 0.6), 0.045, 0.012, 0.38, 1, 0.14),
]
# Casque : point d'impact, niveau, nombre de branches, longueur, puis filets de sang et leur longueur.
FELURES = [
    ((-0.12, -0.09, 1.675), 0.09, 7, 0.120, 2, 0.17), ((0.12, -0.09, 1.60), 0.13, 7, 0.115, 2, 0.12), ((-0.05, -0.21, 1.668), 0.30, 6, 0.090, 2, 0.12),
    ((0.05, 0.12, 1.66), 0.24, 7, 0.120, 2, 0.12), ((0.03, -0.19, 1.555), 0.40, 6, 0.075, 1, 0.05), ((-0.04, -0.06, 1.80), 0.46, 6, 0.110, 1, 0.16), ((0.10, -0.12, 1.70), 0.36, 7, 0.100, 2, 0.17),
]


class Enveloppe:
    """Surface extérieure du personnage habillé, sur laquelle on trace des traits."""

    def __init__(self, C, pieces):
        self.C = C
        v = [points(p.leger) for p in pieces]
        debuts = np.cumsum([0] + [len(x) for x in v])
        self.arbre = BVHTree.FromPolygons(np.concatenate(v).tolist(), [[i + d for i in f.vertices] for p, d in zip(pieces, debuts) for f in p.leger.data.polygons])
        self.bas = np.array([BAS.get(o, (0, 0, -1)) for o in OS], float)

    def tracer(self, depart, longueur, rng, sens=None, tremble=0.0, brise=0.0):
        """Trait qui suit la surface, dans la direction `sens` ou vers le bas, comme une goutte.
        Il ondule selon `tremble`, ou part en zigzag, comme une fêlure, selon `brise`."""
        lieu, n, _, _ = self.arbre.find_nearest(Vector(depart))
        p, n = np.array(lieu), np.array(n)
        trait, ecart, va = [p], 0.0, sens
        for k in range(round(longueur / PAS)):
            if sens is None:
                va = self.C.poids_proches(p[None])[0] @ self.bas
            va = np.asarray(va, float) - n * (n @ va)
            if np.linalg.norm(va) < 0.25:  # sous le corps, une goutte se détache
                break
            va = va / np.linalg.norm(va)
            if tremble:
                ecart = ecart * 0.7 + rng.normal(0, tremble)
            elif k % 3 == 0:
                ecart = rng.uniform(-brise, brise)
            pas = va + np.cross(n, va) * ecart
            lieu, m, _, _ = self.arbre.ray_cast(Vector(p + pas / np.linalg.norm(pas) * PAS + n * 0.045), Vector(-n), 0.09)
            if lieu is None:
                break
            p, n = np.array(lieu), n * 0.4 + np.array(m) * 0.6
            n = n / np.linalg.norm(n)
            trait.append(p)
        return np.array(trait)


def mesurer(p, trait, rayon):
    """Points à moins de `rayon` du trait : leur rang, leur distance et le chemin parcouru jusque-là."""
    rangs = np.flatnonzero(((p > trait.min(0) - rayon) & (p < trait.max(0) + rayon)).all(1))
    q = p[rangs]
    d, s = np.linalg.norm(q - trait[0], axis=1), np.zeros(len(q))
    parcouru = 0.0
    for a, b in zip(trait[:-1], trait[1:]):
        l = np.linalg.norm(b - a)
        if l > 1e-9:
            t = np.clip((q - a) @ (b - a) / l ** 2, 0, 1)
            e = np.linalg.norm(q - a - t[:, None] * (b - a), axis=1)
            d, s = np.where(e < d, e, d), np.where(e < d, parcouru + t * l, s)
            parcouru += l
    garde = d < rayon
    return rangs[garde], d[garde], s[garde]


def stickman(C, pieces):
    """Trois valeurs par point : le niveau où la surface s'ouvre, celui où le sang l'atteint, et l'épaisseur de ce sang."""
    E = Enveloppe(C, [p for p in pieces if p.nom != 'doublure'])
    rng = np.random.default_rng(23)
    entailles, felures, filets, taches = [], [], [], []

    def saigner(depart, niveau, longueur):
        trait = E.tracer(depart, longueur * rng.uniform(0.55, 1.0), rng, tremble=0.16)
        filets.append((trait, rng.uniform(0.0050, 0.0085), niveau))

    def droit(centre, sens, demi):
        return np.concatenate([E.tracer(centre, demi, rng, -np.asarray(sens, float), 0.05)[:0:-1], E.tracer(centre, demi, rng, sens, 0.05)])

    for centre, sens, demi, large, niveau, nombre, longueur in ENTAILLES:
        trait = droit(centre, sens, demi)
        entailles.append((trait, large, niveau))
        for u in np.linspace(0.18, 0.82, nombre) + rng.uniform(-0.07, 0.07, nombre):
            saigner(trait[int(u * (len(trait) - 1))], niveau + 0.04, longueur)
        # Une griffure plus fine longe la grande.
        n = np.array(E.arbre.find_nearest(Vector(trait[len(trait) // 2]))[1])
        cote = np.cross(n, trait[-1] - trait[0])
        cote *= rng.choice([-1, 1]) * rng.uniform(1.5, 2.1) * large / np.linalg.norm(cote)
        entailles.append((droit(trait[len(trait) // 2] + cote, sens, demi * rng.uniform(0.45, 0.7)), large * 0.42, niveau + rng.uniform(0.08, 0.2)))
        for _ in range(9):
            loin = E.tracer(trait[rng.integers(len(trait))], rng.uniform(0.025, 0.11), rng, rng.normal(size=3))
            taches.append((loin[-1:], rng.uniform(0.0022, 0.0060), niveau + rng.uniform(0.02, 0.35)))
    for centre, niveau, branches, longueur, nombre, coule in FELURES:
        coeur = np.array(E.arbre.find_nearest(Vector(centre))[0])
        n = np.array(E.arbre.find_nearest(Vector(centre))[1])
        a = np.cross(n, (0.3, 0.5, 0.8))
        a, b = a / np.linalg.norm(a), np.cross(n, a / np.linalg.norm(a))
        etoile = []
        for k in range(branches):
            angle = 2 * np.pi * (k + rng.uniform(-0.32, 0.32)) / branches
            l = longueur * rng.uniform(0.45, 1.0)
            trait = E.tracer(coeur, l, rng, a * np.cos(angle) + b * np.sin(angle), brise=0.6)
            etoile.append(trait)
            felures.append((trait, 0.0019, niveau, 0.24))
            if len(trait) > 6:
                k_ = int(len(trait) * rng.uniform(0.35, 0.6))
                vers = trait[k_] - trait[k_ - 1]
                felures.append((E.tracer(trait[k_], l * 0.45, rng, vers + np.cross(n, vers) * rng.choice([-0.9, 0.9]), brise=0.5), 0.0016, niveau + 0.14, 0.24))
        # D'une branche à l'autre : la coque se casse en morceaux.
        for k, (t1, t2) in enumerate(zip(etoile, etoile[1:] + etoile[:1])):
            for part in (0.30, 0.62):
                k1, k2 = int(len(t1) * part), int(len(t2) * (part + rng.uniform(-0.12, 0.12)))
                if rng.random() < 0.7 and 0 < k2 < len(t2) and k1 > 0:
                    felures.append((E.tracer(t1[k1], np.linalg.norm(t2[k2] - t1[k1]), rng, t2[k2] - t1[k1], brise=0.25), 0.0015, niveau + 0.10 + part * 0.35, 0.12))
        entailles.append((coeur[None], 0.013, niveau + 0.06))  # un éclat manque au point d'impact
        for _ in range(nombre):
            saigner(coeur + a * rng.uniform(-0.03, 0.03), niveau + 0.10, coule)
    # Ce qui goutte du casque sur la poitrine.
    for x, niveau in ((-0.055, 0.30), (0.02, 0.44), (0.075, 0.38)):
        saigner((x, -0.16, 1.435), niveau, 0.26)

    def peindre(p, nom):
        ouvre, coule, epais = np.full(len(p), 1.4), np.ones(len(p)), np.zeros(len(p))
        if nom == 'doublure':
            return np.stack([ouvre, coule, epais], 1)
        dur = nom in ('casque', 'bandeau', 'yeux')
        flou = np.stack([fbm3(p, 60, 3, 0.55, 5 + k * 7) for k in range(3)], 1)
        grain = fbm3(p, 34, 4, 0.6, 61)
        effiloche = p + flou * 0.0045
        fluide = p + flou * 0.0016

        def couler(i, niveau, film):
            # Là où plusieurs filets se croisent, on garde le plus net, puis le plus tôt arrivé.
            mieux = film * (1.25 - niveau) > epais[i] * (1.25 - coule[i])
            coule[i], epais[i] = np.where(mieux, niveau, coule[i]), np.where(mieux, film, epais[i])

        for trait, large, niveau in entailles:
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(effiloche, trait, large * 4.5)
            if not len(i) or nom.startswith(('gant', 'basket', 'boucle')):
                continue
            # Pointue aux deux bouts, comme une boutonnière qu'on écarte.
            u, w = np.abs(s / l * 2 - 1) ** 1.7 if len(trait) > 1 else 0 * s, d / large
            ouvre[i] = np.minimum(ouvre[i], niveau + OUVRE * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
            if dur:
                continue
            # L'étoffe boit le sang tout autour.
            halo = np.sqrt((d / (large * 1.55)) ** 2 + (np.abs(s / l * 2 - 1) * 0.6) ** 2) if len(trait) > 1 else d / (large * 1.55)
            couler(i, niveau - 0.05 + 0.30 * halo + grain[i] * 0.10, 0.36 * marche(1.6, 0.9, halo + grain[i] * 0.45))
        for trait, large, niveau, duree in felures if dur else []:
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(p, trait, 0.016)
            ouvre[i] = np.minimum(ouvre[i], niveau + duree * s / l + 0.10 * (d / (large * (1.15 - 0.55 * s / l))) ** 2.4)
        for trait, large, niveau in filets:
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(fluide, trait, large * 3)
            fin = large * (1.15 - 0.45 * s / l)
            couler(i, niveau + 0.42 * (s / l) ** 1.15 + 0.05 * (d / fin) ** 2, (0.62 + 0.38 * np.exp(-(d / fin) ** 2)) * marche(1.5, 0.75, d / fin))
        for trait, large, niveau in taches:
            i, d, _ = mesurer(fluide, trait, large * 2)
            couler(i, niveau + 0.05 * (d / large) ** 2, 0.7 * marche(1.3, 0.7, d / large))
        if nom == 'yeux':  # l'œil droit finit par s'éteindre
            ouvre = np.where(p[:, 0] < 0, np.minimum(ouvre, 0.60 + grain * 0.12), ouvre)
        return np.stack([np.clip(ouvre, 0.03, 1), np.clip(coule, 0.03, 1), epais], 1)
    return peindre


# ---------- Épéiste : la tenue se déchire ----------
# Ce qu'on voit par une déchirure : rien du tout, la chemise, la chemise puis la peau, la peau éraflée, une simple griffure, le cuir à vif.
VIDE, CHEMISE, CHEMISE_PEAU, PEAU, GRIFFURE, BRULURE, CUIR = 0.0, 0.2, 0.4, 0.6, 0.78, 0.87, 1.0
TRICOT = 0.135  # le pull porté sous la veste
DESSOUS = {
    'peau': GRIFFURE, 'casaque': CHEMISE_PEAU, 'lin': PEAU, 'culotte': CHEMISE,
    **dict.fromkeys(('basques', 'doublure', 'mancheron', 'doublurem', 'col', 'chapeau'), VIDE),
    **dict.fromkeys(('botte', 'revers', 'poing', 'ceinture', 'baudrier'), CUIR),
}
# Centre approximatif, direction, demi-longueur, demi-largeur, niveau où ça craque ; puis le second bras d'un accroc en équerre.
DECHIRURES = [
    # Casaque : en travers de la croix, puis les flancs, qu'on voit le plus en jeu.
    ((0.00, -0.19, 1.245), (0.68, 0, 0.73), 0.125, 0.030, 0.20, None), ((-0.10, -0.16, 1.350), (0.45, 0, -0.89), 0.055, 0.020, 0.40, (-0.8, 0.3, -0.3)),
    ((-0.175, -0.05, 1.200), (0.15, -0.70, -0.70), 0.105, 0.030, 0.09, (-0.1, 0.6, -0.7)), ((0.175, -0.05, 1.230), (0.15, 0.65, 0.74), 0.100, 0.029, 0.12, (0.1, 0.6, -0.7)),
    ((-0.165, 0.03, 1.330), (0.1, -0.75, 0.60), 0.060, 0.021, 0.30, None), ((0.165, 0.02, 1.120), (0.1, -0.75, 0.60), 0.060, 0.021, 0.34, None),
    ((0.12, -0.15, 1.395), (0.85, -0.1, -0.50), 0.055, 0.020, 0.46, None), ((0.09, -0.16, 1.120), (0.85, 0, 0.50), 0.050, 0.019, 0.52, None),
    ((0.00, 0.17, 1.260), (0.66, 0, 0.75), 0.130, 0.030, 0.17, None), ((0.10, 0.15, 1.130), (0.9, 0, -0.35), 0.060, 0.021, 0.44, (0.2, 0, 1)),
    ((-0.09, 0.16, 1.380), (0.8, 0, -0.55), 0.055, 0.020, 0.36, None),
    # Manches de la chemise.
    ((-0.375, -0.05, 1.255), (-0.55, -0.5, -0.65), 0.050, 0.016, 0.16, None), ((0.375, -0.05, 1.255), (0.55, 0.4, -0.70), 0.050, 0.016, 0.13, None),
    ((-0.415, -0.10, 1.195), (0.2, 0.7, 0.6), 0.040, 0.014, 0.38, None), ((0.415, -0.10, 1.195), (0.2, -0.7, 0.6), 0.040, 0.014, 0.34, None),
    ((-0.38, 0.03, 1.230), (-0.6, 0.1, -0.75), 0.045, 0.014, 0.48, None), ((0.38, 0.03, 1.230), (0.6, 0.1, -0.75), 0.045, 0.014, 0.44, None),
    # Mancherons, loin du bord.
    ((-0.315, 0.00, 1.420), (-0.6, 0.6, -0.5), 0.055, 0.019, 0.22, None), ((0.315, 0.00, 1.420), (0.6, 0.6, -0.5), 0.055, 0.019, 0.26, None),
    # Culotte : cuisses et genoux, dehors et dedans.
    ((-0.215, -0.04, 0.640), (0.1, -0.75, 0.60), 0.070, 0.024, 0.13, (0, 0.6, 0.6)), ((0.215, -0.04, 0.650), (0.1, -0.75, -0.60), 0.070, 0.024, 0.18, (0, 0.6, -0.6)),
    ((-0.150, -0.12, 0.590), (0.9, 0, 0.35), 0.050, 0.020, 0.28, None), ((0.150, -0.12, 0.600), (0.9, 0, -0.35), 0.050, 0.020, 0.24, None),
    ((0.085, -0.07, 0.620), (0.2, -0.7, 0.5), 0.060, 0.022, 0.21, None), ((-0.085, -0.07, 0.610), (-0.2, -0.7, -0.5), 0.060, 0.022, 0.25, None),
    ((-0.140, 0.10, 0.650), (0.8, 0, 0.5), 0.055, 0.020, 0.40, None), ((0.140, 0.10, 0.630), (0.8, 0, -0.5), 0.055, 0.020, 0.46, None),
    # Bottes, gants et baudrier : le cuir s'écorche.
    ((-0.235, -0.02, 0.330), (0.1, -0.7, 0.7), 0.060, 0.016, 0.16, None), ((0.235, -0.02, 0.350), (0.1, -0.7, -0.7), 0.060, 0.016, 0.20, None),
    ((0.110, -0.04, 0.340), (0, -0.7, 0.6), 0.055, 0.015, 0.30, None), ((-0.110, -0.04, 0.330), (0, -0.7, -0.6), 0.055, 0.015, 0.34, None),
    ((-0.240, -0.03, 0.220), (0.1, -0.6, -0.8), 0.040, 0.012, 0.38, None), ((0.240, -0.03, 0.210), (0.1, -0.6, 0.8), 0.040, 0.012, 0.42, None),
    ((-0.225, -0.05, 0.480), (0.1, -0.8, 0.4), 0.045, 0.014, 0.24, None), ((0.225, -0.05, 0.470), (0.1, -0.8, -0.4), 0.045, 0.014, 0.28, None),
    ((-0.490, -0.16, 1.140), (0.4, 0.5, 0.6), 0.040, 0.011, 0.26, None), ((0.490, -0.16, 1.140), (0.4, -0.5, 0.6), 0.040, 0.011, 0.22, None),
    ((0.06, -0.19, 1.200), (0.9, 0, 0.2), 0.030, 0.010, 0.32, None),
]
# Basques : angle autour de la taille (0 devant, 90 à gauche), largeur au bord, longueur de la déchirure et niveau.
FENTES = [
    (-62, 0.040, 0.26, 0.10), (-98, 0.030, 0.20, 0.26), (-128, 0.040, 0.24, 0.16), (-160, 0.030, 0.18, 0.38), (-30, 0.026, 0.16, 0.44),
    (58, 0.040, 0.25, 0.13), (94, 0.030, 0.21, 0.30), (124, 0.040, 0.24, 0.19), (156, 0.030, 0.17, 0.42), (28, 0.026, 0.15, 0.48), (180, 0.036, 0.22, 0.28),
]
# Mancherons : angle autour du bras (0 vers l'avant du coude), largeur, longueur et niveau.
FENTES_BRAS = [(70, 0.030, 0.135, 0.12), (150, 0.026, 0.11, 0.34), (235, 0.030, 0.13, 0.22), (320, 0.024, 0.10, 0.44)]
# Ce qui manque au bord de la dentelle et du chapeau : centre, rayon, niveau.
MORSURES = [
    ((-0.120, -0.135, 1.425), 0.055, 0.18), ((0.130, -0.115, 1.435), 0.045, 0.32), ((-0.030, -0.185, 1.385), 0.040, 0.46), ((0.055, -0.175, 1.390), 0.036, 0.40),
    ((-0.150, 0.040, 1.475), 0.050, 0.26), ((0.150, 0.045, 1.475), 0.050, 0.36), ((0.020, 0.150, 1.440), 0.055, 0.30),
    ((-0.200, -0.120, 1.735), 0.046, 0.22), ((-0.215, 0.060, 1.750), 0.040, 0.42), ((-0.040, -0.285, 1.690), 0.040, 0.34), ((0.120, -0.250, 1.720), 0.034, 0.50),
    ((-0.080, 0.205, 1.760), 0.046, 0.28), ((0.110, 0.170, 1.780), 0.040, 0.40), ((0.180, -0.040, 1.830), 0.036, 0.46),
]
# Griffures du visage : centre, direction, demi-longueur, demi-largeur, niveau.
GRIFFURES = [
    ((-0.052, -0.125, 1.628), (0.5, -0.5, -0.6), 0.021, 0.0015, 0.24), ((-0.047, -0.128, 1.638), (0.5, -0.5, -0.6), 0.014, 0.0012, 0.36),
    ((0.050, -0.125, 1.618), (-0.6, -0.5, -0.4), 0.019, 0.0015, 0.32), ((0.028, -0.145, 1.688), (0.8, 0, -0.5), 0.015, 0.0014, 0.44), ((-0.058, -0.095, 1.575), (0.2, -0.6, 0.7), 0.016, 0.0013, 0.52),
]


def epeiste(C, pieces):
    """Trois valeurs par point : le niveau où la surface s'ouvre, ce qu'on voit dessous, et le niveau où la poussière s'y dépose."""
    E = Enveloppe(C, [p for p in pieces if not p.nom.startswith(('doublure', 'garde', 'lame', 'pointe'))])
    rng = np.random.default_rng(31)
    traits, fentes = [], []

    def droit(centre, sens, demi, tremble=0.10):
        return np.concatenate([E.tracer(centre, demi, rng, -np.asarray(sens, float), tremble)[:0:-1], E.tracer(centre, demi, rng, sens, tremble)])

    for centre, sens, demi, large, niveau, equerre in DECHIRURES:
        trait = droit(centre, sens, demi)
        traits.append((trait, large, niveau, 1.0))
        if equerre:  # le tissu cède le long d'un second fil
            traits.append((E.tracer(trait[int(len(trait) * 0.62)], demi * 0.9, rng, equerre, 0.10), large * 0.8, niveau + 0.08, 0.0))
    griffures = [(droit(centre, sens, demi, 0.05), large, niveau, 1.0) for centre, sens, demi, large, niveau in GRIFFURES]

    def fendre(depart, vers, sens, longueur, large, niveau):
        """Du bord vers l'intérieur, sur la première surface rencontrée."""
        lieu = E.arbre.ray_cast(Vector(depart), Vector(vers), 0.6)[0]
        if lieu is not None:
            fentes.append((E.tracer(np.array(lieu), longueur, rng, sens, 0.12), large, niveau))

    for angle, large, longueur, niveau in FENTES:
        a = np.radians(angle)
        d = np.array([np.sin(a), -np.cos(a), 0])
        fendre(d * 0.55 + [0, 0, 0.722], -d, (0.04 * rng.normal(), 0, 1), longueur, large, niveau)
    for c, s in (('G', 1), ('D', -1)):
        a, b = C.j['bras' + c], C.j['avant' + c]
        axe = (b - a) / np.linalg.norm(b - a)
        x = np.cross(axe, (0, 1, 0))
        x /= np.linalg.norm(x)
        y = np.cross(axe, x)
        for k, (angle, large, longueur, niveau) in enumerate(FENTES_BRAS):
            q = np.radians(angle * s + (25 if c == 'D' else 0))
            d = x * np.cos(q) + y * np.sin(q)
            fendre(a + (b - a) * 0.575 + d * 0.25, -d, -axe, longueur, large, niveau + (0.05 if c == 'G' else 0))

    def peindre(p, nom):
        cle = nom.rstrip('GD')
        n = len(p)
        dessous = DESSOUS.get(cle, CUIR)
        if cle not in DESSOUS:  # boucles, lame, ruban, yeux : intacts
            return np.stack([np.ones(n), np.full(n, dessous), np.ones(n)], 1)
        ouvre = np.full(n, 1.4)
        flou = np.stack([fbm3(p, 70, 3, 0.6, 5 + k * 7) for k in range(3)], 1)
        gros = np.stack([fbm3(p, 24, 2, 0.5, 50 + k * 7) for k in range(3)], 1)
        q = p + (flou * 0.0055 + gros * 0.006 if dessous < GRIFFURE else flou * 0.0010)
        cuir = 0.45 if dessous == CUIR else 1.0
        for trait, large, niveau, deux in griffures if cle == 'peau' else traits:
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(q, trait, large * cuir * 3.5)
            # Pointue aux deux bouts, ou seulement au bout d'une équerre.
            u, w = np.abs(s / l * (1 + deux) - deux) ** 1.7, d / (large * cuir)
            ouvre[i] = np.minimum(ouvre[i], niveau + OUVRE * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
        if dessous == VIDE:
            for trait, large, niveau in fentes:
                l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
                i, d, s = mesurer(q, trait, large * 2.6)
                fin = large * np.clip(1 - s / l, 0.02, 1) ** 0.75
                ouvre[i] = np.minimum(ouvre[i], niveau + 0.22 * s / l + 0.42 * d / fin)
            for centre, rayon, niveau in MORSURES:
                d = np.linalg.norm(p + flou * 0.010 + gros * 0.012 - centre, axis=1) / rayon
                ouvre = np.minimum(ouvre, niveau + 0.40 * d)
            if cle in ('basques', 'doublure'):  # tout le bas part en franges
                ouvre = np.minimum(ouvre, 0.52 + (p[:, 2] - 0.715) * 4.2 + fbm3(p, 45, 3, 0.6, 77) * 0.55)
        sol = marche(0.75, 0.05, p[:, 2]) * 0.30 + np.exp(-((p[:, 2] - 0.55) / 0.10) ** 2) * 0.15
        poussiere = 0.42 - sol + fbm3(p, 9, 5, 0.6, 90) * 0.75 + (0.25 if cle in ('peau', 'poing') else 0)
        return np.stack([np.clip(ouvre, 0.03, 1), np.full(n, dessous), np.clip(poussiere, 0.02, 1)], 1)
    return peindre


# ---------- Nikola Tesla : la surcharge électrique brûle ses gants, noircit ses appareils, puis son costume se déchire ----------
# Mêmes colonnes que DECHIRURES. Rien ne cède avant 0,4 : aux dégâts faibles, le costume est intact.
DECHIRURES_TESLA = {
    'veste': [
        ((-0.32, -0.02, 1.420), (-0.5, -0.5, -0.7), 0.075, 0.020, 0.41, (0.2, 0.7, -0.5)), ((0.28, -0.02, 1.480), (0.6, 0.4, -0.7), 0.065, 0.019, 0.46, (0, -0.8, -0.4)),
        ((-0.41, 0.03, 1.300), (-0.4, -0.6, -0.5), 0.055, 0.018, 0.50, (0.2, 0.6, -0.6)), ((0.41, 0.03, 1.300), (0.4, -0.6, -0.5), 0.055, 0.018, 0.56, None),
        ((-0.185, 0.00, 1.270), (0.1, 0.75, 0.6), 0.080, 0.023, 0.43, (0, 0.4, -0.9)), ((0.185, 0.00, 1.250), (0.1, -0.75, 0.6), 0.080, 0.023, 0.48, (0, -0.4, -0.9)),
        ((0.10, 0.13, 1.230), (0.75, 0, -0.6), 0.090, 0.024, 0.45, (0.3, 0, 0.9)), ((-0.12, 0.13, 1.250), (0.6, 0, 0.8), 0.070, 0.020, 0.53, None),
        ((-0.12, 0.12, 1.520), (0.8, 0, 0.4), 0.060, 0.018, 0.60, None), ((0.13, 0.12, 1.480), (0.8, 0, -0.5), 0.055, 0.017, 0.66, None),
        ((-0.145, -0.12, 1.290), (0.3, 0, -0.95), 0.065, 0.019, 0.52, (-0.8, 0.2, 0.2)), ((0.145, -0.12, 1.370), (-0.4, 0, -0.9), 0.055, 0.017, 0.60, None),
        ((-0.47, -0.11, 1.250), (-0.3, 0.7, 0.4), 0.050, 0.015, 0.58, None), ((0.47, -0.11, 1.250), (0.3, 0.7, 0.4), 0.050, 0.015, 0.47, None),
        ((-0.25, 0.06, 1.470), (-0.7, 0.2, -0.6), 0.055, 0.017, 0.68, None), ((0.35, 0.05, 1.380), (0.6, 0.2, -0.7), 0.055, 0.017, 0.62, None),
    ],
    'gilet': [((0.035, -0.17, 1.150), (0.7, 0, 0.7), 0.055, 0.016, 0.58, None), ((-0.040, -0.17, 1.290), (0.6, 0, -0.7), 0.050, 0.015, 0.68, None)],
    'pantalon': [
        ((-0.17, -0.10, 0.570), (0.9, 0, 0.3), 0.060, 0.023, 0.44, (0.1, -0.2, -0.9)), ((0.17, -0.10, 0.585), (0.9, 0, -0.3), 0.060, 0.022, 0.52, (0.1, -0.2, 0.9)),
        ((-0.22, 0.00, 0.760), (0.1, -0.7, 0.6), 0.080, 0.023, 0.48, None), ((0.22, 0.00, 0.740), (0.1, 0.7, 0.6), 0.080, 0.023, 0.56, None),
        ((-0.24, 0.02, 0.370), (0.1, -0.6, 0.7), 0.065, 0.019, 0.60, None), ((0.24, 0.02, 0.360), (0.1, 0.6, 0.7), 0.065, 0.019, 0.50, None),
        ((-0.10, -0.12, 0.800), (0.7, 0, -0.7), 0.055, 0.018, 0.64, None), ((0.15, 0.09, 0.640), (0.8, 0, 0.5), 0.055, 0.019, 0.66, None), ((-0.15, 0.09, 0.660), (0.8, 0, -0.5), 0.055, 0.019, 0.58, None),
    ],
    'peau': [((-0.054, -0.130, 1.762), (0.5, -0.5, -0.6), 0.019, 0.0014, 0.46, None), ((0.050, -0.135, 1.745), (-0.6, -0.5, -0.4), 0.017, 0.0014, 0.60, None), ((-0.046, -0.135, 1.772), (0.5, -0.5, -0.6), 0.012, 0.0011, 0.66, None)],
}
DESSOUS_TESLA = {'veste': CHEMISE, 'gilet': CHEMISE, 'pantalon': PEAU, 'peau': GRIFFURE, 'col': CUIR, 'cravate': CUIR, 'chaussures': CUIR, 'cuir': CUIR, 'bois': CUIR}
APPAREILS_TESLA = ('mains', 'acier', 'laiton', 'cuivre', 'bobinage', 'porcelaine', 'verre', 'cable')


def tesla(C, pieces, dechirures=DECHIRURES_TESLA, doublures=DESSOUS_TESLA, appareils=APPAREILS_TESLA):
    """Mêmes valeurs que `epeiste` ; là où l'électricité brûle (BRULURE), la troisième est le niveau de la suie."""
    E = Enveloppe(C, [p for p in pieces if p.nom in dechirures])
    rng = np.random.default_rng(12)
    traits = {}
    for nom, liste in dechirures.items():
        traits[nom] = []
        for centre, sens, demi, large, niveau, equerre in liste:
            tremble = 0.04 if nom == 'peau' else 0.12
            trait = np.concatenate([E.tracer(centre, demi, rng, -np.asarray(sens, float), tremble)[:0:-1], E.tracer(centre, demi, rng, sens, tremble)])
            traits[nom].append((trait, large, niveau, 1.0))
            if equerre:
                traits[nom].append((E.tracer(trait[int(len(trait) * 0.62)], demi * 0.9, rng, equerre, 0.12), large * 0.8, niveau + 0.07, 0.0))
    poignets = [C.j['main' + c] for c in 'GD']

    def peindre(p, nom):
        n = len(p)
        pres = np.min([np.linalg.norm(p - q, axis=1) for q in poignets], 0)  # distance au poignet le plus proche
        grain = fbm3(p, 60, 4, 0.6, 21)
        if nom in appareils:
            tache = fbm3(p, 34, 3, 0.6, 9, crete=True)
            au_poignet = marche(0.14, 0.05, pres)
            suie = 0.36 - 0.14 * au_poignet + grain * 0.85
            ouvre = 0.62 - 0.18 * au_poignet + tache * 0.55
            if nom == 'mains':  # rougeurs noircies autour du dispositif, puis au bout des doigts
                suie = 0.20 + pres * 3.2 + grain * 0.75
                ouvre = np.full(n, 1.0)
            return np.stack([np.clip(ouvre, 0.03, 1), np.full(n, BRULURE), np.clip(suie, 0.2, 1)], 1)
        dessous = doublures.get(nom)
        if dessous is None:  # yeux, dents, chaîne de montre : intacts
            return np.stack([np.ones(n), np.full(n, CUIR), np.ones(n)], 1)
        ouvre = np.full(n, 1.4)
        flou = np.stack([fbm3(p, 70, 3, 0.6, 5 + k * 7) for k in range(3)], 1)
        gros = np.stack([fbm3(p, 24, 2, 0.5, 50 + k * 7) for k in range(3)], 1)
        q = p + (flou * 0.0055 + gros * 0.006 if dessous < GRIFFURE else flou * 0.0010)
        for trait, large, niveau, deux in traits.get(nom, []):
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(q, trait, large * 3.5)
            u, w = np.abs(s / l * (1 + deux) - deux) ** 1.7, d / large
            ouvre[i] = np.minimum(ouvre[i], niveau + OUVRE * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
        if nom == 'pantalon':  # le bas des jambes s'effiloche
            ouvre = np.minimum(ouvre, 0.62 + (p[:, 2] - 0.085) * 6.0 + fbm3(p, 45, 3, 0.6, 77) * 0.60)
        sol = marche(0.75, 0.05, p[:, 2]) * 0.22
        poussiere = 0.50 - sol - 0.16 * marche(0.20, 0.06, pres) + fbm3(p, 9, 5, 0.6, 90) * 0.75 + (0.22 if nom == 'peau' else 0)
        return np.stack([np.clip(ouvre, 0.03, 1), np.full(n, dessous), np.clip(poussiere, 0.25, 1)], 1)
    return peindre


# ---------- Charles Darwin : un naturaliste qui rentre d'expédition. La poussière d'abord, puis des accrocs, et le cuir de la sacoche se fend ----------
DECHIRURES_DARWIN = {
    'veste': [
        ((-0.31, -0.02, 1.425), (-0.5, -0.5, -0.7), 0.060, 0.018, 0.44, (0.2, 0.7, -0.5)), ((0.29, -0.02, 1.470), (0.6, 0.4, -0.7), 0.055, 0.017, 0.52, None),
        ((-0.42, 0.01, 1.290), (-0.4, -0.6, -0.5), 0.055, 0.018, 0.38, (0.2, 0.6, -0.6)), ((0.42, 0.01, 1.290), (0.4, -0.6, -0.5), 0.055, 0.018, 0.47, (-0.2, 0.6, -0.6)),
        ((-0.185, -0.02, 1.290), (0.1, 0.75, 0.6), 0.070, 0.020, 0.50, (0, 0.4, -0.9)), ((0.185, -0.02, 1.240), (0.1, -0.75, 0.6), 0.075, 0.021, 0.42, (0, -0.4, -0.9)),
        ((0.09, 0.13, 1.240), (0.75, 0, -0.6), 0.085, 0.022, 0.49, (0.3, 0, 0.9)), ((-0.13, 0.13, 1.330), (0.6, 0, 0.8), 0.065, 0.019, 0.60, None),
        ((-0.10, 0.12, 1.510), (0.8, 0, 0.4), 0.055, 0.017, 0.69, None), ((-0.145, -0.12, 1.240), (0.3, 0, -0.95), 0.055, 0.017, 0.63, None),
        ((-0.48, -0.10, 1.235), (-0.3, 0.7, 0.4), 0.048, 0.015, 0.56, None), ((0.48, -0.10, 1.235), (0.3, 0.7, 0.4), 0.048, 0.015, 0.66, None),
    ],
    # Le gilet s'ouvre sur la chemise, et la chemise finit par se froisser et céder un peu.
    'gilet': [((0.040, -0.17, 1.140), (0.7, 0, 0.7), 0.050, 0.015, 0.55, None), ((-0.045, -0.17, 1.270), (0.6, 0, -0.7), 0.045, 0.014, 0.66, None)],
    'pantalon': [
        ((-0.17, -0.10, 0.560), (0.9, 0, 0.3), 0.055, 0.020, 0.48, (0.1, -0.2, -0.9)), ((0.17, -0.10, 0.575), (0.9, 0, -0.3), 0.055, 0.019, 0.58, None),
        ((-0.24, 0.02, 0.370), (0.1, -0.6, 0.7), 0.060, 0.017, 0.64, None), ((0.24, 0.02, 0.350), (0.1, 0.6, 0.7), 0.060, 0.017, 0.54, None),
    ],
    'cuir': [
        ((-0.290, -0.040, 0.930), (0, 0.8, -0.5), 0.050, 0.0060, 0.40, (0, 0.2, -0.9)), ((-0.290, 0.050, 0.870), (0, 0.7, 0.6), 0.045, 0.0055, 0.52, None),
        ((-0.290, 0.000, 0.960), (0, 1, 0.1), 0.040, 0.0045, 0.62, None), ((-0.285, -0.090, 0.870), (0, 0.4, -0.9), 0.040, 0.0055, 0.68, None),
    ],
    'peau': [((-0.054, -0.130, 1.772), (0.5, -0.5, -0.6), 0.016, 0.0012, 0.52, None), ((0.050, -0.135, 1.760), (-0.6, -0.5, -0.4), 0.014, 0.0012, 0.66, None)],
}
DESSOUS_DARWIN = {
    'veste': CHEMISE, 'gilet': CHEMISE, 'pantalon': CHEMISE, 'peau': GRIFFURE, 'mains': GRIFFURE, 'cuir': TRICOT,
    **dict.fromkeys(('col', 'cravate', 'chaussures', 'cuir_sombre', 'papier'), CUIR),
}


def darwin(C, pieces):
    """Mêmes valeurs que `epeiste`. Aucun appareil : rien ne brûle sur lui."""
    return tesla(C, pieces, DECHIRURES_DARWIN, DESSOUS_DARWIN, ())


# ---------- Isaac Newton : rien ne craque tout de suite. La poussière, puis des accrocs aux coudes et aux épaules, et les bas qui filent ----------
DECHIRURES_NEWTON = {
    'veste': [
        ((-0.31, -0.02, 1.425), (-0.5, -0.5, -0.7), 0.060, 0.018, 0.46, (0.2, 0.7, -0.5)), ((0.29, -0.02, 1.470), (0.6, 0.4, -0.7), 0.055, 0.017, 0.54, None),
        ((-0.41, 0.03, 1.300), (-0.4, -0.6, -0.5), 0.055, 0.018, 0.42, None), ((0.41, 0.03, 1.300), (0.4, -0.6, -0.5), 0.055, 0.018, 0.50, (-0.2, 0.6, -0.6)),
        ((-0.185, 0.00, 1.260), (0.1, 0.75, 0.6), 0.070, 0.020, 0.52, (0, 0.4, -0.9)), ((0.185, 0.00, 1.240), (0.1, -0.75, 0.6), 0.075, 0.021, 0.45, None),
        ((0.09, 0.13, 1.240), (0.75, 0, -0.6), 0.085, 0.022, 0.50, (0.3, 0, 0.9)), ((-0.13, 0.13, 1.350), (0.6, 0, 0.8), 0.065, 0.019, 0.61, None),
        ((-0.145, -0.12, 1.300), (0.3, 0, -0.95), 0.055, 0.017, 0.64, None), ((0.145, -0.12, 1.400), (-0.4, 0, -0.9), 0.050, 0.016, 0.68, None),
    ],
    'gilet': [((0.060, -0.17, 1.160), (0.7, 0, 0.7), 0.045, 0.014, 0.58, None), ((-0.055, -0.17, 1.290), (0.6, 0, -0.7), 0.042, 0.013, 0.67, None)],
    'culotte': [((-0.17, -0.09, 0.640), (0.9, 0, 0.3), 0.050, 0.019, 0.50, (0.1, -0.2, -0.9)), ((0.17, -0.09, 0.660), (0.9, 0, -0.3), 0.050, 0.018, 0.60, None), ((0.20, 0.02, 0.780), (0.1, 0.7, 0.6), 0.060, 0.018, 0.66, None)],
    'bas': [((-0.16, -0.07, 0.360), (0.1, 0.1, -1), 0.070, 0.009, 0.44, None), ((0.16, -0.07, 0.310), (-0.1, 0.1, -1), 0.060, 0.008, 0.54, None), ((0.19, 0.04, 0.400), (0.1, 0.1, -1), 0.060, 0.008, 0.64, None)],
    'cravate': [((0.010, -0.19, 1.440), (0.3, 0, -0.9), 0.030, 0.006, 0.48, None), ((-0.014, -0.19, 1.480), (0.5, 0, -0.8), 0.022, 0.005, 0.62, None)],
    'peau': [((-0.050, -0.130, 1.740), (0.5, -0.5, -0.6), 0.016, 0.0012, 0.52, None), ((0.046, -0.135, 1.720), (-0.6, -0.5, -0.4), 0.014, 0.0012, 0.66, None)],
}
DESSOUS_NEWTON = {
    'veste': CHEMISE, 'gilet': CHEMISE, 'culotte': CHEMISE, 'bas': PEAU, 'cravate': CHEMISE_PEAU, 'peau': GRIFFURE, 'mains': GRIFFURE,
    **dict.fromkeys(('col', 'chaussures', 'parements', 'manchettes'), CUIR),
}


def newton(C, pieces):
    """Mêmes valeurs que `epeiste`. Aucun appareil : rien ne brûle sur lui."""
    return tesla(C, pieces, DECHIRURES_NEWTON, DESSOUS_NEWTON, ())


# ---------- Albert Einstein : le scientifique désordonné. Tout se froisse, puis la poussière s'en mêle ; la veste ne craque qu'à la fin ----------
# Mêmes colonnes que DECHIRURES. Une emmanchure qui se découd, une poche arrachée, quelques accrocs au pull : jamais de blessure.
DECHIRURES_EINSTEIN = {
    'veste': [
        ((-0.205, -0.055, 1.385), (-0.15, -0.35, -0.9), 0.052, 0.017, 0.55, None), ((0.205, -0.050, 1.390), (0.15, -0.35, -0.9), 0.052, 0.017, 0.63, None),
        ((-0.300, -0.050, 1.235), (-0.5, 0.35, -0.75), 0.045, 0.015, 0.62, (0.3, -0.7, -0.3)), ((0.300, -0.045, 1.250), (0.5, 0.35, -0.75), 0.045, 0.015, 0.70, None),
        ((-0.415, -0.150, 1.130), (-0.35, -0.65, -0.5), 0.045, 0.014, 0.69, None), ((0.415, -0.150, 1.130), (0.35, -0.65, -0.5), 0.045, 0.014, 0.58, (-0.2, 0.7, -0.6)),
        ((-0.175, -0.020, 1.130), (0.1, -0.6, 0.75), 0.060, 0.019, 0.58, (0.1, 0.7, 0.4)), ((0.175, -0.010, 1.110), (0.1, 0.6, 0.75), 0.060, 0.019, 0.65, (0.1, -0.7, 0.4)),
        ((0.070, 0.140, 1.200), (0.75, 0, -0.6), 0.070, 0.020, 0.60, (0.3, 0, 0.9)), ((-0.080, 0.140, 1.330), (0.7, 0, 0.6), 0.055, 0.017, 0.71, None),
        ((-0.130, -0.120, 1.200), (0.3, 0, -0.95), 0.045, 0.015, 0.73, None), ((0.130, -0.120, 1.060), (0.8, 0, -0.5), 0.045, 0.015, 0.68, None),
    ],
    'pull': [
        ((0.028, -0.150, 1.150), (0.7, 0, 0.55), 0.024, 0.011, 0.57, None), ((-0.045, -0.150, 1.070), (0.6, 0, -0.75), 0.026, 0.011, 0.62, None),
        ((-0.020, -0.150, 1.235), (0.9, 0, 0.2), 0.020, 0.010, 0.68, None), ((0.050, -0.145, 1.010), (0.8, 0, -0.4), 0.028, 0.012, 0.72, None),
    ],
    'pantalon': [((-0.150, -0.090, 0.505), (0.9, 0, 0.25), 0.040, 0.017, 0.66, (0.1, -0.2, -0.9)), ((0.152, -0.090, 0.480), (0.9, 0, -0.25), 0.036, 0.016, 0.74, None)],
}
DESSOUS_EINSTEIN = {
    'veste': TRICOT, 'pull': CHEMISE, 'encolure': CHEMISE, 'pantalon': PEAU, **dict.fromkeys(('col', 'ganse', 'pan'), CHEMISE_PEAU),
    **dict.fromkeys(('peau', 'mains'), GRIFFURE), 'chaussures': CUIR,
}


def einstein(C, pieces):
    """Mêmes valeurs que `epeiste`."""
    E = Enveloppe(C, [p for p in pieces if p.nom in DECHIRURES_EINSTEIN])
    rng = np.random.default_rng(1905)
    traits = {}
    for nom, liste in DECHIRURES_EINSTEIN.items():
        traits[nom] = []
        for centre, sens, demi, large, niveau, equerre in liste:
            trait = np.concatenate([E.tracer(centre, demi, rng, -np.asarray(sens, float), 0.12)[:0:-1], E.tracer(centre, demi, rng, sens, 0.12)])
            traits[nom].append((trait, large, niveau, 1.0))
            if equerre:
                traits[nom].append((E.tracer(trait[int(len(trait) * 0.62)], demi * 0.9, rng, equerre, 0.12), large * 0.8, niveau + 0.06, 0.0))

    def peindre(p, nom):
        n = len(p)
        dessous = DESSOUS_EINSTEIN.get(nom)
        if dessous is None:  # yeux, dents, langue : intacts
            return np.stack([np.ones(n), np.full(n, CUIR), np.ones(n)], 1)
        ouvre = np.full(n, 1.4)
        flou = np.stack([fbm3(p, 70, 3, 0.6, 5 + k * 7) for k in range(3)], 1)
        gros = np.stack([fbm3(p, 24, 2, 0.5, 50 + k * 7) for k in range(3)], 1)
        q = p + flou * 0.0050 + gros * 0.005
        for trait, large, niveau, deux in traits.get(nom, []):
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(q, trait, large * 3.5)
            u, w = np.abs(s / l * (1 + deux) - deux) ** 1.7, d / large
            ouvre[i] = np.minimum(ouvre[i], niveau + OUVRE * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
        # La poussière prend d'abord les genoux, les coudes et le bas ; même à la fin, elle n'en couvre que la moitié.
        coudes = np.min([np.linalg.norm(p - C.j['avant' + c], axis=1) for c in 'GD'], 0)
        propre = fbm3(p, 9, 5, 0.6, 90) - marche(0.35, 0.03, p[:, 2]) * 0.12 - np.exp(-((p[:, 2] - 0.51) / 0.08) ** 2) * 0.20 - 0.18 * marche(0.14, 0.05, coudes)
        rang = np.argsort(np.argsort(propre)) / n
        ceinture = np.exp(-((p[:, 2] - 0.86) / 0.09) ** 2) * (nom == 'pantalon')  # pas de tache là où elle prêterait à rire
        poussiere = np.interp(rang, [0, 0.15, 0.35, 0.5, 1], [0.20, 0.38, 0.62, 0.86, 1.6]) + ceinture + {'peau': 0.12, 'mains': 0.08, 'pantalon': 0, 'veste': 0, 'chaussures': -0.05}.get(nom, 0.10)
        return np.stack([np.clip(ouvre, 0.03, 1), np.full(n, dessous), np.clip(poussiere, 0.03, 1)], 1)
    return peindre


def plume(bout, longueur, niveau):
    """Niveau où chaque point d'une plume est perdu, la pointe d'abord. `bout` : part du chemin depuis la racine."""
    return np.clip(niveau + (1 - bout) * longueur, 0.05, 1)


# ---------- Giga Chad : l'huile s'en va, la peau s'érafle ----------
# Centre approximatif, direction, demi-longueur, nombre de traits parallèles, niveau où ça s'érafle.
# Chaque éraflure est faite de fines griffures côte à côte ; la peau se ternit d'abord tout autour.
ERAFLURES = [
    # Flancs et côtes : ce qu'on voit le plus en jeu.
    ((-0.20, -0.06, 1.36), (0.2, -0.75, -0.55), 0.085, 5, 0.10), ((0.20, -0.06, 1.34), (-0.2, -0.75, -0.55), 0.085, 5, 0.13),
    ((-0.17, -0.04, 1.20), (0.1, -0.7, 0.6), 0.055, 4, 0.34), ((0.17, -0.04, 1.21), (0.1, -0.7, 0.6), 0.055, 4, 0.38),
    # Poitrine, ventre.
    ((-0.10, -0.20, 1.47), (0.75, 0, -0.6), 0.075, 5, 0.17), ((0.12, -0.20, 1.43), (0.8, 0, 0.45), 0.060, 4, 0.30),
    ((0.05, -0.17, 1.28), (0.8, 0, -0.5), 0.055, 4, 0.24), ((-0.06, -0.16, 1.18), (0.7, 0, 0.6), 0.040, 3, 0.45),
    # Épaules et bras.
    ((-0.32, -0.02, 1.55), (-0.5, -0.5, -0.6), 0.055, 5, 0.12), ((0.32, -0.02, 1.55), (0.5, -0.5, -0.6), 0.055, 5, 0.16),
    ((-0.39, -0.08, 1.42), (-0.6, 0.1, -0.7), 0.045, 4, 0.28), ((0.39, -0.08, 1.42), (0.6, 0.1, -0.7), 0.045, 4, 0.24),
    ((-0.40, 0.05, 1.42), (-0.6, 0.1, -0.7), 0.050, 4, 0.40), ((0.40, 0.05, 1.42), (0.6, 0.1, -0.7), 0.050, 4, 0.36),
    ((-0.51, -0.12, 1.27), (-0.5, -0.6, -0.4), 0.060, 5, 0.18), ((0.51, -0.12, 1.27), (0.5, -0.6, -0.4), 0.060, 5, 0.21),
    ((-0.50, -0.06, 1.30), (-0.5, -0.6, -0.4), 0.040, 3, 0.46), ((0.50, -0.06, 1.30), (0.5, -0.6, -0.4), 0.040, 3, 0.50),
    # Phalanges.
    ((-0.63, -0.30, 1.13), (0, 0.4, 0.9), 0.020, 3, 0.20), ((0.63, -0.30, 1.13), (0, 0.4, 0.9), 0.020, 3, 0.26),
    # Dos.
    ((-0.08, 0.18, 1.45), (0.7, 0, -0.7), 0.080, 5, 0.19), ((0.12, 0.17, 1.36), (0.8, 0, 0.5), 0.070, 5, 0.27), ((-0.10, 0.15, 1.24), (0.7, 0, 0.6), 0.050, 4, 0.42),
    # Cuisses, genoux, mollets.
    ((-0.25, -0.02, 0.86), (0.1, -0.7, 0.6), 0.075, 5, 0.14), ((0.25, -0.02, 0.86), (0.1, -0.7, -0.6), 0.075, 5, 0.17),
    ((-0.17, -0.15, 0.78), (0.75, 0, -0.6), 0.060, 4, 0.32), ((0.17, -0.15, 0.76), (0.75, 0, 0.6), 0.060, 4, 0.29),
    ((-0.16, -0.12, 0.575), (0.5, 0, 0.8), 0.032, 5, 0.11), ((0.16, -0.12, 0.575), (-0.5, 0, 0.8), 0.032, 5, 0.15),
    ((-0.24, 0.02, 0.42), (0.1, -0.6, 0.75), 0.055, 4, 0.25), ((0.24, 0.02, 0.42), (0.1, -0.6, -0.75), 0.055, 4, 0.31),
    ((0.10, -0.03, 0.72), (0, -0.6, 0.7), 0.060, 4, 0.35), ((-0.10, -0.03, 0.72), (0, -0.6, -0.7), 0.060, 4, 0.39),
    ((0.12, 0.00, 0.40), (0, -0.6, 0.7), 0.045, 3, 0.44), ((-0.12, 0.00, 0.40), (0, -0.6, -0.7), 0.045, 3, 0.48),
    ((-0.17, 0.13, 0.80), (0.8, 0, 0.5), 0.055, 4, 0.37), ((0.17, 0.13, 0.80), (0.8, 0, -0.5), 0.055, 4, 0.43),
    # Visage : la pommette, le front, l'arête du nez.
    ((-0.056, -0.130, 1.783), (0.5, -0.5, -0.55), 0.017, 3, 0.22), ((0.030, -0.150, 1.855), (0.8, 0, -0.5), 0.018, 3, 0.34),
    ((0.055, -0.130, 1.775), (-0.5, -0.5, -0.5), 0.015, 3, 0.41), ((0.000, -0.180, 1.785), (0.9, 0, -0.35), 0.006, 2, 0.30),
]


def gigachad(C, pieces):
    """Trois valeurs par point : le niveau où la peau s'érafle, celui où elle perd son huile, et celui où un bleu se marque."""
    E = Enveloppe(C, pieces[:1])
    rng = np.random.default_rng(17)
    griffures, foyers = [], []
    for centre, sens, demi, nombre, niveau in ERAFLURES:
        sens = np.asarray(sens, float) / np.linalg.norm(sens)
        lieu, n, _, _ = E.arbre.find_nearest(Vector(centre))
        cote = np.cross(np.array(n), sens)
        cote /= np.linalg.norm(cote)
        visage = lieu.z > 1.66
        for k in range(nombre):
            pas_ = (k - (nombre - 1) / 2) * (0.0035 if visage else 0.0085) + rng.normal(0, 0.0008)
            debut = np.array(lieu) + cote * pas_ + sens * demi * rng.uniform(-0.45, 0.15)
            l = demi * rng.uniform(0.6, 1.15)
            va = sens + cote * rng.normal(0, 0.07)
            trait = np.concatenate([E.tracer(debut, l, rng, -va, 0.03)[:0:-1], E.tracer(debut, l, rng, va, 0.03)])
            griffures.append((trait, (0.0013 if visage else 0.0026) * rng.uniform(0.7, 1.25), niveau + 0.10 * abs(k - (nombre - 1) / 2) / nombre + rng.uniform(0, 0.05)))
        foyers.append((np.array(lieu), demi * 1.5, niveau))

    def peindre(p, nom):
        n = len(p)
        if nom != 'peau':
            return np.ones((n, 3))
        ouvre = np.full(n, 1.4)
        flou = np.stack([fbm3(p, 90, 2, 0.5, 5 + k * 7) for k in range(3)], 1)
        q = p + flou * 0.0012
        for trait, large, niveau in griffures:
            l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
            i, d, s = mesurer(q, trait, large * 4)
            u, w = np.abs(s / l * 2 - 1) ** 1.7, d / large
            ouvre[i] = np.minimum(ouvre[i], niveau + 0.34 * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
        # L'huile s'efface d'abord là où les coups ont porté, puis partout, par plaques.
        gros, moyen = fbm3(p, 7, 4, 0.55, 90), fbm3(p, 30, 4, 0.6, 60)
        terne = 0.40 + gros * 0.55 + moyen * 0.22
        bleu = np.full(n, 1.4)
        for k, (centre, rayon, niveau) in enumerate(foyers):
            d = np.linalg.norm(p + flou * 0.012 + moyen[:, None] * 0.02 - centre, axis=1) / rayon
            terne = np.minimum(terne, niveau - 0.05 + 0.30 * d ** 1.4)
            if k % 2 == 0 and rayon > 0.05:
                bleu = np.minimum(bleu, niveau + 0.16 + 0.42 * d ** 1.6)
        # Rien ne se voit au départ : la rougeur précède l'éraflure de 0,14.
        return np.stack([np.clip(ouvre, 0.15, 1), np.clip(terne, 0.02, 0.86), np.clip(bleu, 0.03, 1)], 1)
    return peindre


# ---------- Fauteuil de Stephen Hawking : la peinture saute, la tôle se marque, le cuir se fend, l'écran se fêle ----------
SOUPLE = ('cuir', 'caoutchouc', 'cable')
VERRE = ('ecran', 'voyant', 'foyer')
# Déchirures du cuir : centre, direction, demi-longueur, demi-largeur, niveau. Seulement là où l'on ne voit pas l'homme assis.
FENTES = [
    ((-0.150, -0.352, 0.525), (1, 0, 0.25), 0.075, 0.0120, 0.20), ((0.105, -0.352, 0.500), (1, 0, -0.3), 0.065, 0.0100, 0.34), ((-0.215, -0.230, 0.520), (0.1, 1, 0.1), 0.090, 0.0130, 0.26),
    ((0.215, -0.120, 0.515), (0.1, 1, -0.1), 0.090, 0.0130, 0.30), ((-0.215, 0.010, 0.505), (0, 1, 0.2), 0.060, 0.0090, 0.48),
    ((-0.298, 0.110, 0.788), (0.3, 1, 0), 0.060, 0.0090, 0.18), ((-0.332, -0.020, 0.772), (0, 1, 0.1), 0.070, 0.0100, 0.36), ((-0.185, 0.255, 0.930), (0.1, 0, 1), 0.085, 0.0110, 0.24),
    ((0.180, 0.250, 0.760), (0.1, 0, 1), 0.080, 0.0110, 0.38), ((-0.085, 0.250, 1.280), (1, 0, 0.4), 0.045, 0.0080, 0.30), ((0.070, 0.300, 1.250), (0.5, 0, 1), 0.045, 0.0075, 0.44),
]
# Tôles percées de part en part : centre, rayon, allongement en hauteur, niveau où le trou commence. À droite : la gauche en a l'image.
TROUS = [
    ((-0.288, 0.362, 1.235), 0.038, 2.1, 0.16), ((-0.288, 0.352, 1.485), 0.032, 1.8, 0.32), ((-0.212, 0.360, 1.370), 0.036, 2.2, 0.22),
    ((-0.290, 0.360, 1.870), 0.028, 2.4, 0.20), ((-0.290, 0.356, 2.070), 0.024, 2.0, 0.38), ((-0.210, 0.362, 1.960), 0.028, 2.6, 0.26), ((-0.250, 0.318, 1.900), 0.018, 2.4, 0.34),
    ((-0.300, 0.088, 0.394), 0.050, 1.0, 0.28), ((-0.300, 0.322, 0.386), 0.042, 1.0, 0.44), ((-0.240, 0.110, 0.590), 0.050, 1.0, 0.24), ((-0.240, -0.060, 0.525), 0.034, 1.0, 0.46),
    ((-0.120, 0.330, 0.930), 0.055, 1.3, 0.30), ((0.120, 0.310, 0.720), 0.050, 1.2, 0.48),
]
# Plaques minces : de (x, y, z) à (x, y, z), et le cran où la plaque entière finit par tomber (niveau 0,45 + 0,045 par cran).
# Les morceaux qui volent alors sont décrits aux mêmes crans dans src/render/fauteuil.js.
PLAQUES = [
    ((-0.300, 0.300, 1.090), (-0.271, 0.420, 1.620), 5), ((-0.229, 0.300, 1.090), (-0.200, 0.420, 1.620), 7),  # flancs du bras
    ((-0.300, 0.320, 1.750), (-0.274, 0.400, 2.195), 6), ((-0.226, 0.320, 1.750), (-0.200, 0.400, 2.195), 3), ((-0.275, 0.300, 1.750), (-0.225, 0.3205, 2.195), 4),  # et de l'avant-bras
]
GARDE_BOUE, JAMAIS = 6, 10


def fauteuil(pieces):
    """Trois valeurs par point : le niveau où la surface s'ouvre ; ce qu'elle est (0 : métal plein, 0,06 à 0,19 : plaque mince,
    selon le cran où elle tombe, 0,24 à 0,37 : trou dans une telle plaque, 0,5 : mousse, 1 : verre) ; le niveau de la suie."""
    E = Enveloppe(None, pieces)
    rng = np.random.default_rng(42)
    # Une pièce et sa jumelle partagent la même texture : la carte est peinte d'après la jumelle, côté droit.
    lieux, aires = [], []
    for p in pieces:
        if p.nom not in ('peinture', 'blindage', 'cadre', 'acier'):
            continue
        me = p.leger.data
        centre, aire, jumeau = np.empty(len(me.polygons) * 3, np.float32), np.empty(len(me.polygons), np.float32), np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get('center', centre)
        me.polygons.foreach_get('area', aire)
        me.attributes['jumeau'].data.foreach_get('value', jumeau)
        c = centre.reshape(-1, 3)
        garde = (jumeau == 1) | (np.abs(c[:, 0]) < 0.10)
        lieux.append(c[garde])
        aires.append(aire[garde] * {'peinture': 2.2, 'blindage': 1.6}.get(p.nom, 0.7))
    lieux, aires = np.concatenate(lieux), np.concatenate(aires)
    aires /= aires.sum()
    griffures, chocs = [], []
    for depart in lieux[rng.choice(len(lieux), 96, p=aires)]:
        lieu, n, _, _ = E.arbre.find_nearest(Vector(depart))
        sens = np.cross(np.array(n), rng.normal(size=3))
        sens /= np.linalg.norm(sens)
        cote, niveau, demi = np.cross(np.array(n), sens), rng.uniform(0.08, 0.72), rng.uniform(0.018, 0.075)
        nombre = rng.integers(1, 5)
        for k in range(nombre):
            debut = np.array(lieu) + cote * ((k - (nombre - 1) / 2) * 0.0055 + rng.normal(0, 0.001)) + sens * demi * rng.uniform(-0.4, 0.2)
            trait = np.concatenate([E.tracer(debut, demi, rng, -sens, 0.02)[:0:-1], E.tracer(debut, demi, rng, sens, 0.02)])
            griffures.append((trait, rng.uniform(0.0011, 0.0028), niveau + rng.uniform(0, 0.10)))
    # La plupart des éclats sont sur les arêtes et les coins : les points d'un maillage léger y sont tous.
    coins = np.concatenate([points(p.leger) for p in pieces if p.nom in ('peinture', 'blindage', 'cadre')])
    coins = coins[coins[:, 0] < 0.01]
    for lieu in np.concatenate([coins[rng.choice(len(coins), 170)], lieux[rng.choice(len(lieux), 80, p=aires)]]):
        chocs.append((lieu, 0.008 + 0.030 * rng.random() ** 1.8, rng.uniform(0.08, 0.66)))
    fentes = []
    for centre, sens, demi, large, niveau in FENTES:
        sens = np.asarray(sens, float) / np.linalg.norm(sens)
        fentes.append((np.concatenate([E.tracer(centre, demi, rng, -sens, 0.10)[:0:-1], E.tracer(centre, demi, rng, sens, 0.10)]), large, niveau))
    # Écran : une étoile de fêlures autour du point d'impact.
    centre, n, _, _ = E.arbre.find_nearest(Vector((0.290, -0.395, 0.935)))
    a, b = np.cross((0, 0, 1), np.array(n)), None
    a /= np.linalg.norm(a)
    b = np.cross(np.array(n), a)
    etoile = []
    for k in range(11):
        t, r, p, trait = 2 * math.pi * k / 11 + rng.normal(0, 0.16), 0.0, np.array(centre), [np.array(centre)]
        while r < rng.uniform(0.05, 0.12):
            t += rng.uniform(-0.35, 0.35)
            p = p + (a * math.cos(t) + b * math.sin(t)) * 0.012
            r += 0.012
            trait.append(p)
        etoile.append(np.array(trait))

    def peindre(p, nom):
        n = len(p)
        flou = np.stack([fbm3(p, 120, 2, 0.5, 5 + k * 7) for k in range(3)], 1)
        fin, gros = fbm3(p, 260, 3, 0.6, 11), fbm3(p, 9, 4, 0.55, 70)
        ouvre = np.full(n, 1.4)
        genre = np.full(n, 1.0 if nom in VERRE else 0.5 if nom in SOUPLE else 0.0)
        roussi = np.zeros(n)
        if nom in VERRE:
            if nom == 'ecran':
                for k, trait in enumerate(etoile):
                    i, d, _ = mesurer(p, trait, 0.004)
                    ouvre[i] = np.minimum(ouvre[i], 0.30 + 0.018 * k + 0.30 * (d / 0.0011))
        elif nom in SOUPLE:
            q = p + flou * 0.0030
            for trait, large, niveau in fentes if nom == 'cuir' else []:
                l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
                i, d, s = mesurer(q, trait, large * 4)
                u, w = np.abs(s / l * 2 - 1) ** 1.6, d / large
                ouvre[i] = np.minimum(ouvre[i], niveau + 0.40 * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
        else:
            q = p + flou * 0.0018
            for trait, large, niveau in griffures:
                l = max(np.linalg.norm(np.diff(trait, axis=0), axis=1).sum(), 1e-6)
                i, d, s = mesurer(q, trait, large * 4)
                u, w = np.abs(s / l * 2 - 1) ** 1.7, d / large
                ouvre[i] = np.minimum(ouvre[i], niveau + 0.30 * (w + np.sqrt(w ** 2 + 4 * u ** 2)) / 2)
            for lieu, rayon, niveau in chocs:
                i = np.flatnonzero((np.abs(p - lieu) < rayon * 3).all(1))
                d = np.linalg.norm(p[i] + flou[i] * 0.012 - lieu, axis=1) / rayon
                ouvre[i] = np.minimum(ouvre[i], niveau + 0.42 * d ** 1.3 + fin[i] * 0.10)
            tombe = np.full(n, np.nan)
            if nom in ('blindage', 'acier'):
                for bas, haut, cran in PLAQUES:
                    tombe[((p > bas) & (p < haut)).all(1)] = cran
            rayon = np.hypot(p[:, 1] - 0.20, p[:, 2] - 0.20)
            if nom in ('peinture', 'acier'):
                tombe[(np.abs(np.abs(p[:, 0]) - 0.275) < 0.064) & (p[:, 2] > 0.20) & (rayon > (0.216 if nom == 'acier' else 0.17)) & (rayon < 0.240)] = GARDE_BOUE
            plaque = ~np.isnan(tombe)
            genre[plaque] = 0.06 + tombe[plaque] * 0.013
            # Trous : la tôle s'ouvre en déchirures, plus loin dans certaines directions que dans d'autres.
            if nom in ('blindage', 'peinture'):
                for lieu, rayon, long, niveau in TROUS:
                    e = (p - lieu) / [1, 1, long]
                    i = np.flatnonzero((np.abs(e) < rayon * 2.2).all(1))
                    e = e[i]
                    angle = np.arctan2(e[:, 2], e[:, 1] + e[:, 0] * 0.4)
                    pointes = 0.16 * np.abs(np.sin(angle * 2.5 + lieu[2] * 40)) ** 0.6 + 0.10 * np.sin(angle * 7 + lieu[1] * 90)
                    d = np.linalg.norm(e, axis=1) / rayon * (1 + pointes) + flou[i, 0] * 0.16 + fin[i] * 0.10
                    trou = niveau + (0.86 - niveau) * np.clip(d, 0, None) ** 1.5
                    dedans = trou < 1.0
                    ouvre[i[dedans]] = trou[dedans]
                    genre[i[dedans]] = 0.24 + np.nan_to_num(tombe[i], nan=JAMAIS)[dedans] * 0.013
                    roussi[i] = np.maximum(roussi[i], marche(2.0, 0.7, d))
        # La suie part du propulseur et des articulations, puis gagne partout, par nappes.
        foyer = np.linalg.norm((p - [0, -0.16, 0.22]) / [0.32, 0.36, 0.30], axis=1)
        suie = 0.42 + gros * 0.50 + fin * 0.10 - 0.26 * marche(1.0, 0.35, foyer) - 0.30 * roussi
        return np.stack([np.clip(ouvre, 0.10, 1), genre, np.clip(suie, 0.03, 1)], 1)
    return peindre
