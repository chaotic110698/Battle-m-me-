"""Morphologies et visages. Personnages originaux, sauf les hommages (Stephen Hawking, Nikola Tesla, Albert Einstein, Charles Darwin), modelés à la main, sans photo."""


def deux(prefixe, *reglages):
    """Applique un réglage aux deux côtés (l- et r-)."""
    return {f'{prefixe}/{c}-{nom}': v for nom, v in reglages for c in 'lr'}


BOXEUR = dict(
    macro=dict(muscle=1.0, poids=0.52, taille=0.46, proportions=0.85, african=0.5, caucasian=0.35, asian=0.15, age=0.53),
    details={
        **deux('armslegs', ('upperarm-shoulder-muscle-incr', 0.5), ('upperarm-muscle-incr', 0.45), ('lowerarm-muscle-incr', 0.5), ('upperarm-scale-vert-incr', 0.55), ('lowerarm-scale-vert-incr', 0.55), ('lowerleg-muscle-incr', 0.35), ('upperleg-muscle-incr', 0.3)),
        'torso/torso-vshape-incr': 0.55, 'torso/torso-muscle-dorsi-incr': 0.6, 'torso/torso-muscle-pectoral-incr': 0.5, 'stomach/stomach-tone-incr': 0.6,
        'neck/neck-scale-horiz-incr': 0.55, 'neck/neck-scale-depth-incr': 0.35, 'neck/neck-back-scale-depth-incr': 0.4,
        'head/head-square': 0.45, 'head/head-angle-out': 0.2, 'head/head-fat-decr': 0.2,
        'chin/chin-width-incr': 0.55, 'chin/chin-prominent-incr': 0.35, 'chin/chin-bones-incr': 0.5, 'chin/chin-cleft-incr': 0.35, 'chin/chin-height-incr': 0.15,
        'forehead/forehead-scale-vert-decr': 0.25, 'forehead/forehead-trans-backward': 0.15,
        'eyebrows/eyebrows-trans-forward': 0.7, 'eyebrows/eyebrows-trans-down': 0.35, 'eyebrows/eyebrows-angle-down': 0.35,
        **deux('eyes', ('eye-height2-decr', 0.35), ('eye-push1-in', 0.25), ('eye-bag-incr', 0.25), ('eye-scale-decr', 0.15)),
        **deux('cheek', ('cheek-bones-incr', 0.55), ('cheek-volume-decr', 0.35), ('cheek-inner-decr', 0.3)),
        'nose/nose-hump-incr': 0.45, 'nose/nose-width2-incr': 0.4, 'nose/nose-width3-incr': 0.25, 'nose/nose-scale-depth-decr': 0.15, 'nose/nose-trans-in': 0.18, 'nose/nose-compression-compress': 0.2,
        'mouth/mouth-scale-horiz-incr': 0.2, 'mouth/mouth-upperlip-volume-decr': 0.1, 'mouth/mouth-angles-down': 0.15,
        **deux('ears', ('ear-scale-decr', 0.25), ('ear-wing-decr', 0.35), ('ear-flap-incr', 0.3)),
        'expression/units/african/eyebrows-left-down': 0.35, 'expression/units/african/eyebrows-right-down': 0.4,
        'expression/units/african/mouth-compression': 0.25,
    },
    peau=('skin_young_african_male_bare.jpg', 'skin_middleage_caucasian_male_bare.jpg', 0.42),
    yeux='eyes_brownlight.png',
    sourcils='eyebrows_eyebrow001',
)

