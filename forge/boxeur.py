import os
import sys
import time
from fabrique import *
from PIL import ImageDraw, ImageFont
import blessures, muscles, visages, peaux, poils

APERCU = 'apercu' in sys.argv
TAILLE = 1024 if 'petit' in sys.argv else 2048
t0 = time.time()
dit = lambda *a: print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
vider()
F = visages.BOXEUR
F['details']['eyebrows/eyebrows-trans-forward'] = 0.4
C = Corps(F)
j = C.j
PEAU = peaux.melange('peau-boxeur', *F['peau'])

# ---------- motifs imprimés ----------
def etoile(taille, texte):
    im = Image.new('RGBA', (taille, taille), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = taille / 2
    pts = [(c + math.sin(k * math.pi / 5) * c * (0.96 if k % 2 == 0 else 0.44), c - math.cos(k * math.pi / 5) * c * (0.96 if k % 2 == 0 else 0.44)) for k in range(10)]
    d.polygon(pts, fill=(255, 255, 255, 255))
    try:
        f = ImageFont.truetype('DejaVuSans-Bold.ttf', int(taille * 0.24))
    except OSError:  # police absente de cet ordinateur
        f = ImageFont.load_default(int(taille * 0.24))
    d.text((c, c * 1.06), texte, font=f, fill=(0, 0, 0, 0), anchor='mm')
    return im
etoile(512, 'KO').save(SORTIE + 'motif-etoile.png')

# ---------- peau ----------
z, x = C.centres[:, 2], C.centres[:, 0]
moyen = C.poids[C.faces].mean(1)
mains = moyen[:, [INDICE['mainG'], INDICE['mainD']]].sum(1)
visible = (mains < 0.55) & ((z > 0.985) | ((z < 0.80) & (z > 0.315)))
# Les bras descendent sous la ceinture : on garde les avant-bras.
bras = moyen[:, [INDICE[n + c] for c in 'GD' for n in ('bras', 'brasV', 'avant', 'avantV')]].sum(1) > 0.5
visible = (visible | (bras & (mains < 0.55)))
leger, ids = C.region(visible, 'peau-leger')
detail = copie(leger, 'peau-detail')
W = C.poids[ids]
v, n = C.v[ids], C.normales[ids]
h = muscles.relief(C, v, n, W)
deplacer(leger, v + n * h[:, None])
for k in range(len(OS)):
    attribut = tenues.attribut
    attribut(detail, 'w%d' % k, W[:, k])
subdiviser(detail, 3 if TAILLE > 1024 else 2)
v, n = points(detail), normales_ob(detail)
w = np.stack([tenues.lire_attribut(detail, 'w%d' % k) for k in range(len(OS))], 1)
h = muscles.relief(C, v, n, w)
ve = muscles.veines(C, v, n, w)
deplacer(detail, v + n * (h + ve)[:, None])
attribut(detail, 'creux', np.clip(-h / 0.004, 0, 1))
attribut(detail, 'veine', np.clip(ve / 0.0012, 0, 1))
tete = w[:, INDICE['tete']] + w[:, INDICE['cou']]
y, z, ax = v[:, 1], v[:, 2], np.abs(v[:, 0])
front = np.interp(y, [-0.145, -0.118, -0.095, -0.072, -0.056, -0.045, -0.022, 0.0, 0.03, 0.06, 0.09], [1.700, 1.692, 1.683, 1.662, 1.652, 1.612, 1.608, 1.602, 1.565, 1.545, 1.535])
crane = tete * marche(front - 0.003, front + 0.006, z) * (1 - marche(0.0745, 0.079, ax) * marche(1.585, 1.60, z) * (1 - marche(1.635, 1.65, z)))
barbe = tete * marche(0.0, -0.02, y + 0.045) * marche(np.interp(y, [-0.17, -0.12, -0.08, -0.045], [1.580, 1.572, 1.580, 1.612]), np.interp(y, [-0.17, -0.12, -0.08, -0.045], [1.572, 1.560, 1.566, 1.598]), z) * marche(1.47, 1.50, z)
levres = tete * np.exp(-((ax / 0.024) ** 4 + ((z - 1.566) / 0.0095) ** 4)) * marche(-0.125, -0.140, y)
attribut(detail, 'crane', crane)
attribut(detail, 'barbe', barbe * (1 - levres))
attribut(detail, 'levres', levres)
for nom, val in zip('xyz', (v[:, 0], y, z)):
    attribut(detail, 'v' + nom, val)
devant = marche(0.1, 0.4, -n[:, 1]) * w[:, [INDICE[o] for o in ('dos2', 'torse', 'claviculeG', 'claviculeD', 'dos1')]].sum(1)
attribut(detail, 'devant', devant)
dit('peau', len(leger.data.polygons), len(detail.data.polygons))

oeil_m, oeil_t, oeil_p = C.accessoire('eyes_low-poly')
yeux = maillage('yeux', oeil_p, oeil_t['faceSizes'], oeil_t['faceVerts'], oeil_t['uvs'], oeil_t['faceUVs'])
yeux_d = copie(yeux, 'yeux-detail')

# ---------- short (simulation mise en réserve) ----------
cache = SORTIE + 'boxeur-short.npz'
if os.path.exists(cache) and 'refaire' not in sys.argv:
    d = np.load(cache)
    short = maillage('short', d['v'], np.full(len(d['f']), 4), d['f'].ravel())
    short_l = maillage('short-leger', d['vl'], np.full(len(d['fl']), 4), d['fl'].ravel())
    for a in ('bande', 'bord'):
        attribut(short, a, d[a])
else:
    short, short_l = tenues.short(C)
    f = lambda o: np.array([list(p.vertices) for p in o.data.polygons])
    np.savez(cache, v=points(short), f=f(short), vl=points(short_l), fl=f(short_l), bande=tenues.lire_attribut(short, 'bande'), bord=tenues.lire_attribut(short, 'bord'))
modifier(short_l, 'DECIMATE', ratio=0.52, use_collapse_triangulate=False)
short_l.data.polygons.foreach_set('use_smooth', np.ones(len(short_l.data.polygons), bool))
doubl = tenues.doublure(short_l, 0.06)
doubl_d = copie(doubl, 'doublure-detail')
w_short = lisser_poids(short_l, C.poids_proches(points(short_l)), 14)
dit('short', len(short_l.data.polygons), len(doubl.data.polygons))

ceinture = tenues.anneau(C, 0.985, 1.045, 0.021, 'ceinture')
ceinture_d = subdiviser(copie(ceinture, 'ceinture-detail'), 2)
# Plaque dorée du champion.
yb = points(ceinture)[:, 1].min()
def fplaque(q):
    l = (q - [0, yb + 0.004, 1.015]) * [1, 1, 1]
    d = np.maximum((np.hypot(l[:, 0] / 0.062, l[:, 2] / 0.036) - 1) * 0.04, np.abs(l[:, 1] + 0.10 * l[:, 0] ** 2 * -10) - 0.006)
    creux = np.maximum((np.hypot(l[:, 0] / 0.052, l[:, 2] / 0.028) - 1) * 0.03, -(l[:, 1] + 0.0045 - 0.10 * l[:, 0] ** 2 * 10))
    return -union(-d, creux, 0.002)
plaque_d = surface(fplaque, [-0.07, yb - 0.02, 0.97], [0.07, yb + 0.03, 1.06], 0.0016, 'plaque-detail')
deplacer(plaque_d, lisser(points(plaque_d), voisins(plaque_d), 3))
plaque = remailler(plaque_d, 130, 'plaque')

pieces = [
    Piece('peau', detail, leger, W, densite=lambda p: densite_peau(p, j), peau=1, uv_source=True, saillie=0.006),
    Piece('yeux', yeux_d, yeux, melanger_poids(tete=np.ones(len(yeux.data.vertices))), 1.6, peau=0.35, uv_source=True, saillie=0.002),
    Piece('short', short, short_l, w_short, 0.72),
    Piece('doublure', doubl_d, doubl, tenues.poids_comme(short_l, w_short, points(doubl)), 0.35, saillie=0.002),
    Piece('ceinture', ceinture_d, ceinture, melanger_poids(bassin=np.full(len(ceinture.data.vertices), 0.55), dos1=np.full(len(ceinture.data.vertices), 0.45)), 0.9, saillie=0.004),
    Piece('plaque', plaque_d, plaque, melanger_poids(bassin=np.full(len(plaque.data.vertices), 0.55), dos1=np.full(len(plaque.data.vertices), 0.45)), 1.3, saillie=0.006),
]

infos = dict(semelle=0.013, mains={})
bottines, gants = {}, {}
for c in 'GD':
    b = bottines[c] = tenues.bottine(C, c)
    p = points(b)
    pied, ort = j['pied' + c], j['orteils' + c]
    dirp = (ort - pied) * [1, 1, 0]
    dirp /= np.linalg.norm(dirp)
    latp = np.array([-dirp[1], dirp[0], 0])
    av, la = (p - pied) @ dirp, (p - pied) @ latp
    # Ligne de laçage : descend devant le tibia puis court sur le cou-de-pied.
    axe_t = pied + (j['tibia' + c] - pied) * ((p[:, 2:3] - pied[2]) / (j['tibia' + c][2] - pied[2]))
    lat_t = (p - axe_t) @ latp
    dev_t = (p - axe_t) @ dirp
    haut = marche(0.075, 0.105, p[:, 2])
    lat = lat_t * haut + la * (1 - haut)
    nb = normales_ob(b)
    sur = np.where(p[:, 2] > 0.09, marche(0.2, 0.6, nb @ dirp), marche(0.35, 0.7, nb[:, 2]) * marche(0.012, 0.03, av) * marche(0.105, 0.085, av))
    s_ = np.where(p[:, 2] > 0.09, p[:, 2], 0.09 - np.clip(av - 0.045, 0, 1) * 1.0)
    for nom, val in (('lat', lat), ('long', s_), ('sur', sur), ('av', av), ('la', la)):
        attribut(b, nom, val)
    bl = remailler(b, 950, 'bottine-leger' + c)
    wb = C.poids_proches(points(bl))
    pieces.append(Piece('bottine' + c, b, bl, lisser_poids(bl, wb, 4), 0.8, saillie=0.012))
    g = gants[c] = tenues.gant(C, c)
    gl = remailler(g, 760, 'gant-leger' + c)
    m = tenues.repere_main(C, c)
    zl = ((points(gl) - j['main' + c]) @ m.T)[:, 2] / 1.06
    part = marche(-0.115, -0.015, zl)
    pieces.append(Piece('gant' + c, g, gl, melanger_poids(**{'main' + c: 0.35 + 0.65 * part, 'avantV' + c: 0.65 * (1 - part)}), 0.95, peau=-1, saillie=0.012))
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist())
dit('bottines et gants')


