"""Lecture des données CC0 de MakeHuman (paquet npm « ara3d-data »)."""
import gzip
import json
import struct

import numpy as np

from chemins import CORPS as RACINE

TYPES = {'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Uint8Array': 'u1', 'Int8Array': 'i1'}


def lire(fichier):
    brut = open(RACINE + fichier, 'rb').read()
    if brut[:2] == b'\x1f\x8b':
        brut = gzip.decompress(brut)
    assert brut[:4] == b'MHP1', fichier
    taille = struct.unpack('<I', brut[4:8])[0]
    entete = json.loads(brut[8:8 + taille])
    debut = 8 + taille
    tableaux = {}
    for t in entete['arrays']:
        tableaux[t['name']] = np.frombuffer(brut, TYPES[t['type']], t['length'], debut + t['offset'])
    return entete['meta'], tableaux
