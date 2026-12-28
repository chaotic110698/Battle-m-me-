"""Ce que partagent les personnages en costume de ville : visage, sourcils, mains, cheveux peignés, veste et pantalon."""
from atelier_perso import *
from nuances import X as Valeur
from tenues import attribut, lire_attribut
import peaux

COTES = (('G', 1), ('D', -1))
DENTS = 'teeth_teeth_shape03'
seul = lambda ob, **p: melanger_poids(**{k: np.full(len(ob.data.vertices), x) for k, x in p.items()})


def trait(p, pts, largeur):
    return ligne(p, pts, largeur)


# ---------- visage ----------
def yeux_et_dents(C):
    _, t, p = C.accessoire('eyes_low-poly')
    yeux = maillage('yeux', p, t['faceSizes'], t['faceVerts'], t['uvs'], t['faceUVs'])
    _, t, p = C.accessoire(DENTS)
    return yeux, maillage('dents', p, t['faceSizes'], t['faceVerts'], t['uvs'], t['faceUVs'])


def alleger_dents(dents, ratio=0.16):
    """Les dents se devinent à peine : on les allège. Rend, pour chaque point gardé, celui d'origine dont il suit les mouvements."""
    toutes = KDTree(len(dents.data.vertices))
    for i, q in enumerate(points(dents)):
        toutes.insert(q, i)
    toutes.balance()
    modifier(dents, 'DECIMATE', ratio=ratio)
    return np.array([toutes.find(q)[1] for q in points(dents)])


def points_sourcils(C, nombre=60000):
    """Où poussent les sourcils : des points tirés au hasard sur leur maille, là où leur image n'est pas transparente."""
    nom = C.fiche['sourcils']
    _, t, p = C.accessoire(nom)
    alpha = np.asarray(Image.open(TEX + nom + '.png').convert('RGBA'))[..., 3] / 255
    return poils.semer(t, p, alpha, nombre, 0.55)


def sourcils_peints(C, v, bas, haut):
    """La peau sous les sourcils est déjà brune : sans cela, leurs poils paraîtraient clairsemés.
    `bas`, `haut` : entre quelles hauteurs les chercher."""
    pres = (v[:, 2] > bas) & (v[:, 2] < haut) & (v[:, 1] < -0.09)
    pts = points_sourcils(C)
    arbre = KDTree(len(pts))
    for i, q in enumerate(pts):
        arbre.insert(q, i)
    arbre.balance()
    d = np.zeros(len(v))
    d[pres] = [marche(0.0040, 0.0010, np.array(arbre.find(q)[2])) for q in v[pres]]
    return d


def poils_du_visage(C, cases, *autres):
    """Sourcils et cils, et ce que `autres` ajoute : (nom, accessoire)."""
    objs = []
    for f, nom in ((C.fiche['sourcils'], 'sourcils'), ('eyelashes_eyelashes01', 'cils'), *autres):
        _, t, p = C.accessoire(f)
        objs.append(poils.rattacher(maillage(nom, p, t['faceSizes'], t['faceVerts'], t['uvs'], t['faceUVs']), cases[nom]))
    return objs


# ---------- mains ----------
def faces_mains(C, part, recouvre=0.075):
    """La main, et le bout de l'avant-bras qui entre dans la manche."""
    j = C.j
    proche = np.min([np.linalg.norm(C.centres - (j['main' + c] * 0.72 + j['avant' + c] * 0.28), axis=1) + (np.sign(C.centres[:, 0]) != s) for c, s in COTES], 0)
    return (part('mainG', 'mainD') > 0.5) | ((part('mainG', 'mainD', 'avantVG', 'avantVD') > 0.5) & (proche < recouvre))


