import os
import sys
os.environ['ARME'] = '1'
from atelier_perso import *
from tenues import attribut, lire_attribut, grille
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
    ax = np.abs(v[:, 0])
    levres = tete * np.exp(-((ax / 0.022) ** 4 + ((v[:, 2] - 1.609) / 0.0085) ** 4)) * marche(-0.130, -0.145, v[:, 1])
    joues = tete * np.exp(-(((ax - 0.045) / 0.022) ** 2 + ((v[:, 2] - 1.632) / 0.020) ** 2)) * marche(-0.09, -0.12, v[:, 1])
    return dict(levres=levres, joues=joues)
leger, detail, W, ids = detailler(C, (de('tete', 'cou') > 0.35) & (cz_ > 1.468), 'peau', 3, 0.3, 0.4, 0, 0, decor_peau)
pieces.append(Piece('peau', detail, leger, W, densite=lambda p: densite_peau(p, j), peau=1, uv_source=True, saillie=0.005))
_, t_, p_ = C.accessoire('eyes_low-poly')
yeux = maillage('yeux', p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs'])
pieces.append(Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.6, peau=0.35, uv_source=True, saillie=0.002))
dit('tête', len(leger.data.polygons))

# ---------- tunique ----------
def t_bras(v, c):
    return repere_membre(v, j['bras' + c], j['avant' + c], j['main' + c] - j['avant' + c])
tb = np.minimum(np.where(cx > 0, t_bras(C.centres, 'G')[0], 9), np.where(cx < 0, t_bras(C.centres, 'D')[0], 9))
sur_bras = de(*paire('bras', 'brasV')) > 0.5
buste = (de('bassin', 'dos1', 'dos2', 'torse', 'cou', *paire('clavicule', 'bras', 'brasV')) > 0.6) & (cz_ > 1.015) & (cz_ < 1.497) & ~(sur_bras & (tb > 0.20))
def decor_tunique(v, w, n):
    ax, z = np.abs(v[:, 0]), v[:, 2]
    avant = marche(0.0, 0.4, -n[:, 1])
    galon = np.where(avant > 0.2, np.abs(ax - 0.021) - 0.0042, 0.2)
    princesse = np.abs(ax - np.interp(z, [1.02, 1.12, 1.30, 1.46], [0.070, 0.072, 0.098, 0.115])) - 0.0030
    galon = np.minimum(galon, np.where(np.abs(n[:, 1]) > 0.3, princesse, 0.2))
    bouton = np.full(len(v), 0.2)
    for z0 in np.arange(1.115, 1.46, 0.043):
        bouton = np.minimum(bouton, np.where(avant > 0.3, np.hypot(v[:, 0], z - z0) - 0.0088, 0.2))
    h = 0.0011 * marche(0.0008, -0.0012, galon) + 0.0046 * np.sqrt(np.clip(-bouton / 0.0088, 0, 1)) - 0.0022 * np.exp(-(v[:, 0] / 0.0016) ** 2) * avant
    tension = np.sin(z * 210 + 30 * ax + 2 * np.sin(v[:, 0] * 40)) * 0.0011 * marche(1.17, 1.07, z)
    return dict(tour=np.arctan2(v[:, 0], -(v[:, 1] - 0.01)) * 0.150, galon=galon, bouton=bouton, relief=h + tension + plis_articulations(C, v, w, 0.5))
