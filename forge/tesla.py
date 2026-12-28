"""Nikola Tesla, en redingote et gilet noirs. À ses poignets, deux dispositifs électromagnétiques ; dans son dos, une bobine de Tesla grande comme un sac à dos.
Hommage : visage modelé à la main pour l'évoquer, sans photo ni relevé (voir visages.py).
usage : python tesla.py [apercu | visage | costume | buste | mains] [variante] [petit] [simuler | simuler-veste | simuler-pantalon] [export]"""
from civils import *
from poses import plier, unite
from appareils import *
import blessures
import visages

vider()
F = visages.TESLA
F['expressions'] = 'caucasian'
C = Corps(F)
j = C.j
PEAU = peaux.melange('peau-tesla', *F['peau'])
RIDES = peaux.relief(PEAU, 'peau-tesla-rides')
VISAGE, COSTUME = 'visage' in sys.argv, 'costume' in sys.argv
moyen = C.poids[C.faces].mean(1)
part = lambda *noms: moyen[:, [INDICE[n] for n in noms]].sum(1)

# ---------- mains (doigts et pouce : voir poses.plier) ----------
PLIE = [(80, 100, 62), (84, 102, 64), (86, 102, 64), (88, 100, 62)]
PLIE = [tuple(np.cumsum(p)) for p in PLIE]
MAINS = {
    'poing': (PLIE, [(0.42, -0.42, 0.80), (-0.20, -0.74, 0.62), (-0.92, -0.20, 0.30)]),
    'ouverte': ([(3, 10, 16), (1, 8, 14), (4, 12, 18), (9, 18, 25)], [(0.74, -0.32, 0.60), (0.66, -0.22, 0.72), (0.52, -0.16, 0.84)]),
    # Pouce contre index, les autres doigts à demi repliés.
    'pince': ([(46, 84, 112), (30, 66, 90), (40, 80, 104), (52, 92, 116)], [(0.50, -0.56, 0.66), (0.24, -0.62, 0.75), (0.02, -0.52, 0.86)]),
}
FORMES = {(nom, c): plier(C, c, *MAINS[nom]) for nom in MAINS for c in 'GD'}

# ---------- peau : tête et mains ----------
A = j['tete'] + [0, 0.001, 0.0535]  # centre du crâne
# Limite entre le front (ou la tempe, l'oreille, la nuque) et les cheveux : hauteur selon la profondeur.
LISIERE = (np.array([-0.160, -0.150, -0.140, -0.128, -0.116, -0.105, -0.095, -0.085, -0.077, -0.066, -0.057, -0.042, -0.031, -0.016, 0.005, 0.025, 0.050]),
           np.array([1.876, 1.873, 1.874, 1.877, 1.866, 1.843, 1.815, 1.785, 1.760, 1.758, 1.799, 1.795, 1.768, 1.736, 1.713, 1.700, 1.694]))


def cheveux_ici(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    oreille = marche(0.0765, 0.0795, x) * marche(1.722, 1.730, z) * marche(1.797, 1.789, z) * marche(-0.074, -0.064, y) * marche(-0.024, -0.034, y)
    bord = z - np.interp(y, *LISIERE)
    return marche(-0.002, 0.003, bord) * (1 - oreille), bord


def volume_cheveux(v, masque, bord):
    """Épaisseur de la chevelure sous les mèches, en mètres."""
    q = v - A
    tour = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2]))
    haut = np.interp(tour, [0, 30, 60, 90, 180], [1.0, 0.95, 0.60, 0.30, 0.16])
    rond = np.sqrt(1 - (1 - np.clip(bord / 0.030, 0, 1)) ** 2)
    return masque * (0.0004 + 0.0135 * haut * rond)


def moustache_ici(x, z):
    """Petite moustache soignée : du nez à la lèvre, un peu plus large que la bouche, effilée aux pointes."""
    x = np.abs(x)
    axe, demi = np.interp(x, [0, 0.010, 0.022, 0.031], [1.7205, 1.7195, 1.7150, 1.7100]), np.interp(x, [0, 0.003, 0.014, 0.024, 0.031], [0.0026, 0.0044, 0.0048, 0.0032, 0.0010])
    return marche(1.15, 0.80, np.abs(z - axe) / demi) * marche(0.0318, 0.0300, x)


def decor_tete(v, w, n):
    """Cheveux, moustache, lèvres, sourcils et premières rides."""
    x, y, z = v.T
    ax = np.abs(x)
    masque, bord = cheveux_ici(v)
    masque = masque * np.clip(w[:, INDICE['tete']] + w[:, INDICE['cou']], 0, 1)
    devant = marche(-0.075, -0.100, y)
    f, lat = np.stack([x, z], 1), np.stack([ax, z], 1)
    front = sum(k * ligne(f, [(-0.040, h - 0.003), (-0.020, h + 0.001), (0.0, h - 0.0005), (0.022, h + 0.0015), (0.040, h - 0.002)], 0.0011) for h, k in ((1.828, 0.35), (1.838, 0.30)))
    pattes = sum(ligne(lat, pts, 0.0009) for pts in ([(0.0500, 1.7850), (0.0590, 1.7905)], [(0.0505, 1.7815), (0.0600, 1.7815)]))
    cernes = ligne(lat, [(0.0165, 1.7705), (0.0240, 1.7645), (0.0330, 1.7630), (0.0430, 1.7665)], 0.0012)
    glabelle = ligne(lat, [(0.0055, 1.7980), (0.0062, 1.8080)], 0.0010)
    rides = devant * (front + 0.35 * pattes + 0.45 * cernes + 0.55 * glabelle)
    levres = np.exp(-((ax / 0.0265) ** 4 + ((z - 1.7030 - 0.0020 * (ax / 0.025) ** 2) / 0.0100) ** 4)) * marche(-0.125, -0.135, y)
    mous = moustache_ici(x, z) * marche(-0.125, -0.135, y)
    rasee = marche(1.745, 1.715, z + np.maximum(0, 0.110 + y) * 0.9) * marche(-0.035, -0.075, y) * marche(1.625, 1.645, z) * (1 - levres)
    q = v - A
    r = np.hypot(q[:, 0], q[:, 2]).clip(1e-4)
    h = volume_cheveux(v, masque, bord) - 0.00055 * np.clip(rides, 0, 1.2) * (1 - masque) + 0.0012 * mous
    return dict(cheveux=masque, bord=bord, levres=levres * (1 - mous), rides=np.clip(rides, 0, 1), sourcil=sourcils_peints(C, v, 1.765, 1.835), moustache=mous, rasee=rasee,
                main=np.zeros(len(v)), tx=q[:, 0] / r, tz=q[:, 2] / r, relief=h)


def decor_mains(v, w, n):
    ve = muscles.veines(C, v, n, w, 0.85)
    zeros = np.zeros(len(v))
    return dict(cheveux=zeros, bord=zeros - 1, main=zeros + 1, veine=np.clip(ve / 0.0014, 0, 1), relief=ve)


tete_ = (C.centres[:, 2] > 1.590) & (np.abs(C.centres[:, 0]) < 0.115)
leger, detail, W, ids = detailler(C, tete_, 'peau', 3, 0.30, 0.6, decor=decor_tete)
deplacer(leger, points(leger) + normales_ob(leger) * volume_cheveux(C.v[ids], *cheveux_ici(C.v[ids]))[:, None])
yeux, dents = yeux_et_dents(C)
dit('tête', len(leger.data.polygons))


