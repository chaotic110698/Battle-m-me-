import os
import sys
os.environ['ARME'] = '1'
from atelier_perso import *
from PIL import ImageFilter
from tenues import attribut, lire_attribut, grille
import blessures
import peaux
import visages

vider()
F = visages.EPEISTE
F['expressions'] = 'caucasian'
C = Corps(F)
j = C.j
PEAU = peaux.melange('peau-epeiste', *F['peau'])
moyen = C.poids[C.faces].mean(1)
de = lambda *noms: moyen[:, [INDICE[n] for n in noms]].sum(1)
paire = lambda *noms: [n + c for n in noms for c in 'GD']
cx, cy, cz_ = C.centres.T
n_doux = lambda *a: marche(*a)
pieces, infos = [], dict(semelle=0.013, mains={})
seul = lambda ob, **p: melanger_poids(**{k: np.full(len(ob.data.vertices), x) for k, x in p.items()})

def croix(taille=1024):
    """Croix fleurdelisée d'argent à flammes d'or, brodée sur la casaque. Image deux fois plus fine, puis réduite."""
    k = taille * 2
    masque = Image.new('L', (k, k), 0)
    d = ImageDraw.Draw(masque)
    o = k * 0.5
    def pt(x, y, a):
        c, s = math.cos(a), math.sin(a)
        return (o + (x * c - y * s) * k, o + (x * s + y * c) * k)
    def feuille(x0, y0, x1, y1, large, a):
        """Pétale pointu de (x0, y0) à (x1, y1)."""
        t = np.linspace(0, 1, 24)
        dx, dy = x1 - x0, y1 - y0
        l = math.hypot(dx, dy)
        e = large * np.sin(np.pi * t ** 0.8) ** 0.9
        for sg in (1, -1):
            d.polygon([pt(x0 + dx * q - dy / l * w * sg, y0 + dy * q + dx / l * w * sg, a) for q, w in zip(t, e)] + [pt(x0, y0, a)], fill=255)
    for a in (0, math.pi / 2, math.pi, -math.pi / 2):
        long_ = 0.455
        d.polygon([pt(x, y, a) for x, y in ((-0.026, 0), (-0.040, 0.25), (-0.020, 0.31), (0.020, 0.31), (0.040, 0.25), (0.026, 0))], fill=255)
        feuille(0, 0.27, 0, long_, 0.040, a)
        for sg in (1, -1):
            feuille(0.012 * sg, 0.285, 0.105 * sg, 0.375, 0.026, a)
            feuille(0.102 * sg, 0.372, 0.128 * sg, 0.322, 0.017, a)
        d.polygon([pt(x, y, a) for x, y in ((-0.062, 0.292), (0.062, 0.292), (0.062, 0.318), (-0.062, 0.318))], fill=255)
    or_ = masque.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MaxFilter(7))
    d = ImageDraw.Draw(or_)
    for quart in range(4):  # flammes entre les branches
        for biais, long_ in ((-0.30, 0.155), (0, 0.215), (0.30, 0.155)):
            a = math.pi / 4 + quart * math.pi / 2 + biais
            t = np.linspace(0, 1, 30)
            axe = 0.016 * np.sin(t * 9) * t
            e = 0.017 * (1 - t) ** 0.7
            bords_ = [pt(x + w, 0.04 + q * long_, a) for q, x, w in zip(t, axe, e)] + [pt(x - w, 0.04 + q * long_, a) for q, x, w in zip(t[::-1], axe[::-1], e[::-1])]
            d.polygon(bords_, fill=255)
    a_, b_ = (np.asarray(im.resize((taille, taille), Image.LANCZOS)).astype(float)[..., None] / 255 for im in (masque, or_))
    rgb = np.array([214, 158, 62.0]) * (1 - a_) + np.array([236, 236, 232.0]) * a_
    return Image.fromarray(np.concatenate([rgb, np.maximum(a_, b_) * 255], 2).astype(np.uint8), 'RGBA')
croix().save(SORTIE + 'motif-croix.png')

def buste_seul(w):
    """Le cuir du baudrier ne suit pas les bras : seulement le dos et le bassin."""
    w = w.copy()
    garde = [INDICE[n] for n in ('bassin', 'dos1', 'dos2', 'torse')]
    w[:, INDICE['torse']] += w.sum(1) - w[:, garde].sum(1)
    w[:, [i for i in range(w.shape[1]) if i not in garde]] = 0
    return w / w.sum(1, keepdims=True)

# ---------- tête et cou ----------
def decor_peau(v, w, n):
    tete = w[:, INDICE['tete']] + w[:, INDICE['cou']]
    ax, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    levres = tete * np.exp(-((ax / 0.024) ** 4 + ((z - 1.5965) / 0.0085) ** 4)) * marche(-0.130, -0.145, y)
    joues = tete * np.exp(-(((ax - 0.045) / 0.022) ** 2 + ((z - 1.622) / 0.020) ** 2)) * marche(-0.09, -0.12, y)
    # Racines de la moustache et de la royale ; ombre d'une barbe rasée sur la mâchoire.
    moustache = np.exp(-((z - 1.6105 + 0.10 * ax) / 0.0062) ** 4) * marche(0.046, 0.034, ax)
    royale = np.exp(-(ax / np.interp(z, [1.535, 1.560, 1.575, 1.586], [0.013, 0.015, 0.0065, 0.008])) ** 4) * marche(1.590, 1.586, z) * marche(1.530, 1.545, z)
    rasee = marche(1.640, 1.600, z - np.maximum(0, -0.085 - y) * 0.9 + 0.02) * marche(-0.02, -0.06, y) * marche(1.515, 1.545, z)
    return dict(levres=levres, joues=joues, poil=tete * np.maximum(moustache, royale) * marche(-0.115, -0.135, y), rasee=tete * rasee)
leger, detail, W, ids = detailler(C, (de('tete', 'cou') > 0.35) & (cz_ > 1.468), 'peau', 3, 0.3, 0.4, 0, 0, decor_peau)
pieces.append(Piece('peau', detail, leger, W, densite=lambda p: densite_peau(p, j), peau=1, uv_source=True, saillie=0.005))
_, t_, p_ = C.accessoire('eyes_low-poly')
yeux = maillage('yeux', p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs'])
pieces.append(Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.6, peau=0.35, uv_source=True, saillie=0.002))
dit('tête', len(leger.data.polygons))

# ---------- casaque de mousquetaire ----------
def t_bras(v, c):
    return repere_membre(v, j['bras' + c], j['avant' + c], j['main' + c] - j['avant' + c])
tb = np.minimum(np.where(cx > 0, t_bras(C.centres, 'G')[0], 9), np.where(cx < 0, t_bras(C.centres, 'D')[0], 9))
sur_bras = de(*paire('bras', 'brasV')) > 0.5
buste = (de('bassin', 'dos1', 'dos2', 'torse', 'cou', *paire('clavicule', 'bras', 'brasV')) > 0.6) & (cz_ > 1.015) & (cz_ < 1.497) & ~(sur_bras & (tb > 0.20))
def ampleur(v):
    """La casaque flotte sur la poitrine et serre à la ceinture."""
    return np.interp(v[:, 2], [1.02, 1.08, 1.20, 1.42, 1.49], [0.0095, 0.0105, 0.0165, 0.0165, 0.0110])
