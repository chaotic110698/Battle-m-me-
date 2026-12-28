"""Assemblage : pièces, dépliage commun, cuisson des textures et export GLB."""
import subprocess

from nuances import *
from PIL import Image

import tenues


class Piece:
    def __init__(self, nom, detail, leger, poids, densite=1.0, peau=0, uv_source=False, source=None, saillie=0.012, ombre=1.0, seule=False):
        self.nom, self.detail, self.leger, self.poids = nom, detail if isinstance(detail, list) else [detail], leger, poids
        self.densite, self.peau, self.uv_source, self.source, self.saillie = densite, peau, uv_source, source, saillie
        self.ombre = ombre  # part gardée des ombres de contact : les dents, cuites bouche fermée, seraient noires
        self.seule = seule  # cachée d'ordinaire : elle ne jette pas d'ombre sur les autres


def densite_peau(p, j):
    """Le visage reçoit plus de détails ; l'intérieur de la bouche et les jambes, moins."""
    t = j['tete']
    bouche = (np.abs(p[:, 0]) < 0.034) & (p[:, 1] > t[1] - 0.105) & (p[:, 1] < t[1] - 0.005) & (np.abs(p[:, 2] - t[2] + 0.02) < 0.05)
    return np.where(bouche, 0.25, np.where(p[:, 2] > j['cou'][2] + 0.03, 1.9, np.where(p[:, 2] < 0.85, 0.72, 1.0)))


def lisser_poids(ob, w, passes=6, force=0.5):
    w = lisser(w, voisins(ob), passes, force)
    return w / w.sum(1, keepdims=True).clip(1e-9)


def melanger_poids(**parts):
    """parts : nom d'os -> poids (tableau par point ou nombre)."""
    n = max((len(v) for v in parts.values() if hasattr(v, '__len__')), default=1)
    w = np.zeros((n, len(OS)))
    for os_, v in parts.items():
        w[:, INDICE[os_]] = v
    return w / w.sum(1, keepdims=True)


