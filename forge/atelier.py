"""Outils Blender communs : maillages, matières simples, éclairage et rendu d'aperçu."""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

import humain
from paquets import RACINE, lire

TEX = RACINE + 'textures/'


def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def vers_blender(p):
    """Repère MakeHuman (dm, Y haut, face +Z) vers Blender (m, Z haut, face −Y)."""
    p = np.asarray(p, dtype=np.float64) / 10
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def maillage(nom, sommets, tailles, coins, uvs=None, coins_uv=None):
    me = bpy.data.meshes.new(nom)
    n = len(tailles)
    me.vertices.add(len(sommets))
    me.vertices.foreach_set('co', np.asarray(sommets, np.float32).ravel())
    me.loops.add(len(coins))
    me.loops.foreach_set('vertex_index', np.asarray(coins, np.int32))
    me.polygons.add(n)
    debuts = np.concatenate([[0], np.cumsum(tailles)[:-1]]).astype(np.int32)
    me.polygons.foreach_set('loop_start', debuts)
    me.polygons.foreach_set('use_smooth', np.ones(n, bool))
    if uvs is not None:
        couche = me.uv_layers.new(name='source')
        couche.data.foreach_set('uv', np.asarray(uvs, np.float32).reshape(-1, 2)[np.asarray(coins_uv)].ravel())
    me.update(calc_edges=True)
    me.validate()
    ob = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def corps(pos, nom='corps'):
    _, t = humain.base()
    # Seuls les 13 380 premiers points forment la peau ; les autres servent de repères.
    coins = t['faceVerts']
    return maillage(nom, vers_blender(pos)[:coins.max() + 1], np.full(len(coins) // 4, 4), coins, t['uvs'], t['faceUVs'])


def accessoire(pos, fichier, nom=None):
    meta, t, p = humain.ajuster(pos, 'proxies/' + fichier + '.pack')
    ob = maillage(nom or meta['id'], vers_blender(p), t['faceSizes'], t['faceVerts'], t['uvs'], t['faceUVs'])
    ob['caches'] = [int(v) for v in t['deleteVerts']]
    return ob, meta


def image(fichier, couleur=True):
    im = bpy.data.images.load(fichier if os.path.isabs(fichier) else TEX + fichier, check_existing=True)
    im.colorspace_settings.name = 'sRGB' if couleur else 'Non-Color'
    return im


def matiere(nom, couleur=(0.8, 0.8, 0.8), rugosite=0.5, metal=0.0, carte=None, normale=None, alpha=False, sss=0.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*couleur, 1)
    b.inputs['Roughness'].default_value = rugosite
    b.inputs['Metallic'].default_value = metal
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.012, 0.004, 0.002)
        b.inputs['Subsurface Scale'].default_value = 1
    if carte:
        t = n.new('ShaderNodeTexImage')
        t.image = image(carte)
        l.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha:
            l.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if normale:
        t = n.new('ShaderNodeTexImage')
        t.image = image(normale, False)
        nm = n.new('ShaderNodeNormalMap')
        l.new(t.outputs['Color'], nm.inputs['Color'])
        l.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


def habiller(ob, m):
    ob.data.materials.clear()
    ob.data.materials.append(m)


def eclairage(force=1.0, fond=0.35):
    monde = bpy.data.worlds.new('monde')
    bpy.context.scene.world = monde
    monde.use_nodes = True
    monde.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.68, 0.9, 1)
    monde.node_tree.nodes['Background'].inputs[1].default_value = fond
    for nom, pos, energie, taille, couleur in [
        ('principale', (-2.5, -3.5, 3.6), 380, 1.6, (1, 0.93, 0.84)),
        ('contre', (2.2, 2.6, 2.8), 420, 1.2, (0.75, 0.86, 1)),
        ('douce', (3.2, -2.8, 1.4), 90, 3, (0.8, 0.88, 1)),
    ]:
        d = bpy.data.lights.new(nom, 'AREA')
        d.energy = energie * force
        d.size = taille
        d.color = couleur
        o = bpy.data.objects.new(nom, d)
        o.location = pos
        o.rotation_euler = (Vector((0, 0, 1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


def camera(position, cible, focale=60):
    d = bpy.data.cameras.new('camera')
    d.lens = focale
    d.clip_start = 0.01
    o = bpy.data.objects.new('camera', d)
    o.location = position
    o.rotation_euler = (Vector(cible) - Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def rendre(fichier, largeur=700, hauteur=1000, echantillons=24, transparent=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = echantillons
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 5
    s.cycles.transparent_max_bounces = 64  # une barbe épaisse superpose des dizaines de mèches
    s.render.resolution_x = largeur
    s.render.resolution_y = hauteur
    s.render.film_transparent = transparent
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    s.render.filepath = fichier
    bpy.ops.render.render(write_still=True)
