"""Planche d'éclats lumineux (niveaux de gris) : halo, étoile d'impact, anneau, reflet croisé, arc de lame, hexagones.
usage : eclats.py"""
import numpy as np
from PIL import Image, ImageFilter
from chemins import SORTIE as S
T = 256
y, x = np.meshgrid(np.linspace(-1, 1, T), np.linspace(-1, 1, T), indexing='ij')
r, th = np.hypot(x, y), np.arctan2(y, x)
bord = np.clip((1 - r) / 0.25, 0, 1) ** 1.5
alea = np.random.default_rng(4)


def halo():
    return (np.exp(-(r / 0.10) ** 1.2) + 0.55 * np.exp(-(r / 0.26) ** 1.3) + 0.12 * np.exp(-r / 0.5)) * bord


def etoile(nb, graine, fin=0.03, long_=(0.25, 0.95)):
    a = np.random.default_rng(graine)
    v = 1.3 * np.exp(-(r / 0.09) ** 1.4) + 0.35 * np.exp(-(r / 0.24) ** 1.5)
    for i in range(nb):
        angle = (i + a.uniform(-0.35, 0.35)) / nb * 2 * np.pi
        l = a.uniform(*long_)
        d = (th - angle + np.pi) % (2 * np.pi) - np.pi
        ecart = np.abs(np.sin(d)) * r
        devant = np.cos(d) > 0
        demi = fin * a.uniform(0.5, 1.4) * np.clip(1 - r / l, 0, 1) ** 0.8 + 1e-4
        v = np.maximum(v, devant * np.exp(-(ecart / demi) ** 1.5) * np.clip(1 - r / l, 0, 1) ** 0.9 * a.uniform(0.6, 1.1))
    return v * np.clip((1 - r) / 0.12, 0, 1)


def anneau():
    e = (r - 0.80) / np.where(r < 0.80, 0.16, 0.035)
    return np.exp(-np.abs(e) ** 1.5) * np.clip((1 - r) / 0.08, 0, 1)


def croix():
    v = np.exp(-(r / 0.08) ** 1.3)
    for a, l, e in ((0, 0.98, 0.016), (np.pi / 2, 0.98, 0.016), (np.pi / 4, 0.42, 0.012), (-np.pi / 4, 0.42, 0.012)):
        u, w = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        t = np.clip(1 - np.abs(u) / l, 0, 1)
        v = np.maximum(v, np.exp(-(np.abs(w) / (e * t ** 0.7 + 1e-4)) ** 1.3) * t ** 1.2)
    return v + 0.25 * np.exp(-(r / 0.2) ** 1.4) * bord


def onde():
    """Souffle : anneau épais et irrégulier, strié vers l'extérieur."""
    n = np.zeros_like(r)
    for k in range(40):
        n += np.cos(th * (k + 3) + alea.uniform(0, 6.28)) / (k + 6) ** 0.8
    n = n / np.abs(n).max()
    e = (r - 0.70 - 0.05 * n) / np.where(r < 0.70, 0.22, 0.15 + 0.06 * n)
    return np.clip(np.exp(-np.abs(e) ** 1.7) * (0.75 + 0.5 * n), 0, 1) * np.clip((1 - r) / 0.1, 0, 1)


def trait():
    """Traînée horizontale : tête vive à droite, queue effilée à gauche."""
    t = np.clip((x + 0.95) / 1.75, 0, 1)
    e = 0.13 * t ** 0.8 * np.where(x > 0.8, np.sqrt(np.clip(1 - ((x - 0.8) / 0.18) ** 2, 0, 1)), 1) + 1e-4
    return np.exp(-(np.abs(y) / e) ** 1.6) * t ** 1.3 * (x < 0.98)


def fissures():
    """Fêlures en étoile, pour un bouclier ou un sol frappé."""
    im = np.zeros((T * 2, T * 2))
    from PIL import ImageDraw
    g = Image.new('L', (T * 2, T * 2))
    d = ImageDraw.Draw(g)
    a = np.random.default_rng(12)
    for i in range(11):
        ang = i / 11 * 6.283 + a.uniform(-0.2, 0.2)
        p = np.array([T, T], float)
        larg = 6.0
        for k in range(7):
            q = p + np.array([np.cos(ang), np.sin(ang)]) * a.uniform(16, 38)
            d.line([*p, *q], fill=255, width=max(1, int(larg)))
            if a.random() < 0.45:
                b = ang + a.choice([-1, 1]) * a.uniform(0.5, 1.0)
                d.line([*q, *(q + np.array([np.cos(b), np.sin(b)]) * a.uniform(14, 34))], fill=210, width=max(1, int(larg * 0.6)))
            p, larg, ang = q, larg * 0.78, ang + a.uniform(-0.45, 0.45)
            if np.hypot(*(p - T)) > T * 0.93:
                break
    g = g.filter(ImageFilter.GaussianBlur(1.6)).resize((T, T), Image.LANCZOS)
    v = np.asarray(g) / 255
    return np.clip(v * 1.2 + np.asarray(Image.fromarray((v * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))) / 255 * 0.7, 0, 1) * np.clip((1 - r) / 0.1, 0, 1)


cases = [halo(), etoile(19, 1), etoile(34, 2, 0.017, (0.3, 0.98)), croix(), anneau(), onde(), trait(), fissures()]
p = np.concatenate([np.concatenate(cases[:4], 1), np.concatenate(cases[4:], 1)], 0)
im = Image.fromarray((np.clip(p, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8), 'L')
im.save(S + 'effet-eclats.png')
