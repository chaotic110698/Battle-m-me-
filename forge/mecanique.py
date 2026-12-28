"""Pièces mécaniques : cylindres, blocs, tubes, tôles et coques, réunis par matière et par os.
Chaque forme existe en deux finesses, dessinées par le même code : la version fine donne les textures, la légère va dans le jeu.
Les patrons (UV) sont tracés en mètres pendant la construction ; deux pièces jumelles partagent le même."""
from fabrique import *
from poses import unite

ANGLE_VIF = math.radians(50)  # au-delà, une arête reste nette ; un chanfrein de 45° est lissé
CASE = 3.0  # côté de la case réservée à chaque morceau de patron, en mètres
PETIT = 0.003  # un chanfrein plus petit n'existe que dans la version fine : la texture suffit à le montrer


def repere(axe, haut=None):
    """Trois directions perpendiculaires, la dernière le long de `axe`."""
    w = unite(axe)
    u = np.asarray(haut if haut is not None else ((1, 0, 0) if abs(w[0]) < 0.9 else (0, 1, 0)), float)
    u = unite(u - w * (u @ w))
    return np.stack([u, np.cross(w, u), w])


def arrondir(points_, rayon, segments, ferme=False, suivi=False):
    """Adoucit les angles d'une ligne brisée (2D ou 3D) ; un rayon par point, ou le même partout.
    `suivi` : renvoie aussi, pour chaque point de départ, le premier et le dernier rang de ce qui le remplace."""
    p = np.asarray(points_, float)
    n = len(p)
    r = np.broadcast_to(np.asarray(rayon, float), n)
    sortie, rangs = [], []
    for i in range(n):
        debut = len(sortie)
        a, b = p[i - 1] - p[i], p[(i + 1) % n] - p[i]
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / max(la, 1e-9), b / max(lb, 1e-9)
        demi = math.acos(np.clip(a @ b, -1, 1)) / 2
        if (not ferme and i in (0, n - 1)) or r[i] <= 0 or segments < 1 or demi > math.pi / 2 - 0.02 or demi < 0.02:
            sortie.append(p[i])
        else:
            recul = min(r[i] / math.tan(demi), 0.48 * la, 0.48 * lb)
            rr = recul * math.tan(demi)
            c = p[i] + unite(a + b) * rr / math.sin(demi)
            u, v = (p[i] + a * recul - c) / rr, (p[i] + b * recul - c) / rr
            total = math.pi - 2 * demi
            for t in np.linspace(0, 1, segments + 1):
                sortie.append(c + (u * math.sin((1 - t) * total) + v * math.sin(t * total)) / math.sin(total) * rr)
        rangs.append((debut, len(sortie) - 1))
    return (np.array(sortie), rangs) if suivi else np.array(sortie)


def rectangle(a, b, rayon=0.0, segments=1):
    """Contour d'un rectangle de demi-côtés a × b, aux coins arrondis."""
    return arrondir([(-a, -b), (a, -b), (a, b), (-a, b)], rayon, segments, True)