def decor_casaque(v, w, n):
    ax, z = np.abs(v[:, 0]), v[:, 2]
    # Un pan devant, un pan derrière ; sur le flanc, entre les deux, on voit le pourpoint.
    large = np.interp(z, [1.02, 1.12, 1.24, 1.36, 1.42], [0.096, 0.100, 0.122, 0.150, 0.30])
    pan = ax - large
    tour = np.arctan2(v[:, 0], -(v[:, 1] - 0.01)) * 0.150
    dessus = marche(0.0012, -0.0012, pan)
    # Plis serrés par la ceinture, qui s'ouvrent en montant ; sur la poitrine, le drap ondule à peine.
    plis = np.sin(tour * 150 + 2.2 * np.sin(z * 16) + 1.5 * np.sin(tour * 40)) * 0.6 + np.sin(tour * 92 + 1.7 * np.sin(z * 23 + 2)) * 0.4
    tire = np.sin((v[:, 0] * np.sign(v[:, 0] + 1e-9) * 0.55 + z) * 88 + 3 * np.sin(v[:, 0] * 21 + 1.2)) * marche(1.16, 1.30, z) * marche(0.02, 0.10, ax)
    creuse = 0.0046 * plis * marche(1.36, 1.07, z) + 0.0018 * tire
    h = dessus * (0.0024 + creuse) + 0.0008 * marche(0.0008, -0.0012, np.abs(pan + 0.0085) - 0.0050)
    matelasse = np.minimum(np.abs(np.sin(z * 190 + tour * 60)), np.abs(np.sin(z * 190 - tour * 60)))
    h -= (1 - dessus) * 0.0010 * marche(0.25, 0.0, matelasse)
    return dict(tour=tour, pan=pan, matelasse=matelasse, plis=dessus * creuse / 0.0046, dehors=np.sign(-n[:, 1]) * marche(0.15, 0.45, np.abs(n[:, 1])), relief=h + plis_articulations(C, v, w, 0.5))
leger, detail, W, _ = detailler(C, buste, 'casaque', 3, 0.10, 0.0, ampleur, 60, decor_casaque)
pieces.append(Piece('casaque', detail, leger, lisser_poids(leger, W, 3), 0.95, uv_source=True, saillie=0.007))
dit('casaque', len(leger.data.polygons))

TAILLE_Z = 1.052
cache = SORTIE + 'epeiste-basques.npz'
if not os.path.exists(cache) or 'refaire' in sys.argv:
    a_, b_ = tenues.basques(C, TAILLE_Z, 0.715, 0.085)
    f_ = lambda o: np.array([list(p.vertices) for p in o.data.polygons])
    np.savez(cache, v=points(a_), f=f_(a_), vl=points(b_), fl=f_(b_), bord=lire_attribut(a_, 'bord'))
    for o in (a_, b_):
        bpy.data.objects.remove(o)
d_ = np.load(cache)
bas_d = maillage('basques', d_['v'], np.full(len(d_['f']), 4), d_['f'].ravel())
attribut(bas_d, 'bord', d_['bord'])
attribut(bas_d, 'tour', np.arctan2(d_['v'][:, 0], -(d_['v'][:, 1] - 0.01)) * 0.170)
bas_l = maillage('basques-leger', d_['vl'], np.full(len(d_['fl']), 4), d_['fl'].ravel())
w_bas = lisser_poids(bas_l, C.poids_proches(points(bas_l)), 18)
pieces.append(Piece('basques', bas_d, bas_l, w_bas, 0.8, saillie=0.012))
db = tenues.envers(bas_l, 0.007, 'doublure')
pieces.append(Piece('doublure', copie(db, 'doublure-detail'), db, tenues.poids_comme(bas_l, w_bas, points(db)), 0.35, saillie=0.002))
dit('basques', len(bas_l.data.polygons), len(db.data.polygons))

# ---------- manches ----------
LONG_M = 0.72  # longueur des mancherons, en part du bras
for c, s_ in (('G', 1), ('D', -1)):
    a, b, m_ = j['bras' + c], j['avant' + c], j['main' + c]
    axe_ = (b - a) / np.linalg.norm(b - a)
    av_ = (m_ - b) - axe_ * ((m_ - b) @ axe_)
    av_ /= np.linalg.norm(av_)
    dehors_ = math.atan2(np.array([0.75 * s_, 0, 0.66]) @ np.cross(axe_, av_), np.array([0.75 * s_, 0, 0.66]) @ av_) / (2 * np.pi)
    def mancheron(u, v):
        centre, d, r, _ = tenues.rayon_autour(C, a, b, m_ - b, -0.13 + LONG_M * u, v, 0)
        r = np.minimum(r, 0.074)
        plis = np.cos(v * 2 * np.pi * 7 + 1.3 * np.sin(v * 4 * np.pi + s_)) + 0.4 * np.cos(v * 2 * np.pi * 12)
        return centre + d * (r + np.interp(u, [0, 0.07, 0.22, 0.6, 1], [-0.012, 0.010, 0.019, 0.026, 0.040]) + 0.0052 * marche(0.1, 1.0, u) * plis)[:, None]
    d_l, l_l = grille(mancheron, 46, 182, 'mancheron' + c), grille(mancheron, 9, 32, 'mancheron-leger' + c)
    ang = (np.tile(np.linspace(0, 1, 182, endpoint=False), 46) - dehors_ + 0.5) % 1 - 0.5
    long_ = np.repeat(np.linspace(0, 1, 46), 182) * LONG_M * np.linalg.norm(b - a)
    attribut(d_l, 'tour', ang * 2 * np.pi * 0.085)
    attribut(d_l, 'long', long_)
    attribut(d_l, 'bord', LONG_M * np.linalg.norm(b - a) - long_)
    for o in (d_l, l_l):
        tenues.orienter_dehors(o, a + (b - a) * 0.15)
    def suivre(p):
        w_ = C.poids_proches(p)
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        return w_ * 0.4 + melanger_poids(**{'clavicule' + c: 0.35 * (1 - t), 'bras' + c: 0.65 * np.ones(len(t)), 'brasV' + c: 0.5 * t}) * 0.6
    w_m = lisser_poids(l_l, suivre(points(l_l)), 4)
    pieces.append(Piece('mancheron' + c, d_l, l_l, w_m, 0.75, saillie=0.010))
    dm = tenues.envers(l_l, 0.004, 'doublure-m' + c)
    pieces.append(Piece('doublurem' + c, copie(dm, 'doublurem-detail' + c), dm, tenues.poids_comme(l_l, w_m, points(dm)), 0.3, saillie=0.002))

bout = np.zeros(len(C.centres), bool)
for c, s_ in (('G', 1), ('D', -1)):
    bout |= (cx * s_ > 0) & (repere_membre(C.centres, j['avant' + c], j['main' + c], j['bras' + c] - j['avant' + c])[0] > 0.66) & (de('avant' + c, 'avantV' + c, 'main' + c) > 0.5)
manche = (de(*paire('bras', 'brasV', 'avant', 'avantV', 'main')) > 0.6) & (tb > 0.28) & (de(*paire('main')) < 0.5) & ~bout
def decor_lin(v, w, n):
    h = np.zeros(len(v))
    for c, s in (('G', 1), ('D', -1)):
        for a, b, ref, noms in ((j['bras' + c], j['avant' + c], j['main' + c] - j['avant' + c], ('bras', 'brasV')), (j['avant' + c], j['main' + c], j['bras' + c] - j['avant' + c], ('avant', 'avantV', 'main'))):
            p_ = sum(w[:, INDICE[o + c]] for o in noms)
            t, ang, r = repere_membre(v, a, b, ref)
            q = np.radians(ang)
            h += p_ * (0.0034 * np.sin(t * 21 + 2.2 * np.sin(q + s) + np.sin(2 * q)) + 0.0021 * np.sin(t * 46 + 3 * np.sin(q * 1 + 1.3) + 2 * s))
    return dict(relief=h + plis_articulations(C, v, w, 1.2))
def ample(v):
    """Manche large, qui se resserre pour entrer dans le gant."""
    t = np.maximum(*(np.where(v[:, 0] * s > 0, repere_membre(v, j['avant' + c], j['main' + c], j['bras' + c] - j['avant' + c])[0], 0) for c, s in (('G', 1), ('D', -1))))
    return np.interp(t, [0.36, 0.54], [0.0150, 0.0030])
leger, detail, W, _ = detailler(C, manche, 'lin', 3, 0.15, 0.0, ample, 20, decor_lin)
pieces.append(Piece('lin', detail, leger, W, 0.8, uv_source=True, saillie=0.010))
dit('manches', len(leger.data.polygons))

