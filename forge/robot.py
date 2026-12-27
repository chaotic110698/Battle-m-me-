"""Squelette mécanique du Boxeur : châssis, crâne et yeux, visibles là où sa peau se déchire.
usage : python robot.py [apercu]"""
from atelier_perso import *
import blessures
import visages

vider()
F = visages.BOXEUR
F['details']['eyebrows/eyebrows-trans-forward'] = 0.4  # comme dans boxeur.py
C = Corps(F)
j = C.j
OSSATURE = -0.0150  # profondeur du châssis sous la peau
PLAQUE = 0.0082  # les plaques remontent d'autant : elles affleurent sous la peau


def matricule(taille):
    im = Image.new('RGBA', (taille * 3, taille), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    try:
        f = ImageFont.truetype('DejaVuSans-Bold.ttf', int(taille * 0.62))
    except OSError:  # police absente de cet ordinateur
        f = ImageFont.load_default(int(taille * 0.62))
    d.text((taille * 1.5, taille * 0.5), 'BX-07', font=f, fill=(255, 255, 255, 255), anchor='mm')
    return im
matricule(200).save(SORTIE + 'motif-matricule.png')


# ---------- formes tracées sur la surface ----------
def ordre(u, v, ru, rv, p=3.2, angle=0.0):
    """Distance signée (approchée) à une plaque arrondie de demi-côtés ru × rv."""
    if angle:
        c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        u, v = u * c + v * s, -u * s + v * c
    return ((np.abs(u / ru) ** p + np.abs(v / rv) ** p) ** (1 / p) - 1) * min(ru, rv)


def tige(d, rayon):
    """Hauteur d'un cylindre à demi pris dans la surface ; d : distance à son axe."""
    return np.sqrt(np.clip(1 - (d / rayon) ** 2, 0, 1)) * rayon


def bord(d):
    """Masque continu, 0,5 sur le contour : il reste net une fois interpolé."""
    return np.clip(0.5 - d / 0.004, 0, 1)


def chassis(v, w, n):
    """Relief du châssis et masques de matières."""
    N = len(v)
    poids = lambda *noms: sum(w[:, INDICE[a]] for a in noms)
    loin = lambda masque: np.where(masque, 0, 0.2)
    ax, z = np.abs(v[:, 0]), v[:, 2]
    avant, arriere = marche(-0.05, 0.25, -n[:, 1]), marche(-0.05, 0.25, n[:, 1])
    tronc = poids('bassin', 'dos1', 'dos2', 'torse', 'claviculeG', 'claviculeD') + 0.5 * poids('brasG', 'brasD')
    face, dos = (avant > 0.15) & (tronc > 0.5), (arriere > 0.15) & (tronc > 0.5)
    plaque = np.full(N, 0.2)  # distance signée au bord des plaques d'acier
    etage = np.zeros(N)  # rainures à l'intérieur des plaques
    rond = np.zeros(N)  # tiges, vérins et câbles
    chrome, laiton, cable, soufflet = (np.zeros(N) for _ in range(4))

    def poser(d, *rainures):
        nonlocal plaque, etage
        plaque = np.minimum(plaque, d)
        for r in rainures:  # traits gravés, seulement dans cette plaque
            etage = np.maximum(etage, np.exp(-(r / 0.0011) ** 2) * (d < -0.002))

    def cylindre(d, rayon, dans, genre=None):
        nonlocal rond, plaque
        rond = np.maximum(rond, tige(d, rayon) * dans)
        plaque = np.where((d < rayon * 1.18) & (dans > 0.5), np.maximum(plaque, rayon * 1.18 - d), plaque)
        if genre is not None:
            genre[:] = np.maximum(genre, bord(d - rayon * 0.97) * dans)

    # --- buste, face avant ---
    coeur = np.hypot(v[:, 0], z - 1.338)
    pec = ordre(ax - 0.090, z - 1.331, 0.083, 0.069, 4.6, 7)
    pec = np.maximum(pec, 0.040 - coeur) + loin(face)
    poser(pec, ax - 0.146 + (z - 1.32) * 0.35, z - 1.297 - (ax - 0.09) * 0.16, z - 1.368 - (ax - 0.09) * 0.10)
    for zc, demi in ((1.186, 0.0225), (1.133, 0.0225), (1.080, 0.0220), (1.028, 0.0215)):
        poser(ordre(ax - 0.0345, z - zc - (ax - 0.037) * 0.10, 0.0290, demi, 4.0) + loin(face), z - zc + demi * 0.62)
        poser(ordre(ax - 0.0800, z - zc - 0.004 - (ax - 0.080) * 0.45, 0.0118, demi * 0.98, 3.6) + loin(face & (z > 1.045)))
    # Côtes sous les pectoraux.
    for k in range(4):
        cote = ordre(ax - (0.150 - 0.0080 * k), z - (1.252 - 0.030 * k), 0.040, 0.0088, 2.6, -36)
        poser(cote + loin((tronc > 0.5) & (ax > 0.082) & (n[:, 1] < 0.35)))
    # Flancs : gaines souples croisées.
    flanc = marche(0.004, -0.004, ordre(ax - 0.105, z - 1.052, 0.036, 0.075, 2.6, -8)) * (tronc > 0.5) * (np.abs(n[:, 0]) > 0.25)
    onde = ((z + ax * 0.62) / 0.0150) % 1 - 0.5
    rond = np.maximum(rond, tige(np.abs(onde) * 0.0150, 0.0066) * flanc)
    cable = np.maximum(cable, flanc * ((np.floor((z + ax * 0.62) / 0.0150) % 3) == 0))
    soufflet = np.maximum(soufflet, flanc * (cable < 0.5))
    # Plaques sous les clavicules.
    poser(ordre(ax - 0.110, z - 1.4165 - (ax - 0.11) * 0.12, 0.066, 0.0085, 4.0) + loin((tronc > 0.5) & (avant > 0.1)))
    # Clavicules.
    d = np.min([segment(np.stack([ax, z], 1), a, b)[0] for a, b in (((0.028, 1.434), (0.085, 1.441)), ((0.085, 1.441), (0.178, 1.450)))], 0)
    cylindre(d, 0.0085, marche(0.05, 0.3, -n[:, 1] + 0.6 * n[:, 2]) * (tronc > 0.4) * marche(0.024, 0.030, ax), chrome)
    # Couronne du cœur.
    laiton = np.maximum(laiton, bord(np.abs(coeur - 0.0305) - 0.0050) * face)
    rond = np.maximum(rond, tige(np.abs(coeur - 0.0305), 0.0052) * face)
    creux_coeur = marche(0.0262, 0.0240, coeur) * face

    # --- dos ---
    poser(ordre(ax - 0.106, z - 1.334, 0.066, 0.064, 3.8, 14) + loin(dos), (ax - 0.104) * 0.95 + (z - 1.338) * 0.31, z - 1.300)
    poser(ordre(ax - 0.108, z - 1.195, 0.060, 0.062, 3.6, -14) + loin(dos), z - 1.215 + ax * 0.2, z - 1.180 + ax * 0.2)
    poser(ordre(ax - 0.066, z - 1.062, 0.034, 0.058, 3.6, -6) + loin(dos), z - 1.082, z - 1.044)
    poser(ordre(ax - 0.070, z - 1.422, 0.036, 0.013, 3.4, 8) + loin(dos))
    vertebre = ((z - 0.99) / 0.0265) % 1
    poser(ordre(ax, (vertebre - 0.5) * 0.0265, 0.0150, 0.0098, 4.5) + loin(dos & (z < 1.45)))
    cylindre(np.abs(ax - 0.0245), 0.0046, dos * marche(1.44, 1.42, z), chrome)
    # Câbles du cou aux épaules.
    trapeze = marche(0.02, 0.3, n[:, 2]) * (poids('cou', 'torse', 'claviculeG', 'claviculeD', 'brasG', 'brasD') > 0.6) * marche(0.055, 0.068, ax) * marche(0.185, 0.170, ax)
    for k in range(4):
        y0 = 0.010 + 0.019 * (k - 1.5) - 0.016
        cylindre(np.abs(v[:, 1] - y0 + (ax - 0.12) * 0.12), 0.0062, trapeze * (z > 1.38), cable if k % 2 else soufflet)

    # --- cou : gaine annelée et vérins ---
    cou = marche(0.45, 0.7, poids('cou') + 0.7 * poids('tete')) * marche(1.425, 1.445, z)
    tour = np.degrees(np.arctan2(v[:, 0], -(v[:, 1] - np.interp(z, [1.42, 1.60], [0.0, -0.042]))))
    rond = np.maximum(rond, tige(np.abs((z / 0.0112) % 1 - 0.5) * 0.0112, 0.0058) * cou)
    soufflet = np.maximum(soufflet, cou)
    for a0 in (28, 118):
        cylindre(np.abs(np.abs(tour) - a0) * np.pi / 180 * 0.058, 0.0072, cou, chrome)

    # --- membres ---
    for c, s in (('G', 1), ('D', -1)):
        cote = v[:, 0] * s > 0
        a, b, m = j['bras' + c], j['avant' + c], j['main' + c]
        # Bras : épaulière en lames, vérin du biceps, plaque du triceps.
        L = np.linalg.norm(b - a)
        t, ang, r = repere_membre(v, a, b, m - b)
        u, arc = t * L, lambda centre: ecart(ang * s, centre) * np.pi / 180 * r
        dans = cote & (poids('bras' + c, 'brasV' + c, 'clavicule' + c) + 0.5 * poids('avant' + c) > 0.45)
        poser(ordre(u - 0.022, arc(-88), 0.076, 0.074, 3.4) + loin(dans), u - 0.004, u - 0.040, u - 0.074)
        poser(ordre(u - 0.150, arc(178), 0.066, 0.042, 3.8) + loin(dans), u - 0.128, u - 0.170)
        poser(ordre(u - 0.158, arc(-92), 0.048, 0.030, 3.6) + loin(dans), u - 0.158)
        bras = dans * marche(0.066, 0.074, u) * marche(L * 0.93, L * 0.90, u)
        cylindre(np.abs(arc(4)), 0.0185, bras * marche(L * 0.66, L * 0.655, u))
        cylindre(np.abs(arc(4)), 0.0088, bras, chrome)
        laiton = np.maximum(laiton, bras * bord(np.maximum(np.abs(u - L * 0.64) - 0.0065, np.abs(arc(4)) - 0.021)))
        for a0 in (62, 84):
            cylindre(np.abs(arc(a0)), 0.0058, bras, cable if a0 == 62 else soufflet)
        # Coude : soufflet et axes de rotation.
        pli = dans * 0 + cote * (poids('bras' + c, 'brasV' + c, 'avant' + c, 'avantV' + c) > 0.6) * np.exp(-((u - L) / 0.030) ** 4)
        rond = np.maximum(rond, tige(np.abs((u / 0.0085) % 1 - 0.5) * 0.0085, 0.0044) * marche(0.35, 0.6, pli))
        soufflet = np.maximum(soufflet, marche(0.35, 0.6, pli))
        for a0 in (-90, 90):
            axe = np.hypot(u - L, arc(a0))
            poser(axe - 0.0180 + loin(cote & (pli > 0.05)), axe - 0.0120)
            laiton = np.maximum(laiton, bord(axe - 0.0060) * (pli > 0.05))
        # Avant-bras : deux coques, tiges dans la fente, bagues au poignet.
        L2 = np.linalg.norm(m - b)
        t, ang, r = repere_membre(v, b, m, a - b)
        u, arc = t * L2, lambda centre, ang=ang, r=r: ecart(ang * s, centre) * np.pi / 180 * r
        dans = cote & (poids('avant' + c, 'avantV' + c) > 0.6)
        poser(ordre(u - 0.108, arc(-78), 0.076, 0.044, 3.6) + loin(dans), u - 0.060, u - 0.150)
        poser(ordre(u - 0.098, arc(66), 0.064, 0.034, 3.6) + loin(dans), u - 0.098)
        fente = dans * marche(0.030, 0.036, u) * marche(L2 * 0.86, L2 * 0.84, u)
        for a0, genre in ((2, chrome), (178, chrome), (18, cable), (-164, cable)):
            cylindre(np.abs(arc(a0)), 0.0062 if genre is chrome else 0.0046, fente, genre)
        rond = np.maximum(rond, tige(np.abs((u / 0.011) % 1 - 0.5) * 0.011, 0.0052) * dans * (u > L2 * 0.86))
        chrome = np.maximum(chrome, dans * (u > L2 * 0.86))
        # Cuisse et genou.
        a, b, m = j['cuisse' + c], j['tibia' + c], j['pied' + c]
        L = np.linalg.norm(b - a)
        t, ang, r = repere_membre(v, a, b, (0, -1, 0))
        u, arc = t * L, lambda centre, ang=ang, r=r: ecart(ang * s, centre) * np.pi / 180 * r
        dans = cote & (poids('cuisse' + c, 'cuisseV' + c) + 0.6 * poids('tibia' + c) > 0.5)
        poser(ordre(u - 0.262, arc(-20), 0.092, 0.056, 4.0) + loin(dans), u - 0.230, u - 0.300, arc(-20))
        poser(ordre(u - 0.270, arc(-150), 0.084, 0.044, 3.8) + loin(dans), u - 0.270)
        poser(ordre(u - 0.270, arc(140), 0.084, 0.042, 3.8) + loin(dans), u - 0.250)
        jambe = dans * marche(L * 0.98, L * 0.95, u)
        for a0, genre in ((62, chrome), (-92, chrome), (82, cable)):
            cylindre(np.abs(arc(a0)), 0.0078, jambe, genre)
        pres = cote * (poids('cuisse' + c, 'cuisseV' + c, 'tibia' + c) > 0.6) * np.exp(-((u - L) / 0.046) ** 4)
        rond = np.maximum(rond, tige(np.abs((u / 0.0105) % 1 - 0.5) * 0.0105, 0.0054) * marche(0.4, 0.6, pres))
        soufflet = np.maximum(soufflet, marche(0.4, 0.6, pres))
        rotule = np.hypot(u - L + 0.004, arc(0))
        poser(rotule - 0.0345 + loin(cote & (pres > 0.05)), rotule - 0.0245)
        laiton = np.maximum(laiton, bord(rotule - 0.0110) * (pres > 0.05))
        for a0 in (-92, 92):
            axe = np.hypot(u - L, arc(a0))
            poser(axe - 0.0225 + loin(cote & (pres > 0.05)), axe - 0.0150)
            laiton = np.maximum(laiton, bord(axe - 0.0070) * (pres > 0.05))
        # Tibia et mollet.
        L2 = np.linalg.norm(m - b)
        t, ang, r = repere_membre(v, b, m, (0, -1, 0))
        u, arc = t * L2, lambda centre, ang=ang, r=r: ecart(ang * s, centre) * np.pi / 180 * r
        dans = cote & (poids('tibia' + c) > 0.6)
        poser(ordre(u - 0.142, arc(-6), 0.092, 0.036, 3.8) + loin(dans), u - 0.090, u - 0.190)
        bas = dans * marche(0.046, 0.054, u)
        for a0 in (150, -150):
            cylindre(np.abs(arc(a0)), 0.0205, bas * marche(0.150, 0.146, u))
            cylindre(np.abs(arc(a0)), 0.0098, bas, chrome)
            laiton = np.maximum(laiton, bas * bord(np.maximum(np.abs(u - 0.140) - 0.0070, np.abs(arc(a0)) - 0.023)))
        for a0 in (66, -76, 88, -98):
            cylindre(np.abs(arc(a0)), 0.0062, bas, cable if abs(a0) > 80 else chrome)

    # Une tige ne porte ni plaque ni soufflet.
    chrome, laiton = np.clip(chrome, 0, 1), np.clip(laiton, 0, 1)
    acier = marche(0.0008, -0.0030, plaque)
    relief = PLAQUE * acier - 0.0016 * etage * acier - 0.0014 * np.exp(-((plaque - 0.0012) / 0.0014) ** 2)
    relief = np.maximum(relief, rond * 0.86) - 0.0085 * creux_coeur + 0.0010 * laiton
    return dict(plaque=plaque, etage=etage, chrome=chrome * (1 - laiton), laiton=laiton, cable=cable, soufflet=soufflet, coeur=creux_coeur, relief=relief)


z, y = C.centres[:, 2], C.centres[:, 1]
moyen = C.poids[C.faces].mean(1)
mains = moyen[:, [INDICE['mainG'], INDICE['mainD']]].sum(1)
bras = moyen[:, [INDICE[n + c] for c in 'GD' for n in ('bras', 'brasV', 'avant', 'avantV')]].sum(1) > 0.5
visible = (mains < 0.55) & ((z > 0.965) | ((z < 0.82) & (z > 0.300)) | bras) & (moyen[:, INDICE['tete']] < 0.62) & (z < 1.60)
leger, detail, W, ids = detailler(C, visible, 'chassis', 3, 0.92, 0.35, OSSATURE, 0, chassis)
dit('châssis', len(leger.data.polygons), len(detail.data.polygons))


# ---------- crâne ----------
O = np.array([0, -0.052, 1.622])
OEIL = np.array([0.0298, -0.1275, 1.6238])


def rayon_peau(d):
    r = np.empty(len(d))
    for i, q in enumerate(d):
        lieu = C.arbre.ray_cast(Vector(O + q * 0.30), Vector(-q), 0.30)[0]
        r[i] = (lieu - Vector(O)).length if lieu else 0.09
    return r


def icosphere(niveau, nom):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=niveau, radius=1)
    ob = bpy.context.object
    ob.name = nom
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool))
    return ob, points(ob)