# ---------- cheveux : raie à gauche, peignés vers la droite et en arrière, courts sur les tempes ----------
RAIE = 0.030
oreilles = (np.abs(C.centres[:, 0]) > 0.0775) & (C.centres[:, 2] > 1.715) & (C.centres[:, 2] < 1.800)
coiffe = BVHTree.FromPolygons(points(leger).tolist(), [list(p.vertices) for p, o in zip(leger.data.polygons, oreilles[tete_]) if not o])


def flux(p):
    """Direction du peigne en chaque point du crâne."""
    x, y, z = p - A
    y += 0.045
    dessus = marche(0.028, 0.070, z)
    # La raie s'efface vers l'arrière du crâne, où tout est peigné en arrière.
    sens = (1 if x > RAIE else -1) * np.interp(y, [-0.11, -0.03, 0.03], [0.95, 0.85, 0.15])
    d_dessus = np.array([sens, np.interp(y, [-0.11, -0.05, 0.02, 0.07], [0.16, 0.38, 0.80, 0.95]), -0.30])
    d_cote = np.array([0.0, np.interp(y, [-0.10, -0.05, 0.02, 0.06], [0.95, 0.80, 0.45, 0.0]), -np.interp(y, [-0.10, -0.05, 0.02], [0.45, 0.75, 1.0])])
    d_arriere = np.array([-x * 2.0, 0.0, -1.0])
    arriere = marche(0.045, 0.080, y)
    bas = d_cote * (1 - arriere) + d_arriere * arriere
    return d_dessus * dessus + bas * (1 - dessus)


NOIR, CLAIR = (17, 13, 12), (62, 51, 45)
P2 = {} if COSTUME else poils.atlas(SORTIE + 'tesla-poils.png', 1024, {
    'meche': (poils.brins(320, 716, 430, 51, NOIR, CLAIR, epaisseur=(0.8, 1.7), effile=0.50, ondule=0.035, contraste=0.75, regroupe=0.30, flou=0.75, depart=0.22), (0.0, 0.0, 0.32, 0.70)),
    'epi': (poils.brins(224, 716, 130, 53, NOIR, CLAIR, epaisseur=(0.8, 1.4), effile=0.45, ondule=0.06, contraste=0.75, regroupe=0.60, flou=0.95, depart=0.25), (0.34, 0.0, 0.22, 0.70)),
    'moustache': (poils.brins(128, 256, 64, 55, (20, 15, 13), (66, 52, 44), epaisseur=(0.9, 1.6), effile=0.45, ondule=0.06, contraste=0.70, regroupe=0.55, flou=0.8, depart=0.15), (0.58, 0.0, 0.14, 0.24)),
    'sourcils': (poils.teinter(Image.open(TEX + F['sourcils'] + '.png'), (34, 27, 24)), (0.0, 0.73, 0.5, 0.25)),
    'cils': (Image.open(TEX + 'eyelashes_eyelashes01.png'), (0.52, 0.73, 0.46, 0.23)),
})


def chevelure():
    coiffure = Coiffure(coiffe, A, flux, P2, np.random.default_rng(11))
    planter, semis, alea = coiffure.planter, coiffure.semis, coiffure.alea
    masque = lambda q: cheveux_ici(q)[0] > 0.6

    def longueur(q):
        l = np.interp(q[2], [-0.10, -0.03, 0.03, 0.07], [0.026, 0.044, 0.074, 0.100])
        tempe = marche(0.046, 0.060, abs(q[0])) * marche(-0.012, -0.030, q[1])  # tempes et pattes : court, rien ne tombe sur la joue
        return min(l, max(0.012, 0.032 + 0.50 * q[2])) if tempe > 0.3 else l
    epais = lambda q: np.interp(q[2], [-0.10, 0.0, 0.05, 0.08], [0.0014, 0.0024, 0.0046, 0.0066])
    planter(semis(680, masque), 0.0220, longueur, epais, 'meche', 5)
    # Au-dessus du front, les mèches se soulèvent en partant de la raie, puis se couchent vers la droite.
    fr = coiffure.rangee(-0.052, RAIE + 0.003, 40, (-0.140, -0.060), 1.97)
    fr = fr[masque(fr)]
    planter(fr[np.argsort(fr[:, 0])], 0.0240, lambda q: np.interp(q[0], [-0.055, -0.030, 0.0], [0.050, 0.080, 0.110]), lambda q: 0.0095, 'meche', 7)
    fr = coiffure.rangee(RAIE - 0.002, RAIE + 0.020, 18, (-0.135, -0.050), 1.97)
    planter(fr[masque(fr)], 0.0220, lambda q: 0.062, lambda q: 0.0070, 'meche', 5)
    # Des mèches courtes serrent la raie : elle reste un trait fin.
    for bord in (RAIE - 0.0045, RAIE + 0.0045):
        fr = coiffure.rangee(bord - 0.0015, bord + 0.0015, 26, (-0.140, -0.030), 1.97)
        planter(fr[masque(fr)], 0.0130, lambda q: 0.040, lambda q: 0.0036, 'epi', 5)
    # Quelques épis fins sur le dessus et les côtés.
    planter(semis(260, lambda q: masque(q) & (q[:, 2] > A[2] - 0.03)), 0.0120, longueur, lambda q: epais(q) * 1.25, 'epi', 5)
    return coiffure.assembler(galbe=0.72)


def sur_visage(x, z, ecart_):
    lieu, nn, _, _ = C.arbre.ray_cast(Vector((x, -0.5, z)), Vector((0, 1, 0)))
    return np.array(lieu) + np.array([0, -1.0, 0]) * ecart_, np.array(nn)


def moustache():
    """Trois rangs de petites mèches, peignées du milieu vers les pointes."""
    alea, rubans = np.random.default_rng(4), []
    for rang, (monte, avance, large) in enumerate(((0.0022, 0.0010, 0.0075), (0.0006, 0.0018, 0.0075), (0.0016, 0.0024, 0.0060))):
        for s in (1, -1):
            for x0 in np.linspace(0.0022, 0.0225, 11 - rang):
                x0 = max(0.0008, x0 + alea.uniform(-0.0008, 0.0008))
                z0 = float(np.interp(x0, [0, 0.010, 0.022], [1.7228, 1.7222, 1.7176])) + monte * alea.uniform(0.5, 1.0) - 0.0014 * rang
                penche = np.interp(x0, [0, 0.012, 0.022], [66, 40, 24]) + alea.uniform(-6, 6)
                l = np.interp(x0, [0, 0.012, 0.022], [0.0080, 0.0105, 0.0118]) * alea.uniform(0.85, 1.1)
                t = np.linspace(0, 1, 4)
                x = x0 + l * np.cos(np.radians(penche)) * t
                z = z0 - l * np.sin(np.radians(penche)) * t + 0.0012 * t * t
                lieux = [sur_visage(a * s, b, avance * math.sin(math.pi * min(1.0, 0.18 + 0.62 * c))) for a, b, c in zip(x, z, t)]
                rubans.append(poils.ruban([p for p, _ in lieux], [0.6 * n + 0.4 * np.array([0, -1.0, 0]) for _, n in lieux], large * alea.uniform(0.85, 1.15) * np.array([0.9, 1.0, 0.8, 0.4]), P2['moustache'], 0.14, 1))
    return poils.assembler(rubans, 'moustache')


objs = [] if COSTUME else [chevelure(), moustache(), *poils_du_visage(C, P2)]
dit('cheveux', [len(o.data.polygons) for o in objs])

pieces = [
    Piece('peau', detail, leger, W, densite=2.0, peau=1 - 0.9 * cheveux_ici(C.v[ids])[0], uv_source=True, saillie=0.010),
    Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.9, peau=0.35, uv_source=True, saillie=0.002, ombre=0.6),
    Piece('dents', copie(dents, 'dents-detail'), dents, seul(dents, tete=1), 0.8, peau=0, uv_source=True, saillie=0.002, ombre=0.3),
]
poils_p = [Piece(o.name, o, o, seul(o, tete=1)) for o in objs]
# Les dents se devinent à peine : allégées, chaque point se souvient de celui dont il suit les mouvements.
toutes = KDTree(len(dents.data.vertices))
for i, q in enumerate(points(dents)):
    toutes.insert(q, i)
