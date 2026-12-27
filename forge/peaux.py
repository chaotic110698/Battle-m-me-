"""Mélange de deux peaux CC0 en lumière linéaire."""
import numpy as np
from PIL import Image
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
