"""Mélange de deux peaux CC0 en lumière linéaire, et relief de leurs rides."""
import numpy as np
from PIL import Image, ImageFilter
from chemins import CORPS as RACINE, SORTIE


def lineaire(a):
    a = np.asarray(a, np.float32) / 255
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return (np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255 + 0.5).astype(np.uint8)


def melange(nom, a, b, t):
    chemin = SORTIE + nom + '.png'
    A = lineaire(Image.open(RACINE + 'textures/' + a).convert('RGB'))
    if b:
        B = lineaire(Image.open(RACINE + 'textures/' + b).convert('RGB').resize((A.shape[1], A.shape[0])))
        # Moyenne géométrique : garde les nuances des deux peaux.
        A = np.exp(np.log(A + 1e-4) * (1 - t) + np.log(B + 1e-4) * t)
    Image.fromarray(srgb(A)).save(chemin)
    return chemin


def relief(peau, nom, large=26, force=3.2):
    """Creux et bosses devinés sur la peau : ce qui est plus sombre que son voisinage devient un sillon (gris moyen : plat)."""
    chemin = SORTIE + nom + '.png'
    gris = Image.open(peau).convert('L')
    a, flou = np.asarray(gris, np.float32), np.asarray(gris.filter(ImageFilter.GaussianBlur(large)), np.float32)
    Image.fromarray(np.clip(128 + (a - flou) * force, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)).save(chemin)
    return chemin