toutes.balance()
modifier(dents, 'DECIMATE', ratio=0.16)
pieces[2].poids = seul(dents, tete=1)
dent_de = np.array([toutes.find(q)[1] for q in points(dents)])


# ---------- costume ----------
def distance_corps(ang, z, axe=0.012):
    """Distance de l'axe du buste à la peau, dans la direction `ang` (0 devant, positif vers sa gauche), à la hauteur z.
    Le rayon part de l'intérieur : les bras ne l'arrêtent pas."""
    d = np.stack([np.sin(ang), -np.cos(ang), 0 * ang], 1)
    return np.array([C.arbre.ray_cast(Vector((0, axe, h)), Vector(a), 0.5)[3] or 0.12 for a, h in zip(d, z)])


def devant_corps(x, z):
    """Profondeur de la peau, vue de face."""
    return np.array([C.arbre.ray_cast(Vector((a, -0.6, b)), Vector((0, 1, 0)))[0].y for a, b in zip(np.ravel(x), np.ravel(z))])


COUTURE = 1.118  # taille de la redingote ; plus bas, ses pans sont une étoffe animée par le jeu
costume = Costume(C)
costume.decoudre('devant_d', 'devant_g')
# Bord de chaque devant selon la hauteur (angle depuis le milieu, en radians), et où il va quand la veste s'ouvre.
BORD_Z = [COUTURE, 1.26, 1.32, 1.40, 1.50, 1.58]
BORDS = {'devant_g': [-0.10, -0.08, -0.02, 0.07, 0.29, 0.67], 'devant_d': [0.11, 0.10, 0.01, 0.09, 0.29, 0.67]}
OUVERT, FLANC = [0.50, 0.44, 0.40, 0.36, 0.43, 0.67], 1.35


def reculer_manches(ob):
    """Les manches s'arrêtent un peu plus tôt, plus étroites : le poignet porte le dispositif."""
    v = points(ob)
    for c, s_ in COTES:
        m = tenues.repere_main(C, c)[2]
        k = np.flatnonzero((v[:, 0] * s_ > 0.28) & (v[:, 2] < 1.45))
        q = v[k] - j['main' + c]
        t = q @ m
        rad = q - t[:, None] * m
        avance = marche(-0.215, 0.02, t)
        v[k] = j['main' + c] + (t - 0.046 * avance)[:, None] * m + rad * (1 - 0.13 * marche(-0.20, -0.03, t))[:, None]
    deplacer(ob, v)


def ouvrir(ob):
    """La veste, taillée fermée, s'ouvre sur le gilet : ses devants glissent vers les côtés, surtout à la taille."""
    v = points(ob)
    for nom, cote in (('devant_g', 1), ('devant_d', -1)):
        ang = np.arctan2(v[:, 0] * cote, -(v[:, 1] - 0.012))
        k = np.flatnonzero((lire_attribut(ob, nom) > 0.5) & (ang < FLANC) & (v[:, 2] < 1.585))
        q, a = v[k], ang[k]
        bord, cible = np.interp(q[:, 2], BORD_Z, BORDS[nom]), np.interp(q[:, 2], BORD_Z, OUVERT)
        neuf = np.where(a < bord, a + cible - bord, cible + (a - bord) * (FLANC - cible) / (FLANC - bord))
        r0, r1 = distance_corps(a * cote, q[:, 2]), distance_corps(neuf * cote, q[:, 2])
        r_ = np.hypot(q[:, 0], q[:, 1] - 0.012)
        # Écart de la couche du dessous (le devant sous son revers) : les couches avancent ensemble, sans s'écraser.
        arbre = KDTree(len(q))
        for i, (h, x) in enumerate(zip(q[:, 2], a)):
            arbre.insert((h, x * 0.17, 0), i)
        arbre.balance()
        dessous = np.array([min(r_[i] - r0[i] for _, i, _ in arbre.find_range((h, x * 0.17, 0), 0.022)) for h, x in zip(q[:, 2], a)])
        r2 = r_ + np.where((a < 0.80) | (q[:, 2] < 1.33), r1 - r0 + np.maximum(0, 0.0165 - dessous), np.clip(r1 - r0, -0.03, 0.03))
        r2 = r_ + (r2 - r_) * marche(FLANC, FLANC - 0.45, a)
        v[k] = np.stack([np.sin(neuf) * cote * r2, 0.012 - np.cos(neuf) * r2, q[:, 2]], 1)
    deplacer(ob, v)


def serrer(ob, z0, z1, marge):
    """Resserre un vêtement sur la taille, de plus en plus de la hauteur z0 à z1, sans changer d'angle ni de hauteur."""
    v = points(ob)
    k = np.flatnonzero((np.minimum(z0, z1) < v[:, 2]) & (v[:, 2] < max(z0, z1, 1.09 if z1 > z0 else 0)) & (np.abs(v[:, 0]) < 0.30))
    q = v[k]
    ang, r_ = np.arctan2(q[:, 0], -(q[:, 1] - 0.012)), np.hypot(q[:, 0], q[:, 1] - 0.012)
    r2 = r_ + (np.minimum(r_, distance_corps(ang, q[:, 2]) + marge) - r_) * marche(z0, z1, q[:, 2])
    v[k, 0], v[k, 1] = np.sin(ang) * r2, 0.012 - np.cos(ang) * r2
    deplacer(ob, v)


def tailler_veste():
    ob = costume.morceaux(['devant_g', 'devant_d', 'dos', 'manches', 'boutons_manches', 'bouton_devant', 'poignets'], 'veste', costume.hauteurs(np.mean) > COUTURE)
    attribut(ob, 'devant_g', np.maximum(lire_attribut(ob, 'devant_g'), lire_attribut(ob, 'bouton_devant')))
    attribut(ob, 'boutons_manches', np.maximum(lire_attribut(ob, 'boutons_manches'), lire_attribut(ob, 'bouton_devant')))
    v = points(ob)
    bas = tenues.bords(ob) & (v[:, 2] < COUTURE + 0.022) & (np.abs(v[:, 0]) < 0.30)
    v[bas, 2] = COUTURE
    deplacer(ob, lisser(v, voisins(ob), 2, 0.4, 1 - marche(COUTURE + 0.03, COUTURE, v[:, 2]) * (np.abs(v[:, 0]) < 0.30) * ~bas))
    marquer_revers(ob)
    ouvrir(ob)
    serrer(ob, 1.24, COUTURE - 0.001, 0.0215)  # taille marquée
    reculer_manches(ob)
    return ob


REVERS = (np.array([1.243, 1.275, 1.305, 1.355, 1.405, 1.447, 1.479, 1.512]), np.array([0.002, 0.0125, 0.026, 0.047, 0.063, 0.082, 0.100, 0.1245]))  # bord du revers, à peu près


