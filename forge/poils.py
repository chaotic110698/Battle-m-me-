"""Mèches de cheveux : textures de brins et cartes posées sur le crâne ; atlas commun avec sourcils et cils."""
from commun import *
from PIL import Image, ImageFilter


def brins(largeur, hauteur, nombre, graine, racine, pointe, epaisseur=(1.0, 2.2), effile=0.75, ondule=0.06, contraste=0.35, regroupe=0.5, flou=0.0, depart=0.0):
    """Mèche dessinée brin par brin (racine en bas). Renvoie une image RGBA.
    `flou` : part des brins qui se clairsèment vers les bords, pour qu'on ne voie pas la forme de la carte.
    `depart` : les racines s'échelonnent sur cette part de la longueur, au lieu de former une ligne."""
    alea = np.random.default_rng(graine)
    k = 2
    W, H = largeur * k, hauteur * k
    rgb = np.zeros((H, W, 3))
    alpha = np.zeros((H, W))
    y = np.arange(H)
    t = 1 - y / (H - 1)  # 0 à la racine (bas), 1 à la pointe
    racine, pointe = np.array(racine, float), np.array(pointe, float)
    for _ in range(nombre):
        x0 = alea.uniform(0.08, 0.92) if alea.random() >= flou else np.clip(alea.normal(0.5, 0.15), 0.04, 0.96)
        centre = 0.5 + (x0 - 0.5) * (1 - regroupe * alea.uniform(0.3, 1.0) * t ** 1.4)
        x = (centre + ondule * alea.uniform(-1, 1) * np.sin(t * alea.uniform(2, 5) + alea.uniform(0, 6)) * t) * W
        fin = alea.uniform(effile, 1.0)
        e = alea.uniform(*epaisseur) * k * np.clip((fin - t) / 0.35, 0, 1) ** 0.6
        if depart:
            e = e * marche(0, 0.05, t - alea.uniform(-0.05, depart))
        teinte = alea.uniform(1 - contraste, 1 + contraste * 0.6)
        xs = np.arange(W)[None]
        d = np.abs(xs - x[:, None])
        a = np.clip(e[:, None] - d + 0.5, 0, 1)
        ombre = 0.72 + 0.28 * np.clip(1 - d / np.maximum(e[:, None], 0.5), 0, 1)
        c = (racine[None] * (1 - t[:, None] ** 0.7) + pointe[None] * t[:, None] ** 0.7) * teinte
        rgb = rgb * (1 - a[..., None]) + (c[:, None] * ombre[..., None]) * a[..., None]
        alpha = np.maximum(alpha, a)
    im = Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), alpha[..., None] * 255], 2).astype(np.uint8), 'RGBA')
    return im.resize((largeur, hauteur), Image.LANCZOS)


def etaler(im, passes=24):
    """Prolonge les couleurs sous les zones transparentes, pour des bords sans liseré."""
    a = np.asarray(im).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3:] / 255
    plein = (alpha > 0.5).astype(np.float32)
    c = rgb * plein
    for _ in range(passes):
        s, n = np.zeros_like(c), np.zeros_like(plein)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            s += np.roll(c * plein, (dy, dx), (0, 1))
            n += np.roll(plein, (dy, dx), (0, 1))
        neuf = (plein < 0.5) & (n > 0)
        c = np.where(neuf, s / np.maximum(n, 1), c)
        plein = np.where(neuf, 1, plein)
    moyenne = (rgb * alpha).sum((0, 1)) / max(alpha.sum(), 1)
    c = np.where(plein > 0.5, c, moyenne)
    return Image.fromarray(np.concatenate([np.clip(c, 0, 255), a[..., 3:]], 2).astype(np.uint8), 'RGBA')


def atlas(chemin, taille, cases):
    """cases : {nom: (image, (x, y, l, h) en fraction, y vers le haut)}."""
    page = Image.new('RGBA', (taille, taille), (0, 0, 0, 0))
    for im, (x, y, l, h) in cases.values():
        page.paste(im.convert('RGBA').resize((round(l * taille), round(h * taille)), Image.LANCZOS), (round(x * taille), round((1 - y - h) * taille)))
    etaler(page).save(chemin)
    return {n: c for n, (_, c) in cases.items()}


def cartes(definitions, segments=3, nom='meches'):
    """definitions : dict(p, dir, nor, longueur, largeur, case, courbe, chute). Renvoie un objet à cartes texturées."""
    v, uv, faces = [], [], []
    for d in definitions:
        p, u, n = (np.array(d[k], float) for k in ('p', 'dir', 'nor'))
        u /= np.linalg.norm(u)
        x, y, l, h = d['case']
        base = len(v)
        for i in range(segments + 1):
            t = i / segments
            cote = np.cross(u, n)
            cote /= np.linalg.norm(cote)
            demi = d['largeur'] / 2 * (1 - d.get('pointe', 0.35) * t)
            for s in (-1, 1):
                v.append(p + cote * demi * s)
                uv.append((x + l * (0.5 + 0.5 * s), y + h * t))
            if i < segments:
                faces.append([base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2])
            u = u + np.array(d.get('courbe', (0, 0, 0)), float) / segments
            u /= np.linalg.norm(u)
            n = np.cross(cote, u)
            p = p + u * d['longueur'] / segments
    ob = maillage(nom, np.array(v), np.full(len(faces), 4), np.array(faces).ravel(), np.array(uv), np.array(faces).ravel())
    ob.data.uv_layers[0].name = 'atlas'
    return ob


def ruban(chemin, dehors, largeurs, case, creux=0.18, travers=2):
    """Mèche en ruban le long de `chemin` (racine d'abord), bombée du côté `dehors`. Renvoie sommets, UV et faces."""
    p, dehors = np.asarray(chemin, float), np.asarray(dehors, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    cote = np.cross(t, dehors)
    cote /= np.linalg.norm(cote, axis=1, keepdims=True)
    n = np.cross(cote, t)
    x, y, l, h = case
    v, uv, faces, nb = [], [], [], travers + 1
    for i in range(len(p)):
        for c in np.linspace(-1, 1, nb):
            v.append(p[i] + cote[i] * c * largeurs[i] / 2 + n[i] * creux * largeurs[i] * (1 - c * c))
            uv.append((x + l * (0.5 + 0.5 * c), y + h * i / (len(p) - 1)))
        if i:
            faces += [[(i - 1) * nb + q, (i - 1) * nb + q + 1, i * nb + q + 1, i * nb + q] for q in range(travers)]
    return v, uv, faces


def assembler(rubans, nom):
    """Un seul objet à partir de plusieurs rubans."""
    v, uv, faces = [], [], []
    for v_, uv_, f_ in rubans:
        faces += [[i + len(v) for i in f] for f in f_]
        v, uv = v + v_, uv + uv_
    ob = maillage(nom, np.array(v), np.full(len(faces), 4), np.array(faces).ravel(), np.array(uv), np.array(faces).ravel())
    ob.data.uv_layers[0].name = 'atlas'
    return ob


def rattacher(ob, case):
    """Ramène les UV d'un accessoire dans sa case de l'atlas."""
    x, y, l, h = case
    c = ob.data.uv_layers[0]
    uv = np.empty(len(ob.data.loops) * 2, np.float32)
    c.data.foreach_get('uv', uv)
    uv = np.clip(uv.reshape(-1, 2), 0, 1) * [l, h] + [x, y]
    c.data.foreach_set('uv', uv.astype(np.float32).ravel())
    c.name = 'atlas'
    return ob