# ---------- culotte et bottes ----------
culotte = (de('bassin', 'dos1', *paire('cuisse', 'cuisseV', 'tibia')) > 0.6) & (cz_ > 0.44) & (cz_ < 1.075)
leger, detail, W, _ = detailler(C, culotte, 'culotte', 3, 0.3, 0.0, 0.0085, 26, lambda v, w, n: dict(relief=plis_articulations(C, v, w, 1.5) + 0.0016 * np.sin(v[:, 2] * 95 + 12 * v[:, 0] + 3 * np.sin(v[:, 1] * 30))))
pieces.append(Piece('culotte', detail, leger, W, 0.6, uv_source=True, saillie=0.010))
for c in 'GD':
    b = tenues.bottine(C, c, haut=0.478, pas=0.0042)
    p = points(b)
    pied = j['pied' + c]
    dirp = (j['orteils' + c] - pied) * [1, 1, 0]
    dirp /= np.linalg.norm(dirp)
    latp = np.array([-dirp[1], dirp[0], 0])
    attribut(b, 'av', (p - pied) @ dirp)
    attribut(b, 'la', (p - pied) @ latp)
    # Le cuir plisse à la cheville.
    r = (p - pied) * [1, 1, 0]
    onde = np.sin(p[:, 2] * 250 + 2 * np.sin(np.arctan2(r[:, 0], r[:, 1]) * 2)) * np.exp(-((p[:, 2] - 0.115) / 0.035) ** 2)
    deplacer(b, p + normales_ob(b) * (onde * 0.0026)[:, None])
    bl = remailler(b, 820, 'botte-leger' + c)
    pieces.append(Piece('botte' + c, b, bl, lisser_poids(bl, C.poids_proches(points(bl)), 4), 0.8, saillie=0.014))
    genou, chev = j['tibia' + c], j['pied' + c]
    profil_z = [0.478, 0.516, 0.528, 0.515, 0.470, 0.428, 0.418, 0.424]
    profil_r = [0.010, 0.022, 0.029, 0.036, 0.042, 0.047, 0.044, 0.034]
    def revers(u, v):
        z = np.interp(u, np.linspace(0, 1, 8), profil_z)
        t = (genou[2] - z) / (genou[2] - chev[2])
        _, d, r, _ = tenues.rayon_autour(C, genou, chev, (0, -1, 0), np.clip(t, 0.06, 1), v, 0)
        centre = genou + (chev - genou) * t[:, None]
        return centre + d * (np.minimum(r, 0.075) + np.interp(u, np.linspace(0, 1, 8), profil_r))[:, None]
    rd, rl = grille(revers, 50, 120, 'revers' + c), grille(revers, 8, 22, 'revers-leger' + c)
    for o in (rd, rl):
        tenues.orienter_dehors(o, (genou[0], genou[1], 0.47))
    pieces.append(Piece('revers' + c, rd, rl, seul(rl, **{'tibia' + c: 1}), 0.8, saillie=0.010))
dit('bottes')

# ---------- mains gantées ----------
for c in 'GD':
    g, prise, lame_ = tenues.poing_arme(C, c)
    gl = remailler(g, 1150, 'poing-leger' + c)
    m = tenues.repere_main(C, c)
    zl = ((points(gl) - j['main' + c]) @ m.T)[:, 2]
    part = marche(-0.10, 0.0, zl)
    pieces.append(Piece('poing' + c, g, gl, melanger_poids(**{'main' + c: 0.30 + 0.70 * part, 'avantV' + c: 0.70 * (1 - part)}), 1.0, saillie=0.008))
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.07)
    if c == 'D':
        infos['mains'][c].update(prise=jeu(prise[None])[0].tolist(), lame=jeu(lame_[None])[0].tolist())
dit('gants', len(gl.data.polygons))

# ---------- ceinture, baudrier, col ----------
ceinture = tenues.anneau(C, 1.022, 1.080, lambda z: np.interp(z, [1.022, 1.051, 1.080], [0.0330, 0.0262, 0.0225]), 'ceinture')
pieces.append(Piece('ceinture', subdiviser(copie(ceinture, 'ceinture-detail'), 2), ceinture, seul(ceinture, bassin=0.5, dos1=0.5), 0.9, saillie=0.004))
A, B = np.array([-0.125, -0.02, 1.49]), np.array([0.178, -0.02, 1.012])
# Sur l'épaule, la lanière passe sous le col.
baudrier = tenues.sangle(C, (A + B) / 2, np.cross(B - A, (0, 1, 0)), 0.052, lambda q: np.interp(q[2], [1.36, 1.43], [0.0265, 0.0190]), 'baudrier')
pieces.append(Piece('baudrier', subdiviser(copie(baudrier, 'baudrier-detail'), 2), baudrier, buste_seul(lisser_poids(baudrier, C.poids_proches(points(baudrier)), 6)), 0.7, saillie=0.005))
def boucle(centre, normale_x, l, h, e, nom, angle=0.0):
    """Boucle rectangulaire dorée posée devant, avec son ardillon."""
    c, s = math.cos(angle), math.sin(angle)
    def f(q):
        q = q - centre
        q = np.stack([q[:, 0] * c + q[:, 2] * s, q[:, 1], -q[:, 0] * s + q[:, 2] * c], 1)
        cadre = np.maximum(boite(q, (0, 0, 0), (l, e, h), 0.004), -boite(q, (0, 0, 0), (l - 0.0085, 0.03, h - 0.0085), 0.003))
        return union(cadre, capsule(q, (-l + 0.006, -e * 0.6, 0), (l - 0.004, -e * 0.9, 0), 0.0028), 0.002)
    r = max(l, h) * 1.5
    d = surface(f, centre - [r, 0.02, r], centre + np.array([r, 0.02, r]), 0.0015, nom)
    return d, remailler(d, 170, nom + '-leger')
yb = points(ceinture)[:, 1].min()
bd, bl = boucle(np.array([0, yb + 0.0005, 1.051]), 0, 0.034, 0.031, 0.0045, 'boucleA')
pieces.append(Piece('boucleA', bd, bl, seul(bl, bassin=0.5, dos1=0.5), 1.2, saillie=0.005))
# Point du baudrier le plus en avant, au milieu de la poitrine.
pb = points(baudrier)
milieu_b = pb[np.argmin(np.abs(pb[:, 0] - 0.045) + (pb[:, 1] > -0.05) * 9 + np.abs(((pb - (A + B) / 2) @ (np.cross(B - A, (0, 1, 0)) / np.linalg.norm(np.cross(B - A, (0, 1, 0)))))))]
bd, bl = boucle(milieu_b + [0, -0.002, 0], 0, 0.028, 0.026, 0.0042, 'boucleB', math.atan2(B[2] - A[2], B[0] - A[0]))
pieces.append(Piece('boucleB', bd, bl, C.poids_proches(points(bl)), 1.2, saillie=0.005))

cd, cl = tenues.col_rabattu(C, 34, 300, 'col'), tenues.col_rabattu(C, 10, 66, 'col-leger')
pieces.append(Piece('col', cd, cl, lisser_poids(cl, C.poids_proches(points(cl)), 10), 1.1, saillie=0.008))
dit('ceintures et col')

