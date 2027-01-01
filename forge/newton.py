"""Isaac Newton, vers cinquante ans : long manteau sombre du XVIIe siècle aux larges parements, gilet boutonné, cravate blanche, culotte aux genoux, bas blancs et souliers à boucles.
Hommage : visage modelé à la main pour l'évoquer, sans photo ni relevé (voir visages.py).
usage : python newton.py [apercu | visage | costume | buste | mains] [variante] [petit] [simuler | simuler-veste | simuler-culotte] [export]"""
from civils import *
from poses import plier, unite
from appareils import *
from mathutils import noise
import blessures
import visages

vider()
F = visages.NEWTON
F['expressions'] = 'caucasian'
C = Corps(F)
j = C.j
PEAU = peaux.melange('peau-newton', *F['peau'])
RIDES = peaux.relief(PEAU, 'peau-newton-rides')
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
    # Pouce et index sous le menton : il réfléchit.
    'menton': ([(20, 38, 50), *PLIE[1:]], [(0.62, -0.38, 0.70), (0.52, -0.42, 0.74), (0.36, -0.44, 0.82)]),
}
FORMES = {(nom, c): plier(C, c, *MAINS[nom]) for nom in MAINS for c in 'GD'}

# ---------- peau : tête et mains ----------
A = j['tete'] + [0, 0.001, 0.0535]  # centre du crâne
# Limite entre la peau et les cheveux, selon la profondeur : le front haut, les tempes, l'oreille, la nuque.
PROFONDEUR = [-0.165, -0.150, -0.140, -0.130, -0.120, -0.110, -0.100, -0.090, -0.080, -0.070, -0.060, -0.046, -0.030, -0.016, 0.005, 0.025, 0.060]
LISIERE = (np.array(PROFONDEUR), np.array([1.880, 1.866, 1.856, 1.846, 1.834, 1.818, 1.798, 1.778, 1.756, 1.742, 1.772, 1.778, 1.750, 1.720, 1.694, 1.676, 1.668]))


def cheveux_ici(v):
    """Part de cheveux en chaque point, puis distance au bord du bas."""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    oreille = marche(0.0765, 0.0800, x) * marche(1.704, 1.712, z) * marche(1.782, 1.774, z) * marche(-0.070, -0.060, y) * marche(-0.014, -0.024, y)
    bord = z - np.interp(y, *LISIERE)
    return marche(-0.002, 0.003, bord) * (1 - oreille), bord


def volume_cheveux(v, masque, bord):
    """Épaisseur de la chevelure sous les mèches, en mètres ; la raie, au milieu, reste creuse."""
    rond = np.sqrt(1 - (1 - np.clip(bord / 0.034, 0, 1)) ** 2)
    raie = np.exp(-(v[:, 0] / 0.005) ** 2) * marche(1.80, 1.84, v[:, 2]) * marche(0.03, 0.0, v[:, 1])
    return masque * (0.0004 + 0.0090 * rond * (1 - 0.9 * raie))


def decor_tete(v, w, n):
    """Cheveux, lèvres, sourcils et rides d'un homme de cinquante ans, rasé de près."""
    x, y, z = v.T
    ax = np.abs(x)
    masque, bord = cheveux_ici(v)
    masque = masque * np.clip(w[:, INDICE['tete']] + w[:, INDICE['cou']], 0, 1)
    devant = marche(-0.075, -0.100, y)
    f, lat = np.stack([x, z], 1), np.stack([ax, z], 1)
    front = sum(k * ligne(f, [(-0.054, h - 0.005), (-0.034, h), (-0.014, h + 0.0015), (0.002, h + 0.0005), (0.018, h + 0.002), (0.036, h), (0.054, h - 0.005)], 0.0012)
                for h, k in ((1.8040, 0.70), (1.8150, 1.0), (1.8265, 0.9), (1.8385, 0.55)))
    pattes = sum(ligne(lat, pts, 0.0010) for pts in ([(0.0490, 1.7690), (0.0570, 1.7760), (0.0650, 1.7820)], [(0.0495, 1.7665), (0.0600, 1.7685), (0.0690, 1.7710)], [(0.0490, 1.7635), (0.0590, 1.7600), (0.0670, 1.7545)]))
    cernes = sum(k * ligne(lat, pts, 0.0013) for k, pts in ((1.0, [(0.0145, 1.7560), (0.0215, 1.7485), (0.0315, 1.7455), (0.0425, 1.7495)]), (0.7, [(0.0175, 1.7480), (0.0265, 1.7395), (0.0375, 1.7400)])))
    glabelle = ligne(lat, [(0.0060, 1.7760), (0.0072, 1.7920)], 0.0012)
    sillon = ligne(lat, [(0.0220, 1.7180), (0.0290, 1.7080), (0.0365, 1.6980)], 0.0016)
    joue = sum(ligne(lat, pts, 0.0011) for pts in ([(0.0480, 1.7120), (0.0530, 1.7000)], [(0.0560, 1.7230), (0.0610, 1.7110)]))
    rides = devant * (front + 0.8 * pattes + 0.9 * cernes + 0.9 * glabelle + 0.9 * sillon + 0.45 * joue)
    levres = np.exp(-((ax / 0.0270) ** 4 + ((z - 1.6880 - 0.0020 * (ax / 0.026) ** 2) / 0.0092) ** 4)) * marche(-0.120, -0.130, y)
    poches = np.exp(-(((ax - 0.031) / 0.0155) ** 2 + ((z - 1.7515) / 0.0055) ** 2)) * devant
    # L'ombre d'une barbe rasée, à peine visible.
    rasee = marche(1.722, 1.700, z + 0.10 * (ax - 0.03)) * marche(1.600, 1.630, z) * marche(-0.055, -0.085, y) * (1 - levres)
    q = v - A
    r = np.hypot(q[:, 0], q[:, 2]).clip(1e-4)
    h = volume_cheveux(v, masque, bord) - 0.00075 * np.clip(rides, 0, 1.2) * (1 - masque) + 0.0006 * poches
    return dict(cheveux=masque, bord=bord, levres=levres, rides=np.clip(rides, 0, 1) * 0.75, sourcil=sourcils_peints(C, v, 1.752, 1.822), moustache=np.zeros(len(v)), rasee=rasee * 0.35,
                main=np.zeros(len(v)), tx=q[:, 0] / r, tz=q[:, 2] / r, relief=h)


def decor_mains(v, w, n):
    ve = muscles.veines(C, v, n, w, 1.15)
    zeros = np.zeros(len(v))
    return dict(cheveux=zeros, bord=zeros - 1, main=zeros + 1, veine=np.clip(ve / 0.0014, 0, 1), relief=ve)