def deplier(pieces, marge=0.003):
    """Un seul atlas pour toutes les pièces ; `densite` donne plus de place aux zones importantes."""
    for p in pieces:
        me = p.leger.data
        if p.uv_source and 'source' in me.uv_layers:
            couche = me.uv_layers.new(name='atlas', do_init=False)
            uv = np.empty(len(me.loops) * 2, np.float32)
            me.uv_layers['source'].data.foreach_get('uv', uv)
            couche.data.foreach_set('uv', uv)
        else:
            me.uv_layers.new(name='atlas', do_init=False)
        me.uv_layers.active = me.uv_layers['atlas']
        if not p.uv_source:
            activer(p.leger)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=0.3)
            bpy.ops.object.mode_set(mode='OBJECT')
            regrouper(p.leger)
    bpy.ops.object.select_all(action='DESELECT')
    for p in pieces:
        p.leger.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0].leger
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in pieces:
        d = p.densite
        couche = p.leger.data.uv_layers['atlas']
        uv = np.empty(len(p.leger.data.loops) * 2, np.float32)
        couche.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        if callable(d):
            # Densité par îlot : moyenne de la fonction sur ses points.
            uv = echelle_ilots(p.leger, uv, d)
        else:
            uv = uv * d
        couche.data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=marge, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def regrouper(ob, mini=0.035):
    """Rattache les petits îlots à leur voisin, puis redéplie : moins de coutures, moins de place perdue."""
    me = ob.data
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers['atlas'].data.foreach_get('uv', uv)
    num, _, _ = ilots(ob, uv.reshape(-1, 2))
    num = np.unique(num, return_inverse=True)[1]
    aire = np.empty(len(me.polygons), np.float32)
    me.polygons.foreach_get('area', aire)
    bm = bmesh.new()
    bm.from_mesh(me)
    paires = [(e.link_faces[0].index, e.link_faces[1].index, e.calc_length()) for e in bm.edges if len(e.link_faces) == 2]
    while True:
        total = np.bincount(num, aire)
        petits = [i for i in np.argsort(total) if 0 < total[i] < mini * aire.sum()]
        fait = False
        for i in petits:
            contact = {}
            for a, b, l in paires:
                x, y = num[a], num[b]
                if (x == i) != (y == i):
                    k = y if x == i else x
                    contact[k] = contact.get(k, 0) + l
            if contact:
                num[num == i] = max(contact, key=contact.get)
                fait = True
                break
        if not fait:
            break
    bm.faces.ensure_lookup_table()
    for e in bm.edges:
        f = e.link_faces
        e.seam = bool(len(f) != 2 or num[f[0].index] != num[f[1].index])
    bm.to_mesh(me)
    bm.free()
    activer(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')


def ilots(ob, uv):
    """Numéro d'îlot de chaque face (faces reliées par des coins au même endroit du plan UV)."""
    me = ob.data
    nb = len(me.polygons)
    debut = np.empty(nb, np.int32)
    total = np.empty(nb, np.int32)
    me.polygons.foreach_get('loop_start', debut)
    me.polygons.foreach_get('loop_total', total)
    sommet = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', sommet)
    face = np.repeat(np.arange(nb), total)
    cle = np.stack([sommet, *np.round(uv * 1e5).astype(np.int64).T], 1)
    _, groupe = np.unique(cle, axis=0, return_inverse=True)
    parent = np.arange(nb)
    def racine(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    premier = {}
    for f, g in zip(face, groupe.ravel()):
        if g in premier:
            a, b = racine(f), racine(premier[g])
            if a != b:
                parent[a] = b
        else:
            premier[g] = f
    return np.array([racine(f) for f in range(nb)]), face, sommet


def echelle_ilots(ob, uv, densite):
    num, face, sommet = ilots(ob, uv)
    d = densite(points(ob))
    sortie = uv.copy()
    boucle = num[face]
    for i in np.unique(num):
        m = boucle == i
        sortie[m] = (uv[m] - uv[m].mean(0)) * d[sommet[m]].mean() + uv[m].mean(0)
    return sortie


def pixels(im):
    a = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(-1, 4)


def aplanir(chemin, tailles=3):
    """Remet à plat les normales impossibles d'une texture cuite : le rayon y a touché une autre partie du corps
    (doigts repliés contre la paume, dents), et le relief y est à l'envers."""
    im = Image.open(chemin).convert('RGB')
    a = np.array(im)
    faux = a[..., 2] < 172
    for _ in range(tailles):  # avec leur contour, déjà faussé
        large = faux.copy()
        for axe, pas in ((0, 1), (0, -1), (1, 1), (1, -1)):
            large |= np.roll(faux, pas, axe)
        faux = large
    a[faux] = (128, 128, 255)
    Image.fromarray(a).save(chemin)
    return faux.sum()


def couverture(pieces, taille):
    """Numéro de la pièce sur laquelle tombe le centre de chaque texel (−1 : aucune), dans le sens de l'image enregistrée."""
    qui = np.full((taille, taille), -1)
    for k, p in enumerate(pieces):
        me = p.leger.data
        me.calc_loop_triangles()
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['atlas'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2) * taille * [1, -1] + [-0.5, taille - 0.5]
        coins = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('loops', coins)
        for A, B, C_ in uv[coins.reshape(-1, 3)]:
            det = (B[0] - A[0]) * (C_[1] - A[1]) - (C_[0] - A[0]) * (B[1] - A[1])
            if abs(det) < 1e-9:
                continue
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(A, B), C_)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(A, B), C_)).astype(int) + 1, taille)
            x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
            v = ((x - A[0]) * (C_[1] - A[1]) - (C_[0] - A[0]) * (y - A[1])) / det
            w = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / det
            m = (v >= 0) & (w >= 0) & (v + w <= 1)
            qui[y[m], x[m]] = k
    return qui


