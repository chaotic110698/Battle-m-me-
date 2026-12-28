import os
import sys
from atelier_perso import *
import blessures
import visages

vider()
C = Corps(visages.STICKMAN)
j = C.j

def embleme(taille):
    """Bonhomme bâton : le nom du personnage, imprimé sur la poitrine."""
    im = Image.new('RGBA', (taille, taille), (255, 255, 255, 0))
    d = ImageDraw.Draw(im)
    u = taille / 100
    e = int(9 * u)
    d.ellipse([37 * u, 4 * u, 63 * u, 30 * u], outline=(255, 255, 255, 255), width=e)
    for a, b in [((50, 30), (50, 62)), ((50, 42), (22, 30)), ((50, 42), (80, 46)), ((50, 62), (30, 94)), ((50, 62), (76, 84))]:
        d.line([a[0] * u, a[1] * u, b[0] * u, b[1] * u], fill=(255, 255, 255, 255), width=e)
        for q in (a, b):
            d.ellipse([q[0] * u - e / 2, q[1] * u - e / 2, q[0] * u + e / 2, q[1] * u + e / 2], fill=(255, 255, 255, 255))
    return im
embleme(512).save(SORTIE + 'motif-baton.png')

# ---------- combinaison ----------
moyen = C.poids[C.faces].mean(1)
mains = moyen[:, [INDICE['mainG'], INDICE['mainD']]].sum(1)
visible = (moyen[:, INDICE['tete']] < 0.75) & (C.centres[:, 2] < j['tete'][2] - 0.03) & (mains < 0.55) & (C.centres[:, 2] > 0.075)