# ---------- chapeau ----------
HAUT = 1.722
rot = Matrix.Rotation(math.radians(-7), 4, 'X') @ Matrix.Rotation(math.radians(-5), 4, 'Y')
rot = np.array(rot)[:3, :3]
def profil_chapeau(u, v, dessous=0.0):
    q = v * 2 * np.pi  # 0 : devant, 0,25 : côté gauche
    dx, dy = np.sin(q), -np.cos(q)
    bord_ = u > 0.5
    s = np.clip((u - 0.5) * 2, 0, 1)
    k = np.clip(u * 2, 0, 1)
    # Calotte légèrement pincée.
    r = np.where(bord_, 0, np.interp(k, [0, 0.38, 0.52, 0.62, 1.0], [0.0, 0.066, 0.079, 0.084, 0.0965]))
    z = np.where(bord_, 0, np.interp(k, [0, 0.38, 0.52, 0.62, 1.0], [0.110, 0.118, 0.112, 0.098, 0.0]))
    z = z - np.where(bord_, 0, 0.016 * np.exp(-((dx * r) / 0.022) ** 2) * (1 - k) ** 0.5)
    ample = 0.118 + 0.010 * np.cos(q * 2) + 0.030 * (0.5 - 0.5 * np.cos(q)) - 0.012 * (0.5 + 0.5 * np.cos(q))
    # Bord gauche relevé et épinglé, l'autre ondule.
    leve = 0.112 * np.exp(-(((q - np.pi * 0.52 + np.pi) % (2 * np.pi) - np.pi) / 0.72) ** 2) + 0.034 * np.exp(-(((q - np.pi * 1.5 + np.pi) % (2 * np.pi) - np.pi) / 0.80) ** 2) - 0.014 * np.cos(q) + 0.007 * np.sin(q * 3 + 1)
    serre = 1 - 0.46 * np.exp(-(((q - np.pi * 0.52 + np.pi) % (2 * np.pi) - np.pi) / 0.72) ** 2)
    r = np.where(bord_, 0.0965 + ample * s * serre, r)
    z = np.where(bord_, leve * s ** 1.5, z)
    ex, ey = 1.0, 1.17
    p = np.stack([dx * r * ex, dy * r * ey, z - dessous], 1)
    return p @ rot.T + [0, -0.048, HAUT]
def chapeau(u, v):
    # Dessus, tranche puis dessous.
    haut_ = u < 0.62
    a_ = profil_chapeau(np.clip(u / 0.62, 0, 1), v)
    b_ = profil_chapeau(1 - np.clip((u - 0.62) / 0.38, 0, 1) * 0.52, v, 0.0045)
    return np.where(haut_[:, None], a_, b_)
hd, hl = grille(chapeau, 150, 260, 'chapeau'), grille(chapeau, 22, 40, 'chapeau-leger')
for o in (hd, hl):
    tenues.orienter_dehors(o, (0, -0.048, HAUT + 0.03))
nv_ = 260
attribut(hd, 'u', np.repeat(np.linspace(0, 1, 150), nv_))
pieces.append(Piece('chapeau', hd, hl, seul(hl, tete=1), 0.95, saillie=0.008))
def ruban_(u, v):
    q = v * 2 * np.pi
    prof = np.interp(u, [0, 0.12, 0.88, 1], [0.0012, 0.0042, 0.0042, 0.0012])
    z = 0.004 + 0.030 * u
    r = np.interp(z, [0, 0.098], [0.0965, 0.084]) + prof
    return np.stack([np.sin(q) * r, -np.cos(q) * r * 1.17, z], 1) @ rot.T + [0, -0.048, HAUT]
rd, rl = grille(ruban_, 14, 200, 'ruban'), grille(ruban_, 4, 36, 'ruban-leger')
for o in (rd, rl):
    tenues.orienter_dehors(o, (0, -0.048, HAUT + 0.02))
pieces.append(Piece('ruban', rd, rl, seul(rl, tete=1), 0.8, saillie=0.004))
dit('chapeau', len(hl.data.polygons))

# ---------- rapière : lame vers −Y, dessus vers +Z ----------
O = j['arme']
infos['arme'] = True
def f_garde(q):
    q = q - O
    a, u, s = -q[:, 1], q[:, 2], q[:, 0]  # le long de la lame, vers le haut, de côté
    l = np.stack([a, u, s], 1)
    poignee = capsule(l, (-0.066, 0, 0), (0.050, 0, 0), 0.0112, 0.0125) + 0.0009 * np.sin(a * 1500 + np.arctan2(u, s))
    d = union(poignee, np.linalg.norm(l - [-0.086, 0, 0], axis=1) - 0.0178, 0.004)
    d = np.minimum(d, np.linalg.norm(l - [-0.107, 0, 0], axis=1) - 0.0055)
    # Coquille ajourée.
    coupe = np.sqrt((a - 0.026) ** 2 + (u ** 2 + s ** 2)) - 0.050
    coquille = np.maximum(np.abs(coupe) - 0.0018, 0.044 - a)
    trous = np.cos(np.arctan2(u, s) * 8) - 0.30
    coquille = np.maximum(coquille, np.where((a > 0.052) & (a < 0.068), trous * 0.006, -1))
    d = union(d, coquille, 0.002)
    d = np.minimum(d, np.hypot(np.hypot(u, s) - 0.0468, a - 0.0445) - 0.0034)
    # Quillons en S et arceau.
    for signe in (1, -1):
        pts = [(0.052, 0.012 * signe, 0), (0.056, 0.060 * signe, 0), (0.070 if signe > 0 else 0.044, 0.112 * signe, 0)]
        d = union(d, np.min([capsule(l, x, y, 0.0052, 0.0046) for x, y in zip(pts, pts[1:])], 0), 0.003)
        d = np.minimum(d, np.linalg.norm(l - pts[-1], axis=1) - 0.0092)
    arc = [(0.050, -0.046, 0), (0.026, -0.066, 0), (-0.012, -0.066, 0), (-0.050, -0.050, 0), (-0.080, -0.018, 0)]
    d = np.minimum(d, np.min([capsule(l, x, y, 0.0040) for x, y in zip(arc, arc[1:])], 0))
    for signe in (1, -1):
        anneau_ = [(0.050, 0.030 * signe, 0.030), (0.074, 0.034 * signe, 0.022), (0.088, 0.018 * signe, 0.0), (0.074, 0.034 * signe, -0.022), (0.050, 0.030 * signe, -0.030)]
        d = np.minimum(d, np.min([capsule(l, x, y, 0.0033) for x, y in zip(anneau_, anneau_[1:])], 0))
    return d
gd = surface(f_garde, O + [-0.062, -0.106, -0.132], O + [0.062, 0.122, 0.132], 0.0015, 'garde')
gl_ = copie(gd, 'garde-leger')
modifier(gl_, 'DECIMATE', ratio=1500 / (len(gd.data.polygons) * 2))
gl_.data.polygons.foreach_set('use_smooth', np.ones(len(gl_.data.polygons), bool))
attribut(gd, 'a', -(points(gd) - O)[:, 1])
attribut(gd, 'rayon', np.hypot(*(points(gd) - O)[:, [0, 2]].T))
pieces.append(Piece('garde', gd, gl_, seul(gl_, arme=1), 1.0, saillie=0.004))
DEBUT, FIN, POINTE = 0.066, 1.10, 0.36
def morceau(a0, a1, finit):
    def f(u, v):
        a = a0 + (a1 - a0) * u
        reste = np.clip((FIN - a) / 0.075, 0, 1) ** 0.7 if finit else 1.0
        demi = np.interp(a, [DEBUT, 0.2, FIN], [0.0215, 0.0200, 0.0135]) * reste
        ep = np.interp(a, [DEBUT, FIN], [0.0052, 0.0030]) * reste
        # Section en losange, gorge au milieu.
        k = v * 4
        x = np.interp(k, [0, 1, 2, 3, 4], [1, 0, -1, 0, 1])
        y = np.interp(k, [0, 1, 2, 3, 4], [0, 1, 0, -1, 0])
        return np.stack([y * ep, -a, x * demi], 1) + O
    return f
for nom, a0, a1, finit, peau_ in (('lame', DEBUT, FIN - POINTE, False, 0), ('pointe', FIN - POINTE, FIN, True, -1)):
    ld, ll = grille(morceau(a0, a1, finit), 120, 48, nom), grille(morceau(a0, a1, finit), 5 if not finit else 9, 8, nom + '-leger')
    for o in (ld, ll):
        tenues.orienter_dehors(o, O + [0, -(a0 + a1) / 2, 0])
        q = points(o)
    attribut(ld, 'a', -(points(ld) - O)[:, 1])
    attribut(ld, 'u', (points(ld) - O)[:, 2])
    pieces.append(Piece(nom, ld, ll, seul(ll, arme=1), 0.8, peau=peau_, saillie=0.003))
dit('rapière')