# ---------- matières ----------
def matieres(P):
    out = {}
    m = Matiere('peau')
    tex, _ = m.image(PEAU, uv='source')
    zx, zy, zz = m.attr('vx'), m.attr('vy'), m.attr('vz')
    c = m.nuance(tex, m.bruit(9, 4) * 0.22 + 0.80)
    # Bronze plus chaud, marbrures et grains de beauté.
    c = m.fois(c, (1.0, 0.90, 0.80))
    c = m.mel(c, m.fois(c, (1.0, 0.78, 0.70)), m.bruit(26, 4, 0.6).seuil(0.48, 0.72) * 0.5)
    c = m.mel(c, m.fois(c, (0.45, 0.36, 0.32)), m.cellules(13).seuil(0.034, 0.020) * 0.8)
    c = m.mel(c, m.fois(c, (0.62, 0.40, 0.36)), m.attr('creux') * 0.55)
    c = m.mel(c, m.fois(c, (0.80, 0.86, 0.90)), m.attr('veine') * 0.35)
    # Cheveux rasés et barbe de trois jours.
    ras = m.bruit(620, 2, 0.7).seuil(0.44, 0.62)
    c = m.mel(c, (0.018, 0.012, 0.010), m.attr('crane') * (ras * 0.42 + 0.36))
    c = m.mel(c, (0.035, 0.024, 0.020), m.attr('barbe') * (m.bruit(700, 2, 0.7).seuil(0.46, 0.64) * 0.36 + 0.14))
    c = m.mel(c, m.fois(c, (0.95, 0.62, 0.62)), m.attr('levres') * 0.45)
    # Pansement en travers du nez.
    zp = zz - 1.6065 + zx * 0.10
    masque = ((zx.abs() - 0.0205)._op('MAXIMUM', zp.abs() - 0.0058)).seuil(0.0012, -0.0006) * zy.seuil(-0.118, -0.124)
    trame = (zx * 5200).sin() * (zp * 5200).sin()
    c = m.mel(c, m.nuance((0.56, 0.44, 0.33), trame * 0.06 + 0.94), masque)
    sueur = m.bruit(16, 5, 0.6).seuil(0.42, 0.68)
    rug = (m.v(0.54) - sueur * 0.20 + m.attr('creux') * 0.10 + (m.bruit(260, 2) - 0.5) * 0.16)
    rug = rug + m.attr('crane') * 0.10 - m.attr('levres') * 0.12
    rug = rug * (m.v(1) - masque) + masque * 0.8
    pores = m.bruit(720, 2, 0.6) * 0.55 + m.cellules(420) * 0.45
    haut = pores * 0.32 + m.bruit(130, 3) * 0.30 + masque * (trame * 0.05 + 0.9) + m.attr('crane') * ras * 0.35
    out['peau'] = m.finir(c, rug, 0, haut, 0.0011, sss=0.12)

    m = Matiere('yeux')
    tex, _ = m.image(F['yeux'], uv='source')
    out['yeux'] = m.finir(m.nuance(tex, 0.86), 0.07)

    m = Matiere('satin')
    pli = m.bruit(38, 4, 0.6)
    fil = (m.x * 2600 + m.z * 2600).sin() * 0.5 + 0.5
    c = m.nuance(P['short'], pli * 0.35 + 0.82)
    c = m.mel(c, m.nuance(P['liseré'], pli * 0.12 + 0.92), m.attr('bande').seuil(0.0290, 0.0300).max(m.attr('bord').seuil(0.0225, 0.0215)))
    out['short'] = m.finir(c, pli * 0.16 + 0.26 + fil * 0.03, 0, pli * 0.8 + m.bruit(240, 2) * 0.12 + fil * 0.05, 0.0012)

    m = Matiere('doublure')
    out['doublure'] = m.finir(m.nuance(P['short'], 0.35), 0.75)

    m = Matiere('elastique')
    cote = (m.z * 2100).sin() * 0.5 + 0.5
    zc = m.z - 1.015
    filet = (zc.abs() - 0.0185).abs().seuil(0.0032, 0.0024)
    c = m.mel(P['ceinture'], P['short'], filet)
    c = m.nuance(c, cote * 0.12 + 0.88)
    out['ceinture'] = m.finir(c, 0.62, 0, cote + m.bruit(60, 3) * 0.6, 0.0008)

    m = Matiere('plaque')
    tex, a = m.image(SORTIE + 'motif-etoile.png', m.vec(m.x / 0.046 + 0.5, (m.z - 1.015) / 0.046 + 0.5), prolonge='CLIP')
    usure = m.bruit(90, 5, 0.65)
    c = m.mel(m.nuance((1.0, 0.60, 0.16), usure * 0.3 + 0.8), (1.0, 0.82, 0.48), a)
    out['plaque'] = m.finir(c, usure * 0.22 + 0.16, 1.0, a * 0.8 + usure * 0.15, 0.0012)

    m = Matiere('bottine')
    lat, lon, sur, av, la = (m.attr(n) for n in ('lat', 'long', 'sur', 'av', 'la'))
    grain = m.cellules(520) * 0.5 + m.bruit(300, 3) * 0.5
    c = m.nuance(P['cuir'], m.bruit(14, 5, 0.6) * 0.16 + 0.88)
    langue = lat.abs().seuil(0.0165, 0.0150) * sur
    c = m.mel(c, P['langue'], langue)
    # Lacets croisés, œillets et coutures.
    f = (lon / 0.021).frac()
    croix = ((lat - (f * -2 + 1) * 0.0145).abs().min((lat - (f * 2 - 1) * 0.0145).abs())).seuil(0.0030, 0.0018) * lat.abs().seuil(0.0185, 0.0175) * sur
    oeillet = m.vec((lat.abs() - 0.0190), ((f - 0.5).abs() - 0.5) * 0.021)
    n_ = m.noeud('ShaderNodeVectorMath', operation='LENGTH')
    m.lier(oeillet, n_.inputs[0])
    oeillet = X(m, n_.outputs['Value'])
    rond = oeillet.seuil(0.0036, 0.0029) * sur
    trou = oeillet.seuil(0.0016, 0.0011) * sur
    c = m.mel(c, (0.80, 0.79, 0.76), croix)
    c = m.mel(c, (0.55, 0.50, 0.42), rond)
    c = m.mel(c, (0.02, 0.02, 0.02), trou)
    haut_b = m.z.seuil(0.318, 0.320)
    c = m.mel(c, P['short'], haut_b)
    talon = av.seuil(-0.004, -0.006) * m.z.seuil(0.082, 0.080) * m.z.seuil(0.010, 0.012)
    c = m.mel(c, P['short'], talon)
    couture = ((av + 0.0085).abs().seuil(0.0012, 0.0006) * m.z.seuil(0.080, 0.078)).max((m.z - 0.0855).abs().seuil(0.0012, 0.0006) * av.seuil(-0.005, -0.007)).max((m.z - 0.3135).abs().seuil(0.0012, 0.0006)).max((av - 0.098).abs().seuil(0.0013, 0.0007) * m.z.seuil(0.05, 0.048))
    pointille = ((lon * 900 + la * 900).sin()).seuil(-0.4, 0.1)
    c = m.mel(c, (0.45, 0.43, 0.42), couture * pointille)
    semelle = m.z.seuil(0.0065, 0.0050)
    c = m.mel(c, P['semelle'], semelle)
    sale = m.z.seuil(0.05, 0.0) * m.bruit(45, 5, 0.65).seuil(0.45, 0.7)
    c = m.mel(c, (0.22, 0.18, 0.14), sale * 0.45)
    out['bottine'] = m.finir(c, grain * 0.16 + 0.34 + langue * 0.25 + semelle * 0.3 + sale * 0.2, rond * 0.8, grain * 0.18 + croix * 1.6 + rond * 1.0 - trou * 1.4 - langue * 0.8 - couture * 0.5 + haut_b * 0.4 + m.bruit(28, 4) * 0.7, 0.0014)

    m = Matiere('gant')
    lx, ly, lz = (m.attr('l' + n) for n in 'xyz')
    pli = m.bruit(26, 5, 0.6, distorsion=0.6)
    grain = m.cellules(430) * 0.6 + m.bruit(260, 3) * 0.4
    c = m.nuance(P['gant'], pli * 0.30 + 0.80)
    manchette = lz.seuil(-0.052, -0.054)
    bande = (lz + 0.030).abs().seuil(0.0250, 0.0242)
    c = m.mel(c, m.nuance(P['liseré'], pli * 0.15 + 0.88), bande)
    c = m.mel(c, P['short'], lz.seuil(-0.098, -0.100))
    tex, a = m.image(SORTIE + 'motif-etoile.png', m.vec(lx / 0.062 + 0.5, (lz - 0.055) / 0.062 + 0.5), prolonge='CLIP')
    motif = a * ly.seuil(0.030, 0.036)
    c = m.mel(c, P['short'], motif * (m.bruit(160, 4, 0.7).seuil(0.30, 0.42) * 0.25 + 0.72))
    couture = ((lz - 0.0245).abs()).seuil(0.0016, 0.0008).max(((lz + 0.030).abs() - 0.0215).abs().seuil(0.0012, 0.0006)).max((lx.abs() - 0.0025).abs().seuil(0.0009, 0.0004) * ly.seuil(-0.01, -0.02) * lz.seuil(0.03, 0.035))
    c = m.mel(c, (0.25, 0.12, 0.02), couture * 0.55)
    usure = m.bruit(55, 6, 0.7).seuil(0.56, 0.74) * lz.seuil(0.09, 0.15)
    c = m.mel(c, m.fois(c, (0.72, 0.62, 0.52)), usure * 0.7)
    out['gant'] = m.finir(c, grain * 0.10 + 0.24 + usure * 0.18 + bande * 0.25, 0, grain * 0.10 + pli * 1.1 - couture * 0.7 + motif * 0.12, 0.0016)
    return out