# Rayon de la tête dans une grille de directions, puis version sans nez, lèvres ni oreilles.
_, D = icosphere(5, 'directions')
bpy.data.objects.remove(_)
R = rayon_peau(D)
bas = marche(-0.55, -0.80, D[:, 2])
R = R * (1 - bas) + np.minimum(R, 0.088) * bas
def flou(largeur, valeurs):
    s = np.empty(len(D))
    k = 1 / (1 - math.cos(math.radians(largeur)))
    for i in range(0, len(D), 1500):
        p = np.exp((D[i:i + 1500] @ D.T - 1) * k)
        s[i:i + 1500] = (p @ valeurs) / p.sum(1)
    return s
profil = np.minimum(flou(13, R) - 0.0060, flou(3.0, R) - 0.0052)
profil = np.minimum(flou(5, profil), R - 0.0045)


def interpoler(d, valeurs):
    from mathutils.kdtree import KDTree
    if interpoler.arbre is None:
        interpoler.arbre = KDTree(len(D))
        for i, q in enumerate(D):
            interpoler.arbre.insert(q, i)
        interpoler.arbre.balance()
    s = np.empty(len(d))
    for i, q in enumerate(d):
        proches = interpoler.arbre.find_n(q, 14)
        p = np.array([math.exp(-(e / 0.062) ** 2) for _, _, e in proches])
        s[i] = (valeurs[[k for _, k, _ in proches]] * p).sum() / p.sum()
    return s
