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