def prolonger(im, plein, marge):
    """Étend chaque pièce autour d'elle, sans recouvrir sa voisine : la texture est lue un peu au-delà des bords."""
    im, plein = im.copy(), plein.copy()
    for _ in range(marge):
        somme, compte = np.zeros_like(im), np.zeros(plein.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            v = np.roll(plein, (dy, dx), (0, 1))
            somme += np.roll(im, (dy, dx), (0, 1)) * v[..., None]
            compte += v
        neuf = ~plein & (compte > 0)
        im[neuf] = somme[neuf] / compte[neuf][:, None]
        plein |= neuf
    return im, plein


RATE = (255, 0, 255)  # ce qui n'a rien reçu : la version détaillée était trop loin de la légère


def reboucher(im, qui, rate, passes=60):
    """Remplit, de proche en proche, les texels d'une pièce que la cuisson a manqués.
    Un morceau manqué en entier, sans voisin à qui ressembler, prend la couleur courante de sa pièce."""
    im, plein = im.copy(), qui >= 0
    garde = plein.copy()
    garde[rate] = False
    for _ in range(passes):
        if not (plein & ~garde).any():
            break
        neuf, atteint = prolonger(im, garde, 1)
        ici = plein & atteint & ~garde
        im[ici] = neuf[ici]
        garde |= ici
    for k in np.unique(qui[plein & ~garde]):
        if (garde & (qui == k)).any():
            im[plein & ~garde & (qui == k)] = np.median(im[garde & (qui == k)], 0)
    return im


def cuire(pieces, prefixe, taille=2048, canaux=('couleur', 'orm', 'normal', 'ao'), echantillons=6, base='couleur'):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.use_denoising = False
    s.render.bake.use_selected_to_active = True
    s.render.bake.margin = 0  # Blender étendrait chaque pièce par-dessus sa voisine : `prolonger` s'en charge ensuite
    s.render.bake.use_clear = False
    if bpy.context.scene.world is None:
        bpy.context.scene.world = bpy.data.worlds.new('monde')
    s.world.light_settings.distance = 0.35
    fichiers = {}
    qui = couverture(pieces, taille)
    plein = qui >= 0
    rate = np.zeros_like(plein)
    for p in pieces:
        for d in p.detail:
            d.hide_render = False
        p.leger.hide_render = True
    for nom in canaux:
        im = bpy.data.images.new(nom, taille, taille, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'sRGB' if nom == 'couleur' else 'Non-Color'
        im.generated_color = {'normal': (0.5, 0.5, 1, 1), 'ao': (1, 1, 1, 1), 'orm': (1, 0.6, 0, 1)}.get(nom, (*[k / 255 for k in RATE], 1))
        canal({'couleur': 'couleur', 'orm': 'orm'}.get(nom, 'rendu'))
        s.cycles.samples = 48 if nom == 'ao' else echantillons
        for p in pieces:
            m = bpy.data.materials.new('cible')
            m.use_nodes = True
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            t.image = im
            m.node_tree.nodes.active = t
            habiller(p.leger, m)
            p.leger.data.uv_layers.active = p.leger.data.uv_layers['atlas']
            p.leger.hide_render = False
            bpy.ops.object.select_all(action='DESELECT')
            for d in p.detail:
                d.select_set(True)
            for autre in pieces:
                for d in autre.detail:
                    d.hide_render = autre.seule and autre is not p
            p.leger.select_set(True)
            bpy.context.view_layer.objects.active = p.leger
            genre = {'couleur': 'EMIT', 'orm': 'EMIT', 'normal': 'NORMAL', 'ao': 'AO'}[nom]
            avant = pixels(im) if nom == 'ao' and p.ombre < 1 else None
            bpy.ops.object.bake(type=genre, use_selected_to_active=True, cage_extrusion=p.saillie, max_ray_distance=p.saillie * 2.5, margin=0, use_clear=False)
            if avant is not None:
                apres = pixels(im)
                ici = (apres != avant).any(1)
                apres[ici] = 1 - p.ombre * (1 - apres[ici])
                im.pixels.foreach_set(apres.ravel())
            p.leger.hide_render = True
        chemin = SORTIE + f'{prefixe}-{base if nom == "couleur" else nom}.png'
        im.filepath_raw = chemin
        im.file_format = 'PNG'
        im.save()
        fichiers[nom] = chemin
        bpy.data.images.remove(im)
        if nom == 'normal':
            aplanir(chemin)
        a = np.array(Image.open(chemin).convert('RGB')).astype(float)
        if nom == 'couleur':  # les mêmes points manquent aux images suivantes
            rate = plein & (a == RATE).all(-1)
            print('  manqués :', int(rate.sum()), 'texels')
            a[~plein] = 51
        a = prolonger(reboucher(a, qui, rate), plein, 10)[0]
        Image.fromarray(np.round(a).astype(np.uint8)).save(chemin)
    canal('rendu')
    return fichiers


def carte(lots, taille, peindre, fichier, marge=14):
    """Image calculée d'après la place de chaque texel sur le corps, au repos.
    `peindre(points, nom de la pièce)` renvoie une valeur, ou trois, entre 0 et 1 par point."""
    place = np.zeros((taille, taille, 3))
    qui = np.full((taille, taille), -1)
    for k, d in enumerate(lots):
        uv = np.stack([d['uv'][:, 0], 1 - d['uv'][:, 1]], 1) * taille - 0.5
        for a, b, c in d['i']:
            A, B, C_ = uv[a], uv[b], uv[c]
            det = (B[0] - A[0]) * (C_[1] - A[1]) - (C_[0] - A[0]) * (B[1] - A[1])
            if abs(det) < 1e-9:
                continue
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(A, B), C_)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(A, B), C_)).astype(int) + 1, taille)
            x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
            v = ((x - A[0]) * (C_[1] - A[1]) - (C_[0] - A[0]) * (y - A[1])) / det
            w = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / det
            # Un demi-texel de marge : aucune couture ne reste vide.
            tol = 0.6 * max(np.linalg.norm(B - A), np.linalg.norm(C_ - B), np.linalg.norm(A - C_)) / abs(det)
            m = (v >= -tol) & (w >= -tol) & (v + w <= 1 + tol)
            v, w = v[m][:, None], w[m][:, None]
            place[y[m], x[m]] = d['p'][a] * (1 - v - w) + d['p'][b] * v + d['p'][c] * w
            qui[y[m], x[m]] = k
    im = None
    for k, d in enumerate(lots):
        m = qui == k
        if m.any():
            val = np.asarray(peindre(place[m], d['nom']), float)
            if im is None:
                im = np.zeros((taille, taille, 1 if val.ndim == 1 else val.shape[1]))
            im[m] = val.reshape(m.sum(), -1)
    plein = qui >= 0
    im, plein = prolonger(im, plein, marge)
    im[~plein] = 1
    a = np.round(np.clip(im, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(a[..., 0] if a.shape[2] == 1 else a).save(fichier)


# ---------- export ----------
def couper_en_triangles(me):
    """Une découpe laisse des faces à cinq côtés ou plus, pour lesquelles Blender ne sait pas calculer de tangentes."""
    bm = bmesh.new()
    bm.from_mesh(me)
    larges = [f for f in bm.faces if len(f.verts) > 4]
    if larges:
        bmesh.ops.triangulate(bm, faces=larges)
        bm.to_mesh(me)
    bm.free()


def donnees(piece):
    """Sommets dédoublés aux coutures UV, normales, tangentes, poids."""
    me = piece.leger.data
    couper_en_triangles(me)
    me.calc_loop_triangles()
    me.calc_tangents(uvmap='atlas')
    nl = len(me.loops)
    sommet = np.empty(nl, np.int32)
    me.loops.foreach_get('vertex_index', sommet)
    n, t, s, uv = np.empty(nl * 3, np.float32), np.empty(nl * 3, np.float32), np.empty(nl, np.float32), np.empty(nl * 2, np.float32)
    me.loops.foreach_get('normal', n)
    me.loops.foreach_get('tangent', t)
    me.loops.foreach_get('bitangent_sign', s)
    me.uv_layers['atlas'].data.foreach_get('uv', uv)
    n, t, uv = n.reshape(-1, 3), t.reshape(-1, 3), uv.reshape(-1, 2)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    cle = np.concatenate([sommet[:, None], np.round(uv * 65535).astype(np.int64), np.round(n * 200).astype(np.int64), np.round(s).astype(np.int64)[:, None]], 1)
    _, premier, inverse = np.unique(cle, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.ravel()
    # Tangente moyenne des coins réunis.
    tm = np.zeros((len(premier), 3))
    np.add.at(tm, inverse, t)
    tm /= np.linalg.norm(tm, axis=1, keepdims=True).clip(1e-9)
    v = points(piece.leger)
    ids = sommet[premier]
    return dict(p=v[ids], n=n[premier], t=np.concatenate([tm, s[premier][:, None]], 1), uv=uv[premier], w=piece.poids[ids], ids=ids,
                i=inverse[tri].reshape(-1, 3), peau=np.broadcast_to(np.asarray(piece.peau, np.float32), (len(v),))[ids])


def sans(d, cache):
    """Les mêmes données sans les triangles dont les trois points sont cachés sous un vêtement : ils ne le traverseront pas."""
    tri = d['i'][~cache[d['i']].all(1)]
    garde, rang = np.unique(tri, return_inverse=True)
    return {**{k: d[k][garde] for k in ('p', 'n', 't', 'uv', 'w', 'ids', 'peau')}, 'i': rang.reshape(-1, 3)}


def jeu(v):
    """Repère Blender -> repère du jeu : face à +X, Y vers le haut, droite du personnage vers +Z."""
    return np.stack([-v[:, 1], v[:, 2], -v[:, 0]], 1)


class Glb:
    def __init__(self):
        self.j = dict(asset=dict(version='2.0', generator='forge'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], skins=[])
        self.bin = bytearray()

    def vue(self, octets, cible=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(octets))
        if cible:
            v['target'] = cible
        self.bin += octets
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def acces(self, a, genre, composant, normalise=False, bornes=False, cible=34962):
        types = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
        a = np.ascontiguousarray(a, types[composant])
        d = dict(bufferView=self.vue(a.tobytes(), cible), componentType=composant, count=len(a), type=genre)
        if normalise:
            d['normalized'] = True
        if bornes:
            d['min'], d['max'] = [float(x) for x in np.atleast_1d(a.min(0))], [float(x) for x in np.atleast_1d(a.max(0))]
        self.j['accessors'].append(d)
        return len(self.j['accessors']) - 1

    def texture(self, fichier, mime='image/png'):
        self.j['images'].append(dict(bufferView=self.vue(open(fichier, 'rb').read()), mimeType=mime))
        self.j['textures'].append(dict(sampler=0, source=len(self.j['images']) - 1))
        return dict(index=len(self.j['textures']) - 1)

    def ecrire(self, chemin):
        self.j['buffers'] = [dict(byteLength=len(self.bin))]
        for k in ('textures', 'images', 'materials', 'skins', 'samplers'):
            if not self.j[k]:
                del self.j[k]
        t = json.dumps(self.j, separators=(',', ':')).encode()
        t += b' ' * (-len(t) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        with open(chemin, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(t) + 8 + len(b)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(b), 0x004E4942) + b)


def tourner_normales(d, decalages):
    """De combien tourne la normale de chaque point quand la forme se déplace : un doigt déplié ne s'éclaire plus comme un doigt plié."""
    def lisses(p):
        a, b, c = (p[d['i'][:, k]] for k in range(3))
        faces = np.cross(b - a, c - a)  # pondérées par la surface
        somme = np.zeros((d['ids'].max() + 1, 3))
        for k in range(3):
            np.add.at(somme, d['ids'][d['i'][:, k]], faces)
        return somme[d['ids']] / np.linalg.norm(somme[d['ids']], axis=1, keepdims=True).clip(1e-12)
    ecart = lisses(d['p'] + decalages) - lisses(d['p'])
    # Des zéros exacts loin de la forme, des valeurs rondes ailleurs : le fichier se compresse bien mieux.
    return np.where(np.abs(ecart).max(1, keepdims=True) > 0.03, np.round(ecart * 128) / 128, 0)


def exporter(chemin, j, groupes, infos, morphes=None):
    """groupes : [(nom de matière, [données de pièces])] ; morphes : {nom: fonction(données) -> décalages}."""
    g = Glb()
    pos = {n: jeu(j[n][None])[0] for n, _ in OS}
    for i, (n, parent) in enumerate(OS):
        d = pos[n] - (pos[parent] if parent else 0)
        g.j['nodes'].append(dict(name=n, translation=[float(x) for x in d]))
        if parent:
            g.j['nodes'][INDICE[parent]].setdefault('children', []).append(i)
    inv = np.tile(np.eye(4), (len(OS), 1, 1))
    for n, i in INDICE.items():
        inv[i, 3, :3] = -pos[n]
    g.j['skins'].append(dict(joints=list(range(len(OS))), skeleton=0, inverseBindMatrices=g.acces(inv.reshape(-1, 16), 'MAT4', 5126, cible=None)))
    for v in g.j['bufferViews']:
        if v.get('target') is None:
            v.pop('target', None)
    primitives = []
    for nom, lots in groupes:
        base = np.cumsum([0] + [len(d['p']) for d in lots])
        c = lambda k: np.concatenate([d[k] for d in lots])
        w = c('w')
        ordre = np.argsort(-w, 1)[:, :4]
        val = np.take_along_axis(w, ordre, 1)
        val /= val.sum(1, keepdims=True)
        q = np.round(val * 255).astype(int)
        q[:, 0] += 255 - q.sum(1)
        ordre[q == 0] = 0
        uv = c('uv')
        attributs = dict(POSITION=g.acces(jeu(c('p')), 'VEC3', 5126, bornes=True), NORMAL=g.acces(jeu(c('n')), 'VEC3', 5126),
                         TEXCOORD_0=g.acces(np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'VEC2', 5126),
                         JOINTS_0=g.acces(ordre, 'VEC4', 5121), WEIGHTS_0=g.acces(q, 'VEC4', 5121, True))
        t = c('t')
        attributs['TANGENT'] = g.acces(np.concatenate([jeu(t[:, :3]), t[:, 3:]], 1), 'VEC4', 5126)
        attributs['_PEAU'] = g.acces(c('peau')[:, None], 'SCALAR', 5126)
        if 'seuil' in lots[0]:
            attributs['_SEUIL'] = g.acces(c('seuil')[:, None], 'SCALAR', 5126)
        idx = np.concatenate([d['i'] + b for d, b in zip(lots, base)])
        prim = dict(attributes=attributs, indices=g.acces(idx.ravel()[:, None], 'SCALAR', 5123 if base[-1] < 65536 else 5125, cible=34963), material=len(g.j['materials']))
        formes = {k: [f(d) for d in lots] for k, f in (morphes or {}).items()}
        formes = {k: f for k, f in formes.items() if any(np.abs(x).max() > 1e-6 for x in f)}  # une chevelure n'a que faire des doigts
        if formes:
            prim['targets'] = [dict(POSITION=g.acces(jeu(np.concatenate(f)), 'VEC3', 5126, bornes=True),
                                    NORMAL=g.acces(jeu(np.concatenate([tourner_normales(d, x) for d, x in zip(lots, f)])), 'VEC3', 5126)) for f in formes.values()]
        g.j['materials'].append(dict(name=nom))
        g.j['meshes'].append(dict(name=nom, primitives=[prim], **(dict(weights=[0] * len(formes), extras=dict(targetNames=list(formes))) if formes else {})))
        g.j['nodes'].append(dict(name=nom, mesh=len(g.j['meshes']) - 1, skin=0))
        primitives.append(len(g.j['nodes']) - 1)
        print(f'  {nom}: {base[-1]} sommets, {len(idx)} triangles')
    g.j['nodes'][0]['extras'] = infos
    g.j['scenes'][0]['nodes'] = [0] + primitives
    g.ecrire(chemin)