def decor(v, w, n):
    e = np.full(len(v), 0.2)
    ax = np.abs(v[:, 0])
    for c, s in (('G', 1), ('D', -1)):
        cote = v[:, 0] * s > 0
        for a, b, avant, cible, l, t0, t1, noms in [
            (j['cuisse' + c], j['tibia' + c], (0, -1, 0), -92, 0.021, 0.02, 1.0, ('cuisse', 'cuisseV', 'tibia')), (j['tibia' + c], j['pied' + c], (0, -1, 0), -92, 0.017, 0.0, 1.2, ('tibia', 'pied')),
            (j['bras' + c], j['avant' + c], j['main' + c] - j['avant' + c], -88, 0.0125, -0.3, 1.0, ('bras', 'brasV', 'avant')), (j['avant' + c], j['main' + c], j['bras' + c] - j['avant' + c], -88, 0.011, 0.0, 1.2, ('avant', 'avantV', 'main')),
        ]:
            t, ang, r = repere_membre(v, a, b, avant)
            dans = cote & (t > t0) & (t <= t1) & (sum(w[:, INDICE[o + c]] for o in noms) > 0.35)
            e = np.where(dans, np.minimum(e, np.abs(ecart(ang * s, cible)) * np.pi / 180 * r - l), e)
        tronc = cote & (v[:, 2] > j['cuisse' + c][2] - 0.01) & (v[:, 2] < j['bras' + c][2] - 0.10) & (np.abs(n[:, 0]) > 0.35) & (w[:, [INDICE[o] for o in ('bassin', 'dos1', 'dos2', 'torse')]].sum(1) > 0.4)
        y0 = np.interp(v[:, 2], [j['cuisse' + c][2], j['bras' + c][2]], [j['cuisse' + c][1], j['bras' + c][1]])
        e = np.where(tronc, np.minimum(e, np.abs(v[:, 1] - y0) - 0.021), e)
    z, avant, arriere = v[:, 2], marche(0.0, 0.35, -n[:, 1]), marche(0.0, 0.35, n[:, 1])
    tronc = w[:, [INDICE[o] for o in ('bassin', 'dos1', 'dos2', 'torse', 'claviculeG', 'claviculeD')]].sum(1)
    loin = lambda masque: np.where(masque, 0, 0.2)
    ordre = lambda u, uu, ru, rv, p=3.2: ((np.abs(u / ru) ** p + np.abs(uu / rv) ** p) ** (1 / p) - 1) * min(ru, rv)
    # Panneaux sombres : ventre et colonne, en maille côtelée.
    ventre = np.maximum(ax - np.interp(z, [0.98, 1.10, 1.17, 1.225], [0.060, 0.064, 0.072, 0.012]), np.maximum(z - 1.222, 0.96 - z)) + loin((avant > 0.05) & (tronc > 0.4))
    dos_ = np.maximum(ax - np.interp(z, [0.98, 1.15, 1.40], [0.030, 0.040, 0.026]), np.maximum(z - 1.40, 0.96 - z)) + loin((arriere > 0.05) & (tronc > 0.4))
    # Protections rigides : plastron d'un seul tenant, épaules, omoplates, tibias, genoux.
    large = np.interp(z, [1.225, 1.255, 1.330, 1.372], [0.082, 0.118, 0.150, 0.138])
    plaque = ordre(ax * 0.150 / large, z - 1.303, 0.150, 0.071, 4.5) + loin((avant > 0.05) & (tronc > 0.35))
    chevron = np.abs(z - 1.262 - ax * 0.36) + loin(plaque < -0.012)
    plaque = np.minimum(plaque, ordre(ax - 0.090, z - 1.325 + (ax - 0.09) * 0.25, 0.052, 0.085) + loin((arriere > 0.05) & (tronc > 0.4)))
    genou = np.full(len(v), 0.2)
    for c, s in (('G', 1), ('D', -1)):
        cote = v[:, 0] * s > 0
        t, ang, r = repere_membre(v, j['bras' + c], j['avant' + c], j['main' + c] - j['avant' + c])
        plaque = np.minimum(plaque, ordre((t - 0.11) * 0.28, ecart(ang * s, -85) * np.pi / 180 * r, 0.074, 0.056) + loin(cote & (w[:, [INDICE[o + c] for o in ('bras', 'brasV', 'clavicule')]].sum(1) > 0.4)))
        t, ang, r = repere_membre(v, j['avant' + c], j['main' + c], j['bras' + c] - j['avant' + c])
        plaque = np.minimum(plaque, ordre((t - 0.42) * 0.25, ecart(ang * s, -90) * np.pi / 180 * r, 0.074, 0.030) + loin(cote & (w[:, [INDICE[o + c] for o in ('avant', 'avantV')]].sum(1) > 0.5)))
        t, ang, r = repere_membre(v, j['tibia' + c], j['pied' + c], (0, -1, 0))
        jambe = cote & (w[:, [INDICE[o + c] for o in ('tibia', 'cuisseV', 'cuisse')]].sum(1) > 0.6)
        plaque = np.minimum(plaque, ordre((t - 0.47) * 0.44, ecart(ang * s, -4) * np.pi / 180 * r, 0.115, 0.036) + loin(jambe & (np.abs(ang) < 110)))
        genou = np.minimum(genou, ordre((t - 0.0) * 0.44, ecart(ang * s, -4) * np.pi / 180 * r, 0.062, 0.050, 2.6) + loin(jambe & (np.abs(ang) < 110)))
    sombre = np.minimum(np.minimum(e, ventre), dos_)
    cotes = np.sin(z * 2 * np.pi / 0.0165)
    relief = plis_articulations(C, v, w) * marche(-0.004, 0.006, np.minimum(plaque, genou))
    relief -= 0.0014 * np.exp(-((sombre - 0.0015) / 0.0016) ** 2)
    relief += 0.0011 * cotes * marche(0.0, -0.005, np.minimum(ventre, dos_))
    relief += 0.0052 * marche(0.0005, -0.0055, plaque) + 0.0085 * marche(0.0005, -0.0080, genou) - 0.0012 * np.exp(-((np.minimum(plaque, genou) - 0.0022) / 0.0015) ** 2)
    relief -= 0.0016 * np.exp(-((np.abs(genou + 0.020)) / 0.0018) ** 2) * (genou < 0)
    relief -= 0.0018 * np.exp(-(chevron / 0.0020) ** 2)
    devant = avant * tronc
    col = marche(j['cou'][2] - 0.005, j['cou'][2] + 0.012, z) * (w[:, INDICE['cou']] + w[:, INDICE['tete']] > 0.2)
    return dict(bande=sombre, plaque=plaque, genou=genou, chevron=chevron, devant=devant, col=col, relief=relief + 0.0025 * col)