class Assemblage:
    def __init__(self, fin):
        self.fin, self.lots, self.rang = fin, {}, 0
        self.matiere, self.os = None, None
        self.place = None  # points dessinés -> leur place sur le personnage : pour travailler dans le repère d'un poignet

    def ici(self, matiere=None, os_=None):
        """Matière et os des pièces suivantes. L'os peut être une fonction : points -> {os: poids}, pour ce qui s'étire."""
        self.matiere, self.os = matiere or self.matiere, os_ or self.os
        return self

    def jumeaux(self, faire):
        """Ce que `faire()` construit du côté gauche existe aussi, en miroir, du côté droit."""
        avant = {m: len(l) for m, l in self.lots.items()}
        faire()
        autre = [INDICE.get(n[:-1] + {'G': 'D', 'D': 'G'}.get(n[-1], ''), i) for i, (n, _) in enumerate(OS)]
        for m, lot in self.lots.items():
            for x in lot[avant.get(m, 0):]:
                w = np.zeros_like(x['w'])
                w[:, autre] = x['w']
                fins = np.cumsum(x['tailles'])
                retour = np.concatenate([np.arange(f - 1, f - t - 1, -1) for f, t in zip(fins, x['tailles'])])
                lot.append(dict(x, v=x['v'] * [-1, 1, 1], w=w, coins=x['coins'][retour], uv=x['uv'][retour], jumeau=1))

    def ilot(self, v, faces, uv):
        """Ajoute un morceau de patron : points, faces, et place de chaque coin sur le patron (en mètres)."""
        v = np.asarray(v, float)
        if self.place:
            v = self.place(v)
        w = np.zeros((len(v), len(OS)), np.float32)
        for nom, part in (self.os(v) if callable(self.os) else {self.os: 1.0}).items():
            w[:, INDICE[nom]] = part
        uv = np.concatenate([np.asarray(c, float).reshape(-1, 2) for c in uv])
        assert np.ptp(uv, axis=0).max() < CASE * 0.98, 'patron plus grand que sa case'
        ou = np.array([self.rang % 40, self.rang // 40]) * CASE - (uv.min(0) + uv.max(0)) / 2
        self.rang += 1
        self.lots.setdefault(self.matiere, []).append(dict(
            v=v, w=w, tailles=np.array([len(f) for f in faces]), coins=np.concatenate([np.asarray(f, int) for f in faces]),
            uv=uv + ou, jumeau=0))

    def _grille(self, p, uv, retourner=False):
        """Grille de points (nu, nv, 3) et son patron (nu, nv, 2)."""
        nu, nv = p.shape[:2]
        i, k = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')
        f = np.stack([i * nv + k, (i + 1) * nv + k, (i + 1) * nv + k + 1, i * nv + k + 1], -1).reshape(-1, 4)
        if retourner:
            f = f[:, ::-1]
        q, plan = p.reshape(-1, 3), uv.reshape(-1, 2)
        faces = []
        for g in f:  # au pôle d'une sphère ou à la pointe d'un cône, la face devient un triangle
            u = [a for m, a in enumerate(g) if np.abs(q[a] - q[g[m - 1]]).max() > 1e-7]
            if len(u) > 2:
                faces.append(u)
        self.ilot(q, faces, [plan[g] for g in faces])

    # ---------- formes ----------
    def tour(self, profil, origine, axe, cotes=0, chanfrein=0.0, haut=None):
        """Pièce tournée : `profil` = [(rayon, hauteur le long de l'axe)…], en montant le long de l'axe par l'extérieur."""
        brut = np.asarray(profil, float)
        pr, rangs = arrondir(brut, chanfrein, 4, suivi=True) if self.fin else arrondir(brut, np.where(np.less(chanfrein, PETIT), 0, chanfrein), 1, suivi=True)
        grand = brut[:, 0].max()
        cotes = cotes or int(np.clip(round(7 + grand * 130), 8, 40))
        if self.fin:
            cotes = max(cotes * 3, 40)
        a = np.linspace(0, 2 * np.pi, cotes + 1)
        u, v, w = repere(axe, haut)
        rond = u[None] * np.cos(a)[:, None] + v[None] * np.sin(a)[:, None]
        rond[-1] = rond[0]
        # Un morceau de patron par partie lisse ; un chanfrein reste avec le flanc, pas avec le disque.
        d = np.diff(brut, axis=0)
        dirs = d / np.linalg.norm(d, axis=1, keepdims=True).clip(1e-9)
        plat = np.abs(d[:, 1]) < 0.5 * np.abs(d[:, 0])
        coupes = [0]
        for i in range(1, len(brut) - 1):
            if dirs[i - 1] @ dirs[i] < math.cos(ANGLE_VIF) or plat[i - 1] != plat[i]:
                coupes.append(rangs[i][0] if plat[i - 1] else rangs[i][1])
        coupes.append(len(pr) - 1)
        for deb, fin in zip(coupes, coupes[1:]):
            q = pr[deb:fin + 1]
            s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
            p = np.asarray(origine, float) + rond[:, None] * q[None, :, :1] + w * q[None, :, 1:]
            if abs(q[-1, 1] - q[0, 1]) < 0.5 * abs(q[-1, 0] - q[0, 0]):  # disque ou couronne
                uv = np.stack([np.cos(a)[:, None] * q[None, :, 0], np.sin(a)[:, None] * q[None, :, 0]], -1)
            else:
                uv = np.stack(np.broadcast_arrays(a[:, None] * q[:, 0].mean(), s[None]), -1)
            self._grille(p, uv)

    def cylindre(self, a, b, rayon, rayon2=None, chanfrein=0.002, cotes=0, bouts=(1, 1)):
        a, b = np.asarray(a, float), np.asarray(b, float)
        l = np.linalg.norm(b - a)
        r2 = rayon if rayon2 is None else rayon2
        pr = ([(0, 0)] if bouts[0] else []) + [(rayon, 0), (r2, l)] + ([(0, l)] if bouts[1] else [])
        c = [0.0] * len(pr)
        if bouts[0]:
            c[1] = chanfrein
        if bouts[1]:
            c[-2] = chanfrein
        self.tour(pr, a, b - a, cotes, c)

    def boule(self, centre, rayon, cotes=0, axe=(0, 0, 1), etages=6):
        """Sphère, dépliée en deux calottes et une ceinture."""
        t = np.linspace(0, math.pi, (etages * 3 if self.fin else etages) + 1)
        pr = np.stack([np.sin(t) * rayon * (np.abs(np.sin(t)) > 1e-6), -np.cos(t) * rayon], 1)
        self.tour(pr, centre, axe, cotes)

    def anneau(self, centre, axe, dedans, dehors, demi, chanfrein=0.001, cotes=0):
        """Bague : deux rayons et une demi-épaisseur, ouverte vers l'intérieur."""
        self.tour([(dedans, -demi), (dehors, -demi), (dehors, demi), (dedans, demi)], centre, axe, cotes, chanfrein)

    def tube(self, chemin, rayon, cotes=0, coude=0.0, bouts=True, pas=3):
        """Tube le long d'un chemin ; `coude` : rayon des virages, taillés en `pas` morceaux dans la version légère."""
        p = np.asarray(chemin, float)
        if np.any(np.asarray(coude) > 0):
            p = arrondir(p, coude, 9 if self.fin else pas)
        cotes = cotes or int(np.clip(round(5 + rayon * 130), 5, 14))
        if self.fin:
            cotes *= 3
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True).clip(1e-9)
        u = repere(t[0])[0]
        cadre = []
        for d in t:  # transporté sans torsion
            u = unite(u - d * (u @ d))
            cadre.append((u, np.cross(d, u)))
        cadre = np.array(cadre)
        a = np.linspace(0, 2 * np.pi, cotes + 1)
        r = np.broadcast_to(np.asarray(rayon, float), len(p))
        rond = cadre[:, 0, None] * np.cos(a)[None, :, None] + cadre[:, 1, None] * np.sin(a)[None, :, None]
        rond[:, -1] = rond[:, 0]
        q = p[:, None] + rond * r[:, None, None]
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        self._grille(q, np.stack(np.broadcast_arrays(a[None] * r.mean(), s[:, None]), -1), retourner=True)
        if bouts:
            for k, sens in ((0, True), (-1, False)):
                disque = np.stack([np.repeat(p[k][None], cotes + 1, 0), q[k]], 0)
                plan = np.stack([np.zeros((cotes + 1, 2)), np.stack([np.cos(a), np.sin(a)], 1) * r[k]], 0)
                self._grille(disque, plan, retourner=sens)

    def bloc(self, centre, demi, rayon=0.004, base=None, lignes=(1, 1, 1), deforme=None, simple=False):
        """Pavé aux arêtes arrondies. `lignes` : divisions de chaque côté ; `deforme(points locaux)` : leur nouvelle place.
        `simple` : arêtes vives dans la version légère, pour une petite pièce."""
        demi, base = np.asarray(demi, float), np.eye(3) if base is None else np.asarray(base, float)
        assert np.linalg.det(base) > 0, 'repère retourné'
        rayon = min(rayon, demi.min() * 0.98)
        arc = 4 if self.fin else (0 if simple else 1)

        def pas(axe):
            n = lignes[axe] * (3 if self.fin and deforme else 1) + 1
            if not arc:
                return np.linspace(-demi[axe], demi[axe], n)
            plat = np.linspace(-(demi[axe] - rayon), demi[axe] - rayon, n)
            bord_ = rayon * np.tan(np.radians(np.linspace(0, 45, arc + 1)[1:]))
            return np.concatenate([plat[0] - bord_[::-1], plat, plat[-1] + bord_])
        for axe in range(3):
            i, k = (axe + 1) % 3, (axe + 2) % 3
            U, V = np.meshgrid(pas(i), pas(k), indexing='ij')
            for s in (1, -1):
                q = np.zeros((*U.shape, 3))
                q[..., axe], q[..., i], q[..., k] = s * demi[axe], U, V
                if arc:
                    c = np.clip(q, -(demi - rayon), demi - rayon)
                    d = q - c
                    q = c + d * rayon / np.linalg.norm(d, axis=-1, keepdims=True)
                if deforme is not None:
                    q = deforme(q.reshape(-1, 3)).reshape(q.shape)
                self._grille(np.asarray(centre, float) + q @ base, np.stack([U, V], -1), retourner=s < 0)

    def extrusion(self, profil, stations, bouts=(True, True)):
        """Profil fermé (2D) glissé le long de `stations` = [(origine, u, v, échelle)] ; u × v montre le sens du chemin."""
        c = np.asarray(profil, float)
        if ((np.roll(c[:, 0], -1) - c[:, 0]) * (np.roll(c[:, 1], -1) + c[:, 1])).sum() > 0:
            c = c[::-1]
        P = np.array([np.asarray(o, float) + (c * e) @ np.stack([np.asarray(u, float), np.asarray(v, float)]) for o, u, v, e in stations])
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))])
        tour_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(P, -1, 1) - P, axis=-1).mean(0))])
        self._grille(np.concatenate([P, P[:, :1]], 1), np.stack(np.meshgrid(long, tour_, indexing='ij')[::-1], -1), retourner=True)
        for k, sens, utile in ((0, -1, bouts[0]), (-1, 1, bouts[1])):
            if utile:
                rang = list(range(len(c)))[::sens]
                _, u, v, e = stations[k]
                self.ilot(P[k], [rang], [(c * e * [np.linalg.norm(u), np.linalg.norm(v)])[rang]])

    def poutre(self, a, b, demi, rayon=0.006, haut=None, bouts=(True, True), fin_=1.0):
        """Tube rectangulaire droit de demi-côtés `demi`, de a à b ; `fin_` : échelle à l'arrivée."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        u, v, _ = repere(b - a, haut)
        self.extrusion(rectangle(*demi, rayon, 4 if self.fin else 1), [(a, u, v, 1.0), (b, u, v, fin_)], bouts)

    def plaque(self, contour, epaisseur, origine, u, v, chanfrein=0.0015):
        """Tôle découpée : `contour` 2D dans le plan (u, v), épaisse dans la direction u × v."""
        c = np.asarray(contour, float)
        if ((np.roll(c[:, 0], -1) - c[:, 0]) * (np.roll(c[:, 1], -1) + c[:, 1])).sum() > 0:
            c = c[::-1]
        u, v = unite(u), np.asarray(v, float)
        v = unite(v - u * (v @ u))
        w, o = np.cross(u, v), np.asarray(origine, float)
        a, b = c - np.roll(c, 1, 0), np.roll(c, -1, 0) - c
        a, b = a / np.linalg.norm(a, axis=1, keepdims=True), b / np.linalg.norm(b, axis=1, keepdims=True)
        dedans = np.stack([-a[:, 1] - b[:, 1], a[:, 0] + b[:, 0]], 1)
        dedans /= np.linalg.norm(dedans, axis=1, keepdims=True).clip(1e-9)
        dedans /= np.clip((dedans * np.stack([-a[:, 1], a[:, 0]], 1)).sum(1), 0.35, 1)[:, None]
        if chanfrein > (0 if self.fin else PETIT):
            t = np.radians(np.linspace(0, 90, (3 if self.fin else 1) + 1))
            etages = [(chanfrein * (1 - math.sin(x)), chanfrein * (1 - math.cos(x))) for x in t]
            etages = etages + [(r, epaisseur - h) for r, h in etages[::-1]]
        else:
            etages = [(0.0, 0.0), (0.0, epaisseur)]
        rangs = np.array([o + (c + dedans * r) @ np.stack([u, v]) + w * h for r, h in etages])
        tour_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(c, -1, 0) - c, axis=1))])
        haut = np.concatenate([[0], np.cumsum([math.hypot(r1 - r0, h1 - h0) for (r0, h0), (r1, h1) in zip(etages, etages[1:])])])
        self._grille(np.concatenate([rangs, rangs[:, :1]], 1), np.stack(np.meshgrid(haut, tour_, indexing='ij')[::-1], -1), retourner=True)
        for k, sens in ((0, -1), (-1, 1)):
            rang = list(range(len(c)))[::sens]
            self.ilot(rangs[k], [rang], [(c + dedans * etages[k][0])[rang]])

    # ---------- résultat ----------
    def objets(self, suffixe=''):
        """{matière: (objet Blender, poids de chaque point)} ; points réunis, arêtes vives marquées, usure des arêtes mesurée."""
        sortie = {}
        for nom, lot in self.lots.items():
            debuts = np.cumsum([0] + [len(x['v']) for x in lot])
            v, w, tailles, uv = (np.concatenate([x[k] for x in lot]) for k in ('v', 'w', 'tailles', 'uv'))
            coins = np.concatenate([x['coins'] + d for x, d in zip(lot, debuts)])
            jumeau = np.concatenate([np.full(len(x['tailles']), x['jumeau']) for x in lot])
            cle = np.concatenate([np.round(v * 2e5).astype(np.int64), np.round(w @ (np.arange(len(OS)) * 97 + 1)).astype(np.int64)[:, None]], 1)
            _, premier, inverse = np.unique(cle, axis=0, return_index=True, return_inverse=True)
            # Points réunis : une face écrasée perd ses coins en double, ou disparaît.
            coins = inverse.ravel()[coins]
            face = np.repeat(np.arange(len(tailles)), tailles)
            fins = np.cumsum(tailles)
            precedent = np.arange(len(coins)) - 1
            precedent[fins - tailles] = fins - 1
            garde = coins != coins[precedent]
            tailles = np.bincount(face[garde], minlength=len(tailles))
            garde &= tailles[face] > 2
            coins, uv = coins[garde], uv[garde]
            jumeau, tailles = jumeau[tailles > 2], tailles[tailles > 2]
            ob = maillage(nom + suffixe, v[premier], tailles, coins, uv, np.arange(len(coins)))
            me = ob.data
            assert w.sum(1).min() > 0.99, nom + ' : points sans os'
            assert len(me.polygons) == len(tailles), f'{nom} : {len(tailles) - len(me.polygons)} faces perdues'
            me.attributes.new('jumeau', 'INT', 'FACE').data.foreach_set('value', jumeau.astype(np.int32))
            if not self.fin:  # les tangentes ne se calculent que sur des triangles et des quadrilatères
                bm = bmesh.new()
                bm.from_mesh(me)
                bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
                bm.to_mesh(me)
                bm.free()
            marquer(ob, self.fin)
            modifier(ob, 'WEIGHTED_NORMAL', weight=50, keep_sharp=True)
            sortie[nom] = ob, w[premier]
        return sortie


def marquer(ob, usure):
    """Arêtes vives ; `usure` : attribut `arete`, 1 là où la surface est convexe et serrée, donc où la peinture part d'abord."""
    me = ob.data
    n, nb, nl = len(me.vertices), len(me.polygons), len(me.loops)
    normales, centres, aires = np.empty(nb * 3, np.float32), np.empty(nb * 3, np.float32), np.empty(nb, np.float32)
    me.polygons.foreach_get('normal', normales)
    me.polygons.foreach_get('center', centres)
    me.polygons.foreach_get('area', aires)
    normales, centres = normales.reshape(-1, 3), centres.reshape(-1, 3)
    debut, total, sommet = np.empty(nb, np.int32), np.empty(nb, np.int32), np.empty(nl, np.int32)
    me.polygons.foreach_get('loop_start', debut)
    me.polygons.foreach_get('loop_total', total)
    me.loops.foreach_get('vertex_index', sommet)
    face = np.repeat(np.arange(nb), total)
    suivant = np.arange(nl) + 1
    suivant[debut + total - 1] = debut
    a, b = sommet.astype(np.int64), sommet[suivant].astype(np.int64)
    cle = np.minimum(a, b) * n + np.maximum(a, b)
    rang = np.argsort(cle, kind='stable')
    k = cle[rang]
    premier = np.flatnonzero(np.r_[True, k[1:] != k[:-1]])
    compte = np.diff(np.r_[premier, nl])
    deux = premier[compte == 2]
    f, g = face[rang[deux]], face[rang[deux + 1]]
    angle = np.arccos(np.clip((normales[f] * normales[g]).sum(1), -1, 1))
    angle *= np.where(((centres[g] - centres[f]) * normales[f]).sum(1) < 0, 1, -1)  # positif : arête saillante
    vives = k[deux][np.abs(angle) > ANGLE_VIF]
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', e)
    e = np.sort(e.reshape(-1, 2).astype(np.int64), 1)
    me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE').data.foreach_set('value', np.isin(e[:, 0] * n + e[:, 1], vives))
    if usure:
        x, y = k[deux] // n, k[deux] % n
        v = points(ob)
        large = (aires[f] + aires[g]) / 2 / np.linalg.norm(v[x] - v[y], axis=1).clip(1e-6)
        courbe = np.zeros(n)
        for s in (x, y):
            np.maximum.at(courbe, s, angle / large.clip(1e-5))
        me.attributes.new('arete', 'FLOAT', 'POINT').data.foreach_set('value', marche(80, 330, courbe).astype(np.float32))


