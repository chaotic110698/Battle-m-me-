"""Bouffées de fumée éclairées et boule de feu, pour les effets du jeu.  usage : fumees.py
fumee : 8 bouffées ; rouge = lumière venue de la gauche, vert = du haut, bleu = de la droite, alpha = épaisseur.
feu   : 16 images d'une explosion ; rouge = chaleur, vert = lumière reçue par la fumée, alpha = épaisseur."""
import time
import numpy as np
from PIL import Image

from chemins import SORTIE as S
T, P = 256, 88  # côté d'une case, tranches en profondeur
T0 = time.time()
z, x, y = np.meshgrid(np.linspace(1, -1, T, dtype=np.float32), np.linspace(-1, 1, T, dtype=np.float32), np.linspace(-1, 1, P, dtype=np.float32), indexing='ij')
LIEU = np.stack([x, y, z], -1)  # [ligne (haut en premier), colonne, profondeur (devant en premier)]
DT = 2 / P
tables = {}


def bruit(p, echelle, graine):
    t = tables.setdefault(graine, np.random.default_rng(500 + graine).uniform(-1, 1, (32, 32, 32)).astype(np.float32))
    q = p * np.float32(echelle)
    i = np.floor(q).astype(np.int32)
    f = q - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    i &= 31
    k = (i + 1) & 31
    (x0, y0, z0), (x1, y1, z1), (u, v, w) = np.moveaxis(i, -1, 0), np.moveaxis(k, -1, 0), np.moveaxis(f, -1, 0)
    a = t[x0, y0, z0] * (1 - u) + t[x1, y0, z0] * u
    b = t[x0, y1, z0] * (1 - u) + t[x1, y1, z0] * u
    c = t[x0, y0, z1] * (1 - u) + t[x1, y0, z1] * u
    d = t[x0, y1, z1] * (1 - u) + t[x1, y1, z1] * u
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w


# Une rotation par octave : sinon les plis s'alignent sur la grille du bruit.
TOURS = [np.linalg.qr(np.random.default_rng(90 + i).normal(size=(3, 3)))[0].astype(np.float32) for i in range(8)]


def bourgeons(p, echelle, octaves, graine, gain=0.55):
    """Rondeurs séparées par des plis nets, comme un chou-fleur ; entre 0 et 1."""
    s, a, n = 0, 1.0, 0
    for o in range(octaves):
        s = s + a * np.abs(bruit(p @ TOURS[o] + 0.13 * o, echelle * 2.07 ** o, graine + o) + bruit(p @ TOURS[o + 2] - 0.4, echelle * 2.07 ** o, graine + o + 7)) * 1.45
        n += a
        a *= gain
    return s / n


adoucir = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def eclairer(d, axe, sens, k):
    """Part de lumière qui arrive en chaque point après avoir traversé la fumée."""
    c = np.cumsum(d if sens > 0 else np.flip(d, axe), axe) * (2 / d.shape[axe])
    c = c if sens > 0 else np.flip(c, axe)
    return np.exp(-k * c) * 0.72 + np.exp(-k * 0.22 * c) * 0.28


def voir(d, sigma):
    """Poids de chaque tranche vue de face, et opacité totale."""
    a = 1 - np.exp(-d * sigma * DT)
    passe = np.cumprod(1 - a, 2)
    w = a * np.concatenate([np.ones_like(passe[..., :1]), passe[..., :-1]], 2)
    return w, 1 - passe[..., -1]


bord = np.clip((1 - np.hypot(x[..., 0], z[..., 0])) / 0.10, 0, 1)
planches = {}

cases = []
for k in range(8):
    alea = np.random.default_rng(k)
    e = alea.uniform(0.86, 1.12, 3).astype(np.float32)
    decal = alea.uniform(0, 30, 3).astype(np.float32)
    r = np.sqrt(((LIEU * e) ** 2).sum(-1))
    q = LIEU + decal
    q = q + 0.10 * np.stack([bruit(q, 2.2, 40 + i) for i in range(3)], -1)
    forme = 0.27 - r + 0.70 * bourgeons(q, 2.1, 5, 0) - 0.9 * np.clip(r - 0.78, 0, 1)
    d = adoucir(0.0, 0.20, forme) * (0.55 + 0.45 * adoucir(0, 0.5, forme))
    w, al = voir(d, 11)
    l = [(eclairer(d, axe, sens, 7.5) * w).sum(2) / np.maximum(al, 1e-3) for axe, sens in ((1, 1), (0, 1), (1, -1))]
    cases.append(np.concatenate([np.stack(l, -1), (al * bord)[..., None]], -1))