def plastron(v, n):
    """Zone de la coque de poitrine et profondeur d'une surface bombée très lisse, ajustée au torse."""
    ax, z = np.abs(v[:, 0]), v[:, 2]
    zone = marche(1.212, 1.244, z) * marche(1.396, 1.366, z) * marche(0.186, 0.152, ax) * marche(-0.02, -0.28, n[:, 1])
    base = lambda q: np.stack([np.ones(len(q)), q[:, 0] ** 2, q[:, 0] ** 4, q[:, 2] - 1.3, (q[:, 2] - 1.3) ** 2, q[:, 0] ** 2 * (q[:, 2] - 1.3)], 1)
    if plastron.coef is None:
        sur = zone > 0.3
        plastron.coef = np.linalg.lstsq(base(v[sur]), v[sur, 1], rcond=None)[0]
    return zone, base(v) @ plastron.coef - 0.004
plastron.coef = None

leger, detail, W, ids = detailler(C, visible, 'combinaison', 3, 0.42, 0.12, 0.0055, 26, decor, lambda q: marche(-0.02, -0.06, q[:, 1]) * marche(1.19, 1.23, q[:, 2]) * marche(1.38, 1.34, q[:, 2]) * marche(0.20, 0.16, np.abs(q[:, 0])), plastron)
dit('combinaison', len(leger.data.polygons), len(detail.data.polygons))

# ---------- short et ceinture ----------
cache = SORTIE + 'stickman-short.npz'
if not os.path.exists(cache) or 'refaire' in sys.argv:
    a_, b_ = tenues.short(C, haut=1.03, bas=0.70, ampleur=0.030, colle=0.012)
    f_ = lambda o: np.array([list(p.vertices) for p in o.data.polygons])
    np.savez(cache, v=points(a_), f=f_(a_), vl=points(b_), fl=f_(b_), bande=tenues.lire_attribut(a_, 'bande'), bord=tenues.lire_attribut(a_, 'bord'))
    for o in (a_, b_):
        bpy.data.objects.remove(o)
d_ = np.load(cache)
short = maillage('short', d_['v'], np.full(len(d_['f']), 4), d_['f'].ravel())
short_l = maillage('short-leger', d_['vl'], np.full(len(d_['fl']), 4), d_['fl'].ravel())
for a_ in ('bande', 'bord'):
    tenues.attribut(short, a_, d_[a_])
modifier(short_l, 'DECIMATE', ratio=0.5, use_collapse_triangulate=False)
short_l.data.polygons.foreach_set('use_smooth', np.ones(len(short_l.data.polygons), bool))
doubl = tenues.doublure(short_l, 0.05)
doubl_d = copie(doubl, 'doublure-detail')
w_short = lisser_poids(short_l, C.poids_proches(points(short_l)), 14)
ceinture = tenues.anneau(C, 0.998, 1.044, 0.020, 'ceinture')
ceinture_d = subdiviser(copie(ceinture, 'ceinture-detail'), 2)
yb = points(ceinture)[:, 1].min()
boucle_d = surface(lambda q: -union(-boite(q, (0, yb + 0.002, 1.021), (0.030, 0.0065, 0.021), 0.005), boite(q, (0, yb - 0.006, 1.021), (0.021, 0.005, 0.012), 0.003), 0.002), [-0.04, yb - 0.015, 0.99], [0.04, yb + 0.016, 1.05], 0.0014, 'boucle')
boucle = remailler(boucle_d, 90, 'boucle-leger')
dit('short', len(short_l.data.polygons))

