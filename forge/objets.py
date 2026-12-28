"""Petits objets que les personnages sortent en jeu. Chacun est un maillage sans articulations, posé autour de l'origine :
- bobine : la bobine de Tesla expérimentale, 31 cm de haut ; agrandie, c'est aussi celle qui se dresse derrière lui.
- montre : une montre à gousset, cadran vers la caméra ; les aiguilles sont à part, pour tourner.
usage : python objets.py <bobine|montre> [apercu]"""
import os
import sys

os.environ['SQUELETTE'] = 'objet:'
from atelier_perso import *  # noqa: E402
from mecanique import *  # noqa: E402
from appareils import *  # noqa: E402

CUIVRES = dict(cuir=(0.05, 0.026, 0.016), cable=(0.016, 0.013, 0.012), bois=(0.150, 0.045, 0.020))
O = np.zeros(3)


def bobine_experimentale(a):
    p = lambda x, y, z: np.array([x, y, z])
    a.ici('bois', 'objet').tour([(0, 0.006), (0.070, 0.006), (0.070, 0.016), (0.063, 0.020), (0.063, 0.026), (0, 0.026)], O, Z, 32, 0.002)
    for k in range(4):
        an = math.radians(45 + 90 * k)
        a.ici('laiton').cylindre(p(0.056 * math.cos(an), 0.056 * math.sin(an), 0), p(0.056 * math.cos(an), 0.056 * math.sin(an), 0.007), 0.0065, chanfrein=0.001, cotes=10, bouts=(1, 0))
    a.ici('laiton').anneau((0, 0, 0.027), Z, 0.0570, 0.0605, 0.0016, 0.0006, 32)
    # Primaire sur trois colonnettes de porcelaine.
    a.ici('cuivre').tube(spirale(O, 0.0435, 0.034, 0.080, 5.5, 60 if a.fin else 22), 0.0034, 7)
    for k in range(3):
        an = math.radians(90 + 120 * k)
        x, y = 0.0435 * math.cos(an), 0.0435 * math.sin(an)
        a.ici('porcelaine').cylindre(p(x, y, 0.026), p(x, y, 0.088), 0.0050, chanfrein=0.001, cotes=9, bouts=(0, 1))
        a.ici('laiton').boule(p(x, y, 0.091), 0.0042, 10, etages=6)
    # Secondaire, tore et boule.
    a.ici('porcelaine').tour([(0, 0.026), (0.0290, 0.026), (0.0290, 0.033), (0.0240, 0.034)], O, Z, 28, 0.001)
    a.ici('bobinage').tour([(0.0245, 0.032), (0.0245, 0.226)], O, Z, 32)
    a.ici('porcelaine').tour([(0.0240, 0.222), (0.0290, 0.224), (0.0290, 0.232), (0, 0.234)], O, Z, 28, 0.001)
    a.ici('laiton')
    a.cylindre(p(0, 0, 0.233), p(0, 0, 0.252), 0.0290, chanfrein=0.001, cotes=24, bouts=(0, 1))
    tore(a, p(0, 0, 0.249), 0.0440, 0.0150, 36, 12)
    a.cylindre(p(0, 0, 0.250), p(0, 0, 0.284), 0.0030, chanfrein=0, cotes=10, bouts=(0, 0))
    a.boule(p(0, 0, 0.294), 0.0120, 20, etages=12)
    # Deux bornes et leurs fils.
    for s in (1, -1):
        a.ici('laiton').cylindre(p(0, s * 0.0560, 0.026), p(0, s * 0.0560, 0.040), 0.0036, chanfrein=0.001, cotes=10)
        a.boule(p(0, s * 0.0560, 0.043), 0.0046, 10, etages=6)
        a.ici('cuivre').tube([p(0, s * 0.0560, 0.036), p(0.010, s * 0.0530, 0.050), p(0.006, s * 0.0435, 0.036 if s > 0 else 0.078)], 0.0014, 5, 0.008, bouts=False)


def boitier(a):
    face = lambda r, h: (r * 1.15, h * 1.15)
    a.ici('or', 'objet').tour([face(*q) for q in ((0, -0.0062), (0.0140, -0.0060), (0.0222, -0.0036), (0.0248, 0), (0.0241, 0.0034), (0.0224, 0.0052), (0.0208, 0.0044))], O, -X, 34, 0.0008, haut=Z)
    a.ici('cadran').tour([face(0.0212, 0.0040), face(0, 0.0041)], O, -X, 34, haut=Z)
    a.ici('or').cylindre((0, 0, 0.0275), (0, 0, 0.0335), 0.0040, chanfrein=0.0008, cotes=12)
    t = np.linspace(0, 2 * np.pi, 25 if a.fin else 15)
    a.tube(np.stack([0 * t, 0.0068 * np.sin(t), 0.0385 + 0.0068 * np.cos(t)], 1), 0.0013, 6, bouts=False)