# ---------- matières ----------
OR = (0.86, 0.56, 0.20)

def cuir(m, base, grain=1.0):
    g = m.cellules(480) * 0.5 + m.bruit(280, 3) * 0.5
    use = m.bruit(26, 6, 0.7).seuil(0.55, 0.75)
    c = m.nuance(base, m.bruit(12, 5, 0.6) * 0.5 + 0.72)
    c = m.mel(c, m.fois(c, (1.9, 1.7, 1.5)), use * 0.45)
    return c, g * 0.10 + 0.40 + use * 0.14, g * 0.22 * grain + m.bruit(40, 5, 0.65) * 0.8


def dore(m, c, r, metal, h, masque, torsade=None):
    """Applique un galon doré là où `masque` vaut 1."""
    c = m.mel(c, m.nuance(OR, m.bruit(140, 4) * 0.4 + 0.72), masque)
    un = m.v(1) - masque
    return c, r * un + masque * 0.32, masque * 0.92 if metal is None else metal * un + masque * 0.92, h + masque * (0.5 if torsade is None else torsade)


def matieres(P):
    out = {}
    m = Matiere('peau')
    tex, _ = m.image(PEAU, uv='source')
    c = m.nuance(tex, m.bruit(9, 4) * 0.12 + 0.90)
    c = m.mel(c, m.fois(c, (1.0, 0.70, 0.66)), m.attr('joues') * 0.45)
    c = m.mel(c, m.fois(c, (0.92, 0.55, 0.55)), m.attr('levres') * 0.45)
    c = m.mel(c, m.fois(c, (0.75, 0.55, 0.50)), m.attr('creux') * 0.35)
    c = m.mel(c, m.fois(c, (0.66, 0.62, 0.62)), m.attr('rasee') * (m.bruit(900, 2) * 0.5 + 0.12))
    c = m.mel(c, (0.030, 0.018, 0.011), m.attr('poil') * (m.bruit(700, 3, 0.7, vec=m.vec(m.x * 1.0, m.y * 1.0, m.z * 0.35)).seuil(0.34, 0.62) * 0.35 + 0.62))
    pores = m.bruit(760, 2, 0.6) * 0.55 + m.cellules(460) * 0.45
    out['peau'] = m.finir(c, m.bruit(30, 4) * 0.12 + 0.42 - m.attr('levres') * 0.10, 0, pores * 0.26 + m.bruit(130, 3) * 0.2, 0.0010, sss=0.12)

    m = Matiere('yeux')
    tex, _ = m.image(F['yeux'], uv='source')
    out['yeux'] = m.finir(m.nuance(tex, 0.86), 0.07)

    def drap(m, plis=None):
        """Laine foulée : un fond profond, un peu passé sur les plis, sombre dans les creux."""
        use = m.bruit(16, 5, 0.6)
        c = m.nuance(P['casaque'], use * 0.40 + 0.72 + ((plis * 0.16) if plis is not None else 0))
        fil = (m.x * 1900 + m.z * 1900).sin() * 0.5 + (m.x * 1900 - m.z * 1900).sin() * 0.5
        return c, m.v(0.86) - use * 0.08, m.v(0), fil * 0.05 + m.bruit(420, 2) * 0.10 + m.bruit(40, 4) * 0.4

    def broder(m, c, r, me, h, u, v, masque):
        """Croix de mousquetaire centrée en (0, 0), pour u et v entre −0,5 et 0,5."""
        tex, a = m.image(SORTIE + 'motif-croix.png', m.vec(u + 0.5, v + 0.5), prolonge='CLIP')
        a = a * masque
        fils = (m.x * 1300 + m.z * 1700).sin() * 0.5 + 0.6
        return m.mel(c, m.nuance(tex, fils * 0.2 + 0.78), a), r * (m.v(1) - a) + a * 0.42, me + a * 0.15, h + a * (fils * 0.35 + 0.75)

    m = Matiere('casaque')
    c, r, me, h = drap(m, m.attr('plis'))
    dehors = m.attr('dehors')
    c, r, me, h = broder(m, c, r, me, h, m.attr('vx') / 0.275, (m.attr('vz') - 1.268) / 0.300, dehors.abs())
    cote = m.attr('pan').seuil(-0.0006, 0.0006)
    g_ = m.bruit(280, 3)
    pourpoint = m.nuance(P['pourpoint'], m.bruit(14, 5, 0.6) * 0.5 + 0.7)
    c = m.mel(c, m.mel(pourpoint, m.fois(pourpoint, (0.45, 0.42, 0.40)), m.attr('matelasse').seuil(0.22, 0.05)), cote)
    r, h = r - cote * (m.v(0.34) - g_ * 0.1), h * (m.v(1) - cote) + g_ * 0.18 * cote
    torsade = (m.z * 900 + m.x * 900).sin() * 0.5 + 0.6
    c, r, me, h = dore(m, c, r, me, h, (m.attr('pan') + 0.0085).abs().seuil(0.0050, 0.0043), torsade)
    out['casaque'] = m.finir(c, r, me, h, 0.0011)

    biais = lambda m, b: (b * 1500).sin() * 0.3 + (m.x * 900 + m.y * 900 + m.z * 900).sin() * 0.3 + 0.6
    m = Matiere('basques')
    c, r, me, h = drap(m)
    b = m.attr('bord')
    c, r, me, h = dore(m, c, r, me, h, (b - 0.0135).abs().seuil(0.0060, 0.0053), biais(m, b))
    c, r, me, h = dore(m, c, r, me, h, (b - 0.0275).abs().seuil(0.0017, 0.0011))
    out['basques'] = m.finir(c, r, me, h, 0.0012)
    m = Matiere('mancheron')
    c, r, me, h = drap(m)
    c, r, me, h = broder(m, c, r, me, h, m.attr('tour') / 0.105, (m.attr('long') - 0.108) / 0.112 * -1, m.v(1))
    b = m.attr('bord')
    c, r, me, h = dore(m, c, r, me, h, (b - 0.0105).abs().seuil(0.0055, 0.0048), biais(m, b))
    out['mancheron'] = m.finir(c, r, me, h, 0.0012)
    m = Matiere('doublure')
    out['doublure'] = out['doublurem'] = m.finir(m.nuance(P['cape'], m.bruit(20, 3) * 0.2 + 0.5), 0.55)

    m = Matiere('lin')
    trame = (m.x * 2300).sin() * 0.5 + (m.z * 2300).sin() * 0.5
    c = m.nuance(P['lin'], m.bruit(24, 5) * 0.22 + 0.84)
    lin_ = m.finir(c, 0.82, 0, trame * 0.08 + m.bruit(60, 5, 0.6) * 0.9, 0.0013)
    out['lin'] = lin_
    m = Matiere('col')
    u, v = m.attr('long'), m.attr('tour')
    # Au bord, une bande de dentelle : jours en rosaces, on devine le drap à travers.
    a, b = (v * 62).frac() - 0.5, ((u - 0.60) / 0.40 * 2.0).frac() - 0.5
    rond = (a * a + b * b).puis(0.5)
    petales = (rond - 0.30 - (m.v(0) + ((a.abs() - b.abs()).abs() * 0.35))).abs().seuil(0.085, 0.045).max(rond.seuil(0.13, 0.09))
    reseau = (a.abs().max(b.abs())).seuil(0.44, 0.47)
    dentelle = u.seuil(0.60, 0.605)
    jours = dentelle * (m.v(1) - petales.max(reseau))
    ourlet = (u - 0.60).abs().seuil(0.012, 0.007).max(u.seuil(0.975, 0.982)).max(((v - 0.5).abs() - 0.5).abs().seuil(0.011, 0.008))
    jours = jours * (m.v(1) - ourlet)
    c = m.nuance(P['lin'], m.bruit(24, 5) * 0.12 + 0.98)
    c = m.mel(c, m.nuance(P['casaque'], 0.42), jours * 0.82)
    out['col'] = m.finir(c, 0.78, 0, (m.v(1) - jours) * dentelle * 0.8 + ourlet * 0.5 + m.bruit(50, 4) * 0.5, 0.0011)

    m = Matiere('culotte')
    trame = (m.x * 1900 + m.z * 1900).sin()
    c = m.nuance(P['culotte'], m.bruit(18, 5, 0.6) * 0.5 + 0.72)
    out['culotte'] = m.finir(c, 0.78, 0, trame * 0.08 + m.bruit(40, 5) * 0.8, 0.0013)

    m = Matiere('botte')
    c, r, h = cuir(m, P['cuir'])
    av, la = m.attr('av'), m.attr('la')
    couture = ((av + 0.012).abs().seuil(0.0014, 0.0007) * m.z.seuil(0.30, 0.29)).max((m.z - 0.092).abs().seuil(0.0014, 0.0007) * av.seuil(0.02, 0.0))
    semelle = m.z.seuil(0.0065, 0.0050)
    # Sangle de cou-de-pied et son éperon de laiton.
    sangle_ = (m.z - 0.105 + av * 0.30).abs().seuil(0.0115, 0.0108)
    c = m.mel(c, m.fois(c, (0.55, 0.52, 0.50)), sangle_)
    c = m.mel(c, (0.030, 0.022, 0.016), semelle.max(couture * 0.8))
    sale = m.z.seuil(0.07, 0.0) * m.bruit(45, 5, 0.65).seuil(0.40, 0.7)
    c = m.mel(c, (0.16, 0.13, 0.10), sale * 0.5)
    out['botte'] = m.finir(c, r + sale * 0.2 + semelle * 0.2, 0, h + sangle_ * 0.9 - couture * 0.6, 0.0014)
    m = Matiere('revers')
    c, r, h = cuir(m, P['cuir_clair'])
    out['revers'] = m.finir(c, r + 0.05, 0, h, 0.0014)

    m = Matiere('poing')
    c, r, h = cuir(m, P['cuir'])
    lz, lx, ly = m.attr('lz'), m.attr('lx'), m.attr('ly')
    manch = lz.seuil(-0.020, -0.024)
    c = m.mel(c, m.fois(c, (1.45, 1.40, 1.30)), manch * 0.6)
    couture = ((lz + 0.026).abs().seuil(0.0015, 0.0008)).max((lx.abs() - 0.0125).abs().seuil(0.0010, 0.0005) * ly.seuil(0.012, 0.016) * lz.seuil(0.012, 0.018) * lz.seuil(0.080, 0.074))
    c = m.mel(c, (0.030, 0.020, 0.014), couture * 0.8)
    c, r, me, h = dore(m, c, r, m.v(0), h, lz.seuil(-0.1225, -0.1240))
    out['poing'] = m.finir(c, r, me, h - couture * 0.6, 0.0011)

    m = Matiere('ceinture')
    c, r, h = cuir(m, P['cuir'])
    bord_ = (m.z - 1.051).abs().seuil(0.0205, 0.0212)
    piq = ((m.z - 1.051).abs() - 0.0185).abs().seuil(0.0010, 0.0005) * ((m.x + m.y) * 900).sin().seuil(-0.3, 0.2)
    c = m.mel(c, (0.62, 0.50, 0.34), piq)
    out['ceinture'] = m.finir(c, r, 0, h + bord_ * 0.3 + piq * 0.3, 0.0012)
    m = Matiere('baudrier')
    c, r, h = cuir(m, P['cuir'])
    out['baudrier'] = m.finir(c, r, 0, h, 0.0012)

    m = Matiere('boucle')
    us = m.bruit(90, 5, 0.65)
    or_ = m.finir(m.nuance(OR, us * 0.35 + 0.72), us * 0.22 + 0.18, 1.0, us * 0.25, 0.001)
    out['boucleA'] = out['boucleB'] = or_

    m = Matiere('chapeau')
    c = m.nuance(P['chapeau'], m.bruit(14, 5, 0.6) * 0.5 + 0.72)
    h = m.bruit(420, 3, 0.7) * 0.35 + m.bruit(30, 4) * 0.5
    u = m.attr('u')
    c, r, me, h = dore(m, c, m.v(0.90), m.v(0), h, (u - 0.620).abs().seuil(0.016, 0.014), (m.x * 800 + m.y * 800).sin() * 0.3 + 0.6)
    out['chapeau'] = m.finir(c, r, me, h, 0.0011)
    m = Matiere('ruban')
    pli = m.bruit(50, 4)
    out['ruban'] = m.finir(m.nuance(P['ruban'], pli * 0.4 + 0.8), 0.38, 0, pli * 0.8 + (m.z * 2600).sin() * 0.05, 0.001)

    m = Matiere('garde')
    a, ra = m.attr('a'), m.attr('rayon')
    us = m.bruit(80, 6, 0.7)
    grip = a.seuil(-0.0665, -0.0650) * a.seuil(0.044, 0.042) * ra.seuil(0.0150, 0.0145)
    c = m.nuance(OR, us * 0.4 + 0.70)
    fil_ = (a * 1500 + 1).sin().seuil(0.0, 0.5)
    c = m.mel(c, m.mel((0.045, 0.028, 0.020), (0.62, 0.60, 0.56), fil_), grip)
    out['garde'] = m.finir(c, us * 0.24 + 0.14 + grip * 0.2, m.v(1) - grip * (m.v(1) - fil_), us * 0.25, 0.0008)

    m = Matiere('lame')
    a, u_ = m.attr('a'), m.attr('u')
    poli = m.bruit(30, 6, 0.7, vec=m.vec(m.x * 1, a * 0.2, u_ * 9))
    gorge = u_.abs().seuil(0.0032, 0.0024) * a.seuil(0.62, 0.55)
    grave = gorge * (a * 260).sin().seuil(0.2, 0.5) * (a * 57).sin().seuil(-0.2, 0.2)
    c = m.nuance((0.72, 0.74, 0.77), poli * 0.22 + 0.86)
    c = m.mel(c, (0.10, 0.10, 0.11), gorge * 0.5 + grave * 0.4)
    out['lame'] = m.finir(c, poli * 0.16 + 0.12 + gorge * 0.2, 1.0, poli * 0.05 - gorge * 1.0, 0.0010)
    m = Matiere('pointe')
    a, u_ = m.attr('a'), m.attr('u')
    poli = m.bruit(30, 6, 0.7, vec=m.vec(m.x * 1, a * 0.2, u_ * 9))
    veine = (u_ - (a * 60).sin() * 0.0035).abs().seuil(0.0022, 0.0008)
    c = m.mel(m.nuance((0.60, 0.80, 0.88), poli * 0.2 + 0.86), (0.75, 1.0, 1.0), veine)
    out['pointe'] = m.finir(c, poli * 0.12 + 0.10, m.v(1) - veine * 0.7, veine * 0.5, 0.0008)
    return out