# ---------- cheveux ----------
class Coiffure:
    """Mèches plantées sur le crâne et peignées selon `flux(point)`."""

    def __init__(self, coiffe, centre, flux, cases, alea):
        self.coiffe, self.centre, self.flux, self.cases, self.alea, self.rubans = coiffe, centre, flux, cases, alea, []

    def semis(self, nombre, garde):
        """Points répartis sur le crâne, du plus bas au plus haut, là où `garde` le veut."""
        k = np.arange(nombre) + 0.5
        z, a = 1 - 2 * k / nombre, np.pi * (1 + 5 ** 0.5) * k
        d = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
        lieux = []
        for q in d:
            l = self.coiffe.ray_cast(Vector(self.centre + q * 0.35), Vector(-q), 0.35)[0]
            if l is not None:
                lieux.append(l)
        lieux = np.array(lieux)
        lieux = lieux[garde(lieux)]
        return lieux[np.argsort(lieux[:, 2])]

    def rangee(self, x0, x1, nombre, y=(-0.140, -0.095), haut=1.80):
        """Points tirés au hasard au-dessus du front, entre deux abscisses."""
        a = self.alea
        l = [self.coiffe.ray_cast(Vector((a.uniform(x0, x1), a.uniform(*y), haut)), Vector((0, 0, -1)), 0.3)[0] for _ in range(nombre)]
        return np.array([q for q in l if q is not None])

    def planter(self, lieux, large, longueur, monte, case, segments=6):
        """`longueur` et `monte` (hauteur au-dessus de la peau) : selon la place, comptée depuis le centre du crâne."""
        a = self.alea
        for p in lieux:
            q = p - self.centre
            l = longueur(q) * a.uniform(0.85, 1.18)
            chemin, dehors = poils.pousser(self.coiffe, p, self.flux, l, monte(q) * a.uniform(0.6, 1.3), segments)
            t = np.linspace(0, 1, segments + 1)
            self.rubans.append(poils.ruban(chemin, dehors, large * a.uniform(0.8, 1.25) * np.interp(t, [0, 0.15, 0.7, 1], [0.75, 1.0, 0.95, 0.45]), self.cases[case], 0.10, 1))

    def assembler(self, nom='meches', galbe=0.0):
        """`galbe` : part de la forme du crâne dans l'éclairage des mèches ; à 1, elles brillent comme une seule chevelure."""
        ob = poils.assembler(self.rubans, nom)
        if galbe:
            n = normales_ob(ob)
            crane = points(ob) - self.centre + [0, 0, 0.03]
            crane /= np.linalg.norm(crane, axis=1, keepdims=True)
            n *= np.sign((n * crane).sum(1, keepdims=True))
            n = n * (1 - galbe) + crane * galbe
            ob.data.normals_split_custom_set_from_vertices((n / np.linalg.norm(n, axis=1, keepdims=True)).tolist())
        return ob


# ---------- costume ----------
# Morceaux de patron du costume : numéro des îlots de ses coordonnées de texture.
PATRON = dict(pantalon=[0, 1], devant=[2, 21], devant_d=[2], devant_g=[21], dos=[3], manches=[10, 11, 14, 15], boutons=[4, 5, 6, 7, 8, 9, 20, 22], poignets=[12, 13, 16, 17], chemise=[18], col=[19],
              boutons_manches=[4, 5, 6, 7, 8, 9], bouton_devant=[20])


