"""Le logo « LMAO » : les lettres de la police du jeu, converties en tracés dans src/assets/logo.svg.

Un tracé reste net à toutes les tailles et n'attend pas la police : il se voit dès l'écran d'ouverture.
Sans Blender : `pip install fonttools brotli`, `npm install` à la racine du dépôt, puis `python logo.py`.
"""
import os

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
POLICE = os.path.join(RACINE, 'node_modules', '@fontsource', 'chakra-petch', 'files', 'chakra-petch-latin-700-italic.woff2')
SORTIE = os.path.join(RACINE, 'src', 'assets', 'logo.svg')

TEXTE = 'LMAO'
SERRE = -38  # entre deux lettres, en millièmes de leur taille
RELIEF = 34  # épaisseur de la tranche, sous les lettres
CONTOUR = 26
MARGE = 12  # autour de tout le dessin : rien ne touche le bord

police = TTFont(POLICE)
lettres, noms = police.getGlyphSet(), police.getBestCmap()
unite = 1000 / police['head'].unitsPerEm
trace, bornes = SVGPathPen(lettres, ntos=lambda v: f'{v:.0f}'), BoundsPen(lettres)
x = 0
for lettre in TEXTE:
    glyphe = lettres[noms[ord(lettre)]]
    place = Transform(unite, 0, 0, -unite, x, 0)  # dans un SVG, y descend
    glyphe.draw(TransformPen(trace, place))
    glyphe.draw(TransformPen(bornes, place))
    x += glyphe.width * unite + SERRE

gauche, haut, droite, bas = bornes.bounds
bord = CONTOUR / 2 + MARGE
vue = [round(v) for v in (gauche - bord, haut - bord, droite - gauche + 2 * bord, bas - haut + RELIEF + 2 * bord)]
with open(SORTIE, 'w', encoding='utf-8') as f:
    f.write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{' '.join(map(str, vue))}" width="{vue[2]}" height="{vue[3]}">
<title>LMAO</title>
<defs>
<linearGradient id="or" x1="0" y1="0" x2="0" y2="1"><stop offset=".12" stop-color="#fff3b8"/><stop offset=".5" stop-color="#ffc52e"/><stop offset=".53" stop-color="#ff9a1f"/><stop offset="1" stop-color="#ff5a1c"/></linearGradient>
<path id="l" d="{trace.getCommands()}"/>
</defs>
<g fill="#7a1c12" stroke="#7a1c12" stroke-width="{CONTOUR}" stroke-linejoin="round"><use href="#l"/><use href="#l" y="{RELIEF // 2}"/><use href="#l" y="{RELIEF}"/></g>
<use href="#l" fill="url(#or)"/>
</svg>
''')