interpoler.arbre = None


def crane(d):
    """Points du crâne et masques, pour des directions données."""
    r = interpoler(d, profil)
    p = O + d * r[:, None]
    ax, py, pz = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    devant = marche(-0.075, -0.095, py)
    # Orbites inclinées, réunies par un bandeau creux.
    u, h = ax - 0.0305, pz - 1.6235 - (ax - 0.030) * 0.22
    orbite = ordre(u, h, 0.0205, 0.0140, 2.6)
    pont = np.maximum(np.abs(pz - 1.6260) - 0.0042, ax - 0.026)
    creux = marche(0.0010, -0.0055, orbite) * devant
    relief = -0.0125 * creux - 0.0045 * marche(0.001, -0.002, pont) * devant
    relief += 0.0022 * np.exp(-((orbite - 0.0036) / 0.0028) ** 2) * devant  # arcade
    # Nez : plaque à fentes.
    nez = ordre(ax, pz - 1.5955, 0.0105, 0.0135, 3.0) + (devant < 0.5) * 0.2
    fentes = np.exp(-((((pz - 1.5955) / 0.0056) % 1 - 0.5) / 0.20) ** 2) * (nez < -0.0015)
    # Dents : barreaux serrés, mâchoire articulée.
    bouche = ordre(p[:, 0], pz - 1.5655, 0.0290, 0.0125, 4.0) + (devant < 0.3) * 0.2
    barre = np.abs((p[:, 0] / 0.0052) % 1 - 0.5) * 2
    dents = marche(0.0005, -0.0020, bouche)
    relief += -0.0040 * dents + 0.0036 * dents * marche(0.92, 0.62, barre) * marche(0.0006, 0.0016, np.abs(pz - 1.5660))
    # Axe de la mâchoire et vérin de la joue.
    axe = np.hypot(py + 0.050, pz - 1.6030) + (ax < 0.045) * 0.2
    disque = marche(0.0004, -0.0018, axe - 0.0125)
    relief += 0.0032 * disque - 0.0016 * np.exp(-((axe - 0.0085) / 0.0011) ** 2) - 0.0015 * np.exp(-((axe - 0.0142) / 0.0012) ** 2)
    joue, tj = segment(np.stack([py, pz], 1), (-0.062, 1.6000), (-0.108, 1.5700))
    dans = (ax > 0.028) * marche(0.0, 0.04, tj) * marche(1.0, 0.96, tj)
    relief = np.maximum(relief, tige(joue, 0.0058) * dans * (tj < 0.55) - 0.001)
    relief = np.maximum(relief, tige(joue, 0.0032) * dans - 0.001)
    # Lignes d'assemblage.
    lignes = [np.abs(pz - np.interp(py, [-0.150, -0.110, -0.055, 0.0, 0.05], [1.5820, 1.5830, 1.5880, 1.5800, 1.5650])) + (ax < 0.029) * 0.2 * (devant > 0.5),
              np.abs(p[:, 0]) + (pz < 1.652) * 0.2, np.abs(py + 0.052 + (pz - 1.66) * 0.35) + (pz < 1.634) * 0.2,
              np.abs(pz - 1.6480 + (py + 0.1) * 0.10) + (py < -0.050) * 0.0 + (ax < 0.012) * 0.2, np.abs(ax - 0.0455 + (pz - 1.66) * 0.15) + (pz < 1.650) * 0.2]
    trait = np.max([np.exp(-(l / 0.0011) ** 2) for l in lignes], 0) * (creux < 0.2) * (disque < 0.2)
    relief -= 0.0014 * trait
    # Grille d'aération à l'arrière.
    grille_ = ordre(p[:, 0], pz - 1.6150, 0.030, 0.022, 4.0) + (py < 0.0) * 0.2
    relief -= 0.0030 * marche(0.0003, -0.0015, grille_) * marche(0.35, 0.7, np.abs((pz / 0.0062) % 1 - 0.5) * 2)
    rivets = np.full(len(p), 1.0)
    for x_, y_, z_ in ((0.014, -0.128, 1.668), (0.040, -0.112, 1.664), (0.055, -0.080, 1.655), (0.014, -0.070, 1.717), (0.040, -0.060, 1.703), (0.014, 0.010, 1.705), (0.052, -0.020, 1.660), (0.030, 0.034, 1.655), (0.020, -0.146, 1.585), (0.046, -0.106, 1.560)):
        rivets = np.minimum(rivets, np.sqrt((ax - x_) ** 2 + (py - y_) ** 2 + (pz - z_) ** 2))
    relief += 0.0013 * marche(0.0032, 0.0018, rivets)
    q = O + d * (r + relief)[:, None]
    return q, dict(orbite=creux, dents=dents, trait=np.maximum(trait, fentes), rivet=marche(0.0034, 0.0028, rivets), laiton=np.maximum(disque * (axe < 0.0055), ((joue < 0.0045) & (tj > 0.52) & (tj < 0.60)) * dans),
                   chrome=((joue < 0.0034) * dans * (tj > 0.55)), machoire=marche(1.5830, 1.5815, pz) * (py < -0.02), grille=marche(0.0003, -0.0015, grille_))