# D'après le portrait de d'Artagnan par Dumas (« Les Trois Mousquetaires », chapitre premier) : visage long et brun,
# pommettes saillantes, mâchoires fortes, œil ouvert et intelligent, nez crochu mais finement dessiné.
EPEISTE = dict(
    macro=dict(muscle=0.62, poids=0.32, taille=0.545, proportions=1.0, caucasian=0.85, asian=0.15, age=0.5, genre=0.9),
    details={
        **deux('armslegs', ('upperarm-scale-vert-incr', 0.3), ('lowerarm-scale-vert-incr', 0.3)),
        'torso/torso-vshape-incr': 0.25,
        'head/head-rectangular': 0.35, 'head/head-fat-decr': 0.35, 'head/head-scale-vert-incr': 0.15,
        'forehead/forehead-scale-vert-incr': 0.15, 'neck/neck-scale-horiz-incr': 0.2,
        'chin/chin-width-incr': 0.3, 'chin/chin-height-incr': 0.25, 'chin/chin-prominent-incr': 0.4, 'chin/chin-bones-incr': 0.7, 'chin/chin-cleft-incr': 0.2,
        'eyebrows/eyebrows-trans-forward': 0.45, 'eyebrows/eyebrows-angle-up': 0.1, 'eyebrows/eyebrows-trans-down': 0.12,
        **deux('eyes', ('eye-height2-decr', 0.1), ('eye-push1-in', 0.15), ('eye-bag-incr', 0.12)),
        **deux('cheek', ('cheek-bones-incr', 0.75), ('cheek-volume-decr', 0.5), ('cheek-inner-decr', 0.35)),
        'nose/nose-hump-incr': 0.60, 'nose/nose-width1-decr': 0.2, 'nose/nose-width2-decr': 0.15, 'nose/nose-scale-vert-incr': 0.2, 'nose/nose-scale-depth-incr': 0.15, 'nose/nose-point-down': 0.15,
        'mouth/mouth-scale-horiz-incr': 0.05, 'mouth/mouth-cupidsbow-incr': 0.15,
        **deux('ears', ('ear-wing-decr', 0.4), ('ear-scale-decr', 0.15)),
        'expression/units/caucasian/eyebrows-left-down': 0.2, 'expression/units/caucasian/eyebrows-right-down': 0.1, 'expression/units/caucasian/mouth-corner-puller': 0.15,
    },
    peau=('skin_young_caucasian_male_bare.jpg', 'skin_middleage_caucasian_male_bare.jpg', 0.45),
    yeux='eyes_brown.png',
    sourcils='eyebrows_eyebrow001',
)

STICKMAN = dict(
    macro=dict(muscle=0.72, poids=0.22, taille=0.5, proportions=1.0, caucasian=1.0, age=0.5),
    details={
        **deux('armslegs', ('upperarm-scale-vert-incr', 0.5), ('lowerarm-scale-vert-incr', 0.5), ('upperarm-fat-decr', 0.4), ('lowerarm-fat-decr', 0.3), ('upperleg-fat-decr', 0.4)),
        'torso/torso-vshape-incr': 0.4, 'head/head-fat-decr': 0.3,
    },
    peau=('skin_young_caucasian_male_bare.jpg', None, 0),
    yeux='eyes_grey.png',
    sourcils='eyebrows_eyebrow004',
)

# L'archétype du mème, sans reprendre le visage de son modèle : mâchoire carrée, menton fendu, pommettes hautes, joues
# creuses, regard plissé, sourire en coin. Le corps est celui d'un culturiste en compétition.
GIGACHAD = dict(
    macro=dict(muscle=1.0, poids=0.60, taille=0.62, proportions=1.0, caucasian=0.9, asian=0.05, african=0.05, age=0.52),
    details={
        **deux('armslegs', ('upperarm-shoulder-muscle-incr', 0.95), ('upperarm-muscle-incr', 0.95), ('lowerarm-muscle-incr', 0.95), ('upperleg-muscle-incr', 0.85), ('lowerleg-muscle-incr', 0.95),
               ('upperarm-scale-vert-incr', 0.3), ('lowerarm-scale-vert-incr', 0.25), ('hand-scale-incr', 0.40), ('hand-fingers-diameter-incr', 0.5),
               *((f'{membre}-scale-{sens}-incr', v) for membre, v in (('upperarm', 0.55), ('lowerarm', 0.45), ('upperleg', 0.45), ('lowerleg', 0.35)) for sens in ('horiz', 'depth'))),
        'torso/torso-vshape-incr': 0.85, 'torso/torso-muscle-dorsi-incr': 1.0, 'torso/torso-muscle-pectoral-incr': 1.0, 'stomach/stomach-tone-incr': 1.0,
        'torso/torso-scale-horiz-incr': 0.35, 'torso/torso-scale-depth-incr': 0.30,
        'neck/neck-scale-horiz-incr': 1.0, 'neck/neck-scale-depth-incr': 0.5, 'neck/neck-back-scale-depth-incr': 0.8,
        'head/head-square': 0.3, 'head/head-rectangular': 0.25, 'head/head-fat-decr': 0.6, 'head/head-angle-out': 0.1,
        'chin/chin-width-incr': 0.6, 'chin/chin-prominent-incr': 0.55, 'chin/chin-bones-incr': 0.95, 'chin/chin-cleft-incr': 0.7, 'chin/chin-height-incr': 0.32,
        'forehead/forehead-scale-vert-decr': 0.05, 'forehead/forehead-temple-decr': 0.2,
        'eyebrows/eyebrows-trans-forward': 0.6, 'eyebrows/eyebrows-trans-down': 0.45, 'eyebrows/eyebrows-angle-up': 0.1,
        **deux('eyes', ('eye-height2-decr', 0.10), ('eye-push1-in', 0.20), ('eye-corner2-up', 0.40), ('eye-corner1-down', 0.15)),
        **deux('cheek', ('cheek-bones-incr', 0.95), ('cheek-volume-decr', 0.85), ('cheek-inner-decr', 0.5)),
        'nose/nose-hump-decr': 0.10, 'nose/nose-width2-decr': 0.15, 'nose/nose-scale-depth-incr': 0.10, 'nose/nose-point-width-decr': 0.2, 'nose/nose-base-up': 0.1,
        'mouth/mouth-cupidsbow-incr': 0.2, 'mouth/mouth-lowerlip-volume-incr': 0.4, 'mouth/mouth-upperlip-volume-incr': 0.25,
        **deux('ears', ('ear-wing-decr', 0.5), ('ear-scale-decr', 0.2)),
        'expression/units/caucasian/eyebrows-left-down': 0.15, 'expression/units/caucasian/eyebrows-right-down': 0.25,
        'expression/units/caucasian/eye-left-slit': 0.15, 'expression/units/caucasian/eye-right-slit': 0.15,
        'expression/units/caucasian/mouth-corner-puller': 0.32,
    },
    peau=('skin_young_caucasian_male_bare.jpg', 'skin_middleage_caucasian_male_bare.jpg', 0.35),
    yeux='eyes_brownlight.png',
    sourcils='eyebrows_eyebrow009',
)