MAUVE, BLANC = SRGB(0x4A1290), (0.78, 0.77, 0.74)
PALETTES = {
    'couleur': dict(short=MAUVE, liseré=BLANC, ceinture=BLANC, gant=(0.86, 0.42, 0.018), cuir=(0.76, 0.75, 0.72), langue=(0.10, 0.05, 0.30), semelle=(0.16, 0.08, 0.42)),
    'cible': dict(short=(0.075, 0.075, 0.085), liseré=(0.52, 0.035, 0.035), ceinture=(0.62, 0.60, 0.56), gant=(0.50, 0.022, 0.022), cuir=(0.16, 0.16, 0.17), langue=(0.03, 0.03, 0.035), semelle=(0.42, 0.03, 0.03)),
    # Short, gants, bottes et liserés.
    'zones': dict(short=(0, 1.0), langue=(0, 1.2), semelle=(0, 1.5), gant=(1, 1.0), liseré=(2, 1.0), ceinture=(2, 1.0), cuir=(2, 0.97)),
}


def poser(mat):
    for p in pieces:
        for d in p.detail:
            habiller(d, mat[p.nom.rstrip('GD') if p.nom[:-1] in ('bottine', 'gant') else p.nom])


# ---------- crête, sourcils, cils ----------
alea = np.random.default_rng(11)
cases = {}
for k in range(4):
    cases['meche%d' % k] = (poils.brins(128, 512, 120, 20 + k, (52, 34, 16), (236, 172, 64), (1.0, 2.0), 0.72, 0.05, 0.4, 0.45), (k * 0.125, 0.0, 0.125, 0.5))
