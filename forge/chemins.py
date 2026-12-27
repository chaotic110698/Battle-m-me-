"""Dossiers de la forge. La variable d'environnement FORGE choisit le dossier de travail (sources et fichiers produits)."""
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
TRAVAIL = os.environ.get('FORGE') or os.path.join(ICI, 'travail')
CORPS = os.path.join(TRAVAIL, 'sources', 'corps', 'package', 'assets', '')  # corps humains MakeHuman
BIBLI = os.path.join(TRAVAIL, 'sources', 'matieres', 'package', 'asset', '')  # photos de matières et de ciels
SORTIE = os.path.join(TRAVAIL, 'sortie', '')
MODELES = os.path.join(ICI, '..', 'src', 'assets', 'modeles', '')
os.makedirs(SORTIE, exist_ok=True)
if not os.path.isdir(CORPS):
    sys.exit(f'Sources absentes de {TRAVAIL} : voir forge/README.md')
