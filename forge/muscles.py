"""Relief musculaire : un champ de hauteurs (en mètres) évalué sur la peau, le long des normales."""
from commun import *


def relief(corps, p, n, w, force=1.0, sec=1.0, fondu=1.0):
    """`force` : volume des muscles ; `sec` : netteté des sillons ; `fondu` au-dessus de 1 : sillons plus larges et moins
    profonds, pectoraux qui montent jusqu'à la clavicule, pour des muscles très gros qui ne ressemblent pas à des plaques."""
    j = corps.j
    # Repères ramenés à une carrure de référence.
    ez = (j['brasG'][2] - j['cuisseG'][2]) / 0.454
    ex = j['brasG'][0] / 0.217
    z = 0.93 + (p[:, 2] - j['cuisseG'][2]) / ez
    x = p[:, 0] / ex
    ax = np.abs(x)
    avant = marche(-0.15, 0.4, -n[:, 1])
    arriere = marche(-0.1, 0.45, n[:, 1])
    flanc = marche(0.25, 0.75, np.abs(n[:, 0]))
    poids = lambda *noms: sum(w[:, INDICE[a]] for a in noms)
    tronc = np.clip(poids('bassin', 'dos1', 'dos2', 'torse', 'clavicule' + 'G', 'claviculeD') + 0.6 * poids('brasG', 'brasD'), 0, 1)
    h = np.zeros(len(p))

    # --- buste, face avant ---
    monte = z - 1.318
    pec = dome(ax - 0.095, np.where(monte > 0, monte / fondu ** 0.6, monte), 0.088, 0.078, 2.5, 0.62, 14) * avant
    pec *= 1 - 0.35 / fondu ** 2 * ligne(np.stack([ax, z], 1), [(0.03, 1.335), (0.17, 1.352)], 0.007 * fondu) * sec
    abdos = np.zeros(len(p))
    for zc, demi, haut in [(1.186, 0.026, 1.0), (1.132, 0.0255, 1.0), (1.079, 0.0245, 0.92)]:
        abdos = np.maximum(abdos, haut * dome(ax - 0.037, z - zc - (ax - 0.037) * 0.12, 0.033, demi, 3.2, 0.55))
    abdos = np.maximum(abdos, 0.8 * dome(ax - 0.032, z - 0.985, 0.031, 0.072, 2.6, 0.6, 6))
    abdos *= avant
    oblique = 0.85 * dome(ax - 0.112, z - 1.075, 0.036, 0.085, 2.4, 0.7, -9) * np.clip(avant + flanc, 0, 1)
    dentele = np.zeros(len(p))
    for k in range(4):
        dentele = np.maximum(dentele, dome(ax - (0.153 - 0.0085 * k), z - (1.238 - 0.031 * k), 0.03, 0.0135, 2.2, 0.7, -38))
    dentele *= np.clip(avant * 0.7 + flanc, 0, 1) * marche(0.35, -0.05, n[:, 1])
    clavicule = ligne(np.stack([ax, z], 1), [(0.02, 1.416), (0.075, 1.421), (0.13, 1.437), (0.19, 1.438)], 0.009) * avant
    fosse = ligne(np.stack([ax, z], 1), [(0.045, 1.447), (0.10, 1.455)], 0.014) * marche(0.0, 0.5, n[:, 2] - 0.5 * n[:, 1])
    h += tronc * (0.0128 * pec + 0.0052 * abdos * sec + 0.0055 * oblique + 0.0046 * dentele * sec + 0.0045 * clavicule - 0.004 * fosse)
    # Sillons du sternum et de la ligne blanche.
    h -= tronc * avant * sec * (0.0042 / fondu ** 0.6 * np.exp(-(ax / (0.0075 * fondu)) ** 2) * marche(1.20, 1.25, z) * (1 - marche(1.38, 1.41, z))
                                + 0.0026 / fondu ** 0.3 * np.exp(-(ax / (0.005 * fondu)) ** 2) * marche(0.95, 1.0, z) * (1 - marche(1.2, 1.23, z)))
    # Arc des côtes sous les pectoraux.
    h -= tronc * avant * sec * 0.0022 * ligne(np.stack([ax, z], 1), [(0.012, 1.232), (0.055, 1.205), (0.095, 1.150), (0.118, 1.10)], 0.008)
    nombril = np.exp(-((ax / 0.0075) ** 2 + ((z - 1.053) / 0.010) ** 2)) * avant
    h -= tronc * 0.006 * nombril * marche(0.7, 0.95, sec)

    # --- dos ---
    grand_dorsal = dome(ax - 0.108, z - 1.215, 0.078, 0.125, 2.3, 0.7, -18) * np.clip(arriere + 0.7 * flanc, 0, 1)
    trapeze = dome(ax - 0.05, z - 1.40, 0.098, 0.075, 2.0, 0.75, 12) * np.clip(arriere + marche(0.3, 0.8, n[:, 2]), 0, 1)
    trapeze_bas = dome(ax - 0.028, z - 1.27, 0.042, 0.115, 2.0, 0.75, -8) * arriere
    epine = 0.9 * dome(ax - 0.114, z - 1.335, 0.057, 0.036, 2.1, 0.7, 22) * arriere
    lombes = dome(ax - 0.029, z - 1.05, 0.024, 0.135, 2.4, 0.7) * arriere
    dos = np.maximum.reduce([0.0088 * grand_dorsal, 0.009 * trapeze, 0.0066 * trapeze_bas, 0.0074 * epine, 0.0066 * lombes])
    h += tronc * dos
    h -= tronc * arriere * sec * 0.0052 / fondu ** 0.8 * np.exp(-(ax / (0.009 * fondu)) ** 2) * marche(0.93, 1.0, z) * (1 - marche(1.42, 1.47, z))

    # --- cou ---
    cou = poids('cou', 'torse', 'tete')
    for s in (1, -1):
        q = np.stack([x * s, p[:, 1], z], 1)
        d, t = segment(q, (0.014, j['cou'][1] - 0.052, 1.425), (0.062, j['tete'][1] + 0.065, 1.575))
        h += cou * 0.0052 * np.exp(-(d / 0.013) ** 2) * (1 - marche(0.75, 1.0, t))

    # --- membres ---
    for c, s in (('G', 1), ('D', -1)):
        bras = poids('bras' + c, 'brasV' + c, 'clavicule' + c) + 0.35 * poids('avant' + c)
        a, b, m = j['bras' + c], j['avant' + c], j['main' + c]
        t, ang, r = repere_membre(p, a, b, m - b)
        ang = ang * s
        delto = np.zeros(len(p))
        for a0, la in ((-32, 30), (-88, 32), (-146, 34)):
            serre = marche(0.12, 0.62, t)
            centre = a0 + (-88 - a0) * serre * 0.75
            delto = np.maximum(delto, dome(t - 0.10, ecart(ang, centre), 0.44, la * (1 - 0.72 * serre), 2.2, 0.62))
        biceps = dome(t - 0.62, ecart(ang, 4), 0.33, 56, 2.3, 0.65) * (1 - 0.10 * sec * np.exp(-(ecart(ang, 4) / 7) ** 2))
        triceps = np.maximum(dome(t - 0.46, ecart(ang, -138), 0.36, 42, 2.3, 0.62), dome(t - 0.52, ecart(ang, 142), 0.38, 44, 2.3, 0.62))
        brachial = dome(t - 0.76, ecart(ang, -78), 0.2, 24, 2.2, 0.7)
        h += np.clip(bras, 0, 1) * np.maximum.reduce([0.0098 * delto, 0.0115 * biceps, 0.0098 * triceps, 0.0048 * brachial])

        avantbras = poids('avant' + c, 'avantV' + c)
        t, ang, r = repere_membre(p, b, m, a - b)
        ang = ang * s
        masses = np.maximum.reduce([0.0088 * dome(t - 0.20, ecart(ang, -52), 0.40, 36, 2.2, 0.65), 0.0072 * dome(t - 0.27, ecart(ang, -122), 0.42, 34, 2.2, 0.65),
                                    0.0076 * dome(t - 0.24, ecart(ang, 62), 0.40, 50, 2.2, 0.7), 0.003 * dome(t - 0.62, ecart(ang, 8), 0.3, 16, 2.0, 0.8)])
        h += avantbras * masses

        cuisse = poids('cuisse' + c, 'cuisseV' + c) + 0.5 * poids('tibia' + c)
        a, b, m = j['cuisse' + c], j['tibia' + c], j['pied' + c]
        t, ang, r = repere_membre(p, a, b, (0, -1, 0))
        ang = ang * s
        quadri = np.maximum.reduce([0.0088 * dome(t - 0.50, ecart(ang, -4), 0.44, 27, 2.2, 0.65), 0.0092 * dome(t - 0.56, ecart(ang, -56), 0.40, 33, 2.2, 0.65),
                                    0.0105 * dome(t - 0.82, ecart(ang, 40), 0.17, 31, 2.2, 0.62), 0.0055 * dome(t - 0.35, ecart(ang, 92), 0.45, 34, 2.2, 0.7),
                                    0.0085 * dome(t - 0.56, ecart(ang, 154), 0.42, 29, 2.2, 0.65), 0.0085 * dome(t - 0.58, ecart(ang, -154), 0.42, 29, 2.2, 0.65)])
        h += np.clip(cuisse, 0, 1) * quadri
        rotule = dome((t - 0.985) * 0.41, ecart(ang, 0) * np.pi / 180 * r, 0.034, 0.030, 2.3, 0.7) * (np.abs(ecart(ang, 0)) < 80)
        h += np.clip(cuisse + poids('tibia' + c), 0, 1) * 0.006 * rotule

        tibia = poids('tibia' + c)
        t, ang, r = repere_membre(p, b, m, (0, -1, 0))
        ang = ang * s
        mollet = np.maximum.reduce([0.0105 * dome(t - 0.27, ecart(ang, 146), 0.24, 44, 2.3, 0.6), 0.0088 * dome(t - 0.23, ecart(ang, -146), 0.22, 40, 2.3, 0.6),
                                    0.0045 * dome(t - 0.52, ecart(ang, 105), 0.28, 26, 2.2, 0.7), 0.0045 * dome(t - 0.50, ecart(ang, -105), 0.28, 26, 2.2, 0.7),
                                    0.0052 * dome(t - 0.32, ecart(ang, -27), 0.40, 24, 2.2, 0.7)])
        h += tibia * mollet
    return (h - 0.0022 * np.clip(tronc + poids('brasG', 'brasD', 'brasVG', 'brasVD', 'cuisseG', 'cuisseD', 'cuisseVG', 'cuisseVD', 'tibiaG', 'tibiaD'), 0, 1)) * force