# Hommage : ni photo ni relevé, des réglages choisis à la main pour l'évoquer. Front haut, oreilles généreuses, regard
# clair et vif sous des sourcils levés, nez assez long, grande bouche et sourire en coin.
HAWKING = dict(
    macro=dict(muscle=0.30, poids=0.30, taille=0.50, proportions=0.5, caucasian=1.0, age=0.78),
    details={
        'head/head-oval': 0.35, 'head/head-fat-decr': 0.30, 'head/head-scale-vert-incr': 0.10, 'head/head-angle-in': 0.15,
        'forehead/forehead-scale-vert-incr': 0.35, 'forehead/forehead-temple-decr': 0.15, 'forehead/forehead-trans-forward': 0.10,
        'chin/chin-width-decr': 0.20, 'chin/chin-height-incr': 0.15, 'chin/chin-bones-decr': 0.15, 'chin/chin-jaw-drop-incr': 0.10,
        'eyebrows/eyebrows-trans-up': 0.35, 'eyebrows/eyebrows-angle-down': 0.15,
        **deux('eyes', ('eye-corner2-down', 0.35), ('eye-bag-incr', 0.35), ('eye-scale-incr', 0.10), ('eye-eyefold-angle-down', 0.3)),
        **deux('cheek', ('cheek-bones-incr', 0.35), ('cheek-volume-decr', 0.25), ('cheek-inner-decr', 0.30)),
        'nose/nose-scale-vert-incr': 0.30, 'nose/nose-scale-depth-incr': 0.15, 'nose/nose-point-width-incr': 0.35, 'nose/nose-width2-incr': 0.15, 'nose/nose-width3-incr': 0.15, 'nose/nose-base-down': 0.10,
        'mouth/mouth-scale-horiz-incr': 0.45, 'mouth/mouth-lowerlip-volume-incr': 0.35, 'mouth/mouth-laugh-lines-in': 0.45, 'mouth/mouth-dimples-in': 0.30,
        **deux('ears', ('ear-scale-incr', 0.30), ('ear-lobe-incr', 0.30), ('ear-wing-incr', 0.15)),
        'neck/neck-scale-horiz-decr': 0.35, 'neck/neck-double-incr': 0.15,
        'expression/units/caucasian/eyebrows-left-up': 0.55, 'expression/units/caucasian/eyebrows-right-up': 0.35,
        'expression/units/caucasian/eyebrows-left-inner-up': 0.35, 'expression/units/caucasian/eyebrows-right-inner-up': 0.35,
        'expression/units/caucasian/mouth-corner-puller': 0.85, 'expression/units/caucasian/mouth-part-later': 0.10,
        'expression/units/caucasian/eye-left-slit': 0.20, 'expression/units/caucasian/eye-right-slit': 0.20,
    },
    peau=('skin_middleage_caucasian_male_bare.jpg', 'skin_old_caucasian_male_bare.jpg', 0.55),
    yeux='eyes_blue.png',
    sourcils='eyebrows_eyebrow001',
)