planches['fumee'] = (cases, 4)
print('fumée', round(time.time() - T0), 's', flush=True)

cases = []
decal = np.array([3.1, 7.7, 1.3], np.float32)
r = np.sqrt((LIEU ** 2).sum(-1))
for k in range(16):
    t = (k + 0.4) / 16
    taille = 0.02 + 0.30 * (1 - np.exp(-6.5 * t)) + 0.05 * t
    q = (LIEU / np.float32(0.62 + 0.5 * t)) + decal + np.array([0, 0, -0.55 * t], np.float32)
    q = q + 0.12 * np.stack([bruit(q, 2.0, 60 + i) for i in range(3)], -1)
    b = bourgeons(q, 2.0, 5, 20)
    forme = taille - r + 0.66 * b - 0.9 * np.clip(r - 0.8, 0, 1)
    d = adoucir(0.0, 0.16, forme)
    # Le feu quitte d'abord les bosses, puis se retire dans les plis avant de s'éteindre.
    chaud = np.clip(1.35 - 1.9 * t + (0.42 - b) * 1.5 - 0.25 * np.clip(0.3 - forme, 0, 1), 0, 1.3)
    reste = (1 - t) ** 0.55
    w, al = voir(d, 14 * reste)
    chaleur = (w * chaud ** 1.5).sum(2)
    lum = (eclairer(d, 0, 1, 7) * w).sum(2) / np.maximum(al, 1e-3)
    al = al * (1 - adoucir(0.62, 1.0, np.float32(t))) * bord
    cases.append(np.stack([np.clip(chaleur, 0, 1) * bord, lum, np.zeros_like(lum), al], -1))
planches['feu'] = (cases, 4)
print('feu', round(time.time() - T0), 's', flush=True)

for nom, (cases, colonnes) in planches.items():
    lignes = len(cases) // colonnes
    p = np.zeros((lignes * T, colonnes * T, 4), np.float32)
    for i, a in enumerate(cases):
        j, c = divmod(i, colonnes)
        # Couleur prolongée sous les zones vides : pas de liseré une fois l'image réduite.
        plein = a[..., 3] > 0.04
        a[..., :3] = np.where(plein[..., None], a[..., :3], a[..., :3][plein].mean(0) if nom == 'fumee' and plein.any() else 0)
        p[j * T:(j + 1) * T, c * T:(c + 1) * T] = a
    Image.fromarray((np.clip(p, 0, 1) * 255).round().astype(np.uint8), 'RGBA').save(S + f'effet-{nom}.png')
    fond = np.full(p.shape[:2] + (3,), 0.12)
    al = p[..., 3:]
    if nom == 'fumee':
        v = p[..., :3] @ np.array([1.0, 0.55, 0.15])
        vue = np.stack([v, v * 0.93, v * 0.86], -1) * al + fond * (1 - al)
    else:
        h = p[..., :1]
        c = np.where(h < 0.45, np.array([0.7, 0.05, 0.01]) + (np.array([1.0, 0.33, 0.05]) - [0.7, 0.05, 0.01]) * np.clip(h / 0.45, 0, 1), np.array([1.0, 0.33, 0.05]) + (np.array([1.0, 0.82, 0.45]) - [1.0, 0.33, 0.05]) * np.clip((h - 0.45) / 0.5, 0, 1))
        vue = c * h * h * 5 * al + p[..., 1:2] * np.array([0.30, 0.26, 0.24]) * al + fond * (1 - al)
    Image.fromarray((np.clip(vue, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(S + f'vue-effet-{nom}.png')
print('fini', round(time.time() - T0), 's')