def marquer_revers(ob):
    """Attribut `revers` : 1 sur les revers, garnis de soie. Leur bord est une bande de faces étroites dans la coupe d'origine ;
    on la retrouve, on la suit, et on relève un peu revers et col pour que leur ombre se voie."""
    v = points(ob)
    faces = [list(p.vertices) for p in ob.data.polygons]
    centre = np.array([v[f].mean(0) for f in faces])
    etroite = np.array([min(np.linalg.norm(v[a] - v[b]) for a, b in zip(f, f[1:] + f[:1])) for f in faces]) < 0.0048
    x, z = np.abs(v[:, 0]), v[:, 2]
    soie, dessus = np.zeros(len(v)), np.zeros(len(v))
    for nom in ('devant_g', 'devant_d'):
        ici = lire_attribut(ob, nom) > 0.5
        bande = etroite & np.array([ici[f].all() for f in faces]) & (centre[:, 2] > 1.25) & (centre[:, 2] < 1.505) & (np.abs(np.abs(centre[:, 0]) - np.interp(centre[:, 2], *REVERS)) < 0.016)
        c = centre[bande][np.argsort(centre[bande][:, 2])]
        limite = np.interp(z, [1.243, *c[:, 2], 1.512, 1.5395, 1.557, 1.560], [0.0, *np.abs(c[:, 0]), 0.1245, 0.094, 0.067, -1])
        col = np.interp(z, [1.5390, 1.5395, 1.544, 1.575, 1.603, 1.612, 1.613], [-1, 0.094, 0.1175, 0.1255, 0.1260, 0.119, -1])
        soie[ici & (z > 1.243) & (x < limite)] = 1
        dessus[ici & (z > 1.243) & (x < np.maximum(limite, col))] = 1
    attribut(ob, 'revers', soie)
    deplacer(ob, v + normales_ob(ob) * (0.0016 * dessus)[:, None])


def retomber(ob, niveaux, epingle, tenue, gonfle, sans_bras, passes=10, **reglages):
    """Vêtement posé sur le corps, qui retombe un peu : il plisse là où il a de l'aisance. Gardé d'une fois sur l'autre.
    `epingle` : ce que la simulation retient ; `tenue` : où l'on garde la coupe d'origine (0 à 1)."""
    w = lisser(C.poids_proches(points(ob)), voisins(ob), passes, 0.5)
    w /= w.sum(1, keepdims=True)
    leger_ = copie(ob, ob.name + '-leger')
    subdiviser(ob, niveaux)
    v = points(ob)
    fichier = SORTIE + f'tesla-{ob.name}.npz'
    if os.path.exists(fichier) and not {'simuler', 'simuler-' + ob.name} & set(sys.argv) and len(np.load(fichier)['v']) == len(v):
        deplacer(ob, np.load(fichier)['v'])
    else:
        corps_, _ = C.region(np.ones(len(C.faces), bool), 'obstacle')
        deplacer(corps_, points(corps_) + normales_ob(corps_) * gonfle)
        if sans_bras:
            retirer_faces(corps_, part(*[n + c for n in ('avantV', 'main') for c in 'GD']) > 0.35)
        tenues.simuler(ob, epingle(v), 32, corps_, qualite=7, **reglages)
        bpy.data.objects.remove(corps_)
        apres = lisser(points(ob), voisins(ob), 2, 0.4)
        manche = marche(0.26, 0.30, np.abs(apres[:, 0])) * (apres[:, 2] > 1.0)
        apres = lisser(apres, voisins(ob), 5, 0.5, 1 - manche)
        deplacer(ob, apres + (v - apres) * tenue(v)[:, None])
        np.savez(fichier, v=points(ob))
        dit(ob.name, 'simulé', len(v))
    deplacer(leger_, points(ob)[:len(leger_.data.vertices)])
    return leger_, w


# Gilet et plastron de chemise : la peau du buste, lissée et écartée.
OUVERTURE = (np.array([1.372, 1.44, 1.52, 1.62]), np.array([0.0, 0.026, 0.046, 0.062]))  # demi-largeur du col du gilet, selon la hauteur
BOUTONS = [1.352 - 0.054 * i for i in range(6)]
POCHES = (((0.062, 1.196), (0.112, 1.206)), ((0.066, 1.082), (0.122, 1.094)))


def bas_gilet(x, y):
    """Bas du gilet : deux pointes devant, de part et d'autre du milieu ; droit derrière."""
    devant = np.interp(np.abs(x), [0.0, 0.012, 0.045, 0.075, 0.12, 0.17, 0.25], [1.040, 1.026, 0.992, 1.004, 1.024, 1.036, 1.044])
    return devant + (1.038 - devant) * marche(-0.02, 0.03, y)


def suivre_bord(ob, distance, portee, epaisseur):
    """Glisse les points voisins d'un bord dessiné jusque sur ce bord : il devient une ligne nette au lieu d'un escalier."""
    v, n = points(ob), normales_ob(ob)
    avant, d = epaisseur(v), distance(v)
    k = np.abs(d) < portee
    g = np.stack([(distance(v + a * 1e-4) - distance(v - a * 1e-4)) / 2e-4 for a in (X, Z)], 1)
    g /= np.maximum((g ** 2).sum(1, keepdims=True), 1e-6)
    v[k, 0] -= (d * g[:, 0])[k]
    v[k, 2] -= (d * g[:, 1])[k]
    deplacer(ob, v + n * (epaisseur(v) - avant)[:, None])


def bord_gilet(v):
    """Distance au col en V du gilet : positive sur le gilet, négative sur la chemise."""
    ax, z = np.abs(v[:, 0]), v[:, 2]
    return np.where(z > OUVERTURE[0][0], (ax - np.interp(z, *OUVERTURE)) * 0.92, np.hypot(ax, OUVERTURE[0][0] - z))


def ampleur_gilet(v):
    return 0.0030 + 0.0060 * marche(-0.0002, 0.0030, bord_gilet(v)) + 0.0012 * marche(1.30, 1.08, v[:, 2])


def decor_gilet(v, w, n):
    x, y, z = v.T
    ax = np.abs(x)
    d = bord_gilet(v)
    gilet = marche(-0.0004, 0.0004, d)
    lat = np.stack([ax, z], 1)
    # Petits revers le long du col, avec leur cran.
    large = np.interp(z, [1.372, 1.42, 1.49, 1.60], [0.004, 0.026, 0.034, 0.026])
    cran = marche(0.004, 0.0, np.abs(z - 1.512 + 0.35 * (d - 0.02))) * marche(0.012, 0.016, d)
    revers = gilet * marche(large + 0.0004, large - 0.0004, d) * marche(1.374, 1.384, z) * (1 - cran)
    milieu = np.exp(-(((x + 0.0085) / 0.0010) ** 2)) * marche(1.372, 1.366, z) * gilet  # bord du devant gauche, qui croise sur le droit
    boutons = np.max([marche(0.0068, 0.0058, np.hypot(x, z - h)) for h in BOUTONS], 0) * marche(0, -0.03, y)
    boutonnieres = np.max([ligne(np.stack([x, z], 1), [(-0.0065, h), (0.010, h)], 0.0008) for h in BOUTONS], 0)
    poches = np.max([ligne(lat, p, 0.0045) for p in POCHES], 0) * gilet * marche(0, -0.02, y)
    plis_c = (1 - gilet) * np.sin(ax * 720) * marche(0.006, 0.010, ax)  # plastron finement plissé
    tire = np.sin(z * 210 + 4 * np.sin(ax * 38)) * np.exp(-((ax - 0.05) / 0.045) ** 2) * gilet
    h = 0.0012 * revers - 0.0008 * milieu + 0.0026 * boutons * gilet - 0.0005 * boutonnieres * (1 - boutons) + 0.0011 * poches + 0.00035 * plis_c + 0.0005 * tire
    return dict(revers=revers, boutons=boutons * gilet, poches=poches, dos=marche(0.02, 0.06, y), relief=h)