tete_ = (C.centres[:, 2] > 1.582) & (np.abs(C.centres[:, 0]) < 0.115)
leger, detail, W, ids = detailler(C, tete_, 'peau', 3, 0.30, 0.6, decor=decor_tete)
deplacer(leger, points(leger) + normales_ob(leger) * volume_cheveux(C.v[ids], *cheveux_ici(C.v[ids]))[:, None])
yeux, dents = yeux_et_dents(C)
dit('tête', len(leger.data.polygons))

# ---------- cheveux et sourcils ----------
oreilles = (np.abs(C.centres[:, 0]) > 0.0775) & (C.centres[:, 2] > 1.700) & (C.centres[:, 2] < 1.786)
coiffe = BVHTree.FromPolygons(points(leger).tolist(), [list(p.vertices) for p, o in zip(leger.data.polygons, oreilles[tete_]) if not o])
SOMBRE, CLAIR, GRIS = (56, 43, 34), (112, 91, 72), (158, 147, 134)
P2 = {} if COSTUME else poils.atlas(SORTIE + 'newton-poils.png', 1024, {
    'meche': (poils.brins(300, 716, 330, 71, SOMBRE, CLAIR, epaisseur=(0.8, 1.7), effile=0.40, ondule=0.08, contraste=0.34, regroupe=0.40, flou=0.75, depart=0.14, gris=(GRIS, 0.16)), (0.0, 0.0, 0.29, 0.70)),
    'onde': (poils.brins(300, 716, 300, 73, SOMBRE, (121, 99, 79), epaisseur=(0.8, 1.7), effile=0.35, ondule=0.13, contraste=0.34, regroupe=0.50, flou=0.80, depart=0.12, gris=(GRIS, 0.20)), (0.30, 0.0, 0.29, 0.70)),
    'boucle': (poils.brins(204, 716, 84, 75, (64, 50, 39), (130, 108, 87), epaisseur=(0.8, 1.5), effile=0.35, ondule=0.20, contraste=0.30, regroupe=0.55, flou=0.95, depart=0.10, gris=(GRIS, 0.24)), (0.60, 0.0, 0.20, 0.70)),
    'sourcils': (poils.teinter(Image.open(TEX + F['sourcils'] + '.png'), (72, 57, 46)), (0.0, 0.73, 0.5, 0.25)),
    'cils': (poils.teinter(Image.open(TEX + 'eyelashes_eyelashes01.png'), (52, 42, 36)), (0.52, 0.73, 0.46, 0.23)),
})
SOUS_OREILLE = 1.735  # plus bas, les mèches quittent le crâne et tombent


def chevelure():
    """De longues mèches partagées par une raie. Elles suivent le crâne jusqu'aux oreilles, puis retombent en ondulant jusqu'aux épaules.
    Des voisines ondulent ensemble : elles forment de larges boucles."""
    alea, rubans = np.random.default_rng(23), []
    semeur = Coiffure(coiffe, A, None, P2, alea)
    corps_ = C.arbre

    def pente(p):
        """Du milieu vers les côtés, un peu en arrière ; sur la nuque, droit vers le bas."""
        x, y, z = p - A
        nuque = marche(0.030, 0.080, y)
        s = np.sign(x) if abs(x) > 1e-4 else alea.choice([-1, 1])
        dessus = marche(0.030, 0.085, z)
        cote = np.array([s * (0.35 + 0.9 * dessus), np.interp(y, [-0.09, -0.03, 0.04], [0.62, 0.45, 0.30]), -1.0 + 0.5 * dessus])
        return unite(cote * (1 - nuque) + np.array([x * 2.0, 0.25, -1.0]) * nuque)

    def meche(p, large, couche, case, bout, libre):
        pas, n = 0.0165, np.array(coiffe.find_nearest(Vector(p))[1])
        phase = 4.0 * noise.noise(Vector(p * 7)) + alea.uniform(-0.30, 0.30)
        onde, longueur_onde = 0.0185 * libre * alea.uniform(0.7, 1.3), alea.uniform(0.125, 0.150)
        fin = bout + alea.uniform(-0.030, 0.022)
        d, q, l, chemin, dehors = pente(p), np.array(p), 0.0, [p - n * 0.0015], [n]
        while l < 0.48 and q[2] > fin:
            f = pente(q)
            tombe = marche(SOUS_OREILLE + 0.030, SOUS_OREILLE - 0.030, np.array(q[2]))
            f = unite(f * (1 - tombe) + np.array([q[0] * 0.8, (q[1] + 0.02) * 0.8, -1.0]) * tombe)
            d = unite(d * 0.60 + f * 0.40)
            avant = q
            q = q + d * pas
            l += pas
            # Jamais dans le crâne, le cou ni l'étoffe du manteau ; près de la racine, tout contre la tête.
            for arbre, marge in ((coiffe, (0.004 + couche) * marche(0.0, 0.055, np.array(l)) + 0.0015), (corps_, 0.010 + couche * 0.9 + 0.012 * marche(1.63, 1.57, np.array(q[2])))):
                lieu, m, _, loin = arbre.find_nearest(Vector(q))
                lieu, m = np.array(lieu), np.array(m)
                h = (q - lieu) @ m
                if h < marge or (arbre is coiffe and tombe < 0.5):  # sur le crâne, elle reste peignée tout contre
                    q = q + m * (marge - h)
                    n = unite(n * 0.5 + m * 0.5)
                    d = unite(d - m * (d @ m) * 0.9)
            # Plus bas, la masse garde la largeur de la tête.
            large_ = np.hypot(q[0], q[1] + 0.030)
            trop = large_ - float(np.interp(q[2], [1.52, 1.60, 1.68, 1.75], [0.158, 0.142, 0.122, 0.108])) - couche
            if trop > 0 and tombe > 0.3:
                q[:2] -= np.array([q[0], q[1] + 0.030]) / large_ * trop * 0.7
            if tombe > 0.95 and avant[2] - q[2] < 0.45 * pas:  # posée sur l'épaule, elle s'arrête là
                break
            rond = unite(np.array([q[0], q[1] + 0.030, 0.0]))  # dehors, une fois les mèches libres
            n = unite(n * (1 - 0.6 * tombe) + rond * 0.6 * tombe)
            cote = unite(np.cross(d, n))
            vague = marche(0.05, 0.20, np.array(l)) * onde * (0.30 + 0.70 * tombe)
            chemin.append(q + cote * math.sin(phase + l / longueur_onde * 6.283) * vague * 1.25 + n * math.cos(phase + l / longueur_onde * 6.283) * vague * 0.7)
            dehors.append(n)
        # Adouci, puis redécoupé en moins de segments.
        chemin, dehors = np.array(chemin), np.array(dehors)
        suite = np.stack([np.arange(len(chemin) - 1), np.arange(1, len(chemin))], 1)
        bouts = np.isin(np.arange(len(chemin)), (0, len(chemin) - 1)) * 1.0
        chemin, dehors = lisser(chemin, suite, 2, 0.5, bouts), lisser(dehors, suite, 4, 0.5)
        ou, garde = np.linspace(0, len(chemin) - 1, max(5, round(l / 0.024))), np.arange(len(chemin))
        chemin, dehors = (np.stack([np.interp(ou, garde, q_[:, k_]) for k_ in range(3)], 1) for q_ in (chemin, dehors))
        # Le visage reste dégagé : rien ne passe devant les joues.
        k = (chemin[:, 2] < 1.80) & (chemin[:, 2] > 1.625)
        recul = np.interp(np.abs(chemin[:, 0]), [0.060, 0.085, 0.110], [-0.052, -0.068, -0.082])
        chemin[k, 1] = np.maximum(chemin[k, 1], recul[k])
        # Une mèche qui traverse le front, ou qui se plie d'un coup, est écartée.
        if any(h_ < 0.015 and lieu[1] < A[1] - 0.06 and lieu[2] > 1.70 and cheveux_ici(np.array(lieu)[None])[0] < 0.2 for lieu, _, _, h_ in map(coiffe.find_nearest, map(Vector, chemin[1:]))):
            return
        allure = np.diff(chemin, axis=0)
        allure /= np.linalg.norm(allure, axis=1, keepdims=True) + 1e-9
        if (allure[1:] * allure[:-1]).sum(1).min() < 0.45:
            return
        t = np.linspace(0, 1, len(chemin))
        largeurs = large * alea.uniform(0.8, 1.25) * np.interp(t, [0, 0.10, 0.75, 1], [0.70, 1.0, 0.95, 0.42])
        rubans.append(poils.ruban(chemin, dehors, largeurs, P2[case], 0.13, 1))
    masque = lambda q: cheveux_ici(q)[0] > 0.5
    bas = lambda q: float(np.interp(q[1] - A[1], [-0.08, 0.0, 0.08], [1.545, 1.575, 1.520]))
    for nombre, large, couche, case, libre in ((340, 0.0320, 0.003, 'meche', 0.7), (290, 0.0290, 0.009, 'onde', 1.0), (210, 0.0240, 0.014, 'onde', 1.3), (90, 0.0180, 0.018, 'boucle', 1.6)):
        for p in semeur.semis(nombre, masque):
            meche(p, large, couche, case, bas(p), libre)
    for p in semeur.rangee(-0.005, 0.005, 60, (-0.145, 0.02), 1.95):  # de part et d'autre de la raie
        if masque(p[None])[0]:
            meche(p, 0.0220, 0.006, 'meche', bas(p), 0.8)
    ob = poils.assembler(rubans, 'meches')
    # Éclairée comme une seule masse, et non mèche par mèche.
    q, nn = points(ob), normales_ob(ob)
    galbe = q - (A - [0, 0, 0.03])
    galbe[:, 2] *= marche(1.66, 1.80, q[:, 2])
    galbe /= np.linalg.norm(galbe, axis=1, keepdims=True)
    nn *= np.sign((nn * galbe).sum(1, keepdims=True))
    nn = nn * 0.45 + galbe * 0.55
    ob.data.normals_split_custom_set_from_vertices((nn / np.linalg.norm(nn, axis=1, keepdims=True)).tolist())
    return ob