class Costume:
    """Costume trois-pièces taillé sur le corps ; on y prend les pièces voulues, puis on les ajuste.
    `nom` : celui du personnage, sous lequel les étoffes simulées sont gardées d'une fois sur l'autre."""

    def __init__(self, C, nom=None):
        self.C, self.nom = C, nom
        _, t, self.p = C.accessoire('outfit_male_elegantsuit01')
        self.t = {k: np.array(v).astype(np.int64) if k != 'uvs' else np.array(v, float).reshape(-1, 2) for k, v in t.items()}
        self.debut = np.concatenate([[0], np.cumsum(self.t['faceSizes'])[:-1]])
        self.ilot = self._ilots()

    def _ilots(self):
        """Numéro du morceau de patron de chaque face."""
        t, debut = self.t, self.debut
        par = np.arange(len(t['uvs']))

        def racine(a):
            while par[a] != a:
                par[a] = par[par[a]]
                a = par[a]
            return a
        for d, k in zip(debut, t['faceSizes']):
            for q in range(1, k):
                a, b = racine(t['faceUVs'][d]), racine(t['faceUVs'][d + q])
                if a != b:
                    par[a] = b
        return np.unique([racine(a) for a in t['faceUVs'][debut]], return_inverse=True)[1]

    def decoudre(self, a, b):
        """Sépare deux pièces cousues : la deuxième reçoit ses propres points le long de la couture."""
        t = self.t
        coins = [np.concatenate([np.arange(d, d + k) for d, k in zip(self.debut[g], t['faceSizes'][g])]) for g in (np.isin(self.ilot, PATRON[a]), np.isin(self.ilot, PATRON[b]))]
        communs = np.intersect1d(t['faceVerts'][coins[0]], t['faceVerts'][coins[1]])
        neuf = np.arange(len(self.p))
        neuf[communs] = len(self.p) + np.arange(len(communs))
        t['faceVerts'][coins[1]] = neuf[t['faceVerts'][coins[1]]]
        self.p = np.concatenate([self.p, self.p[communs]])

    def hauteurs(self, fonction):
        """Hauteur la plus grande (ou la plus petite…) des points de chaque face."""
        return np.array([fonction(self.p[self.t['faceVerts'][d:d + k], 2]) for d, k in zip(self.debut, self.t['faceSizes'])])

    def morceaux(self, noms, nom, garde=True):
        """Pièces du costume, debout. Chaque nom devient un attribut : 1 sur les points de cette pièce."""
        t = self.t
        garde = garde & np.isin(self.ilot, sum((PATRON[n] for n in noms), []))
        tailles = t['faceSizes'][garde]
        coins = np.concatenate([np.arange(d, d + k) for d, k in zip(self.debut[garde], tailles)])
        u, inv = np.unique(t['faceVerts'][coins], return_inverse=True)
        ob = maillage(nom, self.p[u], tailles, inv, t['uvs'], t['faceUVs'][coins])
        for n in noms:
            z = np.zeros(len(u))
            z[inv[np.repeat(np.isin(self.ilot[garde], PATRON[n]), tailles)]] = 1
            attribut(ob, n, z)
        attribut(ob, 'point', u)
        return ob

    def distance(self, ang, z, axe=0.012):
        """Distance de l'axe du buste à la peau, dans la direction `ang` (0 devant, positif vers sa gauche), à la hauteur z.
        Le rayon part de l'intérieur : les bras ne l'arrêtent pas."""
        d = np.stack([np.sin(ang), -np.cos(ang), 0 * ang], 1)
        return np.array([self.C.arbre.ray_cast(Vector((0, axe, h)), Vector(a), 0.5)[3] or 0.12 for a, h in zip(d, z)])

    def devant(self, x, z):
        """Profondeur de la peau, vue de face."""
        return np.array([self.C.arbre.ray_cast(Vector((a, -0.6, b)), Vector((0, 1, 0)))[0].y for a, b in zip(np.ravel(x), np.ravel(z))])

    def ouvrir(self, ob, hauteurs, bords, ouvert, haut, ventre, flanc=1.35):
        """La veste, taillée fermée, s'ouvre : ses devants glissent vers les côtés. `bords` : bord de chaque devant selon la hauteur (angle depuis
        le milieu, en radians) ; `ouvert` : où il va ; `haut` : le col, qui ne bouge pas ; `ventre` : en dessous, elle suit la forme du corps."""
        v = points(ob)
        for nom, cote in (('devant_g', 1), ('devant_d', -1)):
            ang = np.arctan2(v[:, 0] * cote, -(v[:, 1] - 0.012))
            k = np.flatnonzero((lire_attribut(ob, nom) > 0.5) & (ang < flanc) & (v[:, 2] < haut))
            q, a = v[k], ang[k]
            bord, cible = np.interp(q[:, 2], hauteurs, bords[nom]), np.interp(q[:, 2], hauteurs, ouvert)
            neuf = np.where(a < bord, a + cible - bord, cible + (a - bord) * (flanc - cible) / (flanc - bord))
            r0, r1 = self.distance(a * cote, q[:, 2]), self.distance(neuf * cote, q[:, 2])
            r_ = np.hypot(q[:, 0], q[:, 1] - 0.012)
            # Écart de la couche du dessous (le devant sous son revers) : les couches avancent ensemble, sans s'écraser.
            arbre = KDTree(len(q))
            for i, (h, x) in enumerate(zip(q[:, 2], a)):
                arbre.insert((h, x * 0.17, 0), i)
            arbre.balance()
            dessous = np.array([min(r_[i] - r0[i] for _, i, _ in arbre.find_range((h, x * 0.17, 0), 0.022)) for h, x in zip(q[:, 2], a)])
            r2 = r_ + np.where((a < 0.80) | (q[:, 2] < ventre), r1 - r0 + np.maximum(0, 0.0165 - dessous), np.clip(r1 - r0, -0.03, 0.03))
            r2 = r_ + (r2 - r_) * marche(flanc, flanc - 0.45, a)
            v[k] = np.stack([np.sin(neuf) * cote * r2, 0.012 - np.cos(neuf) * r2, q[:, 2]], 1)
        deplacer(ob, v)

    def serrer(self, ob, z0, z1, marge, haut=0.0):
        """Resserre un vêtement sur la taille, de plus en plus de la hauteur z0 à z1 (puis jusqu'à `haut`), sans changer d'angle ni de hauteur."""
        v = points(ob)
        k = np.flatnonzero((np.minimum(z0, z1) < v[:, 2]) & (v[:, 2] < max(z0, z1, haut)) & (np.abs(v[:, 0]) < 0.30))
        q = v[k]
        ang, r_ = np.arctan2(q[:, 0], -(q[:, 1] - 0.012)), np.hypot(q[:, 0], q[:, 1] - 0.012)
        r2 = r_ + (np.minimum(r_, self.distance(ang, q[:, 2]) + marge) - r_) * marche(z0, z1, q[:, 2])
        v[k, 0], v[k, 1] = np.sin(ang) * r2, 0.012 - np.cos(ang) * r2
        deplacer(ob, v)

    def retomber(self, ob, niveaux, epingle, tenue, gonfle, sans_bras, passes=10, **reglages):
        """Vêtement posé sur le corps, qui retombe un peu : il plisse là où il a de l'aisance. Gardé d'une fois sur l'autre.
        `epingle` : ce que la simulation retient ; `tenue` : où l'on garde la coupe d'origine (0 à 1). Rend la version légère et ses poids."""
        C = self.C
        w = lisser(C.poids_proches(points(ob)), voisins(ob), passes, 0.5)
        w /= w.sum(1, keepdims=True)
        leger_ = copie(ob, ob.name + '-leger')
        subdiviser(ob, niveaux)
        v = points(ob)
        fichier = SORTIE + f'{self.nom}-{ob.name}.npz'
        if os.path.exists(fichier) and not {'simuler', 'simuler-' + ob.name} & set(sys.argv) and len(np.load(fichier)['v']) == len(v):
            deplacer(ob, np.load(fichier)['v'])
        else:
            corps_, _ = C.region(np.ones(len(C.faces), bool), 'obstacle')
            deplacer(corps_, points(corps_) + normales_ob(corps_) * gonfle)
            if sans_bras:
                retirer_faces(corps_, C.poids[C.faces].mean(1)[:, [INDICE[n + c] for n in ('avantV', 'main') for c in 'GD']].sum(1) > 0.35)
            tenues.simuler(ob, epingle(v), 32, corps_, qualite=7, **reglages)
            bpy.data.objects.remove(corps_)
            apres = lisser(points(ob), voisins(ob), 2, 0.4)
            carrure = C.j['brasG'][0]
            manche = marche(carrure + 0.034, carrure + 0.074, np.abs(apres[:, 0])) * (apres[:, 2] > 1.0)
            apres = lisser(apres, voisins(ob), 5, 0.5, 1 - manche)
            deplacer(ob, apres + (v - apres) * tenue(v)[:, None])
            np.savez(fichier, v=points(ob))
            dit(ob.name, 'simulé', len(v))
        deplacer(leger_, points(ob)[:len(leger_.data.vertices)])
        return leger_, w