cases['sourcils'] = (Image.open(TEX + F['sourcils'] + '.png'), (0.5, 0.0, 0.5, 0.25))
cases['cils'] = (Image.open(TEX + 'eyelashes_eyelashes01.png'), (0.5, 0.25, 0.5, 0.25))
page = {n: (im, (x_, y_, l, h_ * 1)) for n, (im, (x_, y_, l, h_)) in cases.items()}
P2 = poils.atlas(SORTIE + 'boxeur-poils.png', 1024, page)
cr = []
tete_c = np.array([0, -0.035, 1.622])
for i in range(46):
    a = math.radians(-34 + 168 * i / 45)  # du front à la nuque
    for k, lateral in enumerate(np.linspace(-0.021, 0.021, 6)):
        d = Vector((lateral / 0.085, -math.cos(a) * 1.0 if False else -math.cos(a), math.sin(a))).normalized()
        a2 = a + alea.normal(0, 0.03)
        d = Vector((lateral * 9, -math.cos(a2), math.sin(a2))).normalized()
        lieu, nn, _, _ = C.arbre.ray_cast(Vector(tete_c) + d * 0.3, -d, 0.4)
        if lieu is None or lieu.z < 1.56 or (lieu.y < -0.08 and lieu.z < 1.688):
            continue
        nn = np.array(nn)
        arriere = np.array([0, 1, 0]) - nn * nn[1]
        haut_ = math.sin(math.radians(20 + 140 * i / 45))
        direction = nn * 1.0 + arriere * (0.38 + alea.normal(0, 0.10)) + np.array([lateral * 7 + alea.normal(0, 0.12), 0, 0])
        cr.append(dict(p=np.array(lieu) - nn * 0.003, dir=direction, nor=np.array([1 if alea.random() < 0.5 else -1, 0.0, 0]) + alea.normal(0, 0.25, 3), longueur=(0.034 + 0.030 * haut_) * alea.uniform(0.8, 1.12), largeur=0.024 * alea.uniform(0.8, 1.2), case=P2['meche%d' % alea.integers(4)], courbe=arriere * 0.35, pointe=0.45))