# Mousquetaire du Roi en bleu ; la deuxième tenue est celle des gardes du Cardinal, en rouge.
PALETTES = {
    'couleur': dict(casaque=SRGB(0x1B3F86), pourpoint=SRGB(0x4B2F1E), culotte=SRGB(0x40302A), cape=SRGB(0xB0202F), ruban=SRGB(0xB0202F), lin=(0.80, 0.78, 0.73), cuir=SRGB(0x5E3A22), cuir_clair=SRGB(0x7D5230), chapeau=SRGB(0x33251F)),
    'cible': dict(casaque=SRGB(0xA01A20), pourpoint=(0.050, 0.046, 0.050), culotte=(0.042, 0.038, 0.042), cape=(0.050, 0.044, 0.052), ruban=SRGB(0xA01A20), lin=(0.74, 0.72, 0.68), cuir=(0.085, 0.066, 0.056), cuir_clair=(0.150, 0.115, 0.095), chapeau=(0.026, 0.024, 0.027)),
    # Casaque, cuirs, doublure et rubans.
    'zones': dict(casaque=(0, 1.0), cuir_clair=(1, 1.0), cuir=(1, 0.52), pourpoint=(1, 0.34), culotte=(1, 0.32), chapeau=(1, 0.20), cape=(2, 1.0), ruban=(2, 1.0)),
}