def veines(corps, p, n, w, force=1.0, graine=3):
    """Réseau de veines sur les avant-bras et les biceps."""
    alea = np.random.default_rng(graine)
    h = np.zeros(len(p))
    j = corps.j
    for c, s in (('G', 1), ('D', -1)):
        for a, b, ref, os_, angles, plage in [
            (j['avant' + c], j['main' + c], j['bras' + c] - j['avant' + c], ('avant' + c, 'avantV' + c), (-70, -20, 45, 85), (0.05, 0.98)),
            (j['bras' + c], j['avant' + c], j['main' + c] - j['avant' + c], ('bras' + c, 'brasV' + c), (-18, 42), (0.38, 1.02)),
        ]:
            poids = sum(w[:, INDICE[o]] for o in os_)
            t, ang, r = repere_membre(p, a, b, ref)
            ang = ang * s
            longueur = np.linalg.norm(b - a)
            for a0 in angles:
                noeuds = np.linspace(*plage, 9)
                derive = np.cumsum(alea.normal(0, 6.5, 9))
                cible = np.interp(t, noeuds, a0 + derive)
                d = np.abs(ecart(ang, cible)) * np.pi / 180 * r
                fondu = marche(plage[0], plage[0] + 0.12, t) * (1 - marche(plage[1] - 0.15, plage[1], t))
                h += poids * fondu * 0.0013 * np.exp(-(d / 0.0023) ** 2) * (0.6 + 0.4 * np.sin(t * longueur * 90 + a0))
    return h * force