leger, detail, W, _ = detailler(C, buste, 'tunique', 3, 0.42, 0.05, 0.0105, 34, decor_tunique)
pieces.append(Piece('tunique', detail, leger, lisser_poids(leger, W, 3), 0.95, uv_source=True, saillie=0.007))
dit('tunique', len(leger.data.polygons))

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
for c in 'GD':
    a, b, m_ = j['bras' + c], j['avant' + c], j['main' + c]
    def bouffante(u, v):
        t = -0.13 + 0.58 * u
        centre, d, r, _ = tenues.rayon_autour(C, a, b, m_ - b, t, v, 0)
        r = np.minimum(r, 0.075)
        s = np.sin(np.pi * np.clip(u, 0, 1)) ** 0.75
        entre = np.interp(u, [0, 0.07, 0.16, 0.93, 1], [-0.012, 0.008, 0.013, 0.013, 0.007])
        return centre + d * (r + entre + 0.032 * s + 0.0042 * s * np.cos(v * 2 * np.pi * 13))[:, None]
    d_l, l_l = grille(bouffante, 46, 182, 'bouffante' + c), grille(bouffante, 10, 30, 'bouffante-leger' + c)
    v_ = points(d_l)
    attribut(d_l, 'fente', np.tile(np.cos(np.linspace(0, 1, 182, endpoint=False) * 2 * np.pi * 13), 46))
    attribut(d_l, 'long', np.repeat(np.linspace(0, 1, 46), 182))
    attribut(d_l, 'tour', np.tile(np.linspace(0, 1, 182, endpoint=False) * 0.034 * 13, 46))
    for o in (d_l, l_l):
        tenues.orienter_dehors(o, a + (b - a) * 0.15)
    wl = C.poids_proches(points(l_l))
    t = np.clip((points(l_l) - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    wl = wl * 0.4 + melanger_poids(**{'clavicule' + c: 0.35 * (1 - t), 'bras' + c: 0.65 * np.ones(len(t)), 'brasV' + c: 0.5 * t}) * 0.6
    pieces.append(Piece('bouffante' + c, d_l, l_l, lisser_poids(l_l, wl, 4), 0.75, saillie=0.010))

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
leger, detail, W, _ = detailler(C, manche, 'lin', 3, 0.25, 0.0, 0.0125, 14, decor_lin)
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
taille2 = seul
ceinture = tenues.anneau(C, 1.022, 1.080, 0.0225, 'ceinture')
pieces.append(Piece('ceinture', subdiviser(copie(ceinture, 'ceinture-detail'), 2), ceinture, seul(ceinture, bassin=0.5, dos1=0.5), 0.9, saillie=0.004))
A, B = np.array([-0.125, -0.02, 1.49]), np.array([0.178, -0.02, 1.012])
baudrier = tenues.sangle(C, (A + B) / 2, np.cross(B - A, (0, 1, 0)), 0.044, 0.0205, 'baudrier')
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

cou = (j['cou'] + j['tete']) / 2
def fraise(u, v):
    q = v * 2 * np.pi
    s = np.where(u < 0.5, u * 2, 2 - u * 2)
    dessus = np.where(u < 0.5, 1, -1) * 0.0022
    r = 0.060 + 0.052 * s
    onde = np.sin(q * 17) * s
    recul = 0.030 * (np.cos(q) * 0.5 + 0.5)  # plus basse devant
    x, y = np.sin(q) * r * 1.02, -np.cos(q) * r * 1.0
    return np.stack([x, j['cou'][1] - 0.012 + y, 1.506 + 0.012 * s + 0.011 * onde - recul * 1.0 + dessus + 0.012 * (1 - s)], 1)
fd, fl = grille(fraise, 28, 340, 'fraise'), grille(fraise, 5, 68, 'fraise-leger')
pieces.append(Piece('fraise', fd, fl, seul(fl, torse=0.75, cou=0.25), 0.8, saillie=0.008))
def jabot(u, v):
    x = (v - 0.5) * (0.050 + 0.030 * u)
    z = 1.482 - 0.125 * u
    y = np.empty(len(u))
    for i in range(len(u)):
        lieu = C.arbre.ray_cast(Vector((x[i], -0.5, z[i])), Vector((0, 1, 0)))[0]
        y[i] = (lieu.y if lieu else -0.1)
    return np.stack([x, y - 0.021 - 0.007 * np.sin(v * np.pi * 7) * (0.35 + u) - 0.010 * np.sin(np.pi * v), z - 0.010 * np.abs(np.sin(v * np.pi * 3.5)) * u], 1)
jd, jl = grille(jabot, 40, 90, 'jabot', False), grille(jabot, 6, 22, 'jabot-leger', False)
for o in (jd, jl):
    tenues.orienter_dehors(o, (0, 0.2, 1.42))
pieces.append(Piece('jabot', jd, jl, seul(jl, torse=1), 0.8, saillie=0.006))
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
    ample = 0.090 + 0.008 * np.cos(q * 2) + 0.034 * (0.5 - 0.5 * np.cos(q)) - 0.014 * (0.5 + 0.5 * np.cos(q))
    # Bord gauche relevé et épinglé, l'autre ondule.
    leve = 0.100 * np.exp(-(((q - np.pi * 0.52 + np.pi) % (2 * np.pi) - np.pi) / 0.72) ** 2) - 0.014 * np.cos(q) + 0.007 * np.sin(q * 3 + 1)
    serre = 1 - 0.42 * np.exp(-(((q - np.pi * 0.52 + np.pi) % (2 * np.pi) - np.pi) / 0.72) ** 2)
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


def damas(m, tour, haut_=None):
    """Brocart ton sur ton : losanges et fleurons, dans le sens du tissu."""
    haut_ = m.z if haut_ is None else haut_
    a, b = (tour / 0.034 + haut_ / 0.047), (tour / 0.034 - haut_ / 0.047)
    fa, fb = (a.frac() - 0.5).abs(), (b.frac() - 0.5).abs()
    filet = fa.max(fb).seuil(0.455, 0.475)
    ca, cb = a.frac() - 0.5, b.frac() - 0.5
    rond = (ca * ca + cb * cb).puis(0.5)
    fleuron = rond.seuil(0.275, 0.25) * (ca * cb).abs().seuil(0.0125, 0.0090)
    coeur = rond.seuil(0.085, 0.065)
    return filet.max(fleuron * (m.v(1) - coeur * 0.9))


def matieres(P):
    out = {}
    m = Matiere('peau')
    tex, _ = m.image(PEAU, uv='source')
    c = m.nuance(tex, m.bruit(9, 4) * 0.12 + 0.90)
    c = m.mel(c, m.fois(c, (1.0, 0.70, 0.66)), m.attr('joues') * 0.45)
    c = m.mel(c, m.fois(c, (0.92, 0.55, 0.55)), m.attr('levres') * 0.45)
    c = m.mel(c, m.fois(c, (0.75, 0.55, 0.50)), m.attr('creux') * 0.35)
    pores = m.bruit(760, 2, 0.6) * 0.55 + m.cellules(460) * 0.45
    out['peau'] = m.finir(c, m.bruit(30, 4) * 0.12 + 0.42 - m.attr('levres') * 0.10, 0, pores * 0.26 + m.bruit(130, 3) * 0.2, 0.0010, sss=0.12)

    m = Matiere('yeux')
    tex, _ = m.image(F['yeux'], uv='source')
    out['yeux'] = m.finir(m.nuance(tex, 0.86), 0.07)

    def velours(m, haut_=None):
        d = damas(m, m.attr('tour'), haut_)
        c = m.nuance(P['tunique'], m.bruit(16, 5, 0.6) * 0.45 + 0.70)
        c = m.mel(c, m.fois(c, (1.60, 1.38, 1.20)), d * 0.75)
        return c, m.v(0.78) - d * 0.30, m.v(0), d * 0.35 + m.bruit(520, 2) * 0.12 + m.bruit(44, 4) * 0.4

    m = Matiere('tunique')
    c, r, me, h = velours(m)
    cible_ = P['cible']
    if cible_:
        c = cible_peinte(m, c, m.attr('vx'), m.attr('vz'), 1.285, m.y.seuil(-0.06, -0.09))
    torsade = (m.z * 900 + m.x * 900).sin() * 0.5 + 0.6
    c, r, me, h = dore(m, c, r, me, h, m.attr('galon').seuil(0.0004, -0.0004), torsade)
    c, r, me, h = dore(m, c, r, me, h, m.attr('bouton').seuil(0.0004, -0.0004))
    out['tunique'] = m.finir(c, r, me, h, 0.0011)

    m = Matiere('basques')
    c, r, me, h = velours(m)
    b = m.attr('bord')
    c, r, me, h = dore(m, c, r, me, h, (b - 0.012).abs().seuil(0.0048, 0.0042), (b * 1500).sin() * 0.3 + (m.x * 900 + m.y * 900 + m.z * 900).sin() * 0.3 + 0.6)
    out['basques'] = m.finir(c, r, me, h, 0.0012)
    m = Matiere('doublure')
    out['doublure'] = m.finir(m.nuance(P['cape'], m.bruit(20, 3) * 0.2 + 0.5), 0.55)

    m = Matiere('bouffante')
    c, r, me, h = velours(m, m.attr('long') * 0.165)
    creve = m.attr('fente').seuil(-0.45, -0.60)
    c = m.mel(c, m.nuance(P['culotte'], m.bruit(30, 3) * 0.6 + 1.3), creve)
    r = r - creve * 0.30
    c, r, me, h = dore(m, c, r, me, h, (m.attr('fente') + 0.50).abs().seuil(0.10, 0.07))
    l_ = m.attr('long')
    c, r, me, h = dore(m, c, r, me, h, l_.seuil(0.915, 0.925), (m.x * 900 + m.y * 900 + m.z * 900).sin() * 0.3 + 0.6)
    out['bouffante'] = m.finir(c, r, me, h, 0.0012)

    m = Matiere('lin')
    trame = (m.x * 2300).sin() * 0.5 + (m.z * 2300).sin() * 0.5
    c = m.nuance(P['lin'], m.bruit(24, 5) * 0.22 + 0.84)
    lin_ = m.finir(c, 0.82, 0, trame * 0.08 + m.bruit(60, 5, 0.6) * 0.9, 0.0013)
    out['lin'] = lin_
    m = Matiere('fraise')
    dentelle = m.cellules(300, bord=True).seuil(0.03, 0.10)
    c = m.nuance(P['lin'], m.bruit(24, 5) * 0.12 + 0.92 - dentelle * 0.10)
    out['fraise'] = m.finir(c, 0.78, 0, dentelle * 0.5, 0.0010)
    out['jabot'] = out['fraise']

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
    out['ruban'] = m.finir(m.nuance(P['cape'], pli * 0.4 + 0.8), 0.38, 0, pli * 0.8 + (m.z * 2600).sin() * 0.05, 0.001)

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


PALETTES = {
    'couleur': dict(cible=False, tunique=SRGB(0x1A6A4B), culotte=SRGB(0x2C2350), cape=SRGB(0xB0202F), lin=(0.80, 0.78, 0.73), cuir=SRGB(0x5E3A22), cuir_clair=SRGB(0x7D5230), chapeau=SRGB(0x2C2350)),
    'cible': dict(cible=True, tunique=(0.36, 0.30, 0.22), culotte=(0.10, 0.095, 0.10), cape=(0.50, 0.03, 0.03), lin=(0.60, 0.57, 0.52), cuir=(0.12, 0.10, 0.085), cuir_clair=(0.20, 0.17, 0.14), chapeau=(0.14, 0.13, 0.13)),
}

# ---------- cheveux, sourcils, cils, plume ----------
CHEVEUX = 'hair_toigo_inverted_bob'
def argent(fichier):
    """Teinte argentée à partir de la version en niveaux de gris."""
    im = np.asarray(Image.open(TEX + fichier).convert('RGBA')).astype(np.float32)
    g = im[..., :3].mean(2, keepdims=True) / 255
    plein = im[..., 3] > 128
    g = g / max(np.percentile(g[plein], 92), 1e-3)
    froid = np.array([0.80, 0.83, 0.90])
    c = np.clip(g, 0, 1.15) ** 0.9 * froid * 225
    return Image.fromarray(np.concatenate([np.clip(c, 0, 255), im[..., 3:]], 2).astype(np.uint8), 'RGBA')

def plume(l, h, graine=4):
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
        d.line(pts, fill=(g, int(g * 0.985), int(g * 0.95), 255), width=alea.integers(1, 4))
    d.line([(W_ / 2, H_), (W_ / 2, H_ * 0.03)], fill=(222, 210, 186, 255), width=5)
    return im.resize((l, h), Image.LANCZOS)

P2 = poils.atlas(SORTIE + 'epeiste-poils.png', 1024, {
    'cheveux': (argent(CHEVEUX + '_dye.png'), (0.0, 0.0, 0.70, 0.70)),
    'plume': (plume(256, 1024), (0.75, 0.0, 0.25, 1.0)),
    'sourcils': (Image.open(TEX + F['sourcils'] + '.png'), (0.0, 0.73, 0.36, 0.18)),
    'cils': (Image.open(TEX + 'eyelashes_eyelashes01.png'), (0.38, 0.73, 0.36, 0.18)),
})
objs = []
for f_, nom in ((CHEVEUX, 'cheveux'), (F['sourcils'], 'sourcils'), ('eyelashes_eyelashes01', 'cils')):
    _, t_, p_ = C.accessoire(f_)
    o = maillage(nom, p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs'])
    if nom == 'cheveux' and len(o.data.polygons) > 1600:
        modifier(o, 'DECIMATE', ratio=1600 / len(o.data.polygons))
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    if nom == 'cheveux':  # le chapeau écrase les cheveux
        q = points(o)
        l_ = (q - [0, -0.048, HAUT]) @ rot
        sous = marche(-0.030, 0.004, l_[:, 2])[:, None]
        r_ = np.hypot(l_[:, 0], l_[:, 1] / 1.17)[:, None]
        serre_ = np.minimum(1, 0.0855 / np.maximum(r_, 1e-6))
        l_[:, :2] *= 1 - sous + sous * serre_
        l_[:, 2] = np.minimum(l_[:, 2], 0.085)
        deplacer(o, l_ @ rot.T + [0, -0.048, HAUT])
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

B0 = np.array([0.128, -0.075, HAUT + 0.050])
grande = [B0, B0 + [0.016, 0.050, 0.095], B0 + [0.012, 0.150, 0.150], B0 + [-0.006, 0.260, 0.128], B0 + [-0.020, 0.345, 0.045], B0 + [-0.026, 0.375, -0.045]]
petite = [B0, B0 + [0.022, 0.040, 0.070], B0 + [0.030, 0.120, 0.112], B0 + [0.028, 0.205, 0.092], B0 + [0.022, 0.265, 0.030]]
objs.append(plume3d(grande, 0.150, math.pi / 2, 0.16, P2['plume']))
objs.append(plume3d(grande, 0.120, 0.25, 0.20, P2['plume'], nom='plume2'))
objs.append(plume3d(petite, 0.115, math.pi / 2 - 0.5, 0.20, P2['plume'], 9, 'plume3'))
poils_p = [Piece(o.name, o, o, seul(o, tete=1)) for o in objs]
dit('cheveux et plume', [len(o.data.polygons) for o in objs])

fabriquer('epeiste', C, pieces, poils_p, matieres, PALETTES, infos, expressions_visage(C, pieces[0] and ids, {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01'}))