# ---------- cheveux, sourcils, cils, plume ----------
CHEVEUX = 'hair_long01'
BRUN = ((30, 19, 12), (88, 56, 34))  # racines, pointes
def teindre(fichier, couleur):
    im = np.asarray(Image.open(TEX + fichier).convert('RGBA')).astype(np.float32)
    g = im[..., :3].mean(2, keepdims=True) / 255
    g = g / max(np.percentile(g[im[..., 3] > 128], 92), 1e-3)
    return Image.fromarray(np.concatenate([np.clip(np.clip(g, 0, 1.2) * np.array(couleur, float), 0, 255), im[..., 3:]], 2).astype(np.uint8), 'RGBA')

def plume(l, h, graine=4, teinte=(1, 0.985, 0.95)):
    alea = np.random.default_rng(graine)
    k = 2
    W_, H_ = l * k, h * k
    im = Image.new('RGBA', (W_, H_), (244, 240, 232, 0))
    d = ImageDraw.Draw(im)
    for i in range(1500):
        t = alea.uniform(0.05, 0.99)
        cote = 1 if alea.random() < 0.5 else -1
        ampl = (math.sin(math.pi * min(1, t * 1.06)) ** 0.55) * W_ * 0.46 * alea.uniform(0.75, 1.0)
        y0 = H_ * (1 - t)
        x0 = W_ / 2
        pts = [(x0 + cote * ampl * s, y0 - H_ * 0.075 * s ** 1.3 + H_ * 0.055 * s ** 3 * alea.uniform(0.2, 1.4)) for s in np.linspace(0, 1, 8)]
        g = int(alea.uniform(196, 252))
        d.line(pts, fill=(*(int(g * t_) for t_ in teinte), 255), width=alea.integers(1, 4))
    d.line([(W_ / 2, H_), (W_ / 2, H_ * 0.03)], fill=(*(int(214 * t_) for t_ in teinte), 255), width=5)
    return im.resize((l, h), Image.LANCZOS)

P2 = poils.atlas(SORTIE + 'epeiste-poils.png', 1024, {
    'cheveux': (teindre(CHEVEUX + '_dye.png', (74, 48, 30)), (0.0, 0.0, 0.46, 0.46)),
    'meche': (poils.brins(256, 716, 330, 7, *BRUN, epaisseur=(1.0, 2.4), effile=0.62, ondule=0.12, contraste=0.42, regroupe=0.45, flou=0.8), (0.48, 0.0, 0.25, 0.70)),
    'barbe': (poils.brins(128, 256, 150, 9, (34, 21, 13), (78, 48, 29), epaisseur=(0.9, 1.7), effile=0.55, ondule=0.05, contraste=0.4, regroupe=0.75, flou=0.6), (0.0, 0.48, 0.14, 0.22)),
    'plume': (plume(128, 1024), (0.755, 0.0, 0.118, 1.0)),
    'plume_rouge': (plume(128, 1024, 11, (0.78, 0.09, 0.10)), (0.880, 0.0, 0.118, 1.0)),
    'sourcils': (Image.open(TEX + F['sourcils'] + '.png'), (0.0, 0.73, 0.36, 0.18)),
    'cils': (Image.open(TEX + 'eyelashes_eyelashes01.png'), (0.38, 0.73, 0.36, 0.18)),
})
def sous_chapeau(q):
    """Le chapeau écrase les cheveux."""
    l_ = (q - [0, -0.048, HAUT]) @ rot
    sous = marche(-0.030, 0.004, l_[:, 2])[:, None]
    r_ = np.hypot(l_[:, 0], l_[:, 1] / 1.17)[:, None]
    l_[:, :2] *= 1 - sous + sous * np.minimum(1, 0.0855 / np.maximum(r_, 1e-6))
    l_[:, 2] = np.minimum(l_[:, 2], 0.085)
    return l_ @ rot.T + [0, -0.048, HAUT]