REVERS = (np.array([1.243, 1.275, 1.305, 1.355, 1.405, 1.447, 1.479, 1.512]), np.array([0.002, 0.0125, 0.026, 0.047, 0.063, 0.082, 0.100, 0.1245]))  # bord du revers, à peu près


def revers(ob, v):
    """Revers et col d'une veste. Rend, pour chaque point, sa distance au bord du revers (positive dessus), puis un masque : revers et col.
    Leur bord est une bande de faces étroites dans la coupe d'origine ; on la retrouve et on la suit.
    `v` : les points de la veste sur le corps de Tesla, où ces mesures ont été prises."""
    faces = [list(p.vertices) for p in ob.data.polygons]
    centre = np.array([v[f].mean(0) for f in faces])
    etroite = np.array([min(np.linalg.norm(v[a] - v[b]) for a, b in zip(f, f[1:] + f[:1])) for f in faces]) < 0.0048
    x, z = np.abs(v[:, 0]), v[:, 2]
    loin, dessus = np.full(len(v), -0.05), np.zeros(len(v))
    for nom in ('devant_g', 'devant_d'):
        ici = lire_attribut(ob, nom) > 0.5
        bande = etroite & np.array([ici[f].all() for f in faces]) & (centre[:, 2] > 1.25) & (centre[:, 2] < 1.505) & (np.abs(np.abs(centre[:, 0]) - np.interp(centre[:, 2], *REVERS)) < 0.016)
        c = centre[bande][np.argsort(centre[bande][:, 2])]
        limite = np.interp(z, [1.193, 1.243, *c[:, 2], 1.512, 1.5395, 1.557, 1.560], [-0.05, 0.0, *np.abs(c[:, 0]), 0.1245, 0.094, 0.067, -1])
        col = np.interp(z, [1.5390, 1.5395, 1.544, 1.575, 1.603, 1.612, 1.613], [-1, 0.094, 0.1175, 0.1255, 0.1260, 0.119, -1])
        loin[ici] = np.clip(limite - x, -0.05, 0.05)[ici]
        dessus[ici & (z > 1.243) & (x < np.maximum(limite, col))] = 1
    return loin, dessus