crane_d, d_ = icosphere(8, 'crane')
q, masques = crane(d_)
deplacer(crane_d, q)
for nom, val in masques.items():
    tenues.attribut(crane_d, nom, val)
crane_l, d_ = icosphere(5, 'crane-leger')
deplacer(crane_l, crane(d_)[0])
modifier(crane_l, 'DECIMATE', ratio=0.24)
crane_l.data.polygons.foreach_set('use_smooth', np.ones(len(crane_l.data.polygons), bool))
dit('crâne', len(crane_l.data.polygons), len(crane_d.data.polygons))


# ---------- cou ----------
def gaine(u, v):
    """Colonne annelée et ses quatre vérins, du haut du buste à la base du crâne."""
    a = v * 2 * np.pi
    h = 1.462 + 0.128 * u
    r = 0.0415 + 0.0040 * np.cos(2 * a) + tige(np.abs((u * 11) % 1 - 0.5) / 11, 0.040) * 0.10
    for a0 in (0.72, 2.42, -0.72, -2.42):
        r = np.maximum(r, 0.0400 + 0.0125 * np.sqrt(np.clip(1 - (((a - a0 + np.pi) % (2 * np.pi) - np.pi) / 0.20) ** 2, 0, 1)))
    return np.stack([np.sin(a) * r, -np.cos(a) * r * 1.06 + np.interp(h, [1.46, 1.60], [-0.008, -0.038]), h], 1)