objs = [] if COSTUME else [chevelure(), *poils_du_visage(C, P2)]
dit('cheveux', {o.name: len(o.data.polygons) for o in objs})


def poids_poils(ob):
    """La chevelure suit la tête ; son bout, posé sur les épaules, la suit moins."""
    if ob.name != 'meches':
        return seul(ob, tete=1)
    libre = marche(1.68, 1.54, points(ob)[:, 2]) * 0.62
    return melanger_poids(tete=1 - libre, torse=libre)


pieces = [
    Piece('peau', detail, leger, W, densite=2.0, peau=1 - 0.9 * cheveux_ici(C.v[ids])[0], uv_source=True, saillie=0.010),
    Piece('yeux', copie(yeux, 'yeux-detail'), yeux, seul(yeux, tete=1), 1.9, peau=0.35, uv_source=True, saillie=0.002, ombre=0.6),
    Piece('dents', copie(dents, 'dents-detail'), dents, seul(dents, tete=1), 0.8, peau=0, uv_source=True, saillie=0.002, ombre=0.3),
]
poils_p = [Piece(o.name, o, o, poids_poils(o)) for o in objs]
dent_de = alleger_dents(dents)
pieces[2].poids = seul(dents, tete=1)


# ---------- costume ----------
COUTURE = 1.118  # taille du manteau ; plus bas, ses pans sont une étoffe animée par le jeu
costume = Costume(C, 'newton')
costume.decoudre('devant_d', 'devant_g')
# Bord de chaque devant selon la hauteur (angle depuis le milieu, en radians), et où il va quand la veste s'ouvre.
BORD_Z = [COUTURE, 1.26, 1.32, 1.40, 1.50, 1.58]
BORDS = {'devant_g': [-0.10, -0.08, -0.02, 0.07, 0.29, 0.67], 'devant_d': [0.11, 0.10, 0.01, 0.09, 0.29, 0.67]}
OUVERT = [0.50, 0.44, 0.40, 0.36, 0.43, 0.67]


def reculer_manches(ob):
    """Les manches, un peu resserrées, laissent voir la manchette."""
    v = points(ob)
    for c, s_ in COTES:
        m = tenues.repere_main(C, c)[2]
        k = np.flatnonzero((v[:, 0] * s_ > 0.28) & (v[:, 2] < 1.45))
        q = v[k] - j['main' + c]
        t = q @ m
        rad = q - t[:, None] * m
        avance = marche(-0.215, 0.02, t)
        v[k] = j['main' + c] + (t - 0.012 * avance)[:, None] * m + rad * (1 - 0.06 * marche(-0.20, -0.03, t))[:, None]
    deplacer(ob, v)


def tailler_veste():
    ob = costume.morceaux(['devant_g', 'devant_d', 'dos', 'manches', 'boutons_manches', 'bouton_devant', 'poignets'], 'veste', costume.hauteurs(np.mean) > COUTURE)
    attribut(ob, 'devant_g', np.maximum(lire_attribut(ob, 'devant_g'), lire_attribut(ob, 'bouton_devant')))
    attribut(ob, 'boutons_manches', np.maximum(lire_attribut(ob, 'boutons_manches'), lire_attribut(ob, 'bouton_devant')))
    v = points(ob)
    bas = tenues.bords(ob) & (v[:, 2] < COUTURE + 0.022) & (np.abs(v[:, 0]) < 0.30)
    v[bas, 2] = COUTURE
    deplacer(ob, lisser(v, voisins(ob), 2, 0.4, 1 - marche(COUTURE + 0.03, COUTURE, v[:, 2]) * (np.abs(v[:, 0]) < 0.30) * ~bas))
    costume.ouvrir(ob, BORD_Z, BORDS, OUVERT, 1.585, 1.33)
    costume.serrer(ob, 1.24, COUTURE - 0.001, 0.0215)  # taille marquée
    reculer_manches(ob)
    return ob