# ---------- casque ----------
cz = 1.640
def f_casque(q):
    d = ellipsoide(q, (0, -0.047, cz), (0.121, 0.150, 0.148))
    d = union(d, ellipsoide(q, (0, -0.088, cz - 0.068), (0.092, 0.100, 0.092)), 0.05)
    d = union(d, capsule(q, (0, -0.02, cz + 0.128), (0, 0.082, cz + 0.232), 0.036, 0.007), 0.045)
    return np.maximum(d, (cz - 0.140) - q[:, 2])
casque_d = surface(f_casque, [-0.15, -0.23, cz - 0.17], [0.15, 0.13, cz + 0.26], 0.0032, 'casque')
deplacer(casque_d, lisser(points(casque_d), voisins(casque_d), 5))
casque = remailler(casque_d, 820, 'casque-leger')
hb = lambda q: q[:, 2] - (cz + 0.078 + 0.16 * (q[:, 1] + 0.047))
def f_bandeau(q):
    d = np.maximum(np.abs(f_casque(q) - 0.002) - 0.0045, np.abs(hb(q)) - 0.0165)
    y = 0.104
    z = cz + 0.078 + 0.16 * (y + 0.047)
    d = union(d, ellipsoide(q, (0, y + 0.006, z), (0.021, 0.013, 0.019)), 0.006)
    return d
bandeau_d = surface(f_bandeau, [-0.15, -0.23, cz + 0.02], [0.15, 0.15, cz + 0.15], 0.0024, 'bandeau')
deplacer(bandeau_d, lisser(points(bandeau_d), voisins(bandeau_d), 4))
bandeau = remailler(bandeau_d, 520, 'bandeau-leger')
dit('casque', len(casque.data.polygons), len(bandeau.data.polygons))

# Yeux lumineux posés sur la visière.
arbre = BVHTree.FromObject(casque_d, bpy.context.evaluated_depsgraph_get())
def oeil(cote):
    anneaux, tour_ = 4, 24
    pts = [(0, 0)] + [(r / anneaux * math.cos(a), r / anneaux * math.sin(a)) for r in range(1, anneaux + 1) for a in np.linspace(0, 2 * np.pi, tour_, endpoint=False)]
    v = []
    for a, b in pts:
        x, z = cote * 0.036 + a * 0.0155, cz + 0.006 + b * 0.036
        lieu, nn, _, _ = arbre.ray_cast(Vector((x, -0.4, z)), Vector((0, 1, 0)))
        v.append(np.array(lieu) + np.array(nn) * 0.0014)
    f = [[0, 1 + k, 1 + (k + 1) % tour_] for k in range(tour_)]
    f += [[1 + r * tour_ + k, 1 + (r + 1) * tour_ + k, 1 + (r + 1) * tour_ + (k + 1) % tour_, 1 + r * tour_ + (k + 1) % tour_] for r in range(anneaux - 1) for k in range(tour_)]
    v = np.array(v)
    a, b, c_ = (v[f[0][k]] for k in range(3))
    if np.cross(b - a, c_ - a)[1] > 0:
        f = [x[::-1] for x in f]
    return v, f
(vg, fg), (vd, fd) = oeil(1), oeil(-1)
fo = fg + [[i + len(vg) for i in x] for x in fd]
yeux = maillage('yeux', np.concatenate([vg, vd]), np.array([len(x) for x in fo]), np.concatenate([np.array(x) for x in fo]))
yeux_d = copie(yeux, 'yeux-detail')

seul = lambda ob, **p: melanger_poids(**{k: np.full(len(ob.data.vertices), x) for k, x in p.items()})
pieces = [
    Piece('combinaison', detail, leger, W, densite=lambda p: np.where(p[:, 2] < 0.85, 0.85, 1.0), uv_source=True, saillie=0.006),
    Piece('short', short, short_l, w_short, 0.72),
    Piece('doublure', doubl_d, doubl, tenues.poids_comme(short_l, w_short, points(doubl)), 0.35, saillie=0.002),
    Piece('ceinture', ceinture_d, ceinture, seul(ceinture, bassin=0.55, dos1=0.45), 0.9, saillie=0.004),
    Piece('boucle', boucle_d, boucle, seul(boucle, bassin=0.55, dos1=0.45), 1.2, saillie=0.005),
    Piece('casque', casque_d, casque, seul(casque, tete=1), 1.25, saillie=0.006),
    Piece('bandeau', bandeau_d, bandeau, seul(bandeau, tete=1), 0.8, saillie=0.004),
    Piece('yeux', yeux_d, yeux, seul(yeux, tete=1), 1.0, peau=-2, saillie=0.002),
]