# Hommage : ni photo ni relevé, des réglages choisis à la main d'après ce qu'on raconte de lui. Très grand et mince, visage
# long en triangle, front haut, pommettes marquées, nez droit et fin, lèvres minces, regard clair et enfoncé, menton étroit.
TESLA = dict(
    macro=dict(muscle=0.45, poids=0.22, taille=0.60, proportions=0.95, caucasian=1.0, age=0.64),
    details={
        **deux('armslegs', ('upperarm-scale-vert-incr', 0.2), ('lowerarm-scale-vert-incr', 0.2)),
        'torso/torso-vshape-incr': 0.15,
        'head/head-oval': 0.25, 'head/head-invertedtriangular': 0.45, 'head/head-fat-decr': 0.50, 'head/head-scale-vert-incr': 0.30, 'head/head-scale-horiz-decr': 0.20,
        'forehead/forehead-scale-vert-incr': 0.25, 'forehead/forehead-temple-decr': 0.20,
        'chin/chin-width-decr': 0.55, 'chin/chin-height-incr': 0.25, 'chin/chin-prominent-incr': 0.25, 'chin/chin-bones-decr': 0.10,
        'eyebrows/eyebrows-trans-down': 0.35, 'eyebrows/eyebrows-trans-forward': 0.45, 'eyebrows/eyebrows-angle-down': 0.05,
        **deux('eyes', ('eye-push1-in', 0.45), ('eye-height2-decr', 0.12), ('eye-bag-incr', 0.15), ('eye-corner2-down', 0.12), ('eye-eyefold-angle-down', 0.25)),
        **deux('cheek', ('cheek-bones-incr', 0.90), ('cheek-volume-decr', 0.65), ('cheek-inner-decr', 0.50)),
        'nose/nose-scale-vert-incr': 0.35, 'nose/nose-width1-decr': 0.30, 'nose/nose-width2-decr': 0.35, 'nose/nose-width3-decr': 0.25, 'nose/nose-scale-depth-incr': 0.15, 'nose/nose-hump-incr': 0.15,
        'nose/nose-point-width-decr': 0.25, 'nose/nose-point-down': 0.10,
        'mouth/mouth-scale-horiz-decr': 0.18, 'mouth/mouth-upperlip-volume-decr': 0.35, 'mouth/mouth-lowerlip-volume-decr': 0.15, 'mouth/mouth-laugh-lines-in': 0.40,
        **deux('ears', ('ear-wing-incr', 0.15), ('ear-scale-incr', 0.10)),
        'neck/neck-scale-horiz-decr': 0.15, 'neck/neck-scale-vert-incr': 0.20,
        'expression/units/caucasian/eyebrows-left-down': 0.20, 'expression/units/caucasian/eyebrows-right-down': 0.20,
        'expression/units/caucasian/mouth-corner-puller': 0.10, 'expression/units/caucasian/eye-left-slit': 0.18, 'expression/units/caucasian/eye-right-slit': 0.18,
    },
    peau=('skin_young_caucasian_male_bare.jpg', 'skin_middleage_caucasian_male_bare.jpg', 0.80),
    yeux='eyes_grey.png',
    sourcils='eyebrows_eyebrow001',
)