# Gilet et plastron de chemise : la peau du buste, lissée et écartée.
OUVERTURE = (np.array([1.500, 1.53, 1.57, 1.62]), np.array([0.0, 0.020, 0.040, 0.060]))  # demi-largeur du col du gilet, selon la hauteur
BOUTONS = [1.470 - 0.040 * i for i in range(12)]
POCHES = (((0.060, 1.092), (0.124, 1.100)),)


def bas_gilet(x, y):
    """Bas du gilet : droit, un peu fendu devant ; ses pans passent sous le manteau."""
    devant = np.interp(np.abs(x), [0.0, 0.010, 0.030, 0.25], [1.030, 1.000, 0.990, 0.990])
    return devant + (1.000 - devant) * marche(-0.02, 0.03, y)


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
    revers = gilet * marche(0.0075, 0.0060, d) * marche(1.490, 1.500, z)  # un galon le long de l'encolure
    milieu = np.exp(-(((x + 0.0085) / 0.0010) ** 2)) * marche(1.502, 1.496, z) * gilet  # bord du devant gauche, qui croise sur le droit
    boutons = np.max([marche(0.0068, 0.0058, np.hypot(x, z - h)) for h in BOUTONS], 0) * marche(0, -0.03, y)
    boutonnieres = np.max([ligne(np.stack([x, z], 1), [(-0.0065, h), (0.010, h)], 0.0008) for h in BOUTONS], 0)
    poches = np.max([ligne(lat, p, 0.0045) for p in POCHES], 0) * gilet * marche(0, -0.02, y)
    plis_c = (1 - gilet) * np.sin(ax * 720) * marche(0.006, 0.010, ax)  # plastron finement plissé
    tire = np.sin(z * 210 + 4 * np.sin(ax * 38)) * np.exp(-((ax - 0.05) / 0.045) ** 2) * gilet
    h = 0.0008 * revers - 0.0008 * milieu + 0.0026 * boutons * gilet - 0.0005 * boutonnieres * (1 - boutons) + 0.0011 * poches + 0.00035 * plis_c + 0.0005 * tire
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
        aise = r_[k] - costume.distance(ang[k], v[k, 2])
        r_[k] = costume.distance(ang[k], z[k]) + aise + np.maximum(0, 0.0105 - aise) * marche(1.16, 1.10, z[k])
        # Sous la veste, l'emmanchure se creuse : elle percerait l'étoffe dès que le bras recule.
        r_ -= 0.018 * marche(0.100, 0.135, np.abs(v[:, 0])) * marche(1.20, 1.27, z)
        deplacer(ob, np.stack([np.sin(ang) * r_, 0.012 - np.cos(ang) * r_, z], 1))
    return leger_, detail_, lisser_poids(leger_, w_, 3)


# La cravate fait deux fois le tour du cou, qui penche en avant.
COL_O, COL_INCLINE, COL_HAUT = np.array([0, -0.034, 1.606]), math.radians(19), 0.050
COL_E = np.array([X, [0, math.cos(COL_INCLINE), math.sin(COL_INCLINE)], [0, -math.sin(COL_INCLINE), math.cos(COL_INCLINE)]])  # côté, arrière, haut


def tour_de_cou(fin):
    """Le linge enroulé autour du cou : une bande molle, plissée en travers."""
    nu, nv = (24, 200) if fin else (4, 34)
    monde = lambda a, r, h: COL_O + (np.sin(a) * r)[..., None] * COL_E[0] - (np.cos(a) * r)[..., None] * COL_E[1] + (h * np.ones_like(a))[..., None] * COL_E[2]
    ang = np.linspace(0, 2 * np.pi, nv)
    rs = np.max([[C.arbre.ray_cast(Vector(COL_O + COL_E[2] * h), Vector(COL_E[0] * math.sin(a) - COL_E[1] * math.cos(a)), 0.3)[3] or 0.06 for a in ang] for h in (0.008, 0.020, 0.032, 0.046)], 0)
    rs = np.minimum(rs, 0.0735)
    rs[-1] = rs[0]
    rs = lisser(rs[:, None], np.stack([np.arange(nv - 1), np.arange(1, nv)], 1), 60 if fin else 3, 0.5)[:, 0] + 0.0045
    rs[[0, -1]] = (rs[0] + rs[-1]) / 2
    rang = []
    for u in np.linspace(0, 1, nu):
        bombe = 0.0055 * math.sin(math.pi * u) ** 0.6
        pli = (0.0011 * np.sin(u * 27 + 1.6 * np.sin(ang * 2)) * math.sin(math.pi * u)) if fin else 0
        rang.append(monde(ang, rs + bombe + pli, COL_HAUT * u - 0.004))
    rang.append(monde(ang, rs - 0.0030, COL_HAUT - 0.010))  # le bord se retourne vers le cou
    v = np.array(rang)
    f = np.array([[i * nv + k, i * nv + k + 1, (i + 1) * nv + k + 1, (i + 1) * nv + k] for i in range(len(v) - 1) for k in range(nv - 1)])
    ob = maillage('col' + ('' if fin else '-leger'), v.reshape(-1, 3), np.full(len(f), 4), f.ravel())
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
    """Cravate de linon blanc : nouée sous le menton, deux pans plissés retombent par-dessus le gilet, bordés de dentelle."""
    zs, xs = np.linspace(1.340, 1.625, 30), np.linspace(-0.060, 0.060, 17)
    arbre = BVHTree.FromPolygons(points(gilet).tolist(), [list(p.vertices) for p in gilet.data.polygons])
    g = np.empty((len(zs), len(xs)))
    for i, z in enumerate(zs):
        for k, x in enumerate(xs):
            l = arbre.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)))[0]
            g[i, k] = l.y if l is not None else np.nan
    for i in np.flatnonzero(np.isnan(g).any(1)):  # au-dessus du col du plastron : le cou
        g[i] = costume.devant(xs, np.full(len(xs), zs[i])) - 0.006
    g = lisser(g.reshape(-1, 1), grille_voisins(*g.shape), 8, 0.5).reshape(g.shape)

    def fond(x, z):
        i, k = np.interp(z, zs, np.arange(len(zs))), np.interp(x, xs, np.arange(len(xs)))
        a, b = i.astype(int).clip(0, len(zs) - 2), k.astype(int).clip(0, len(xs) - 2)
        u, t = i - a, k - b
        return (g[a, b] * (1 - u) * (1 - t) + g[a + 1, b] * u * (1 - t) + g[a, b + 1] * (1 - u) * t + g[a + 1, b + 1] * u * t)
    yn = float(fond(np.array([0.0]), np.array([1.600]))[0])

    def f(q):
        x, y, z = q.T
        tout = []
        for centre, bas, decale, phase in ((0.007, 1.372, 0.0, 0.0), (-0.009, 1.398, 0.0052, 1.7)):  # le pan du dessous, puis celui du dessus
            demi = np.interp(z, [bas, 1.45, 1.54, 1.585, 1.60], [0.0400, 0.0340, 0.0210, 0.0120, 0.0110])
            u = (x - centre * marche(1.58, 1.50, z)) / demi
            plis_ = 0.0026 * np.sin(u * 7.5 + phase) * marche(1.60, 1.53, z)
            milieu = fond(x, z) - 0.0060 - decale - 0.0045 * (1 - u.clip(-1, 1) ** 2) - plis_
            feston = 0.0022 * np.abs(np.sin(u * 11 + phase))
            tout.append(np.maximum(np.maximum((np.abs(u) - 1) * demi, np.abs(y - milieu) - 0.0024), np.maximum(z - 1.592, bas + feston - z)) - 0.0008)
        noeud = ellipsoide(q, (0, yn - 0.0165, 1.5940), (0.0210, 0.0135, 0.0165))
        return union(np.minimum(*tout), noeud, 0.0040)
    fin = surface(f, [-0.056, np.nanmin(g) - 0.034, 1.362], [0.056, yn + 0.012, 1.618], 0.0016, 'cravate')
    deplacer(fin, lisser(points(fin), voisins(fin), 2, 0.5))
    leger_ = copie(fin, 'cravate-leger')
    modifier(leger_, 'DECIMATE', ratio=520 / len(fin.data.polygons))
    leger_.data.polygons.foreach_set('use_smooth', np.ones(len(leger_.data.polygons), bool))
    return fin, leger_


