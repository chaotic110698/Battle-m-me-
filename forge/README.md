# La forge

Les outils qui ont fabriqué les modèles, les arènes, les effets et les portraits de `src/assets/`.
Le jeu tourne sans eux : ils servent à modifier ces fichiers ou à créer d'autres personnages et arènes.

Tout est écrit en Python et calculé par [Blender](https://www.blender.org/), utilisé comme bibliothèque (`bpy`) : il n'y a pas d'application à ouvrir, ni de carte graphique à avoir.

## Préparer

Il faut Python 3.13, Node.js et environ 2 Go de disque. Depuis ce dossier :

```bash
python3.13 -m venv travail/python
travail/python/bin/pip install bpy==5.3.1 numpy pillow

mkdir -p travail/sources/corps travail/sources/matieres
npm pack ara3d-data@1.4.0 aframe-enviropacks@0.10.0 --pack-destination travail/sources
tar -xzf travail/sources/ara3d-data-1.4.0.tgz -C travail/sources/corps
tar -xzf travail/sources/aframe-enviropacks-0.10.0.tgz -C travail/sources/matieres

(cd jeu && npm install)
```

Ces deux paquets contiennent les ressources de départ, libres de droits (CC0) : corps humains de MakeHuman, photos de matières et de ciels.
Le dossier `travail/` n'est pas envoyé dans le dépôt. Pour le placer ailleurs, donnez son chemin complet dans la variable `FORGE`.

## Fabriquer

Remplacez `python` par `travail/python/bin/python`. Les scripts écrivent dans `travail/sortie/`, puis `emballer.mjs` compresse le résultat dans `src/assets/`.

| Quoi | Commandes |
|---|---|
| Un personnage | `python boxeur.py`, puis `node jeu/emballer.mjs boxeur` (de même : `epeiste`, `stickman`, `gigachad`, `hawking`, `tesla`, `einstein`, `darwin`, `newton`) |
| Les plaies, déchirures ou éraflures d'un personnage, sans refaire ses textures | `python stickman.py export` (ou `epeiste.py`, `gigachad.py`, `einstein.py`, `darwin.py`, `newton.py`), puis `node jeu/emballer.mjs stickman degats` |
| Le fauteuil de Stephen Hawking et ses bras | `python fauteuil.py`, puis `node jeu/emballer.mjs hawking-fauteuil degats` |
| Les objets que les personnages sortent : bobine et montre de Nikola Tesla ; livre, violon, tableau noir et ampoule d'Albert Einstein ; carnet et instruments de Charles Darwin ; canne, pomme et prisme d'Isaac Newton | `python objets.py livre` (de même : `bobine`, `montre`, `violon`, `tableau`, `ampoule`, `carnet`, `naturaliste`, `canne`, `pomme`, `prisme`), puis `node jeu/emballer.mjs objets` |
| Le robot sous la peau du Boxeur | `python boxeur.py`, `python robot.py`, puis `node jeu/emballer.mjs degats boxeur-robot` |
| Une arène | `python arenes.py trois` suivi de `fond`, `loin`, `ambiance` puis `socle` (un lancement pour chacun), puis `node jeu/emballer.mjs trois` |
| Les effets | `python eclats.py`, `python fumees.py`, puis `node jeu/emballer.mjs effets` |
| Les portraits | `node jeu/photographe.cjs poses boxeur`, `python portraits.py boxeur corps`, `python portraits.py boxeur tete`, les deux mêmes avec `boxeur-cible`, puis `node jeu/emballer.mjs portraits` |
| Les parties d'un personnage que le jeu sait reteindre (peau, tissu, gants…) | `python boxeur.py zones`, puis `node jeu/emballer.mjs zones` |
| Les portraits de ses six autres teintes | `node jeu/photographe.cjs teintes boxeur`, `python portraits.py boxeur-3 corps`, `python portraits.py boxeur-3 tete`, de même jusqu'à `boxeur-8`, puis `node jeu/emballer.mjs portraits` |
| Les portraits d'un personnage dessiné par le code (Quenouille, Échalas), dans ses huit teintes | `node jeu/portraits-plante.cjs quenouille` (ou `echalas`) ; rien à emballer |
| Le logo | `pip install fonttools brotli`, `npm install` à la racine du dépôt, puis `python logo.py` ; rien à emballer |
| Vignettes des arènes | `node jeu/photographe.cjs trois` (ou `plate`, `duo`), puis `node jeu/emballer.mjs photos` |

- `apercu`, ajouté à la fin, donne une image rapide au lieu du calcul complet : commencez toujours par là.
- `loin` (la colonnade du fond) n'existe que pour `trois`. `python polir.py trois` nettoie son ciel après `fond`.
- `emballer.mjs portraits` remplace seulement les portraits recalculés.
- `photographe.cjs` et `portraits-plante.cjs` ont besoin du jeu ouvert (`npm run dev` dans un autre terminal) et de [Playwright](https://playwright.dev/).

## Où changer quoi

| Fichier | Rôle |
|---|---|
| `visages.py` | morphologie, traits, peau et yeux de chaque personnage |
| `boxeur.py`, `epeiste.py`, `stickman.py`, `gigachad.py`, `hawking.py`, `tesla.py`, `einstein.py` | vêtements, équipement, coiffure, matières et couleurs des deux premières teintes ; les six autres se règlent dans `src/data/teintes.js` |
| `fauteuil.py`, `mecanique.py` | le fauteuil de Stephen Hawking, ses bras robotiques et son propulseur ; outils pour assembler des pièces mécaniques |
| `appareils.py`, `objets.py` | la bobine que Nikola Tesla porte sur le dos et ses gants ; les objets que les personnages sortent en jeu |
| `civils.py` | ce que partagent Hawking, Tesla et Einstein : sourcils, cils, coiffure, costume, chaussures de ville |
| `poses.py` | la position assise, dans laquelle son corps et ses vêtements sont fabriqués |
| `tenues.py`, `poils.py`, `muscles.py` | patrons de vêtements, cheveux et barbe, relief des muscles |
| `blessures.py` | où et dans quel ordre chaque corps s'abîme |
| `robot.py` | châssis, crâne et yeux du Boxeur, visibles sous sa peau déchirée |
| `arenes.py` | relief, matières et lumière des trois arènes |
| `logo.py` | lettres, tranche, contour et couleurs du logo « LMAO » |
| `commun.py`, `fabrique.py`, `nuances.py`, `atelier*.py`, `decor.py` | outils partagés : squelette, dépliage, cuisson des textures, export |

Pour un nouveau personnage, partez de `stickman.py`, le plus simple. Le squelette est le même pour tous : les animations du jeu fonctionnent donc aussitôt. Il reste à le déclarer dans le jeu (README principal, « Ajouter un personnage »).
