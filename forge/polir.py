"""Efface les points isolés d'un fond et l'écrit en WebP.  usage : polir.py <arene>"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from chemins import SORTIE as S
nom = sys.argv[1]
im = Image.open(S + nom + '-fond.png').convert('RGB')
a = np.asarray(im).astype(np.int16)
m = np.asarray(im.filter(ImageFilter.MedianFilter(7))).astype(np.int16)
h = a.shape[0]
ecart = np.abs(a - m).max(-1)
bas = np.arange(h)[:, None] > h * 0.56  # les nuages, sous l'horizon : aucun détail fin n'y est attendu
points = (ecart > 5) & bas
g = np.asarray(Image.fromarray((points * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
print('points effacés', points.sum())
# Un relief net (crête sur les nuages) forme de grandes zones : on n'y touche pas.
dense = np.asarray(Image.fromarray((points * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(6))) > 90
g &= ~(dense & (np.arange(h)[:, None] < h * 0.76))
out = np.where(g[..., None], m, a).astype(np.uint8)
# Tout en bas, les nuages proches n'ont que des formes douces : une seconde passe lisse le grain restant.
doux = Image.fromarray(out).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(3))
t = np.clip((np.arange(h) / h - 0.74) / 0.08, 0, 1)[:, None, None]
out = (out * (1 - t) + np.asarray(doux) * t + np.random.default_rng(3).uniform(-0.5, 0.5, a.shape[:2] + (1,))).round().clip(0, 255).astype(np.uint8)
Image.fromarray(out).save(S + nom + '-fond-net.png')