def tailler_gilet():
    cx, cy, cz = C.centres.T
    ang = np.arctan2(np.abs(cx), -(cy - 0.012))
    tronc = part('bassin', 'dos1', 'dos2', 'torse', 'cou', 'claviculeG', 'claviculeD', 'cuisseG', 'cuisseD') > 0.55
    zone = tronc & (cz > 0.985) & (np.abs(cx) < 0.215) & ((cz < 1.165) | (ang < 1.05)) & (cz < 1.612)
    leger_, detail_, w_, _ = detailler(C, zone, 'gilet', 3, 0.0, 0.0, ampleur_gilet, 40, decor_gilet)
    suivre_bord(detail_, bord_gilet, 0.0026, ampleur_gilet)
    suivre_bord(leger_, bord_gilet, 0.0110, ampleur_gilet)
    d = bord_gilet(points(detail_))
    attribut(detail_, 'gilet', np.clip(0.5 + (d + 0.0006) / 0.0030, 0, 1))
    for ob in (leger_, detail_):  # le bas remonte jusqu'à sa coupe ; à la taille, il passe par-dessus le pantalon
        v = points(ob)
        z0 = np.where(tenues.bords(ob) & (v[:, 2] < 1.04), 0.985, v[:, 2])
        b = bas_gilet(v[:, 0], v[:, 1])
        z = np.where(z0 < 1.085, b + (z0 - 0.985) * (1.085 - b) / 0.100, z0)
        ang, r_ = np.arctan2(v[:, 0], -(v[:, 1] - 0.012)), np.hypot(v[:, 0], v[:, 1] - 0.012)
        k = np.flatnonzero(z < 1.16)
        aise = r_[k] - distance_corps(ang[k], v[k, 2])
        r_[k] = distance_corps(ang[k], z[k]) + aise + np.maximum(0, 0.0105 - aise) * marche(1.16, 1.10, z[k])
        # Sous la veste, l'emmanchure se creuse : elle percerait l'étoffe dès que le bras recule.
        r_ -= 0.018 * marche(0.100, 0.135, np.abs(v[:, 0])) * marche(1.20, 1.27, z)
        deplacer(ob, np.stack([np.sin(ang) * r_, 0.012 - np.cos(ang) * r_, z], 1))
    return leger_, detail_, lisser_poids(leger_, w_, 3)


# Le col droit suit le cou, qui penche en avant : plus haut sur la nuque que sous le menton.
COL_O, COL_INCLINE, COL_HAUT = np.array([0, -0.034, 1.611]), math.radians(19), 0.046
COL_E = np.array([X, [0, math.cos(COL_INCLINE), math.sin(COL_INCLINE)], [0, -math.sin(COL_INCLINE), math.cos(COL_INCLINE)]])  # côté, arrière, haut


def col_montant(fin):
    """Col droit amidonné, ouvert devant, aux deux pointes cassées."""
    demi, pli = math.radians(8), 0.024  # demi-ouverture ; hauteur où commence la cassure
    nu, nv = (14, 180) if fin else (3, 34)
    monde = lambda a, r, h: COL_O + (np.sin(a) * r)[..., None] * COL_E[0] - (np.cos(a) * r)[..., None] * COL_E[1] + (h * np.ones_like(a))[..., None] * COL_E[2]
    ang = np.linspace(demi, 2 * np.pi - demi, nv)
    rs = np.max([[C.arbre.ray_cast(Vector(COL_O + COL_E[2] * h), Vector(COL_E[0] * math.sin(a) - COL_E[1] * math.cos(a)), 0.3)[3] or 0.06 for a in ang] for h in (0.012, 0.022, 0.032, 0.042)], 0)
    rs = np.minimum(rs, 0.0735)
    rs = lisser(rs[:, None], np.stack([np.arange(nv - 1), np.arange(1, nv)], 1), 60 if fin else 3, 0.5)[:, 0] + 0.0045
    s_ = np.minimum(ang - demi, 2 * np.pi - demi - ang) * rs  # longueur depuis l'ouverture
    haut = np.minimum(COL_HAUT, pli + s_ * 1.05)  # au-devant, le bord suit la cassure
    dehors = [monde(ang, rs + 0.0020 * u, haut * u) for u in np.linspace(0, 1, nu)]
    dedans = [monde(ang, rs + 0.0020 * u - 0.0022, haut * u) for u in np.linspace(1, 0, nu)]  # l'envers, visible au-dessus de la nuque
    v = np.array(dehors + dedans)
    f = [[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(len(v) - 1) for k in range(nv - 1)]
    vs, fs, base = [v.reshape(-1, 3)], [*f], v.size // 3
    # Pointes : le coin du col, retourné vers l'extérieur le long de la cassure.
    P0, P1, bout = np.array([0.0, pli]), np.array([(COL_HAUT - pli) / 1.05, COL_HAUT]), np.array([0.0235, 0.0170])
    m = 9 if fin else 3
    for sens in (1, -1):
        idx, pts = {}, []
        for i in range(m + 1):
            for k in range(m + 1 - i):
                a, b = i / m, k / m
                l, h = P0 * (1 - a - b) + P1 * a + bout * b
                an = demi + l / rs[0]
                idx[i, k] = base + len(pts)
                pts.append(monde(np.array(an * sens), np.interp(an, ang, rs) + 0.0030 + 0.0050 * b ** 0.8, h))
        for i in range(m):
            for k in range(m - i):
                fs.append([idx[i, k], idx[i + 1, k], idx[i, k + 1]][::sens])
                if k < m - i - 1:
                    fs.append([idx[i + 1, k], idx[i + 1, k + 1], idx[i, k + 1]][::sens])
        vs.append(np.array(pts))
        base += len(pts)
    ob = maillage('col' + ('' if fin else '-leger'), np.concatenate(vs), np.array([len(g) for g in fs]), np.concatenate([np.array(g) for g in fs]))
    modifier(ob, 'WELD', merge_threshold=2e-4)
    activer(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool))
    return ob


def grille_voisins(n, m):
    k = np.arange(n * m).reshape(n, m)
    return np.concatenate([np.stack([k[:-1].ravel(), k[1:].ravel()], 1), np.stack([k[:, :-1].ravel(), k[:, 1:].ravel()], 1)])