def colonne(nu, nv, nom):
    ob = tenues.orienter_dehors(tenues.grille(gaine, nu, nv, nom), (0, -0.02, 1.52))
    v = points(ob)
    a = np.arctan2(v[:, 0], -(v[:, 1] - np.interp(v[:, 2], [1.46, 1.60], [-0.008, -0.038])))
    tenues.attribut(ob, 'verin', np.max([bord((np.abs((a - a0 + np.pi) % (2 * np.pi) - np.pi) - 0.19) * 0.045) for a0 in (0.72, 2.42, -0.72, -2.42)], 0))
    return ob


cou_d, cou_l = colonne(240, 260, 'cou'), colonne(12, 40, 'cou-leger')
part = marche(1.47, 1.585, points(cou_l)[:, 2])


# ---------- ce qui brille : yeux et cœur ----------
def lentille(centre, rayon, bombe, direction, nom, cercles=6, tour=20):
    """Disque bombé, tourné vers `direction`."""
    n = np.asarray(direction, float)
    n /= np.linalg.norm(n)
    e1 = np.cross((0, 0, 1), n)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(n, e1)
    v = [np.asarray(centre, float) + n * bombe]
    for k in range(1, cercles + 1):
        a = k / cercles
        for t in np.linspace(0, 2 * np.pi, tour, endpoint=False):
            v.append(np.asarray(centre, float) + (e1 * math.cos(t) + e2 * math.sin(t)) * rayon * a + n * bombe * math.sqrt(max(0, 1 - a * a)))
    f = [[0, 1 + t, 1 + (t + 1) % tour] for t in range(tour)]
    f += [[1 + k * tour + t, 1 + (k + 1) * tour + t, 1 + (k + 1) * tour + (t + 1) % tour, 1 + k * tour + (t + 1) % tour] for k in range(cercles - 1) for t in range(tour)]
    ob = maillage(nom, np.array(v), np.array([len(x) for x in f]), np.concatenate([np.array(x) for x in f]))
    tenues.attribut(ob, 'rayon', [0] + [k / cercles for k in range(1, cercles + 1) for _ in range(tour)])
    return ob