def aiguille(longueur, large, hauteur):
    def faire(a):
        a.ici('bleui', 'objet').plaque(np.array([(-large * 0.7, -0.0045), (large * 0.7, -0.0045), (large, longueur * 0.30), (0, longueur), (-large, longueur * 0.30)]), 0.0004, (-hauteur, 0, 0), -Y, Z, 0)
        a.cylindre((-hauteur, 0, 0), (-hauteur - 0.0008, 0, 0), 0.0017, chanfrein=0, cotes=10, bouts=(0, 1))
    return faire


def matieres_montre(P):
    out = matieres_appareils(P)
    m = Matiere('bleui')
    out['bleui'] = m.finir((0.020, 0.032, 0.085), 0.24, 1)
    m = Matiere('cadran')  # émail blanc, douze traits, un petit cadran pour les secondes ; aucune marque
    dx, dz = m.y * -1, m.z
    loin = (dx * dx + dz * dz).puis(0.5)
    c = m.nuance((0.80, 0.77, 0.69), m.bruit(180, 4) * 0.12 + 0.93)
    encre = (0.014, 0.013, 0.014)
    for k in range(30):
        an = math.pi * k / 30
        u, v = math.sin(an), math.cos(an)
        long_ = 0.0168 if k % 5 == 0 else 0.0206
        c = m.mel(c, encre, (dx * v - dz * u).abs().seuil(*((0.00068, 0.00050) if k % 5 == 0 else (0.00028, 0.00016))) * loin.seuil(long_, long_ + 0.0003) * loin.seuil(0.0225, 0.0222))
    petit = (dx * dx + (dz + 0.0105) * (dz + 0.0105)).puis(0.5)
    c = m.mel(c, encre, (petit - 0.0052).abs().seuil(0.00034, 0.00020))
    c = m.mel(c, encre, dx.abs().seuil(0.00030, 0.00018) * (petit * 1.0).seuil(0.0046, 0.0044) * (dz + 0.0105).seuil(-0.0010, -0.0006))
    out['cadran'] = m.finir(c, 0.10)
    return out


# nom : (pièces, matières, côté des images, épaisseur de cuisson)
OBJETS = {
    'bobine': (dict(bobine=bobine_experimentale), matieres_appareils, 1024, 0.003),
    'montre': (dict(montre=boitier, heures=aiguille(0.0125, 0.0013, 0.0052), minutes=aiguille(0.0200, 0.0010, 0.0060)), matieres_montre, 512, 0.0008),
}
DENSITES = dict(bobinage=1.4, bois=0.8, porcelaine=0.8, cadran=1.6, bleui=1.0)
BRILLE = dict(bobinage=-0.45)  # s'éclaire quand le courant passe

nom = next(n for n in sys.argv[1:] if n in OBJETS)
parties, matieres, cote, saillie = OBJETS[nom]
vider()
groupes = {}
for partie, faire in parties.items():
    fin, leger = Assemblage(True), Assemblage(False)
    faire(fin)
    faire(leger)
    fins, legers = fin.objets(f'-{partie}'), leger.objets(f'-{partie}-leger')
    groupes[partie] = [Piece(n, fins[n][0], ob, w, DENSITES.get(n, 1.0), BRILLE.get(n, 0), uv_source=True, saillie=saillie) for n, (ob, w) in legers.items()]
pieces = [p for lot in groupes.values() for p in lot]
print({partie: sum(len(f.vertices) - 2 for p in lot for f in p.leger.data.polygons) for partie, lot in groupes.items()}, 'triangles')
if APERCU:
    vues = {'bobine': [('trois', (-0.55, -0.62, 0.42), (0, 0, 0.150), 70, 700, 900)], 'montre': [('face', (-0.30, 0.02, 0.05), (0, 0, 0.004), 120, 700, 800), ('trois', (-0.22, -0.20, 0.06), (0, 0, 0.004), 120, 700, 800)]}
    apercu(nom, pieces, [], matieres, CUIVRES, vues[nom])
else:
    etaler(pieces, 0.004)
    poser(pieces, matieres(CUIVRES))
    cuire(pieces, 'objet-' + nom, cote)
    rapprocher(pieces)
    exporter(SORTIE + f'objet-{nom}.glb', dict(objet=O), [(partie, [dict(donnees(p), nom=p.nom) for p in lot]) for partie, lot in groupes.items()], {})
    dit('export', os.path.getsize(SORTIE + f'objet-{nom}.glb') // 1024, 'Ko')