SEMELLE = 0.022
infos = dict(semelle=SEMELLE, mains={})
for c in 'GD':
    b = tenues.bottine(C, c, haut=0.122, semelle=SEMELLE, pas=0.0032, gomme=0.012)
    p = points(b)
    pied = j['pied' + c]
    dirp = (j['orteils' + c] - pied) * [1, 1, 0]
    dirp /= np.linalg.norm(dirp)
    latp = np.array([-dirp[1], dirp[0], 0])
    nb = normales_ob(b)
    av, la = (p - pied) @ dirp, (p - pied) @ latp
    lon = np.where(p[:, 2] > 0.085, p[:, 2], 0.085 - np.clip(av - 0.035, 0, 1))
    sur = marche(0.25, 0.6, nb[:, 2] + 0.6 * nb @ dirp) * marche(0.008, 0.022, av) * marche(0.112, 0.098, av)
    for nom, val in (('long', lon), ('sur', sur), ('av', av), ('la', la)):
        tenues.attribut(b, nom, val)
    bl = remailler(b, 620, 'basket-leger' + c)
    pieces.append(Piece('basket' + c, b, bl, lisser_poids(bl, C.poids_proches(points(bl)), 4), 0.9, saillie=0.012))
    g = tenues.gant(C, c, echelle=0.84, pas=0.0028)
    gl = remailler(g, 700, 'gant-leger' + c)
    m = tenues.repere_main(C, c)
    zl = ((points(gl) - j['main' + c]) @ m.T)[:, 2] / 0.84
    part = marche(-0.115, -0.015, zl)
    pieces.append(Piece('gant' + c, g, gl, melanger_poids(**{'main' + c: 0.35 + 0.65 * part, 'avantV' + c: 0.65 * (1 - part)}), 0.95, peau=-1, saillie=0.010))
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.082)
dit('gants et baskets')