def cravate(gilet):
    """Cravate de soie sombre : un nœud serré sous le col, un pan bombé qui plonge dans le gilet."""
    zs = np.linspace(1.355, 1.625, 28)
    xs = np.linspace(-0.045, 0.045, 13)
    arbre = BVHTree.FromPolygons(points(gilet).tolist(), [list(p.vertices) for p in gilet.data.polygons])
    g = np.empty((len(zs), len(xs)))
    for i, z in enumerate(zs):
        for k, x in enumerate(xs):  # la chemise, même là où le gilet la cache
            l = arbre.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)))[0]
            g[i, k] = l.y + ampleur_gilet(np.array([[x, l.y, z]]))[0] - 0.0030 if l is not None else np.nan
    for i in np.flatnonzero(np.isnan(g).any(1)):  # au-dessus du col du plastron : le cou
        g[i] = devant_corps(xs, np.full(len(xs), zs[i])) - 0.003
    g = lisser(g.reshape(-1, 1), grille_voisins(*g.shape), 6, 0.5).reshape(g.shape)

    def fond(x, z):
        i, k = np.interp(z, zs, np.arange(len(zs))), np.interp(x, xs, np.arange(len(xs)))
        a, b = i.astype(int).clip(0, len(zs) - 2), k.astype(int).clip(0, len(xs) - 2)
        u, t = i - a, k - b
        return (g[a, b] * (1 - u) * (1 - t) + g[a + 1, b] * u * (1 - t) + g[a, b + 1] * (1 - u) * t + g[a + 1, b + 1] * u * t)
    yn = float(fond(np.array([0.0]), np.array([1.602]))[0])

    def f(q):
        x, y, z = q.T
        demi = np.interp(z, [1.355, 1.42, 1.50, 1.575, 1.60], [0.0335, 0.0320, 0.0240, 0.0125, 0.0100])
        creux_ = 0.0030 * np.exp(-(x / 0.004) ** 2) * marche(1.52, 1.575, z)  # pli sous le nœud
        avance = np.interp(z, [1.372, 1.430, 1.460, 1.500, 1.540], [-0.0030, -0.0015, 0.0015, 0.0055, 0.0075])
        bombe = np.interp(z, [1.40, 1.45, 1.50, 1.55, 1.60], [0.0, 0.0020, 0.0050, 0.0050, 0.0])
        milieu = fond(x, z) - avance - bombe * (1 - (x / demi).clip(-1, 1) ** 2) + creux_
        pan = np.maximum(np.maximum(np.abs(x) - demi, np.abs(y - milieu) - 0.0032), np.maximum(z - 1.592, 1.356 - z)) - 0.0008
        noeud_l = np.interp(z, [1.576, 1.612], [0.0105, 0.0185])
        noeud = ellipsoide(q, (0, yn - 0.0125, 1.5945), (0.020, 0.0125, 0.0205))
        noeud = np.maximum(noeud, np.abs(x) - noeud_l)
        return union(pan, noeud, 0.0035)
    fin = surface(f, [-0.040, g.min() - 0.022, 1.350], [0.040, yn + 0.012, 1.620], 0.0016, 'cravate')
    deplacer(fin, lisser(points(fin), voisins(fin), 3, 0.5))
    leger_ = copie(fin, 'cravate-leger')
    modifier(leger_, 'DECIMATE', ratio=230 / len(fin.data.polygons))
    leger_.data.polygons.foreach_set('use_smooth', np.ones(len(leger_.data.polygons), bool))
    return fin, leger_