# Hommage : ni photo ni relevé, des réglages choisis à la main d'après ce qu'on raconte de lui, vers soixante-dix ans. Visage
# plein, grand front ridé, sourcils levés vers le milieu, yeux sombres et doux aux paupières lourdes, nez fort et rond du bout.
EINSTEIN = dict(
    macro=dict(muscle=0.34, poids=0.33, taille=0.47, proportions=0.55, caucasian=1.0, age=0.80),
    details={
        'torso/torso-scale-horiz-decr': 0.10,
        'head/head-oval': 0.30, 'head/head-round': 0.25, 'head/head-scale-horiz-incr': 0.10, 'head/head-back-scale-depth-incr': 0.20,
        'forehead/forehead-scale-vert-incr': 0.45, 'forehead/forehead-trans-forward': 0.15, 'forehead/forehead-temple-decr': 0.10,
        'chin/chin-width-decr': 0.15, 'chin/chin-height-decr': 0.15, 'chin/chin-bones-decr': 0.30, 'chin/chin-jaw-drop-incr': 0.20,
        'eyebrows/eyebrows-trans-forward': 0.45, 'eyebrows/eyebrows-angle-down': 0.30, 'eyebrows/eyebrows-trans-down': 0.10,
        **deux('eyes', ('eye-scale-incr', 0.20), ('eye-corner2-down', 0.45), ('eye-bag-incr', 0.55), ('eye-bag-height-incr', 0.25), ('eye-eyefold-angle-down', 0.50), ('eye-push1-in', 0.25), ('eye-height2-incr', 0.30)),
        **deux('cheek', ('cheek-bones-incr', 0.25), ('cheek-volume-incr', 0.25), ('cheek-trans-down', 0.30), ('cheek-inner-decr', 0.25)),
        'nose/nose-scale-horiz-incr': 0.25, 'nose/nose-scale-depth-incr': 0.25, 'nose/nose-scale-vert-incr': 0.25, 'nose/nose-width1-incr': 0.15, 'nose/nose-width2-incr': 0.35, 'nose/nose-width3-incr': 0.30,
        'nose/nose-point-width-incr': 0.65, 'nose/nose-volume-incr': 0.35, 'nose/nose-hump-incr': 0.15, 'nose/nose-point-down': 0.20, 'nose/nose-base-down': 0.15, 'nose/nose-nostrils-width-incr': 0.20,
        'mouth/mouth-laugh-lines-in': 0.35, 'mouth/mouth-upperlip-volume-decr': 0.25, 'mouth/mouth-scale-horiz-incr': 0.10,
        **deux('ears', ('ear-lobe-incr', 0.55), ('ear-scale-vert-incr', 0.35), ('ear-scale-incr', 0.15), ('ear-wing-incr', 0.10)),
        'neck/neck-double-incr': 0.30, 'neck/neck-scale-horiz-decr': 0.20,
        'expression/units/caucasian/eyebrows-left-inner-up': 0.65, 'expression/units/caucasian/eyebrows-right-inner-up': 0.65,
        'expression/units/caucasian/eyebrows-left-up': 0.35, 'expression/units/caucasian/eyebrows-right-up': 0.25,
        'expression/units/caucasian/mouth-corner-puller': 0.85, 'expression/units/caucasian/eye-left-slit': 0.04, 'expression/units/caucasian/eye-right-slit': 0.04,
    },
    peau=('skin_middleage_caucasian_male_bare.jpg', 'skin_old_caucasian_male_bare.jpg', 0.60),
    yeux='eyes_brown.png',
    sourcils='eyebrows_eyebrow001',
)

# Hommage : ni photo ni relevé, des réglages choisis à la main d'après ce qu'on raconte de lui, vers soixante-cinq ans. Très grand,
# tête longue, front large et haut, arcades fortes qui ombragent des yeux attentifs, nez large et un peu charnu, joues creusées par l'âge.
DARWIN = dict(
    macro=dict(muscle=0.42, poids=0.30, taille=0.60, proportions=0.90, caucasian=1.0, age=0.80),
    details={
        **deux('armslegs', ('upperarm-scale-vert-incr', 0.15), ('lowerarm-scale-vert-incr', 0.15)),
        'head/head-oval': 0.30, 'head/head-rectangular': 0.25, 'head/head-scale-vert-incr': 0.20, 'head/head-back-scale-depth-incr': 0.15, 'head/head-fat-decr': 0.10,
        'forehead/forehead-scale-vert-incr': 0.50, 'forehead/forehead-trans-forward': 0.30, 'forehead/forehead-temple-decr': 0.10,
        'chin/chin-width-decr': 0.10, 'chin/chin-height-incr': 0.15, 'chin/chin-bones-decr': 0.10,
        'eyebrows/eyebrows-trans-forward': 0.85, 'eyebrows/eyebrows-trans-down': 0.45, 'eyebrows/eyebrows-angle-down': 0.25,
        **deux('eyes', ('eye-push1-in', 0.55), ('eye-height2-decr', 0.05), ('eye-bag-incr', 0.55), ('eye-bag-height-incr', 0.20), ('eye-corner2-down', 0.40), ('eye-eyefold-angle-down', 0.50)),
        **deux('cheek', ('cheek-bones-incr', 0.55), ('cheek-volume-decr', 0.25), ('cheek-trans-down', 0.20), ('cheek-inner-decr', 0.30)),
        'nose/nose-scale-horiz-incr': 0.25, 'nose/nose-scale-vert-incr': 0.15, 'nose/nose-scale-depth-incr': 0.10, 'nose/nose-width1-incr': 0.20, 'nose/nose-width2-incr': 0.35, 'nose/nose-width3-incr': 0.25,
        'nose/nose-point-width-incr': 0.60, 'nose/nose-volume-incr': 0.25, 'nose/nose-base-down': 0.05,
        'mouth/mouth-laugh-lines-in': 0.40, 'mouth/mouth-upperlip-volume-decr': 0.35, 'mouth/mouth-lowerlip-volume-decr': 0.10,
        **deux('ears', ('ear-lobe-incr', 0.50), ('ear-scale-vert-incr', 0.30), ('ear-scale-incr', 0.15)),
        'neck/neck-scale-horiz-decr': 0.10, 'neck/neck-scale-vert-incr': 0.10,
        'expression/units/caucasian/eyebrows-left-inner-up': 0.25, 'expression/units/caucasian/eyebrows-right-inner-up': 0.25,
        'expression/units/caucasian/mouth-corner-puller': 0.45, 'expression/units/caucasian/eye-left-slit': 0.06, 'expression/units/caucasian/eye-right-slit': 0.06,
    },
    peau=('skin_middleage_caucasian_male_bare.jpg', 'skin_old_caucasian_male_bare.jpg', 0.65),
    yeux='eyes_grey.png',
    sourcils='eyebrows_eyebrow001',
)