def matieres(P):
    out = {}
    m = Matiere('combinaison')
    zx, zy, zz, e = (m.attr(n) for n in ('vx', 'vy', 'vz', 'bande'))
    c = m.nuance(P['tissu'], m.bruit(11, 4) * 0.20 + 0.86)
    c = m.mel(c, m.fois(c, (0.60, 0.50, 0.46)), m.attr('creux') * 0.6)
    dans = e.seuil(0.0006, -0.0006)
    alveoles = m.cellules(330, bord=True).seuil(0.02, 0.10)
    c = m.mel(c, m.nuance(P['bande'], alveoles * 0.5 + 0.6), dans)
    c = m.mel(c, P['accent'], (e - 0.0022).abs().seuil(0.0022, 0.0015))
    # Coques : même teinte, plus lisse, cerclées de sombre.
    pl, ge = m.attr('plaque'), m.attr('genou')
    coque = pl.seuil(0.0004, -0.0004)
    rayure = m.bruit(30, 6, 0.75).seuil(0.60, 0.70)
    c = m.mel(c, m.nuance(P['coque'], m.bruit(8, 4) * 0.14 + 0.88 - rayure * 0.18), coque)
    c = m.mel(c, P['bande'], (pl - 0.0020).abs().seuil(0.0020, 0.0014))
    c = m.mel(c, m.nuance(P['bande'], m.v(1.7) - rayure * 0.5), ge.seuil(0.0004, -0.0004))
    c = m.mel(c, P['accent'], (ge + 0.020).abs().seuil(0.0020, 0.0013).max(m.attr('chevron').seuil(0.0034, 0.0027)))
    c = m.mel(c, P['bande'], m.attr('col'))
    coque = coque.max(ge.seuil(0.0004, -0.0004))
    devant = m.attr('devant')
    if P['cible']:
        c = cible_peinte(m, c, zx, zz, 1.215, devant)
    else:
        tex, a = m.image(SORTIE + 'motif-baton.png', m.vec(zx / 0.070 + 0.5, (zz - 1.323) / 0.070 + 0.5), prolonge='CLIP')
        c = m.mel(c, (0.82, 0.81, 0.78), a * devant.seuil(0.3, 0.6) * (m.bruit(180, 4, 0.7).seuil(0.28, 0.42) * 0.2 + 0.78))
    trame = (zx * 2400 + zz * 2400).sin() * (zx * 2400 - zz * 2400).sin()
    pli = m.bruit(46, 4, 0.6)
    tissu = m.v(1) - coque
    out['combinaison'] = m.finir(c, pli * 0.12 * tissu + 0.56 - coque * 0.24 + rayure * coque * 0.16 + dans * 0.10, 0, (trame * 0.07 + pli * 0.7 + alveoles * dans * 0.4) * tissu + m.bruit(9, 3) * coque * 0.2, 0.0011)

    m = Matiere('short')
    pli = m.bruit(38, 4, 0.6)
    fil = (m.x * 2100 + m.z * 2100).sin() * (m.x * 2100 - m.z * 2100).sin()
    b_ = m.attr('bande')
    c = m.nuance(P['short'], pli * 0.45 + 0.78)
    c = m.mel(c, m.nuance(P['tissu'], pli * 0.2 + 0.86), b_.seuil(0.0290, 0.0300))
    c = m.mel(c, P['accent'], (b_ - 0.0275).abs().seuil(0.0020, 0.0013).max((m.attr('bord') - 0.0120).abs().seuil(0.0020, 0.0013)))
    out['short'] = m.finir(c, pli * 0.10 + 0.60, 0, pli * 0.8 + fil * 0.10, 0.0012)

    m = Matiere('doublure')
    out['doublure'] = m.finir(m.nuance(P['short'], 0.45), 0.8)

    m = Matiere('ceinture')
    trame = (m.z * 1500).sin() * ((m.x + m.y) * 1500).sin()
    c = m.nuance(P['bande'], trame * 0.25 + 1.5)
    c = m.mel(c, P['accent'], (m.z - 1.021).abs().seuil(0.0032, 0.0025))
    out['ceinture'] = m.finir(c, 0.66, 0, trame + m.bruit(60, 3) * 0.6, 0.0008)

    m = Matiere('boucle')
    usure = m.bruit(90, 5, 0.65)
    out['boucle'] = m.finir(m.nuance((0.56, 0.57, 0.60), usure * 0.3 + 0.8), usure * 0.22 + 0.2, 1.0, usure * 0.2, 0.001)

    m = Matiere('casque')
    a = m.x.abs()
    # Visière : ovale large, bordée d'un joint.
    vis = m.vec(m.x / 0.112, (m.z - cz - 0.002) / 0.066)
    n_ = m.noeud('ShaderNodeVectorMath', operation='LENGTH')
    m.lier(vis, n_.inputs[0])
    r = X(m, n_.outputs['Value']) + m.y.seuil(-0.075, -0.045) * 3
    verre = r.seuil(1.0, 0.985)
    joint = (r - 1.03).abs().seuil(0.045, 0.030)
    eclat = m.bruit(620, 2).seuil(0.62, 0.75)
    c = m.nuance(P['coque'], m.bruit(7, 4) * 0.12 + 0.9)
    raie = (a - 0.017).abs().seuil(0.0040, 0.0032) * m.z.seuil(cz + 0.055, cz + 0.060)
    c = m.mel(c, P['raie'], raie)
    c = m.mel(c, (0.018, 0.018, 0.022), joint)
    c = m.mel(c, (0.006, 0.007, 0.011), verre)
    # Prises d'air et ligne de menton.
    ouie = ((m.z - cz + 0.092).abs() - 0.0045).seuil(0.0010, 0.0) * (a - 0.030).abs().seuil(0.017, 0.016) * m.y.seuil(-0.12, -0.125)
    c = m.mel(c, (0.012, 0.012, 0.014), ouie)
    ligne_ = (m.z - cz + 0.118).abs().seuil(0.0016, 0.0009)
    rayure = m.bruit(24, 6, 0.75).seuil(0.62, 0.70) * (m.v(1) - verre)
    c = m.mel(c, m.fois(c, (0.72, 0.70, 0.70)), rayure * 0.4)
    out['casque'] = m.finir(c, m.v(0.20) - verre * 0.15 + joint * 0.45 + ouie * 0.5 + rayure * 0.22 + eclat * 0.03, 0, m.v(0) - joint * 0.9 - ouie * 2.2 - ligne_ * 0.9, 0.0016)

    m = Matiere('bandeau')
    fil = (m.x * 1500 + m.y * 1500).sin() * (m.z * 2600).sin()
    pli = m.bruit(60, 4, 0.6)
    c = m.nuance(P['accent'], pli * 0.4 + 0.75)
    out['bandeau'] = m.finir(c, 0.72, 0, fil * 0.12 + pli * 1.0, 0.0012)

    m = Matiere('yeux')
    grille = (m.x * 1500).sin().abs().puis(0.35) * (m.z * 1500).sin().abs().puis(0.35)
    out['yeux'] = m.finir(m.nuance(P['yeux'], grille * 0.35 + 0.65), 0.25)

    m = Matiere('basket')
    lon, sur, av, la = (m.attr(n) for n in ('long', 'sur', 'av', 'la'))
    maille = m.cellules(420, bord=True).seuil(0.02, 0.12)
    c = m.nuance(P['basket'], maille * 0.25 + 0.75)
    renfort = av.seuil(0.106, 0.110).max(m.z.seuil(0.026, 0.024) * av.seuil(-0.02, -0.01)).max(av.seuil(-0.012, -0.016) * m.z.seuil(0.075, 0.073))
    c = m.mel(c, P['renfort'], renfort)
    # Virgule claire sur les côtés.
    barre = ((m.z - 0.030 - (av * -0.55 + 0.045)).abs()).seuil(0.0062, 0.0054) * la.abs().seuil(0.026, 0.030) * av.seuil(-0.005, 0.0) * av.seuil(0.080, 0.075)
    c = m.mel(c, (0.80, 0.79, 0.76), barre)
    f = (lon / 0.0165).frac()
    croix = ((la - (f * -2 + 1) * 0.0165).abs().min((la - (f * 2 - 1) * 0.0165).abs())).seuil(0.0036, 0.0024) * la.abs().seuil(0.0205, 0.0195) * sur
    langue = la.abs().seuil(0.0190, 0.0175) * sur
    c = m.mel(c, P['renfort'], langue)
    c = m.mel(c, (0.82, 0.81, 0.78), croix)
    haut_b = m.z.seuil(0.106, 0.108)
    c = m.mel(c, P['renfort'], haut_b)
    semelle = m.z.seuil(0.0068, 0.0052)
    rainure = (av * 340).sin().seuil(0.55, 0.85) * m.z.seuil(-0.010, -0.012)
    c = m.mel(c, P['semelle'], semelle)
    c = m.mel(c, P['accent'], (m.z + 0.0035).abs().seuil(0.0016, 0.0010))
    sale = m.z.seuil(0.02, -0.018) * m.bruit(45, 5, 0.65).seuil(0.42, 0.7)
    c = m.mel(c, (0.20, 0.17, 0.14), sale * 0.45)
    out['basket'] = m.finir(c, maille * -0.1 + 0.62 - renfort * 0.18 + semelle * 0.05, 0, maille * 0.25 + renfort * 0.7 + croix * 1.7 + barre * 0.4 - langue * 0.5 - rainure * 1.2 + semelle * 0.6, 0.0014)

    m = Matiere('gant')
    lx, ly, lz = (m.attr('l' + n) for n in 'xyz')
    pli = m.bruit(30, 5, 0.6, distorsion=0.6)
    grain = m.cellules(480) * 0.6 + m.bruit(300, 3) * 0.4
    c = m.nuance(P['gant'], pli * 0.30 + 0.80)
    bande = (lz + 0.030).abs().seuil(0.0250, 0.0242)
    c = m.mel(c, P['bande_gant'], bande)
    c = m.mel(c, P['renfort'], lz.seuil(-0.098, -0.100))
    # Coques de protection sur les phalanges.
    coque = ((ly - 0.018).seuil(0.0, 0.006)) * (lz - 0.128).abs().seuil(0.028, 0.025)
    separe = ((lx / 0.031).frac() - 0.5).abs().seuil(0.44, 0.48)
    c = m.mel(c, P['renfort'], coque * (m.v(1) - separe))
    couture = ((lz - 0.0245).abs()).seuil(0.0016, 0.0008).max(((lz + 0.030).abs() - 0.0215).abs().seuil(0.0012, 0.0006))
    c = m.mel(c, (0.02, 0.05, 0.06), couture * 0.5 + coque * separe * 0.8)
    usure = m.bruit(55, 6, 0.7).seuil(0.56, 0.74) * lz.seuil(0.08, 0.15)
    c = m.mel(c, m.fois(c, (0.68, 0.70, 0.72)), usure * 0.6)
    out['gant'] = m.finir(c, grain * 0.10 + 0.34 + usure * 0.18 + bande * 0.2 - coque * 0.08, 0, grain * 0.10 + pli * 0.9 - couture * 0.7 + coque * 1.4 - coque * separe * 1.4, 0.0016)
    return out