yeux = {s: lentille(OEIL * [s, 1, 1], 0.0112, 0.0095, (0.10 * s, -1, 0), 'oeil' + ('G' if s > 0 else 'D')) for s in (1, -1)}
lieu, nn, _, _ = C.arbre.ray_cast(Vector((0, -0.4, 1.338)), Vector((0, 1, 0)))
coeur = lentille(np.array(lieu) - np.array(nn) * 0.0175, 0.0235, 0.0065, np.array(nn), 'coeur', 8, 28)

seul = lambda ob, **p: melanger_poids(**{k: np.full(len(ob.data.vertices), x) for k, x in p.items()})
pieces = [
    Piece('chassis', detail, leger, W, 1.0, uv_source=True, saillie=0.007),
    Piece('crane', crane_d, crane_l, seul(crane_l, tete=1), 1.75, saillie=0.006),
    Piece('cou', cou_d, cou_l, melanger_poids(torse=(1 - part) ** 2, cou=1 - np.abs(part * 2 - 1) + 0.15, tete=part ** 2), 0.9, saillie=0.006),
    *[Piece(o.name, copie(o, o.name + '-detail'), o, seul(o, tete=1), 2.0, peau=-2, saillie=0.002) for o in yeux.values()],
    Piece('coeur', copie(coeur, 'coeur-detail'), coeur, C.poids_proches(points(coeur)), 1.3, peau=-2, saillie=0.002),
]