# ---------- culotte, bas, parements ----------
GENOU = float(j['tibiaG'][2]) - 0.035  # bas de la culotte, serrée sous le genou


def tailler_culotte():
    ob = costume.morceaux(['pantalon'], 'culotte', (costume.hauteurs(np.max) < 1.085) & (costume.hauteurs(np.mean) > GENOU))
    v = points(ob)
    bas = tenues.bords(ob) & (v[:, 2] < GENOU + 0.06)
    v[bas, 2] = GENOU
    v = lisser(v, voisins(ob), 2, 0.4, 1 - marche(GENOU + 0.05, GENOU, v[:, 2]) * ~bas)
    deplacer(ob, v)
    return ob


def serrer_genoux(ob):
    """La culotte bouffe un peu, puis se resserre sur le bas, sous le genou."""
    v = points(ob)
    k = np.flatnonzero(v[:, 2] < GENOU + 0.13)
    for i in k:
        l, n, _, _ = C.arbre.find_nearest(Vector(v[i]))
        l, n = np.array(l), np.array(n)
        ecart_ = float(np.interp(v[i, 2], [GENOU, GENOU + 0.030, GENOU + 0.075, GENOU + 0.13], [0.0060, 0.0085, 0.0200, 0.0260]))
        t = float(marche(GENOU + 0.13, GENOU + 0.05, v[i, 2]))
        cible = l + n * ecart_
        v[i, :2] += (cible - v[i])[:2] * t
    deplacer(ob, lisser(v, voisins(ob), 2, 0.4, marche(GENOU + 0.01, GENOU + 0.004, v[:, 2])))


def decor_bas(v, w, n):
    """Bas de soie tricotés : des côtes très fines, quelques plis à la cheville."""
    plis_ = np.sin(v[:, 2] * 230 + 3 * np.sin(v[:, 0] * 60)) * marche(0.190, 0.120, v[:, 2])
    return dict(relief=0.0004 * plis_)


def parement(fin, cote):
    """Large revers de manche, évasé vers le coude et maintenu par trois boutons ; il passe par-dessus la manche."""
    s_ = dict(COTES)[cote]
    pouce, dos, m = tenues.repere_main(C, cote)
    o = j['main' + cote]
    manche = BVHTree.FromPolygons(points(veste).tolist(), [list(p.vertices) for p in veste.data.polygons])
    nu, nv = (22, 120) if fin else (5, 20)
    t = np.concatenate([np.linspace(-0.032, -0.150, nu), [-0.151, -0.146]])
    an = np.linspace(0, 2 * np.pi, nv, endpoint=False)
    d = np.cos(an)[:, None] * pouce + np.sin(an)[:, None] * dos
    r0 = []
    for h in (-0.040, -0.075, -0.110, -0.145):
        centre = o + m * h
        r0.append([(Vector(centre) - manche.ray_cast(Vector(centre + q * 0.16), Vector(-q), 0.16)[0]).length if manche.ray_cast(Vector(centre + q * 0.16), Vector(-q), 0.16)[0] else 0.045 for q in d])
    r0 = np.array(r0)
    r0 = np.minimum(r0, np.median(r0, 1)[:, None] * 1.35)
    rang = []
    for i, h in enumerate(t):
        r = np.array([np.interp(-h, [0.040, 0.075, 0.110, 0.145], r0[:, k]) for k in range(nv)])
        evase = np.interp(-h, [0.032, 0.150], [0.0050, 0.0190])
        r = r + evase - (0.0100 if i == len(t) - 1 else 0.0)
        rang.append(o + m * h + d * r[:, None])
    v = np.array(rang)
    k = np.arange(nv)
    f = np.concatenate([np.stack([i * nv + k, (i + 1) * nv + k, (i + 1) * nv + (k + 1) % nv, i * nv + (k + 1) % nv], 1) for i in range(len(v) - 1)])
    ob = maillage(f'parement{cote}' + ('' if fin else '-leger'), v.reshape(-1, 3), np.full(len(f), 4), f.ravel())
    return tenues.orienter_dehors(ob, o - m * 0.09)