ORANGE, TURQUOISE = SRGB(0xE8641A), SRGB(0x18BFC6)
PALETTES = {
    'couleur': dict(cible=False, tissu=ORANGE, bande=(0.022, 0.024, 0.030), accent=TURQUOISE, coque=SRGB(0xEE6A20), short=(0.030, 0.032, 0.040), raie=(0.75, 0.74, 0.71), yeux=(1, 1, 1), basket=SRGB(0x12A3AB), renfort=(0.030, 0.034, 0.042), semelle=(0.78, 0.77, 0.73), gant=TURQUOISE, bande_gant=(0.78, 0.77, 0.74)),
    'cible': dict(cible=True, tissu=(0.42, 0.34, 0.24), bande=(0.085, 0.080, 0.075), accent=(0.52, 0.035, 0.035), coque=(0.46, 0.38, 0.28), short=(0.10, 0.095, 0.09), raie=(0.52, 0.035, 0.035), yeux=(1, 0.80, 0.72), basket=(0.50, 0.03, 0.03), renfort=(0.085, 0.080, 0.075), semelle=(0.55, 0.52, 0.47), gant=(0.50, 0.022, 0.022), bande_gant=(0.62, 0.60, 0.56)),
    # Combinaison, short, accents.
    'zones': dict(tissu=(0, 1.0), coque=(0, 1.06), short=(1, 1.0), bande=(1, 0.74), renfort=(1, 1.05), accent=(2, 1.0), gant=(2, 1.0), basket=(2, 0.71)),
}

# Les yeux clignent, se plissent sous l'effort, se ferment presque de douleur.
milieu = cz + 0.006
def yeux_f(hauteur, pente=0.0, decal=0.0):
    def f(d):
        p = d['p']
        if d['nom'] != 'yeux':
            return np.zeros_like(p)
        dz = (p[:, 2] - milieu) * (hauteur - 1) + (np.abs(p[:, 0]) - 0.036) * pente + decal
        # Reste collé à la visière, bombée.
        dy = np.zeros(len(p))
        for i, q in enumerate(p):
            lieu, nn, _, _ = arbre.ray_cast(Vector((q[0], -0.4, q[2] + dz[i])), Vector((0, 1, 0)))
            dy[i] = lieu.y + nn.y * 0.0014 - q[1]
        return np.stack([np.zeros(len(p)), dy, dz], 1)
    return f
fabriquer('stickman', C, pieces, [], matieres, PALETTES, infos, {'cligne': yeux_f(0.08), 'effort': yeux_f(0.72, 0.75), 'douleur': yeux_f(0.30, -0.55)}, blessures.stickman)