def etaler(pieces, marge=0.0025):
    """Range tous les patrons dans un seul carré, à la même échelle (× densité). Les jumeaux partagent la place de leur modèle ;
    pendant la cuisson, on les met à l'écart, une case plus loin : voir `rapprocher`."""
    for p in pieces:
        me = p.leger.data
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['source'].data.foreach_get('uv', uv)
        me.uv_layers.new(name='atlas', do_init=False).data.foreach_set('uv', uv * p.densite)
        me.uv_layers.active = me.uv_layers['atlas']
        jumeau = np.empty(len(me.polygons), np.int32)
        me.attributes['jumeau'].data.foreach_get('value', jumeau)
        for groupe in (me.vertices, me.edges):
            groupe.foreach_set('select', np.zeros(len(groupe), bool))
        me.polygons.foreach_set('select', jumeau == 0)
    bpy.ops.object.select_all(action='DESELECT')
    for p in pieces:
        p.leger.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0].leger
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=marge, shape_method='CONVEX')
    bpy.ops.object.mode_set(mode='OBJECT')

    def lire(me, nom):
        a = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers[nom].data.foreach_get('uv', a)
        return a.reshape(-1, 2).astype(float)
    for p in pieces:
        me = p.leger.data
        source, atlas = lire(me, 'source'), lire(me, 'atlas')
        jumeau, total = np.empty(len(me.polygons), np.int32), np.empty(len(me.polygons), np.int32)
        me.attributes['jumeau'].data.foreach_get('value', jumeau)
        me.polygons.foreach_get('loop_total', total)
        jumeau = np.repeat(jumeau, total) > 0
        case = np.floor(source / CASE + 0.5).astype(int) @ [1, 1000]
        s, d = source @ [1, 1j], atlas @ [1, 1j]
        for c in np.unique(case[jumeau]):  # la même rotation, le même agrandissement que le modèle
            m, t = (case == c) & ~jumeau, (case == c) & jumeau
            x, y = s[m].mean(), d[m].mean()
            z = ((d[m] - y) * np.conj(s[m] - x)).sum() / (np.abs(s[m] - x) ** 2).sum()
            assert np.abs((s[m] - x) * z + y - d[m]).max() < 2e-3, f'{p.nom} : patron déformé'
            d[t] = (s[t] - x) * z + y + 1
        me.uv_layers['atlas'].data.foreach_set('uv', np.stack([d.real, d.imag], 1).astype(np.float32).ravel())


def rapprocher(pieces):
    """Remet les jumeaux à la place de leur modèle, une fois les textures cuites."""
    for p in pieces:
        me = p.leger.data
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['atlas'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        uv[:, 0] -= uv[:, 0] > 1
        me.uv_layers['atlas'].data.foreach_set('uv', uv.ravel())