def manchette(fin, cote):
    """La chemise, ample, dépasse de la manche : un volant de dentelle autour du poignet."""
    pouce, dos, m = tenues.repere_main(C, cote)
    o = j['main' + cote]
    nu, nv = (16, 200) if fin else (4, 28)
    an = np.linspace(0, 2 * np.pi, nv, endpoint=False)
    d = np.cos(an)[:, None] * pouce + np.sin(an)[:, None] * dos
    rang = []
    for u in np.linspace(0, 1, nu):
        r = 0.0360 + 0.0150 * u ** 0.8 + 0.0042 * u * np.sin(an * 9 + 0.6)
        bord_ = (0.0030 * np.abs(np.sin(an * 16)) if fin else 0) * (u > 0.98)
        aplati = np.hypot(np.cos(an) * 1.06, np.sin(an) * 0.86)
        rang.append(o + m * (-0.052 + 0.062 * u + 0.004 * u * np.sin(an * 9))[:, None] + d * ((r - bord_) * aplati)[:, None])
    v = np.array(rang)
    k = np.arange(nv)
    f = np.concatenate([np.stack([i * nv + k, (i + 1) * nv + k, (i + 1) * nv + (k + 1) % nv, i * nv + (k + 1) % nv], 1) for i in range(len(v) - 1)])
    ob = tenues.orienter_dehors(maillage(f'manchette{cote}' + ('' if fin else '-leger'), v.reshape(-1, 3), np.full(len(f), 4), f.ravel()), o - m * 0.02)
    modifier(ob, 'SOLIDIFY', thickness=0.0012, offset=-1)
    return ob


def reunir(objs, nom):
    """Plusieurs maillages en un seul."""
    v, f, n = [], [], 0
    for ob in objs:
        v.append(points(ob))
        f += [[i + n for i in p.vertices] for p in ob.data.polygons]
        n += len(ob.data.vertices)
        bpy.data.objects.remove(ob)
    ob = maillage(nom, np.concatenate(v), np.array([len(p) for p in f]), np.concatenate([np.array(p) for p in f]))
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool))
    return ob