# Hommage : ni photo ni relevé, des réglages choisis à la main d'après ce qu'on raconte de lui, vers cinquante ans. Visage long et
# fin, front haut, grand nez droit, yeux un peu saillants au regard fixe, joues creuses, lèvres minces et serrées, menton étroit et fendu.
NEWTON = dict(
    macro=dict(muscle=0.38, poids=0.20, taille=0.60, proportions=0.90, caucasian=1.0, age=0.68),
    details={
        **deux('armslegs', ('upperarm-scale-vert-incr', 0.15), ('lowerarm-scale-vert-incr', 0.15)),
        'head/head-oval': 0.45, 'head/head-fat-decr': 0.45, 'head/head-scale-vert-incr': 0.20, 'head/head-scale-horiz-decr': 0.25,
        'forehead/forehead-scale-vert-incr': 0.40, 'forehead/forehead-temple-decr': 0.15,
        'chin/chin-width-decr': 0.50, 'chin/chin-height-incr': 0.25, 'chin/chin-prominent-incr': 0.20, 'chin/chin-cleft-incr': 0.30,
        'eyebrows/eyebrows-trans-down': 0.10, 'eyebrows/eyebrows-trans-forward': 0.25, 'eyebrows/eyebrows-angle-up': 0.20,
        **deux('eyes', ('eye-scale-incr', 0.12), ('eye-bag-incr', 0.30), ('eye-corner2-down', 0.10), ('eye-eyefold-angle-down', 0.25)),
        **deux('cheek', ('cheek-bones-incr', 0.70), ('cheek-volume-decr', 0.50), ('cheek-inner-decr', 0.40)),
        'nose/nose-scale-vert-incr': 0.45, 'nose/nose-scale-depth-incr': 0.25, 'nose/nose-width2-decr': 0.20, 'nose/nose-width1-decr': 0.15, 'nose/nose-hump-incr': 0.20, 'nose/nose-point-down': 0.15,
        'mouth/mouth-scale-horiz-decr': 0.15, 'mouth/mouth-upperlip-volume-decr': 0.45, 'mouth/mouth-lowerlip-volume-decr': 0.20, 'mouth/mouth-laugh-lines-in': 0.45,
        'neck/neck-scale-horiz-decr': 0.10, 'neck/neck-scale-vert-incr': 0.10,
        'expression/units/caucasian/eyebrows-left-down': 0.10, 'expression/units/caucasian/eyebrows-right-down': 0.10,
        'expression/units/caucasian/eye-left-slit': 0.06, 'expression/units/caucasian/eye-right-slit': 0.06,
    },
    peau=('skin_young_caucasian_male_bare.jpg', 'skin_middleage_caucasian_male_bare.jpg', 0.80),
    yeux='eyes_brownlight.png',
    sourcils='eyebrows_eyebrow001',
)