objs = []
for f_, nom in ((CHEVEUX, 'cheveux'), (F['sourcils'], 'sourcils'), ('eyelashes_eyelashes01', 'cils')):
    _, t_, p_ = C.accessoire(f_)
    o = maillage(nom, p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs'])
    if nom == 'cheveux':
        modifier(o, 'DECIMATE', ratio=900 / len(o.data.polygons))
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        q = points(o)
        # Coupés aux épaules, et ondulés : ils servent de fond aux mèches.
        bas_ = np.maximum(0, 1.60 - q[:, 2])
        q[:, 2] = np.where(bas_ > 0, 1.60 - bas_ * 0.21, q[:, 2])
        q[:, :2] = (q[:, :2] - [0, -0.03]) * (1 - 0.16 * marche(0.0, 0.3, bas_))[:, None] + [0, -0.03]
        deplacer(o, sous_chapeau(q))
        # Sur la nuque, seules les mèches descendent : le fond s'arrête plus haut et reste contre le crâne.
        q = points(o)
        r_ = np.hypot(q[:, 0], q[:, 1] + 0.047)
        serre_ = np.minimum(1, np.interp(q[:, 2], [1.60, 1.68], [0.088, 0.130]) / np.maximum(r_, 1e-6))
        q[:, :2] = (q[:, :2] - [0, -0.047]) * serre_[:, None] + [0, -0.047]
        deplacer(o, q)
        retirer_faces(o, np.array([q[list(p.vertices), 2].mean() for p in o.data.polygons]) < 1.602)
    objs.append(poils.rattacher(o, P2[nom]))

def arche(points_, n):
    """Courbe lisse passant par les points donnés (Catmull-Rom)."""
    q = np.array(points_, float)
    q = np.concatenate([[2 * q[0] - q[1]], q, [2 * q[-1] - q[-2]]])
    sortie = []
    for t in np.linspace(0, len(points_) - 1 - 1e-6, n):
        i, f = int(t), t - int(t)
        a_, b_, c_, d_ = q[i:i + 4]
        sortie.append(0.5 * (2 * b_ + (c_ - a_) * f + (2 * a_ - 5 * b_ + 4 * c_ - d_) * f ** 2 + (3 * b_ - a_ - 3 * c_ + d_) * f ** 3))
    return np.array(sortie)

fond = BVHTree.FromPolygons(points(objs[0]).tolist(), [list(p.vertices) for p in objs[0].data.polygons])
def contour_tete(phi, z):
    """Distance de l'axe du crâne à la surface des cheveux de fond, ou à la peau."""
    d = np.array([math.sin(phi), -math.cos(phi), 0.0])
    o = np.array([0, -0.047, z])
    r = 0.075
    for arbre_ in (C.arbre, fond):
        lieu = arbre_.ray_cast(Vector(o + d * 0.3), Vector(-d), 0.3)[0]
        r = max(r, np.linalg.norm(np.array(lieu) - o) if lieu else 0)
    return r
alea = np.random.default_rng(12)
rubans = []
for couche_, nombre in ((0, 21), (1, 17)):
    for k in range(nombre):
        # De la tempe gauche à la droite en passant par la nuque.
        phi0 = math.radians(np.interp(k + alea.uniform(-0.25, 0.25), [0, nombre - 1], [62 - 6 * couche_, 298 + 6 * couche_]))
        r0 = max(contour_tete(phi0, z_) for z_ in (1.61, 1.65, 1.69))
        t = np.linspace(0, 1, 10)
        longueur, tours_ = alea.uniform(0.185, 0.225) + 0.012 * couche_, alea.uniform(1.25, 1.75)
        ph = alea.uniform(0, 2 * np.pi)
        suivi = np.clip([contour_tete(phi0, z_) for z_ in 1.712 - longueur * t], r0 * 0.94, r0 + 0.022)
        for _ in range(6):
            suivi[1:-1] = suivi[1:-1] * 0.4 + 0.3 * (suivi[2:] + suivi[:-2])
        r = suivi + 0.001 + 0.007 * couche_ + 0.010 * t ** 1.4 + 0.0115 * t ** 0.7 * (1 + np.sin(2 * np.pi * tours_ * t + ph))
        phi_ = phi0 + 0.13 * t ** 0.7 * np.cos(2 * np.pi * tours_ * t + ph)
        dehors_ = np.stack([np.sin(phi_), -np.cos(phi_), 0 * t], 1)
        chemin = np.array([0, -0.047, 1.712]) + dehors_ * r[:, None] - np.array([0, 0, 1.0]) * (longueur * t)[:, None]
        large_ = alea.uniform(0.040, 0.054) * np.interp(t, [0, 0.2, 0.7, 1], [0.85, 1.0, 0.85, 0.40])
        # Les racines restent sous le bord du chapeau.
        l_ = (chemin - [0, -0.048, HAUT]) @ rot
        l_[:, 2] = np.minimum(l_[:, 2], -0.015 + 0.005 * l_[:, 1] / 0.11)
        chemin = l_ @ rot.T + [0, -0.048, HAUT]
        rubans.append(poils.ruban(chemin, dehors_, large_, P2['meche'], 0.24))
objs.append(poils.assembler(rubans, 'meches'))

def sur_visage(x, z, ecart_):
    lieu, nn, _, _ = C.arbre.ray_cast(Vector((x, -0.5, z)), Vector((0, 1, 0)))
    return np.array(lieu) + np.array([0, -1.0, 0]) * ecart_, np.array(nn)
rubans = []
for s_ in (1, -1):
    # Moustache : deux épaisseurs, la pointe retroussée.
    for monte, large_, avance in ((0.0, 0.0125, 0.0022), (0.0016, 0.0095, 0.0045)):
        trace = arche([(0.001, 1.6125 + monte), (0.013, 1.6128 + monte), (0.027, 1.6085 + monte), (0.038, 1.6050 + monte), (0.047, 1.6090 + monte), (0.052, 1.6190 + monte)], 10)
        lieux = [sur_visage(x * s_, z, avance + 0.003 * math.sin(math.pi * i / 9)) for i, (x, z) in enumerate(trace)]
        rubans.append(poils.ruban([p for p, _ in lieux], np.array([(0.55 * n + 0.45 * np.array([0, -1.0, 0])) for _, n in lieux]), large_ * np.interp(np.linspace(0, 1, 10), [0, 0.25, 0.7, 1], [0.9, 1.0, 0.62, 0.22]), P2['barbe'], 0.28))
# Royale : une mouche sous la lèvre, qui suit la peau, puis une pointe qui part du menton.
for x0, large_ in ((0.0, 0.0125), (0.003, 0.010), (-0.003, 0.010)):
    lieux = [sur_visage(x0 * (1 - 0.5 * i / 5), z, 0.0004) for i, z in enumerate(np.linspace(1.5880, 1.5660, 6))]
    rubans.append(poils.ruban([p for p, _ in lieux], [n for _, n in lieux], large_ * np.array([1.05, 1.15, 1.15, 1.1, 1.1, 1.0]), P2['barbe'], 0.10))
bout_ = np.array([0, sur_visage(0, 1.558, 0)[0][1] + 0.002, 1.5160])
for ang, z0, large_ in ((0, 1.5705, 0.017), (42, 1.5680, 0.015), (-42, 1.5680, 0.015), (82, 1.5610, 0.015), (-82, 1.5610, 0.015), (140, 1.5520, 0.016), (-140, 1.5520, 0.016)):
    q = math.radians(ang)
    dehors_ = np.array([math.sin(q), -math.cos(q), 0.0])
    if abs(ang) < 120:
        depart = sur_visage(0.0125 * math.sin(q), z0, -0.0006)[0]
    else:  # sous le menton
        lieu = C.arbre.ray_cast(Vector((0.009 * math.sin(q), -0.146, 1.50)), Vector((0, 0, 1)), 0.1)[0]
        depart = np.array(lieu) + [0, 0, 0.002]
    t = np.linspace(0, 1, 6)[:, None]
    ventre = np.array([0, bout_[1], 1.548]) + dehors_ * [0.0105, 0.0060, 1]
    chemin = depart * (1 - t) ** 2 + 2 * ventre * t * (1 - t) + (bout_ + dehors_ * 0.0010) * t ** 2
    rubans.append(poils.ruban(chemin, np.tile(dehors_, (6, 1)), large_ * np.array([0.85, 1.0, 1.0, 0.85, 0.6, 0.25]), P2['barbe'], 0.16))
objs.append(poils.assembler(rubans, 'barbe'))
def plume3d(chemin, large, roulis, creux, case, n=11, nom='plume'):
    """Ruban plié en V qui suit l'arche : la hampe au creux, les barbes de part et d'autre."""
    p = arche(chemin, n)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    x, y, l, h = case
    v, uv, faces = [], [], []
    for i in range(n):
        k = i / (n - 1)
        r0 = np.array([1.0, 0, 0])
        a_ = r0 - t[i] * (r0 @ t[i])
        a_ /= np.linalg.norm(a_)
        b_ = np.cross(t[i], a_)
        s_ = a_ * math.cos(roulis) + b_ * math.sin(roulis)
        n_ = np.cross(t[i], s_)
        for c_ in (-1, -0.5, 0, 0.5, 1):
            v.append(p[i] + s_ * c_ * large / 2 - n_ * creux * abs(c_) ** 1.5 * large)
            uv.append((x + l * (0.5 + 0.5 * c_), y + h * (0.01 + 0.98 * k)))
        if i:
            faces += [[i * 5 + q - 5, i * 5 + q - 4, i * 5 + q + 1, i * 5 + q] for q in range(4)]
    f = np.array(faces)
    ob = maillage(nom, np.array(v), np.full(len(f), 4), f.ravel(), np.array(uv), f.ravel())
    ob.data.uv_layers[0].name = 'atlas'
    return ob

B0 = np.array([0.110, -0.085, HAUT + 0.040])
grande = [B0, B0 + [0.026, 0.050, 0.105], B0 + [0.022, 0.155, 0.165], B0 + [0.002, 0.275, 0.145], B0 + [-0.014, 0.375, 0.055], B0 + [-0.020, 0.415, -0.050]]
petite = [B0, B0 + [0.034, 0.045, 0.070], B0 + [0.044, 0.130, 0.108], B0 + [0.040, 0.225, 0.082], B0 + [0.032, 0.290, 0.010]]
objs.append(plume3d(grande, 0.165, math.pi / 2, 0.16, P2['plume']))
objs.append(plume3d(grande, 0.130, 0.25, 0.20, P2['plume'], nom='plume2'))
objs.append(plume3d(petite, 0.120, math.pi / 2 - 0.5, 0.20, P2['plume_rouge'], 9, 'plume3'))
def poids_poils(o):
    """Tout suit la tête, sauf le bas des cheveux, posé sur le col."""
    if o.name not in ('cheveux', 'meches'):
        return seul(o, tete=1)
    bas_ = marche(1.575, 1.485, points(o)[:, 2])
    return melanger_poids(tete=1 - 0.42 * bas_, cou=0.22 * bas_, torse=0.20 * bas_)
def seuil_poils(o):
    """Les plumes se cassent en commençant par la pointe, barbe après barbe ; le reste tient bon."""
    if not o.name.startswith('plume'):
        return 1
    n = len(o.data.vertices) // 5
    alea_ = np.random.default_rng(len(o.name))
    return blessures.plume(np.repeat(np.linspace(0, 1, n), 5) + alea_.uniform(-0.09, 0.09, n * 5), dict(plume=1.25, plume2=0.85, plume3=1.0)[o.name], dict(plume=0.22, plume2=0.14, plume3=0.34)[o.name])
poils_p = [Piece(o.name, o, o, poids_poils(o), peau=seuil_poils(o)) for o in objs]
dit('cheveux et plume', [len(o.data.polygons) for o in objs])

fabriquer('epeiste', C, pieces, poils_p, matieres, PALETTES, infos, expressions_visage(C, pieces[0] and ids, {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01'}, ('barbe',)), blessures.epeiste)