if not VISAGE:
    gil_l, gil_d, gil_w = tailler_gilet()
    dit('gilet', len(gil_l.data.polygons))
    veste = tailler_veste()
    vb = points(veste)
    epingle_veste = lambda v: np.clip(np.maximum.reduce([
        marche(1.40, 1.50, v[:, 2]) * (np.abs(v[:, 0]) < 0.30), marche(COUTURE + 0.03, COUTURE, v[:, 2]) * (np.abs(v[:, 0]) < 0.30),
        marche(0.478, 0.498, np.abs(v[:, 0])), 0.85 * marche(0.115, 0.085, np.abs(v[:, 0])) * (v[:, 1] < 0)]), 0.02, 1)
    ves_l, ves_w = costume.retomber(veste, 1, epingle_veste, lambda v: marche(COUTURE + 0.05, COUTURE + 0.004, v[:, 2]) * (np.abs(v[:, 0]) < 0.30), 0.006, True, 8, retrait=-0.035, pliure=0.55, raideur=15, masse=0.20)
    culotte = tailler_culotte()
    costume.serrer(culotte, 0.900, 1.010, 0.0040, 1.09)
    serrer_genoux(culotte)
    tenue_culotte = lambda v: np.maximum(marche(0.80, 0.945, v[:, 2]), marche(GENOU + 0.12, GENOU + 0.05, v[:, 2]))
    cul_l, cul_w = costume.retomber(culotte, 2, lambda v: np.maximum(marche(0.90, 0.95, v[:, 2]), marche(GENOU + 0.06, GENOU + 0.03, v[:, 2])), tenue_culotte, 0.0, False, 10, retrait=-0.018, pliure=0.30, raideur=14, masse=0.18)
    for ob in (veste, culotte):
        subdiviser(ob, 1)
    jambes_ = (part('tibiaG', 'tibiaD', 'cuisseVG', 'cuisseVD', 'piedG', 'piedD') > 0.5) & (C.centres[:, 2] < GENOU + 0.055) & (C.centres[:, 2] > 0.075)
    bas_l, bas_d, bas_w, _ = detailler(C, jambes_, 'bas', 2, 0.35, 0.4, 0.0022, 6, decor_bas)
    chaussures = chaussures_de_ville(C, 0.100)
    cha_d = copie(chaussures, 'chaussures-detail')
    subdiviser(cha_d, 2)
    modifier(chaussures, 'DECIMATE', ratio=0.5)
    cha_w = melanger_poids(**{'pied' + c: (points(chaussures)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    par_d, par_l = (reunir([parement(fin, c) for c, _ in COTES], 'parements' + ('' if fin else '-leger')) for fin in (True, False))
    man_d, man_l = (reunir([manchette(fin, c) for c, _ in COTES], 'manchettes' + ('' if fin else '-leger')) for fin in (True, False))
    par_w = melanger_poids(**{'avantV' + c: (points(par_l)[:, 0] * s > 0) * 1.0 for c, s in COTES})
    man_w = melanger_poids(**{k: x for c, s in COTES for k, x in {'avantV' + c: (points(man_l)[:, 0] * s > 0) * 0.55, 'main' + c: (points(man_l)[:, 0] * s > 0) * 0.45}.items()})
    col_d, col_l = tour_de_cou(True), tour_de_cou(False)
    cra_d, cra_l = cravate(gil_d)
    dit('costume', len(ves_l.data.polygons), len(cul_l.data.polygons), len(chaussures.data.polygons), len(col_l.data.polygons), len(cra_l.data.polygons))
    cou_w = lambda ob: lisser_poids(ob, C.poids_proches(points(ob)), 8)
    pieces += [
        Piece('gilet', gil_d, gil_l, gil_w, 1.15, uv_source=True, saillie=0.008),
        Piece('veste', veste, ves_l, ves_w, 1.0, uv_source=True, saillie=0.012),
        Piece('culotte', culotte, cul_l, cul_w, 0.65, uv_source=True, saillie=0.012),
        Piece('bas', bas_d, bas_l, bas_w, 0.55, uv_source=True, saillie=0.008),
        Piece('parements', par_d, par_l, par_w, 0.9, saillie=0.006),
        Piece('manchettes', man_d, man_l, man_w, 0.9, saillie=0.006),
        Piece('chaussures', cha_d, chaussures, cha_w, 0.55, uv_source=True, saillie=0.006),
        Piece('col', col_d, col_l, cou_w(col_l), 1.1, saillie=0.004),
        Piece('cravate', cra_d, cra_l, cou_w(cra_l), 1.3, saillie=0.005),
    ]

    # ---------- mains, boutons et boucles ----------
    m_leger, m_detail, m_W, m_ids = detailler(C, faces_mains(C, part), 'mains', 3, 0.40, 0.7, decor=decor_mains)
    pieces.append(Piece('mains', m_detail, m_leger, m_W, 1.05, peau=1, uv_source=True, saillie=0.006))
    arbre_de = lambda ob: BVHTree.FromPolygons(points(ob).tolist(), [list(p.vertices) for p in ob.data.polygons])
    etoffe, revers_, soulier = arbre_de(veste), arbre_de(par_d), arbre_de(cha_d)
    POIGNET = tenues.repere_main(C, 'G')
    noms_os = [n for n, _ in OS]

    def comme(ob, w):
        """Ce qui est posé sur une étoffe bouge avec elle."""
        def os_(v):
            p = tenues.poids_comme(ob, w, v)
            p /= p.sum(1, keepdims=True)
            return {n: c for n, c in zip(noms_os, p.T) if c.max() > 1e-4}
        return os_

    def bouton(a, q, n, r=0.0085):
        q, n = np.array(q), unite(np.array(n))
        a.tour([(0, -0.001), (r * 0.8, -0.001), (r, 0.0012), (r * 0.82, 0.0032), (0, 0.0042)], q, n, 9, 0.0005)

    def equiper(fin):
        a = Assemblage(fin)
        # Une longue rangée de boutons sur le devant gauche, leurs boutonnières sur le droit.
        a.ici('laiton', comme(ves_l, ves_w))
        for i, z in enumerate(np.linspace(1.150, 1.480, 8)):
            an_ = float(np.interp(z, BORD_Z, OUVERT)) + 0.13
            for s_ in (1, -1):
                q, n, _, _ = etoffe.ray_cast(Vector((math.sin(an_) * 0.5 * s_, 0.012 - math.cos(an_) * 0.5, z)), Vector((-math.sin(an_) * s_, math.cos(an_), 0)))
                if q is not None:
                    bouton(a, q, n)
        for c, s_ in COTES:
            pouce, dos, m = tenues.repere_main(C, c)
            a.ici('laiton', 'avantV' + c)
            for k in (-0.9, 0.0, 0.9):  # trois boutons sur chaque parement, du côté du coude
                d = unite(dos * math.cos(k) + pouce * math.sin(k) * -1)
                o = j['main' + c] - m * 0.128
                q, n, _, _ = revers_.ray_cast(Vector(o + d * 0.2), Vector(-d))
                if q is not None:
                    bouton(a, q, n, 0.0095)
            # Le soulier se ferme par une patte et une boucle carrée.
            a.ici('laiton', 'pied' + c)
            x = float(points(cha_d)[points(cha_d)[:, 0] * s_ > 0][:, 0].mean())
            y = float(j['pied' + c][1]) - 0.078
            q, n, _, _ = soulier.ray_cast(Vector((x, y, 0.3)), Vector((0, 0, -1)))
            if q is not None:
                q, n = np.array(q), np.array(n)
                t_ = unite(np.cross(X, n))
                boucle(a, q + n * 0.004, n, t_, 0.034, 0.015, 0.0026)
            # Et la culotte, sur le côté du genou.
            a.ici('laiton', 'tibia' + c)
            centre = j['tibia' + c] * [1, 1, 0] + [0, 0, GENOU + 0.014]
            d = np.array([s_ * 0.94, -0.34, 0])
            q, n, _, _ = arbre_de(culotte).ray_cast(Vector(centre + d * 0.2), Vector(-d), 0.25)
            if q is not None:
                boucle(a, np.array(q) + np.array(n) * 0.002, np.array(n), np.array([0, 0, 1.0]), 0.012, 0.0085, 0.0016)
        return a
    ap_l, ap_d = equiper(False).objets('-leger'), equiper(True).objets()
    pieces += [Piece(n, ap_d[n][0], ob, w, 0.9, 0, uv_source=True, saillie=0.004) for n, (ob, w) in ap_l.items()]
    dit('équipement', {n: len(ob.data.polygons) for n, (ob, _) in ap_l.items()})


# ---------- matières ----------
def matieres(P):
    out = matieres_peau(PEAU, RIDES, P, taches=1.0, veines=1.0)
    out['yeux'], out['dents'] = matiere_yeux(C, (0.62, 0.62, 0.62), 0.45), matiere_dents()
    if VISAGE:
        return out

    def drap(nom, uv=True):
        m = Matiere(nom)
        if uv:
            c, rug, haut, a, b = laine(m, P['veste'], 0.60)
        else:
            fil = ((m.x + m.z) * 3400).sin() * 0.5 + 0.5
            grain = m.bruit(620, 3, 0.75)
            c, rug, haut, a, b = m.nuance(P['veste'], grain * 0.5 + 0.75), m.v(0.86) - grain * 0.10, fil * 0.10 + grain * 0.8, m.x, m.z
        return m, c, rug, haut, a, b
    m, c, rug, haut, a, b = drap('veste')
    # Manchettes de la chemise et boutons d'origine, cachés sous les parements.
    linge = m.attr('poignets').seuil(0.4, 0.6)
    popeline = (a * 2600).sin() * (b * 2600).sin()
    c = m.mel(c, m.nuance(P['chemise'], popeline * 0.05 + 0.95), linge)
    rug = rug * (m.v(1) - linge) + linge * 0.72
    out['veste'] = m.finir(c, rug, 0, haut * (m.v(1) - linge) + popeline * linge * 0.15, 0.0006)
    m, c, rug, haut, a, b = drap('parements', False)
    out['parements'] = m.finir(c, rug, 0, haut, 0.0006)

    m = Matiere('culotte')
    c, rug, haut, a, b = laine(m, P['culotte'], 0.45)
    jarretiere = m.z.seuil(GENOU + 0.026, GENOU + 0.024)
    c = m.mel(c, m.nuance(P['culotte'], 0.55), jarretiere * 0.8)
    out['culotte'] = m.finir(c, rug, 0, haut * (m.v(1) - jarretiere) + jarretiere * 0.9, 0.0006)
    m = Matiere('bas')
    maille = (m.x * 2400).sin() * 0.5 + 0.5
    out['bas'] = m.finir(m.nuance(P['bas'], maille * 0.06 + m.bruit(14, 4) * 0.12 + 0.86), 0.52, 0, maille * 0.25, 0.0004)
    for nom in ('manchettes',):
        m = Matiere(nom)
        jours = m.cellules(300, bord=True).seuil(0.10, 0.02)
        out[nom] = m.finir(m.nuance(P['chemise'], jours * 0.20 + m.bruit(40, 3) * 0.06 + 0.80), 0.75, 0, jours * 0.8, 0.0006)

    m = Matiere('gilet')
    vx, vz = m.attr('vx'), m.attr('vz')
    g, revers, bt, poche, dos = m.attr('gilet').seuil(0.42, 0.58), m.attr('revers').seuil(0.4, 0.6), m.attr('boutons').seuil(0.35, 0.65), m.attr('poches'), m.attr('dos')
    # Brocart : un semis de losanges ton sur ton, tissé dans la soie.
    losange = ((vx * 330 + vz * 330).sin() * (vx * 330 - vz * 330).sin()).seuil(0.25, 0.60)
    fil = (vz * 5200).sin() * 0.5 + 0.5
    soie = m.nuance(P['gilet'], losange * 0.30 + m.bruit(9, 4) * 0.25 + 0.72 + fil * 0.05)
    soie = m.mel(soie, m.nuance(P['gilet'], m.bruit(30, 3) * 0.2 + 0.60), dos.max(revers * 0.7))
    lin = m.nuance(P['chemise'], (vx * 4200).sin() * (vz * 4200).sin() * 0.04 + 0.96)
    c = m.mel(m.mel(lin, soie, g), P['boutons'], bt)
    c = m.mel(c, m.nuance(c, 0.45), poche.seuil(0.30, 0.05) * poche.seuil(0.02, 0.10))
    rug = (m.v(0.74) * (m.v(1) - g) + (m.v(0.80) - losange * 0.08) * g) * (m.v(1) - bt) + bt * 0.28
    out['gilet'] = m.finir(c, rug, 0, losange * g * 0.18 + fil * 0.08, 0.0004)

    m = Matiere('col')
    out['col'] = m.finir(m.nuance(P['chemise'], m.bruit(40, 3) * 0.05 + 0.97), 0.55, 0, (m.x * 3800).sin() * (m.z * 3800).sin() * 0.10, 0.0004)
    m = Matiere('cravate')
    trame = (m.x * 3000).sin() * (m.z * 3000).sin() * 0.5 + 0.5
    dentelle = m.z.seuil(1.428, 1.418)  # le bout des pans est en dentelle
    jours = m.cellules(260, bord=True).seuil(0.12, 0.03)
    c = m.nuance(P['cravate'], trame * 0.04 + 0.95 - dentelle * (m.v(1) - jours) * 0.30)
    out['cravate'] = m.finir(c, 0.70, 0, trame * 0.15 * (m.v(1) - dentelle) + jours * dentelle * 1.2, 0.0006)
    m = Matiere('chaussures')
    out['chaussures'] = cuir_noir(m, P['chaussures'])
    out['laiton'] = matieres_appareils(dict(P, cable=(0.05, 0.05, 0.05), bois=(0.1, 0.05, 0.03), cuir=(0.1, 0.05, 0.03)))['laiton']
    return out


CHEVEUX = ((0.036, 0.025, 0.018), (0.125, 0.091, 0.064))
TEINT = dict(peau=(0.93, 0.87, 0.82), mains=(0.90, 0.80, 0.74), cheveux=CHEVEUX, couvre=0.94)
PALETTES = {
    'couleur': dict(TEINT, veste=(0.024, 0.0155, 0.0115), culotte=(0.0135, 0.0125, 0.0125), gilet=(0.082, 0.040, 0.020), chemise=(0.80, 0.77, 0.69), cravate=(0.84, 0.82, 0.76), bas=(0.74, 0.71, 0.64), boutons=(0.34, 0.20, 0.075), chaussures=(0.016, 0.014, 0.013)),
    # Deuxième tenue : manteau brun, gilet bleu nuit.
    'cible': dict(TEINT, veste=(0.066, 0.034, 0.024), culotte=(0.020, 0.017, 0.016), gilet=(0.018, 0.030, 0.058), chemise=(0.80, 0.77, 0.69), cravate=(0.84, 0.82, 0.76), bas=(0.74, 0.71, 0.64), boutons=(0.34, 0.20, 0.075), chaussures=(0.024, 0.016, 0.012)),
    # Manteau, gilet, culotte.
    'zones': dict(veste=(0, 1.0), gilet=(1, 1.0), culotte=(2, 1.0)),
}

if VISAGE:
    c = np.array([0, -0.05, A[2] - 0.020])
    vues = [('face', c + [0, -1.40, 0.0], c, 100, 560, 660), ('trois', c + [-0.95, -1.05, 0.03], c, 100, 560, 660), ('profil', c + [-1.40, -0.02, 0.02], c, 100, 560, 660), ('nuque', c + [0.85, 1.05, 0.10], c, 100, 560, 660)]
    vues = [v for v in vues if v[0] in sys.argv] or vues
    apercu('newton', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], vues)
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
    VUES = [('face', (0, -3.4, 1.42), (0, 0, 1.30), 85, 640, 800), ('trois', (-1.9, -2.9, 1.52), (0, 0, 1.20), 75, 640, 800), ('dos', (1.7, 3.0, 1.60), (0, 0, 1.30), 85, 640, 800), ('jambes', (-1.2, -2.2, 0.55), (0, 0, 0.32), 85, 640, 800)]
if 'buste' in sys.argv:
    VUES = [('buste', (-1.0, -2.3, 1.62), (0.0, -0.05, 1.42), 85, 900, 900), ('gros', (-0.35, -1.45, 1.66), (0.0, -0.08, 1.53), 95, 900, 900)]
if APERCU or COSTUME or 'buste' in sys.argv:
    apercu('newton', pieces, poils_p, matieres, PALETTES['cible' if VARIANTE else 'couleur'], [v for v in VUES if v[0] in sys.argv] or VUES)
    sys.exit()

# ---------- jeu : poings, mains ouvertes, visage ----------
infos = dict(semelle=round(float(-points(chaussures)[:, 2].min()), 4), mains={})
for c, s_ in COTES:
    m = tenues.repere_main(C, c)
    infos['mains'][c] = dict(pouce=jeu(m[0:1])[0].tolist(), dos=jeu(m[1:2])[0].tolist(), axe=jeu(m[2:3])[0].tolist(), poing=0.075)
accroches = {'sourcils': F['sourcils'], 'cils': 'eyelashes_eyelashes01', 'dents': DENTS}
SOURIRE = {'mouth-corner-puller': 0.42, 'mouth-part-later': 0.05, 'eye-left-slit': 0.15, 'eye-right-slit': 0.15}  # à peine : il reste sérieux
morphes = {k: (lambda d, f=f: f(dict(d, ids=dent_de[d['ids']]) if d['nom'] == 'dents' else d)) for k, f in expressions_visage(C, ids, accroches, ('meches',), {'sourire': SOURIRE}).items()}


for nom in ('ouverte', 'pince', 'menton'):  # au repos, les poings sont fermés ; les textures sont cuites mains ouvertes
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
    p.leger.hide_render = True  # mèches et mèches laisseraient des ombres noires sous elles
fabriquer('newton', C, pieces, poils_p, matieres, PALETTES, infos, morphes, blessures.newton,
          avant_export=lambda: deplacer(m_leger, points(m_leger) + (FORMES['poing', 'G'] + FORMES['poing', 'D'])[m_ids]))