if not VISAGE:
    gil_l, gil_d, gil_w = tailler_gilet()
    dit('gilet', len(gil_l.data.polygons))
    veste = tailler_veste()
    vb = points(veste)
    epingle_veste = lambda v: np.clip(np.maximum.reduce([
        marche(1.40, 1.50, v[:, 2]) * (np.abs(v[:, 0]) < 0.30), marche(COUTURE + 0.03, COUTURE, v[:, 2]) * (np.abs(v[:, 0]) < 0.30),
        marche(0.478, 0.498, np.abs(v[:, 0])), 0.85 * marche(0.115, 0.085, np.abs(v[:, 0])) * (v[:, 1] < 0)]), 0.02, 1)
    ves_l, ves_w = retomber(veste, 1, epingle_veste, lambda v: marche(COUTURE + 0.05, COUTURE + 0.004, v[:, 2]) * (np.abs(v[:, 0]) < 0.30), 0.006, True, 8, retrait=-0.035, pliure=0.55, raideur=15, masse=0.20)
    pantalon = costume.morceaux(['pantalon'], 'pantalon', costume.hauteurs(np.max) < 1.085)
    serrer(pantalon, 0.900, 1.010, 0.0040)
    pan_l, pan_w = retomber(pantalon, 2, lambda v: marche(0.90, 0.95, v[:, 2]), lambda v: marche(0.80, 0.945, v[:, 2]), 0.0, False, 10, retrait=-0.018, pliure=0.30, raideur=14, masse=0.18)
    for ob in (veste, pantalon):
        subdiviser(ob, 1)
    chaussures = chaussures_de_ville(C)
    cha_d = copie(chaussures, 'chaussures-detail')
    subdiviser(cha_d, 2)
    modifier(chaussures, 'DECIMATE', ratio=0.5)
    cha_w = melanger_poids(**{'pied' + c: (points(chaussures)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    col_d, col_l = col_montant(True), col_montant(False)
    cra_d, cra_l = cravate(gil_d)
    dit('costume', len(ves_l.data.polygons), len(pan_l.data.polygons), len(chaussures.data.polygons), len(col_l.data.polygons), len(cra_l.data.polygons))
    cou_w = lambda ob: lisser_poids(ob, C.poids_proches(points(ob)), 8)
    pieces += [
        Piece('gilet', gil_d, gil_l, gil_w, 1.15, uv_source=True, saillie=0.008),
        Piece('veste', veste, ves_l, ves_w, 1.0, uv_source=True, saillie=0.012),
        Piece('pantalon', pantalon, pan_l, pan_w, 0.55, uv_source=True, saillie=0.012),
        Piece('chaussures', cha_d, chaussures, cha_w, 0.55, uv_source=True, saillie=0.006),
        Piece('col', col_d, col_l, cou_w(col_l), 1.1, saillie=0.004),
        Piece('cravate', cra_d, cra_l, cou_w(cra_l), 1.3, saillie=0.005),
    ]

    # ---------- appareils, harnais, chaîne de montre ----------
    m_leger, m_detail, m_W, m_ids = detailler(C, faces_mains(C, part), 'mains', 3, 0.40, 0.7, decor=decor_mains)
    pieces.append(Piece('mains', m_detail, m_leger, m_W, 1.05, peau=1, uv_source=True, saillie=0.006))
    arbre_de = lambda ob: BVHTree.FromPolygons(points(ob).tolist(), [list(p.vertices) for p in ob.data.polygons])
    etoffe, soie = arbre_de(veste), arbre_de(gil_d)
    POIGNET = tenues.repere_main(C, 'G')
    noms_os = [n for n, _ in OS]

    def comme(ob, w):
        """Ce qui est posé sur une étoffe bouge avec elle."""
        def os_(v):
            p = tenues.poids_comme(ob, w, v)
            p /= p.sum(1, keepdims=True)
            return {n: c for n, c in zip(noms_os, p.T) if c.max() > 1e-4}
        return os_
    E, M = j['avantG'], j['mainG']
    B = j['brasG']
    arriere = unite(np.array([0.35, 1.0, 0.25]))
    utiles = {}

    def equiper(fin):
        a = Assemblage(fin)
        utiles['bobine'] = sac_bobine(a)

        def cote():
            utiles['poignet'] = p = dispositif(a, j, POIGNET)
            depart = utiles['bobine']['cables'][0]
            haut = unite(E - B)
            chemin = courbe([depart, depart + [0.024, 0.006, 0.018], [0.170, 0.118, 1.530], B + haut * 0.075 + arriere * 0.075, B + haut * 0.19 + arriere * 0.065, E + arriere * 0.060,
                             E + (M - E) * 0.40 + arriere * 0.045 + Z * 0.02, E + (M - E) * 0.78 + POIGNET[1] * 0.050, p['cable']], 0.009 if fin else 0.036)
            t = np.linspace(0, 1, len(chemin))
            q, _ = coucher(etoffe, chemin, 0.0026, marche(0.10, 0.22, t) * marche(1.0, 0.95, t))
            souple = comme(ves_l, ves_w)

            def os_cable(v):  # attaché à la bobine d'un côté, au poignet de l'autre
                w = souple(v)
                s_ = np.clip(1 - np.linalg.norm(v - depart, axis=1) / 0.10, 0, 1) ** 0.5
                w = {n: x * (1 - s_) for n, x in w.items()}
                w['torse'] = w.get('torse', 0) + s_
                return w
            a.ici('cable', os_cable).tube(q, 0.0034, 5, bouts=False)
            # Bretelles : du haut de l'armature au bas de la caisse, en passant sur l'épaule puis sous le bras.
            haut_, bas_ = np.array([0.090, DOS + 0.008, BAS + 0.392]), np.array([0.128, DOS + 0.008, BAS + 0.030])
            tour_ = courbe([haut_, (0.097, 0.085, 1.600), (0.112, 0.010, 1.640), (0.128, -0.070, 1.575), (0.143, -0.125, 1.475), (0.168, -0.110, 1.385), (0.190, -0.020, 1.310),
                            (0.158, 0.070, 1.245), bas_], 0.008 if fin else 0.030)
            t = np.linspace(0, 1, len(tour_))
            q, n = coucher(etoffe, tour_, 0.0024, marche(0.0, 0.10, t) * marche(1.0, 0.88, t), 10)

            def os_bretelle(v):  # ses deux bouts tiennent à l'armature
                w = souple(v)
                s_ = np.clip(1 - np.minimum(np.linalg.norm(v - haut_, axis=1), np.linalg.norm(v - bas_, axis=1)) / 0.09, 0, 1) ** 0.6
                w = {k: x * (1 - s_) for k, x in w.items()}
                w['torse'] = w.get('torse', 0) + s_
                return w
            a.ici('cuir', os_bretelle)
            laniere(a, q, n, 0.034, 0.0034)
            k = int(np.argmin(np.linalg.norm(q - [0.138, -0.115, 1.500], axis=1)))
            a.ici('laiton')
            boucle(a, q[k] + n[k] * 0.002, n[k], q[k + 1] - q[k - 1], 0.036, 0.019, 0.0022)
        a.jumeaux(cote)
        # Chaîne de montre : du troisième bouton à chaque poche du gilet.
        suit = comme(gil_l, gil_w)

        def chaine():
            q, _ = coucher(soie, courbe([(0.003, -0.170, 1.243), (0.030, -0.170, 1.212), (0.062, -0.165, 1.198), (0.094, -0.155, 1.206)], 0.0025 if fin else 0.012), 0.0018)
            a.ici('or', suit).tube(q, 0.0017, 5, bouts=False)
        a.jumeaux(chaine)
        q, n, _, _ = soie.find_nearest(Vector((0.0, -0.17, 1.243)))
        a.ici('or', suit).boule(np.array(q) + np.array(n) * 0.003, 0.0032, 7, etages=4)
        return a
    ap_l, ap_d = equiper(False).objets('-leger'), equiper(True).objets()
    DENSITES = dict(bobinage=1.3, acier=0.9, laiton=0.75, cuivre=0.8, verre=0.7, porcelaine=0.6, bois=0.8, cuir=0.65, cable=0.45, **{'or': 1.4})
    BRILLE = dict(verre=-1.0, bobinage=-0.45)  # ce qui s'éclaire quand il appelle le courant
    pieces += [Piece(n, ap_d[n][0], ob, w, DENSITES[n], BRILLE.get(n, 0), uv_source=True, saillie=0.004) for n, (ob, w) in ap_l.items()]
    dit('appareils', {n: len(ob.data.polygons) for n, (ob, _) in ap_l.items()})


# ---------- matières ----------
def matieres(P):
    out = matieres_peau(PEAU, RIDES, P, taches=0.25, veines=0.6)
    out['yeux'], out['dents'] = matiere_yeux(C, (0.52, 0.60, 0.70), 0.55), matiere_dents()
    if VISAGE:
        return out

    m = Matiere('veste')
    c, rug, haut, a, b = laine(m, P['veste'], 0.75)
    # Revers de soie, manchettes de la chemise et boutons.
    soie = m.attr('revers').seuil(0.35, 0.65)
    satin = (b * 5200).sin() * 0.5 + 0.5
    c = m.mel(c, m.nuance(P['revers'], satin * 0.03 + m.bruit(14, 3) * 0.2 + 0.88), soie)
    rug = rug * (m.v(1) - soie) + (m.v(0.42) + satin * 0.02) * soie
    haut = haut * (m.v(1) - soie) + satin * soie * 0.02
    linge = m.attr('poignets').seuil(0.4, 0.6)
    popeline = (a * 2600).sin() * (b * 2600).sin()
    c = m.mel(c, m.nuance(P['chemise'], popeline * 0.05 + 0.95), linge)
    bouton = m.attr('boutons_manches').seuil(0.4, 0.6)
    c = m.mel(c, P['boutons'], bouton)
    rug = rug * (m.v(1) - linge) + linge * 0.72
    rug = rug * (m.v(1) - bouton) + bouton * 0.30
    out['veste'] = m.finir(c, rug, 0, haut * (m.v(1) - linge) * (m.v(1) - bouton) + popeline * linge * 0.15, 0.0006)

    m = Matiere('pantalon')
    c, rug, haut, a, b = laine(m, P['pantalon'], 0.60)
    out['pantalon'] = m.finir(c, rug, 0, haut, 0.0006)

    m = Matiere('gilet')
    vx, vz = m.attr('vx'), m.attr('vz')
    g, revers, bt, poche, dos = m.attr('gilet').seuil(0.42, 0.58), m.attr('revers').seuil(0.4, 0.6), m.attr('boutons').seuil(0.35, 0.65), m.attr('poches'), m.attr('dos')
    # Brocart : un semis de losanges ton sur ton, tissé dans la soie.
    losange = ((vx * 330 + vz * 330).sin() * (vx * 330 - vz * 330).sin()).seuil(0.25, 0.60)
    fil = (vz * 5200).sin() * 0.5 + 0.5
    soie = m.nuance(P['gilet'], losange * 0.55 + m.bruit(9, 4) * 0.25 + 0.62 + fil * 0.05)
    soie = m.mel(soie, m.nuance(P['gilet'], m.bruit(30, 3) * 0.2 + 0.60), dos.max(revers * 0.7))
    lin = m.nuance(P['chemise'], (vx * 4200).sin() * (vz * 4200).sin() * 0.04 + 0.96)
    c = m.mel(m.mel(lin, soie, g), P['boutons'], bt)
    c = m.mel(c, m.nuance(c, 0.45), poche.seuil(0.30, 0.05) * poche.seuil(0.02, 0.10))
    rug = (m.v(0.74) * (m.v(1) - g) + (m.v(0.56) - losange * 0.16) * g) * (m.v(1) - bt) + bt * 0.28
    out['gilet'] = m.finir(c, rug, 0, losange * g * 0.35 + fil * 0.08, 0.0005)

    m = Matiere('col')
    out['col'] = m.finir(m.nuance(P['chemise'], m.bruit(40, 3) * 0.05 + 0.97), 0.55, 0, (m.x * 3800).sin() * (m.z * 3800).sin() * 0.10, 0.0004)
    m = Matiere('cravate')
    trame = ((m.x + m.z) * 2400).sin() * 0.5 + 0.5
    semis = m.cellules(130, m.vec(m.x, 0.0, m.z)).seuil(0.20, 0.13)
    c = m.mel(m.nuance(P['cravate'][0], trame * 0.25 + 0.85), P['cravate'][1], semis * 0.8)
    out['cravate'] = m.finir(c, m.v(0.40) - semis * 0.08, 0, trame * 0.25 + semis * 0.4 + m.bruit(26, 3) * 0.6, 0.0006)
    m = Matiere('chaussures')
    out['chaussures'] = cuir_noir(m, P['chaussures'])
    out.update(matieres_appareils(P))
    return out


CHEVEUX = ((0.0048, 0.0038, 0.0033), (0.024, 0.018, 0.015))
PALETTES = {
    'couleur': dict(peau=(0.86, 0.79, 0.75), mains=(0.86, 0.76, 0.70), cheveux=CHEVEUX, couvre=1.0, veste=(0.0105, 0.0106, 0.0122), revers=(0.0085, 0.0086, 0.0100), pantalon=(0.0135, 0.0134, 0.0150), gilet=(0.0210, 0.0215, 0.0265), chemise=(0.80, 0.79, 0.75),
                    cravate=((0.016, 0.017, 0.026), (0.075, 0.080, 0.115)), boutons=(0.012, 0.011, 0.011), chaussures=(0.018, 0.016, 0.015), cuir=(0.050, 0.026, 0.016), cable=(0.016, 0.013, 0.012), bois=(0.150, 0.045, 0.020)),
    # Deuxième tenue : laine brune, gilet à carreaux bordeaux.
    'cible': dict(peau=(0.86, 0.79, 0.75), mains=(0.86, 0.76, 0.70), cheveux=CHEVEUX, couvre=1.0, veste=(0.070, 0.048, 0.032), revers=(0.050, 0.030, 0.020), pantalon=(0.052, 0.040, 0.030), gilet=(0.115, 0.018, 0.024), chemise=(0.78, 0.74, 0.64),
                  cravate=((0.030, 0.022, 0.016), (0.180, 0.120, 0.050)), boutons=(0.060, 0.034, 0.018), chaussures=(0.050, 0.024, 0.013), cuir=(0.110, 0.055, 0.026), cable=(0.050, 0.018, 0.012), bois=(0.115, 0.058, 0.026)),
}

if VISAGE:
    c = np.array([0, -0.05, A[2] - 0.020])
    vues = [('face', c + [0, -1.40, 0.0], c, 100, 560, 660), ('trois', c + [-0.95, -1.05, 0.03], c, 100, 560, 660), ('profil', c + [-1.40, -0.02, 0.02], c, 100, 560, 660), ('nuque', c + [0.85, 1.05, 0.10], c, 100, 560, 660)]
    vues = [v for v in vues if v[0] in sys.argv] or vues
    apercu('tesla', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], vues)
    sys.exit()

if os.environ.get('CACHER'):  # aperçu sans certaines pièces, pour voir dessous
    for p in pieces:
        if p.nom in os.environ['CACHER'].split(','):
            for ob in p.detail + [p.leger]:
                bpy.data.objects.remove(ob)
    pieces = [p for p in pieces if p.nom not in os.environ['CACHER'].split(',')]
VUES = [('trois', (-2.6, -4.6, 1.35), (0, 0, 0.96), 70, 760, 1100), ('face', (0, -5.2, 1.2), (0, 0, 0.96), 70, 760, 1100), ('dos', (2.6, 4.6, 1.45), (0, 0, 0.96), 70, 760, 1100)]
if os.environ.get('ARGILE'):  # aperçu des formes seules
    m = Matiere('argile')
    argile = m.finir(m.mel((0.55, 0.55, 0.55), (0.70, 0.12, 0.10), m.attr('revers').seuil(0.35, 0.65)), 0.55)
    matieres = lambda P: {p.nom: argile for p in pieces}
if COSTUME:
    VUES = [('face', (0, -3.4, 1.42), (0, 0, 1.30), 85, 640, 800), ('trois', (-1.9, -2.9, 1.52), (0, 0, 1.30), 85, 640, 800), ('dos', (1.7, 3.0, 1.60), (0, 0, 1.30), 85, 640, 800), ('poignet', (0.95, -0.95, 1.75), (0.50, -0.17, 1.22), 85, 640, 800), ('bobine', (0.75, 1.25, 1.75), (0, 0.13, 1.47), 85, 640, 800), ('hanche', (-1.5, -1.3, 1.25), (-0.05, 0, 1.06), 95, 640, 640), ('hanches', (0, -2.0, 1.2), (0, 0, 1.06), 95, 640, 640), ('reins', (1.2, 1.6, 1.25), (0, 0, 1.06), 95, 640, 640), ('torse', (0, -2.2, 1.50), (0, 0, 1.40), 110, 800, 800), ('torse3', (-1.3, -1.8, 1.55), (0, 0, 1.40), 110, 800, 800)]
if 'buste' in sys.argv:
    VUES = [('buste', (-1.0, -2.3, 1.62), (0.0, -0.05, 1.42), 85, 900, 900), ('gros', (-0.35, -1.45, 1.66), (0.0, -0.08, 1.53), 95, 900, 900)]
if APERCU or COSTUME or 'buste' in sys.argv:
    apercu('tesla', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], [v for v in VUES if v[0] in sys.argv] or VUES)
    sys.exit()

# ---------- jeu : poings, mains ouvertes, visage ----------
infos = dict(semelle=round(float(-points(chaussures)[:, 2].min()), 4), mains={}, bobine={}, poignets={})
for c, s_ in COTES:
    m = tenues.repere_main(C, c)
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.075)
    place = lambda q: jeu(np.array([q]) * [s_, 1, 1])[0].round(4).tolist()
    infos['poignets'][c] = dict(boules=[place(q) for q in utiles['poignet']['boules']], contact=place(utiles['poignet']['contact']), ampoule=place(utiles['poignet']['ampoule']))