def suivre_bord(ob, distance, portee, epaisseur=None):
    """Glisse les points voisins d'un bord dessiné jusque sur ce bord : il devient une ligne nette au lieu d'un escalier.
    `epaisseur` : distance au corps selon le lieu, si elle change au passage du bord."""
    v, n = points(ob), normales_ob(ob)
    avant, d = epaisseur(v) if epaisseur else 0, distance(v)
    k = np.abs(d) < portee
    g = np.stack([(distance(v + a * 1e-4) - distance(v - a * 1e-4)) / 2e-4 for a in np.eye(3)[[0, 2]]], 1)
    g /= np.maximum((g ** 2).sum(1, keepdims=True), 1e-6)
    v[k, 0] -= (d * g[:, 0])[k]
    v[k, 2] -= (d * g[:, 1])[k]
    deplacer(ob, v + n * ((epaisseur(v) if epaisseur else 0) - avant * np.ones(len(v)))[:, None])


def forme_main(delta):
    """Déformation des mains, d'après le déplacement de chacun de leurs points."""
    return lambda d: delta[d['ids']] if d['nom'] == 'mains' else np.zeros((len(d['p']), 3))


def chaussures_de_ville(C, haut=0.118):
    """Chaussures basses ; la chaussette, au-dessus de `haut`, disparaît sous le pantalon."""
    _, t, p = C.accessoire('shoes_shoes01')
    ob = maillage('chaussures', p, t['faceSizes'], t['faceVerts'], t['uvs'], t['faceUVs'])
    return retirer_faces(ob, np.array([p[list(f.vertices), 2].mean() for f in ob.data.polygons]) > haut)