crete = poils.cartes(cr, 3, 'crete')
objs = [crete]
for f, nom in ((F['sourcils'], 'sourcils'), ('eyelashes_eyelashes01', 'cils')):
    m_, t_, p_ = C.accessoire(f)
    o = maillage(nom, p_, t_['faceSizes'], t_['faceVerts'], t_['uvs'], t_['faceUVs'])
    objs.append(poils.rattacher(o, P2[nom]))
poils_p = [Piece(o.name, o, o, melanger_poids(tete=np.ones(len(o.data.vertices)))) for o in objs]
dit('crête', len(cr))

if APERCU:
    poser(matieres(PALETTES['cible' if 'variante' in sys.argv else 'couleur']))
    mp = matiere('poils', rugosite=0.55, alpha=False)
    nt = mp.node_tree
    ti = nt.nodes.new('ShaderNodeTexImage')
    ti.image = image(SORTIE + 'boxeur-poils.png')
    nt.links.new(ti.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    nt.links.new(ti.outputs[1], nt.nodes['Principled BSDF'].inputs['Alpha'])
    for p in poils_p:
        habiller(p.leger, mp)
    for p in pieces:
        p.leger.hide_render = True
    eclairage(1.0, 0.35)
    for nom, pos, vise, foc, l, H in [('corps', (-2.6, -4.6, 1.35), (0, 0, 0.87), 70, 900, 1250), ('buste', (-1.1, -2.5, 1.62), (0.0, -0.05, 1.38), 80, 1000, 1000), ('dos', (2.6, 4.6, 1.35), (0, 0, 0.87), 70, 900, 1250)]:
        if bpy.context.scene.camera:
            bpy.data.objects.remove(bpy.context.scene.camera)
        camera(pos, vise, foc)
        rendre(SORTIE + f'apercu-boxeur-{nom}.png', l, H, 24)
    dit('aperçu')
    sys.exit()

deplier(pieces)
dit('déplié')
if 'zones' in sys.argv:
    from atelier_perso import cuire_zones
    cuire_zones('boxeur', pieces, lambda _, mat: poser(mat), matieres, PALETTES)
    sys.exit()
# « export » : mêmes textures, on ne refait que le maillage ; « variante » : seulement les couleurs de la deuxième tenue.
if not {'export', 'variante'} & set(sys.argv):
    poser(matieres(PALETTES['couleur']))
    cuire(pieces, 'boxeur', TAILLE)
    dit('cuisson principale')
if 'export' not in sys.argv:
    poser(matieres(PALETTES['cible']))
    cuire(pieces, 'boxeur', TAILLE // 2, ('couleur',), base='cible')
    dit('cuisson de la variante')

# ---------- expressions ----------
def expression(details):
    pos = humain.modeler(F['macro'], {**F['details'], **{'expression/units/african/' + k: F['details'].get('expression/units/african/' + k, 0) + v_ for k, v_ in details.items()}})
    return vers_blender(pos) - [0, 0, C.sol]


EXPRESSIONS = {
    'cligne': {'eye-left-closure': 1, 'eye-right-closure': 1},
    'effort': {'mouth-open': 0.35, 'mouth-retraction': 0.8, 'eyebrows-left-down': 0.5, 'eyebrows-right-down': 0.5, 'eye-left-slit': 0.4, 'eye-right-slit': 0.4, 'nose-left-elevation': 0.6, 'nose-right-elevation': 0.6},
    'douleur': {'mouth-open': 0.6, 'mouth-depression': 0.6, 'eye-left-closure': 0.85, 'eye-right-closure': 0.9, 'eyebrows-left-inner-up': 0.8, 'eyebrows-right-inner-up': 0.8, 'nose-compression': 0.5},
}
neutre = vers_blender(C.brut) - [0, 0, C.sol]
def deltas(pose):
    """Déplacement des points de peau, et des accessoires accrochés au visage."""
    delta = (pose - neutre)[:13380]
    def f(d):
        if d['nom'] == 'peau':
            return delta[ids[d['ids']]]
        if d['nom'] in ('sourcils', 'cils'):
            brut2 = np.stack([pose[:, 0], pose[:, 2] + C.sol, -pose[:, 1]], 1) * 10
            _, _, q = humain.ajuster(brut2, 'proxies/' + (F['sourcils'] if d['nom'] == 'sourcils' else 'eyelashes_eyelashes01') + '.pack')
            _, _, q0 = humain.ajuster(C.brut, 'proxies/' + (F['sourcils'] if d['nom'] == 'sourcils' else 'eyelashes_eyelashes01') + '.pack')
            return (vers_blender(q) - vers_blender(q0))[d['ids']]
        return np.zeros((len(d['p']), 3))
    return f


OURLET = 0.655  # bas du short


def avec_nom(p):
    d = donnees(p)
    if p.nom == 'peau':
        # Hanche pliée, la cuisse passerait à travers le short : on n'en garde que ce qui dépasse de l'ourlet.
        hauteur = d['p'][:, 2]
        d = sans(d, (d['w'][:, [INDICE[n + c] for n in ('cuisse', 'cuisseV') for c in 'GD']].sum(1) > 0.3) & (hauteur > OURLET + 0.045))
    d['nom'] = p.nom
    return d


for p in pieces + poils_p:
    print('  ', p.nom, len(p.leger.data.polygons))
# La doublure ne sert qu'à la cuisson : le jeu dessine l'envers du short, elle ressortirait dans les plis.
corps_, poils_ = [avec_nom(p) for p in pieces if p.nom != 'doublure'], [avec_nom(p) for p in poils_p]
# La peau et les yeux humains s'arrachent ; la tenue tient bon. Les poils partent avec la peau qui les porte.
seuil = blessures.boxeur(C)
carte(corps_, 1024, lambda p, nom: seuil(p) if nom in ('peau', 'yeux') else np.ones(len(p)), SORTIE + 'boxeur-degats.png')
for d in poils_:
    d['peau'] = seuil(d['p'])
dit('carte des dégâts')
exporter(SORTIE + 'boxeur.glb', j, [('corps', corps_), ('poils', poils_)], infos, {k: deltas(expression(e)) for k, e in EXPRESSIONS.items()})
dit('export', os.path.getsize(SORTIE + 'boxeur.glb') // 1024, 'Ko')
