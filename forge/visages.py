"""Morphologies et visages. Personnages originaux : aucun ne reprend une personne réelle."""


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

EPEISTE = dict(
    macro=dict(muscle=0.62, poids=0.32, taille=0.545, proportions=1.0, caucasian=0.85, asian=0.15, age=0.5, genre=0.9),
    details={
        **deux('armslegs', ('upperarm-scale-vert-incr', 0.3), ('lowerarm-scale-vert-incr', 0.3)),
        'torso/torso-vshape-incr': 0.25,
        'head/head-oval': 0.35, 'head/head-invertedtriangular': 0.2, 'head/head-fat-decr': 0.3, 'head/head-scale-vert-incr': 0.1,
        'chin/chin-width-decr': 0.25, 'chin/chin-height-incr': 0.15, 'chin/chin-prominent-incr': 0.2, 'chin/chin-bones-incr': 0.2,
        'eyebrows/eyebrows-angle-up': 0.25, 'eyebrows/eyebrows-trans-up': 0.1,
        **deux('eyes', ('eye-scale-incr', 0.12), ('eye-corner2-up', 0.35), ('eye-height2-incr', 0.1)),
        **deux('cheek', ('cheek-bones-incr', 0.6), ('cheek-volume-decr', 0.45), ('cheek-inner-decr', 0.35)),
        'nose/nose-point-width-decr': 0.3, 'nose/nose-width2-decr': 0.35, 'nose/nose-width1-decr': 0.2, 'nose/nose-hump-incr': 0.2, 'nose/nose-scale-vert-incr': 0.1, 'nose/nose-point-up': 0.12, 'nose/nose-flaring-decr': 0.3,
        'mouth/mouth-upperlip-volume-incr': 0.15, 'mouth/mouth-lowerlip-volume-incr': 0.2, 'mouth/mouth-scale-horiz-decr': 0.12, 'mouth/mouth-cupidsbow-incr': 0.3,
        **deux('ears', ('ear-wing-decr', 0.4), ('ear-scale-decr', 0.15)),
        'expression/units/caucasian/eyebrows-left-down': 0.15, 'expression/units/caucasian/eyebrows-right-down': 0.1, 'expression/units/caucasian/mouth-corner-puller': 0.12,
    },
    peau=('skin_young_caucasian_male_bare.jpg', 'skin_young_caucasian_male2_bare.jpg', 0.35),
    yeux='eyes_ice.png',
    sourcils='eyebrows_eyebrow004',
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