place = lambda q: jeu(np.array([q], float))[0].round(4).tolist()
infos['bobine'] = {k: place(q) if np.ndim(q) == 1 else [place(x) for x in q] for k, q in utiles['bobine'].items()}
accroches = {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01', 'dents': DENTS}
SOURIRE = {'mouth-corner-puller': 0.60, 'mouth-part-later': 0.10, 'mouth-upward-retraction': 0.05, 'eye-left-slit': 0.25, 'eye-right-slit': 0.25}
morphes = {k: (lambda d, f=f: f(dict(d, ids=dent_de[d['ids']]) if d['nom'] == 'dents' else d)) for k, f in expressions_visage(C, ids, accroches, ('moustache',), {'sourire': SOURIRE}).items()}


def forme_main(delta):
    return lambda d: delta[d['ids']] if d['nom'] == 'mains' else np.zeros((len(d['p']), 3))


for nom in ('ouverte', 'pince'):  # au repos, les poings sont fermés ; les textures sont cuites mains ouvertes
    for c in 'GD':
        morphes[nom + c] = forme_main((FORMES[nom, c] - FORMES['poing', c])[m_ids])

if 'mains' in sys.argv:  # aperçu des formes de la main
    poser(pieces, matieres(PALETTES['couleur']))
    eclairage(1.0, 0.35)
    for ob in m_detail if isinstance(m_detail, list) else [m_detail]:
        ob.hide_render = True
    habiller(m_leger, matiere('peau-simple', (0.45, 0.28, 0.19), 0.4))
    m_leger.modifiers.new('lisse', 'SUBSURF').render_levels = 2
    for p in pieces:
        if p.nom != 'mains':
            p.leger.hide_render = True
    centre, repos = j['mainG'] + POIGNET[2] * 0.06, points(m_leger)
    for nom in MAINS:
        deplacer(m_leger, repos + FORMES[nom, 'G'][m_ids])
        for k, d in enumerate(((0.1, -0.5, 0.25), (0.45, 0.1, 0.25), (0.05, 0.45, 0.3), (-0.2, -0.35, -0.42))):
            if bpy.context.scene.camera:
                bpy.data.objects.remove(bpy.context.scene.camera)
            camera(centre + np.array(d), centre, 85)
            rendre(SORTIE + f'mains-{nom}-{k}.png', 360, 360, 12)
    sys.exit()

print('triangles', {p.nom: sum(len(f.vertices) - 2 for f in p.leger.data.polygons) for p in pieces + poils_p}, sum(sum(len(f.vertices) - 2 for f in p.leger.data.polygons) for p in pieces + poils_p))
for p in poils_p:
    p.leger.hide_render = True  # mèches et moustache laisseraient des ombres noires sous elles
fabriquer('tesla', C, pieces, poils_p, matieres, PALETTES, infos, morphes, blessures.tesla,
          avant_export=lambda: deplacer(m_leger, points(m_leger) + (FORMES['poing', 'G'] + FORMES['poing', 'D'])[m_ids]))