def matieres(P):
    out = {}
    ACIER, SOMBRE, CHROME, LAITON = (0.34, 0.355, 0.385), (0.115, 0.120, 0.135), (0.72, 0.735, 0.76), (0.78, 0.50, 0.19)

    def usure(m, masse, distance):
        """Acier brossé, rayé, plus clair sur les arêtes."""
        brosse = m.bruit(90, 4, 0.7, vec=m.vec(m.x * 0.35 + m.z * 0.2, m.y * 0.35, m.z * 6))
        tache = m.bruit(17, 5, 0.62)
        rayure = m.bruit(44, 6, 0.8, distorsion=1.2).seuil(0.62, 0.70)
        arete = distance.seuil(-0.0048, -0.0022) * m.bruit(70, 4, 0.7).seuil(0.35, 0.6)
        c = m.nuance(masse, brosse * 0.35 + tache * 0.45 + 0.62)
        c = m.mel(c, (0.66, 0.66, 0.67), (arete * 0.75).max(rayure * 0.35))
        huile = m.bruit(23, 5, 0.7).seuil(0.56, 0.74)
        c = m.mel(c, (0.035, 0.026, 0.020), huile * 0.55)
        return c, brosse * 0.12 + tache * 0.16 + 0.17 + huile * 0.10 - arete * 0.04

    m = Matiere('chassis')
    pl = m.attr('plaque')
    acier = pl.seuil(0.0004, -0.0006)
    c, r = usure(m, ACIER, pl)
    grain = m.bruit(300, 3, 0.6)
    # Entre les plaques : une maille métallique, sombre dans ses creux.
    maille = m.cellules(140, bord=True)
    fil = maille.seuil(0.20, 0.09)
    fond = m.nuance(SOMBRE, (m.bruit(40, 4) * 0.9 + 0.45) * (fil * 0.95 + 0.20))
    c = m.mel(fond, c, acier)
    r = r * acier + (m.v(1) - acier) * 0.40
    metal = acier * 0.45 + 0.52
    sf = m.attr('soufflet').seuil(0.3, 0.6) * (m.v(1) - acier)
    c = m.mel(c, (0.020, 0.020, 0.023), sf)
    r = r + sf * 0.12
    metal = metal * (m.v(1) - sf)
    ca = m.attr('cable').seuil(0.3, 0.6) * (m.v(1) - acier)
    c = m.mel(c, m.nuance((0.30, 0.055, 0.62), grain * 0.4 + 0.75), ca)
    r = r - ca * 0.12
    metal = metal * (m.v(1) - ca)
    ch = m.attr('chrome').seuil(0.3, 0.6) * (m.v(1) - acier)
    c = m.mel(c, m.nuance(CHROME, grain * 0.2 + 0.86), ch)
    r = r * (m.v(1) - ch) + ch * (grain * 0.10 + 0.09)
    metal = metal.max(ch)
    la = m.attr('laiton').seuil(0.3, 0.6)
    c = m.mel(c, m.nuance(LAITON, grain * 0.35 + 0.78), la)
    r = r * (m.v(1) - la) + la * 0.24
    metal = metal.max(la)
    c = m.mel(c, m.nuance(c, 0.30), m.attr('etage').seuil(0.25, 0.7) * acier)
    c = m.mel(c, (0.012, 0.012, 0.014), m.attr('coeur').seuil(0.3, 0.6))
    # Matricule sur le pectoral gauche, liseré doré de l'épaulière.
    tex, a = m.image(SORTIE + 'motif-matricule.png', m.vec((m.attr('vx') - 0.090) / 0.075 + 0.5, (m.attr('vz') - 1.324) / 0.025 + 0.5), prolonge='CLIP')
    c = m.mel(c, (0.70, 0.69, 0.66), a * m.attr('vy').seuil(-0.02, -0.04) * m.bruit(170, 4, 0.7).seuil(0.32, 0.46) * acier)
    nu = (m.v(1) - acier) * (m.v(1) - sf) * (m.v(1) - ca) * (m.v(1) - ch) * (m.v(1) - la)
    hauteur = grain * 0.12 + m.bruit(26, 4) * 0.5 - m.attr('etage') * 1.0 * acier + fil * nu * 1.3
    out['chassis'] = m.finir(c, r, metal, hauteur, 0.0007)

    m = Matiere('crane')
    tr, orb, de = m.attr('trait'), m.attr('orbite'), m.attr('dents')
    c, r = usure(m, ACIER, tr * -0.0030 - 0.0008 - orb * 0.01)
    c = m.mel(c, m.nuance(c, 0.55), m.attr('machoire') * 0.6)
    c = m.mel(c, (0.62, 0.61, 0.58), de * 0.55)
    c = m.mel(c, (0.012, 0.012, 0.014), orb.seuil(0.15, 0.6).max(tr.seuil(0.35, 0.75)))
    c = m.mel(c, LAITON, m.attr('laiton').seuil(0.4, 0.6))
    c = m.mel(c, CHROME, m.attr('chrome').seuil(0.4, 0.6))
    c = m.mel(c, (0.62, 0.62, 0.64), m.attr('rivet').seuil(0.4, 0.6))
    metal = (m.v(1) - orb.seuil(0.15, 0.6) * 0.6) * 0.98
    out['crane'] = m.finir(c, r + orb * 0.25, metal, m.bruit(280, 3) * 0.12 - tr * 0.6, 0.0007)

    m = Matiere('cou')
    ve = m.attr('verin').seuil(0.35, 0.65)
    c = m.mel((0.020, 0.020, 0.023), m.nuance(CHROME, m.bruit(120, 3) * 0.25 + 0.8), ve)
    out['cou'] = m.finir(c, m.v(0.55) - ve * 0.40, ve)

    # Diaphragme : cœur presque blanc, anneaux ambrés, bord éteint.
    for nom in ('oeil', 'coeur'):
        m = Matiere(nom)
        rr = m.attr('rayon')
        c = m.mel((1.0, 0.93, 0.66), (1.0, 0.46, 0.05), rr.seuil(0.08, 0.42))
        anneau = (rr - (0.62 if nom == 'oeil' else 0.55)).abs().seuil(0.10, 0.05)
        c = m.mel(c, (0.10, 0.028, 0.004), anneau * 0.85)
        c = m.mel(c, (0.020, 0.010, 0.006), rr.seuil(0.86, 0.94))
        out[nom] = m.finir(c, 0.10)
    return out


if __name__ == '__main__':
    if APERCU:
        vues = [('corps', (-2.6, -4.6, 1.35), (0, 0, 0.98), 62, 900, 1250), ('buste', (-1.0, -2.3, 1.62), (0.02, -0.05, 1.42), 88, 1000, 1000), ('dos', (2.0, 3.4, 1.6), (0, 0, 1.28), 70, 900, 1000)]
        apercu('robot', pieces, [], matieres, None, vues)
    else:
        deplier(pieces)
        dit('déplié')
        if 'export' not in sys.argv:  # mêmes textures : on ne refait que le maillage
            poser(pieces, matieres(None))
            cuire(pieces, 'boxeur-robot', TAILLE)
            dit('cuit')
        lots = [donnees(p) for p in pieces]
        seuil = blessures.boxeur(C)
        for d in lots:  # le métal n'est dessiné que là où la peau est près de s'ouvrir
            d['seuil'] = seuil(d['p'])
        exporter(SORTIE + 'boxeur-robot.glb', j, [('robot', lots)], {})
        dit('export', os.path.getsize(SORTIE + 'boxeur-robot.glb') // 1024, 'Ko')