# ---------- matières ----------
def matieres_peau(peau, rides, P, taches=1.0, veines=1.0):
    """Visage et mains : teint vivant, rides, lèvres, racines des cheveux et des sourcils, joues rasées, moustache.
    `P` : couleurs `peau`, `mains`, `cheveux`, et `couvre` : part de peau que cachent les racines (1 pour des cheveux noirs) ; `taches` et `veines` : part de ces marques de l'âge."""
    out = {}
    for nom in ('peau', 'mains'):
        m = Matiere(nom)
        tex, _ = m.image(peau, uv='source')
        ride, _ = m.image(rides, couleur=False, uv='source')
        vx, vy, vz, main = m.attr('vx'), m.attr('vy'), m.attr('vz'), m.attr('main')
        c = m.nuance(tex, m.bruit(11, 4) * 0.18 + 0.82)
        c = m.fois(c, m.mel(P['peau'], P['mains'], main))
        # Teint vivant : joues, nez et oreilles plus rouges, quelques taches de soleil.
        rose = m.bruit(26, 4, 0.6).seuil(0.42, 0.70) * 0.5 + 0.18
        c = m.mel(c, m.fois(c, (1.05, 0.80, 0.75)), rose * 0.50)
        c = m.mel(c, m.fois(c, (0.70, 0.55, 0.42)), m.cellules(26).seuil(0.085, 0.055) * m.bruit(9, 3).seuil(0.48, 0.60) * (0.40 * taches))
        c = m.mel(c, m.fois(c, (0.66, 0.46, 0.40)), m.attr('creux') * 0.45 + m.attr('rides') * 0.42)
        c = m.mel(c, m.fois(c, (0.74, 0.80, 0.92)), (m.attr('veine') * (0.5 * veines) if nom == 'mains' else m.v(0)))
        levres, cheveux = m.attr('levres'), m.attr('cheveux')
        c = m.mel(c, m.fois(c, (0.88, 0.60, 0.58)), levres * 0.65)
        # Cuir chevelu : des brins qui descendent du sommet, presque entièrement recouverts par les mèches.
        dessus = lambda k, l: m.vec(vy * k, m.attr('tx') * l, m.attr('tz') * l)  # peignés de la raie vers les côtés
        nuque = lambda k, l: m.vec(vx * k, vz * l, 7.0)
        t_ = vy.seuil(0.010, 0.030)
        brin = m.bruit(1, 4, 0.6, dessus(620, 0.8)) * (m.v(1) - t_) + m.bruit(1, 4, 0.6, nuque(620, 9)) * t_
        fin = m.bruit(1, 2, 0.6, dessus(1900, 1.2)) * (m.v(1) - t_) + m.bruit(1, 2, 0.6, nuque(1900, 14)) * t_
        c_cheveux = m.mel(P['cheveux'][0], P['cheveux'][1], (brin * 0.55 + fin * 0.45).seuil(0.38, 0.72) * 0.9)
        racine = (m.attr('bord') + (fin - 0.5) * 0.014).seuil(-0.0020, 0.0060)
        c = m.mel(c, c_cheveux, cheveux * racine * P.get('couvre', 0.94))
        poil = m.bruit(1, 2, 0.75, m.vec(vx * 620, vy * 620, vz * 210))
        c = m.mel(c, m.fois(c, (0.60, 0.60, 0.64)), m.attr('rasee') * (m.bruit(900, 2) * 0.5 + 0.10))
        c = m.mel(c, m.nuance(P['cheveux'][0], poil * 1.6 + 0.9), m.attr('sourcil') * (poil.seuil(0.25, 0.60) * 0.18 + 0.12))
        c = m.mel(c, m.nuance(P['cheveux'][0], poil * 1.4 + 0.8), m.attr('moustache') * (poil.seuil(0.30, 0.62) * 0.40 + 0.50))
        rug = m.v(0.48) - levres * 0.12 + m.attr('creux') * 0.06 + (m.bruit(240, 2) - 0.5) * 0.12
        rug = rug * (m.v(1) - cheveux) + (m.v(0.50) - brin * 0.10) * cheveux
        pores = m.bruit(760, 2, 0.6) * 0.5 + m.cellules(430) * 0.5
        haut = (m.v(1) - cheveux) * (pores * 0.10 + m.bruit(150, 3) * 0.12 + ride * 1.5 - 0.75) + cheveux * (brin * 1.5 + fin * 0.7)
        out[nom] = m.finir(c, rug, 0, haut, 0.0011, sss=0.10)
    return out


def matiere_yeux(C, teinte=(0.92, 0.88, 0.86), gris=0.45):
    m = Matiere('yeux')
    tex, _ = m.image(C.fiche['yeux'], uv='source')
    return m.finir(m.fois(m.mel(tex, m.vec(tex, tex, tex), gris), teinte), 0.07)


def matiere_dents(teinte=(1.0, 0.95, 0.86)):
    m = Matiere('dents')
    tex, _ = m.image(DENTS + '.png', uv='source')
    return m.finir(m.fois(m.nuance(tex, 1.0), teinte), 0.2)


def patron(m, uv='source'):
    """Coordonnées d'un point sur le patron de l'étoffe."""
    u = m.noeud('ShaderNodeUVMap', uv_map=uv)
    s = m.noeud('ShaderNodeSeparateXYZ')
    m.arbre.links.new(u.outputs[0], s.inputs[0])
    return Valeur(m, s.outputs[0]), Valeur(m, s.outputs[1])


def laine(m, teinte, chine):
    """Laine peignée : fils fins et réguliers, un peu chinés ; le patron du costume donne le sens de l'étoffe."""
    a, b = patron(m)
    fil = (a * 3400 + b * 3400).sin() * 0.5 + 0.5
    grain = m.bruit(620, 3, 0.75, m.vec(a, b * 0.45)) * 0.6 + m.bruit(1500, 2, 0.8, m.vec(a, b)) * 0.4
    c = m.nuance(teinte, grain * chine + (1.0 - chine * 0.5) + fil * 0.05)
    c = m.nuance(c, m.bruit(7, 4) * 0.22 + 0.89)
    return c, m.v(0.86) - grain * 0.10, fil * 0.10 + grain * 0.8, a, b


def cuir_noir(m, teinte):
    """Cuir des chaussures, d'après leur image d'origine."""
    tex, _ = m.image('outfit_shoes01.jpg', uv='source')
    gris = tex * 1.0
    return m.finir(m.nuance(teinte, gris * 4.2 + 0.25), m.v(0.46) - gris * 0.5 + m.bruit(30, 4) * 0.16, 0, gris * 3.0 + m.bruit(420, 3) * 0.12, 0.0008)
