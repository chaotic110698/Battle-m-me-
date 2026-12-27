"""Petites matières procédurales écrites comme des formules, avec une sortie séparée par canal pour la cuisson."""
from commun import *

SRGB = lambda c: tuple(((v / 255) / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in ((c >> 16) & 255, (c >> 8) & 255, c & 255))


class X:
    """Valeur d'un nœud : nombres et couleurs se combinent avec + - * / et les méthodes ci-dessous."""

    def __init__(self, m, s):
        self.m, self.s = m, s

    def _op(self, nom, *autres, borne=False):
        n = self.m.noeud('ShaderNodeMath', operation=nom, use_clamp=borne)
        for i, v in enumerate((self, *autres)):
            self.m.lier(v, n.inputs[i])
        return X(self.m, n.outputs[0])

    def __add__(self, o): return self._op('ADD', o)
    __radd__ = __add__
    def __sub__(self, o): return self._op('SUBTRACT', o)
    def __rsub__(self, o): return self.m.v(o) - self
    def __mul__(self, o): return self._op('MULTIPLY', o)
    __rmul__ = __mul__
    def __truediv__(self, o): return self._op('DIVIDE', o)
    def __neg__(self): return self * -1.0
    def abs(self): return self._op('ABSOLUTE')
    def sin(self): return self._op('SINE')
    def puis(self, e): return self._op('POWER', e)
    def frac(self): return self._op('FRACT')
    def min(self, o): return self._op('MINIMUM', o)
    def max(self, o): return self._op('MAXIMUM', o)
    def borner(self): return self._op('ADD', 0.0, borne=True)

    def seuil(self, a, b):
        """0 sous a, 1 au-dessus de b (adouci) ; a > b inverse le sens."""
        n = self.m.noeud('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        inverse = a > b
        self.m.lier(self, n.inputs['Value'])
        n.inputs['From Min'].default_value, n.inputs['From Max'].default_value = min(a, b), max(a, b)
        n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = (1, 0) if inverse else (0, 1)
        return X(self.m, n.outputs[0])


class Matiere:
    def __init__(self, nom):
        self.mat = bpy.data.materials.new(nom)
        self.mat.use_nodes = True
        self.arbre = self.mat.node_tree
        self.arbre.nodes.clear()
        self.sortie = self.arbre.nodes.new('ShaderNodeOutputMaterial')
        c = self.noeud('ShaderNodeTexCoord')
        self.p = X(self, c.outputs['Object'])
        s = self.noeud('ShaderNodeSeparateXYZ')
        self.lier(self.p, s.inputs[0])
        self.x, self.y, self.z = (X(self, s.outputs[i]) for i in range(3))

    def noeud(self, genre, **options):
        n = self.arbre.nodes.new(genre)
        for k, v in options.items():
            setattr(n, k, v)
        return n

    def lier(self, v, entree):
        if isinstance(v, X):
            self.arbre.links.new(v.s, entree)
        elif isinstance(v, (tuple, list)):
            entree.default_value = (*v, 1) if len(entree.default_value) == 4 and len(v) == 3 else v
        else:
            try:
                entree.default_value = v
            except TypeError:
                entree.default_value = (v, v, v, 1)[:len(entree.default_value)]

    def v(self, nombre):
        n = self.noeud('ShaderNodeValue')
        n.outputs[0].default_value = nombre
        return X(self, n.outputs[0])

    def attr(self, nom):
        n = self.noeud('ShaderNodeAttribute', attribute_name=nom)
        return X(self, n.outputs['Fac'])

    def vec(self, x, y, z=0.0):
        n = self.noeud('ShaderNodeCombineXYZ')
        for i, a in enumerate((x, y, z)):
            self.lier(a, n.inputs[i])
        return X(self, n.outputs[0])

    def bruit(self, echelle, detail=3, rugosite=0.55, vec=None, distorsion=0.0):
        n = self.noeud('ShaderNodeTexNoise')
        self.lier(vec or self.p, n.inputs['Vector'])
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = echelle, detail
        n.inputs['Roughness'].default_value, n.inputs['Distortion'].default_value = rugosite, distorsion
        return X(self, n.outputs[0])

    def cellules(self, echelle, vec=None, bord=False):
        n = self.noeud('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE' if bord else 'F1')
        self.lier(vec or self.p, n.inputs['Vector'])
        n.inputs['Scale'].default_value = echelle
        return X(self, n.outputs['Distance'])

    def image(self, fichier, vec=None, couleur=True, uv=None, prolonge='REPEAT'):
        n = self.noeud('ShaderNodeTexImage', extension=prolonge)
        n.image = image(fichier, couleur)
        if uv:
            u = self.noeud('ShaderNodeUVMap', uv_map=uv)
            self.arbre.links.new(u.outputs[0], n.inputs[0])
        elif vec is not None:
            self.lier(vec, n.inputs[0])
        return X(self, n.outputs['Color']), X(self, n.outputs['Alpha'])

    def mel(self, a, b, t):
        """Mélange de deux couleurs ; t = 0 donne a."""
        n = self.noeud('ShaderNodeMix', data_type='RGBA')
        self.lier(t, n.inputs[0])
        self.lier(a, n.inputs[6])
        self.lier(b, n.inputs[7])
        return X(self, n.outputs[2])

    def nuance(self, c, facteur):
        """Couleur multipliée par une valeur."""
        n = self.noeud('ShaderNodeVectorMath', operation='SCALE')
        self.lier(c, n.inputs[0])
        self.lier(facteur, n.inputs['Scale'])
        return X(self, n.outputs[0])

    def fois(self, a, b):
        n = self.noeud('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
        n.inputs[0].default_value = 1
        self.lier(a, n.inputs[6])
        self.lier(b, n.inputs[7])
        return X(self, n.outputs[2])

    def finir(self, couleur, rugosite=0.5, metal=0.0, hauteur=None, distance=0.001, sss=0.0):
        b = self.noeud('ShaderNodeBsdfPrincipled')
        self.lier(couleur, b.inputs['Base Color'])
        self.lier(rugosite, b.inputs['Roughness'])
        self.lier(metal, b.inputs['Metallic'])
        if sss:
            b.inputs['Subsurface Weight'].default_value = sss
            b.inputs['Subsurface Radius'].default_value = (0.010, 0.0035, 0.0015)
            b.inputs['Subsurface Scale'].default_value = 1
        if hauteur is not None:
            n = self.noeud('ShaderNodeBump')
            n.inputs['Strength'].default_value = 1
            n.inputs['Distance'].default_value = distance
            self.lier(hauteur, n.inputs['Height'])
            self.arbre.links.new(n.outputs[0], b.inputs['Normal'])
        self.bsdf = b
        e = self.noeud('ShaderNodeEmission')
        self.lier(couleur, e.inputs[0])
        self.em_couleur = e
        e = self.noeud('ShaderNodeEmission')
        c = self.noeud('ShaderNodeCombineColor')
        c.inputs[0].default_value = 1
        self.lier(rugosite, c.inputs[1])
        self.lier(metal, c.inputs[2])
        self.arbre.links.new(c.outputs[0], e.inputs[0])
        self.em_orm = e
        self.canal('rendu')
        self.mat['forge'] = True
        REGISTRE[self.mat.name] = self
        return self.mat

    def canal(self, nom):
        s = {'couleur': self.em_couleur, 'orm': self.em_orm}.get(nom, self.bsdf)
        self.arbre.links.new(s.outputs[0], self.sortie.inputs['Surface'])


REGISTRE = {}


def canal(nom):
    for m in REGISTRE.values():
        m.canal(nom)
