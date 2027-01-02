# État du jeu — mémoire de référence

À lire au début de chaque nouvelle session. Établi d'après le code du commit `3c48f29` et mis à jour à chaque changement (2 janvier 2027).
Pour le détail : [`README.md`](README.md) (jouer, coups, organisation), [`docs/COMMANDES.md`](docs/COMMANDES.md) (les 70 commandes), [`forge/README.md`](forge/README.md) (modèles 3D), [`serveur/README.md`](serveur/README.md) (Wi-Fi).

## 1. Résumé du jeu

**LMAO : Legendary Meme Arena Odyssey** (« LMAO » en abrégé, autrefois « Battle Même ») : jeu de combat d'arène en 2,5D, façon Smash Bros, dans le navigateur. Les personnages sont en 3D (Three.js), mais tout se joue sur un plan, de profil. Les coups font monter un pourcentage ; plus il est haut, plus on est éjecté loin. On perd une vie en sortant du cadre.
L'interface est en français ; personnages et coups sont propres au jeu. On joue seul contre un bot, à deux, en tournoi ou en Wi-Fi.

- **Jouer en ligne** : https://chaotic110698.github.io/lmao-odyssey/
- **Chez soi** (Node.js 20.19+ ou 22.12+) :

| Commande | Effet |
|---|---|
| `npm install` | installe les dépendances |
| `npm run dev` | lance le jeu en développement |
| `npm test` | 674 tests, environ 30 s, sans navigateur |
| `npm run build` puis `npm run preview` | fabrique et affiche la version publiée |

Ouvrir `index.html` directement depuis le disque ne marche pas.
**Publication** : chaque push sur `claude/keen-dirac-xisi7m` (branche par défaut) ou `main` lance les tests, puis publie le jeu. Si un test échoue, rien n'est publié.

## 2. Structure des fichiers

### Racine de `src/`

| Fichier | Rôle |
|---|---|
| `main.js` | point d'entrée : boucle d'affichage, menus, chargement, objet `jeu` (lancer, pause, quitter) |
| `partie.js` | un combat : pas fixe de 1/60 s, scène 3D, sons, HUD |
| `reglages.js` | préférences, gardées dans le navigateur (`lmao-reglages`) |
| `stockage.js` | noms de tout ce que garde le navigateur, et reprise des données de l'ancien nom du jeu |
| `son.js` | tous les sons, synthétisés avec WebAudio |
| `ecran.js` | taille de l'écran ; empêche le zoom sur téléphone |
| `style.css` | apparence des menus et du HUD |

### `src/data/` — données seulement

| Fichier | Rôle |
|---|---|
| `manettes.js` | styles de manette : noms et couleurs des boutons, reconnaissance PS5 / Xbox / Switch |
| `config.js` | physique, bouclier, roulade, saisie, charge, touches et boutons par défaut |
| `arena.js`, `ambiances.js` | arènes : plateformes et limites ; lumières, air et sons |
| `regles.js`, `modes.js` | règles d'un combat ; arborescence des menus |
| `personnages.js` | liste des combattants : nom, moveset, apparence |
| `movesets/base.js` | coups de base, **et documentation de tous les champs d'un coup** |
| `personnages/*.js` | moveset, physique, mécaniques et animations de chaque personnage |
| `animations.js`, `figures.js`, `squelette.js` | poses ; poses tournées vers la caméra ; dimensions des os |
| `teintes.js`, `etoffes.js`, `fauteuil.js`, `ecriture.js` | couleurs ; capes et rubans ; fauteuil de Hawking ; formules d'Einstein |
| `bots.js`, `serveur.js` | cinq niveaux de bot ; adresse du serveur Wi-Fi |

### `src/sim/` — les règles du jeu, sans Three.js

| Fichier | Rôle |
|---|---|
| `monde.js` | l'arène et ses combattants ; `avancer(intentions)` calcule une image et renvoie les évènements |
| `combattant.js` | états, déplacements, dégâts, éjection, bouclier, jauges |
| `combat.js`, `lame.js` | contact des coups, saisies, projections ; zones de l'épée |
| `physique.js` | gravité et collisions avec les plateformes |
| `projectiles.js`, `temps.js` | tirs ; zones où le temps ralentit, et nuages de bourre |
| `marais.js` | la jauge et le tapis de Quenouille |
| `evolution.js` | la jauge d'observation de Darwin, l'analyse d'un coup et les adaptations |
| `elan.js`, `gravite.js` | la quantité de mouvement de Newton ; ce qui attire et alourdit : champs de gravité et mines |
| `reveil.js` | la jauge de réveil d'Échalas : paliers, Grand Réveil, fatigue ; ce qui soigne et se ramasse |
| `moveset.js` | lit et vérifie les données des coups |
| `intentions.js`, `mannequin.js` | ce qu'un joueur « veut faire » à une image ; mannequin d'entraînement |
| `calcul.js` | sinus, racines… identiques sur tous les navigateurs, pour le réseau |

### Autres dossiers

| Dossier | Rôle |
|---|---|
| `src/input/` | clavier, manettes, manette virtuelle, traduits en intentions (`commandes.js`) |
| `src/commandes/` | reconnaissance des 70 commandes : gestes, contexte, priorités, mémoire |
| `src/ia/` | le bot : ce qu'il voit, prévoit et décide |
| `src/render/` | affichage. Principaux : `rendu.js` (image finale, qualité), `camera.js`, `arene.js`, `combattant.js`, `modele.js`, `mouvement.js`, `souplesse.js`, `blessures.js`, `effets.js`, `matiere.js` (vernis, creux, translucidité), `parure.js` (ce qui habille le sol), `ressources.js` (fichiers lourds et mémoire) ; `quenouille.js`, `vegetal.js`, `marecage.js`, `spores.js` pour la plante et son marais ; `animaux.js`, `faune.js`, `sacoche.js`, `epoques.js`, `naturaliste.js` pour Darwin ; `gravitation.js`, `systeme.js`, `mecanicien.js` pour Newton ; `echalas.js`, `cerne.js` (trait noir de dessin animé), `chambre.js`, `plumes.js` pour Échalas |
| `src/ui/` | `menus.js`, `navigation.js` (curseur, et main des écrans « libres »), `arenes.js` (choix de l'arène), `combattants.js` (grille des personnages et portraits des cartes, communs au solo, à deux et au Wi-Fi), `chargement.js` (ouverture et passage vers un combat), `hud.js`, `coups.js` (liste des coups), `debug.js` |
| `src/multi/` | écrans à plusieurs, chargés seulement à leur ouverture : deux joueurs, tournois, Wi-Fi, postes |
| `src/reseau/` | liaison entre appareils (`salon.js`, `ligne.js`, `lien.js`) et combat synchronisé (`session.js`, `photo.js`) |
| `src/assets/` | modèles, textures, décors, portraits (environ 35 Mo) |
| `serveur/` | serveur Cloudflare qui met les appareils en relation |
| `forge/` | scripts Blender/Python qui fabriquent `src/assets/` ; inutiles pour jouer |
| `tests/` | tests automatiques ; `temoins.*` protège le solo, `en-ligne/` essaie le vrai serveur |
| `.github/workflows/` | `pages.yml` publie le jeu, `wifi.yml` essaie le Wi-Fi |

## 3. Ce qui fonctionne déjà

### Mécaniques

- Course, sprint, double saut, petit saut, roulade, esquives, accrochage au rebord, descente des plateformes.
- Coups au sol et aériens, smash chargeables (+40 % au maximum), spéciales △ dans quatre directions, Smash Final.
- Bouclier : 3 coups, puis brisé pendant 3 s. Saisie : traverse le bouclier, coups, quatre projections ; on s'en dégage en secouant le stick.
- Selon les personnages : super-armure, contre, absorption, tirs, temps ralenti, jauges.
- Modes de victoire : vies, chrono, points de vie. Gravité, vitesse et dégâts de départ réglables.

### Personnages : onze, avec huit teintes chacun

| `id` | Nom | Style |
|---|---|---|
| `stickman` | Stick Man | polyvalent, dessine ses attaques ; déplacements plus simples que les autres |
| `boxeur` | Boxeur | très rapide au sol, faible en l'air ; jauge KO |
| `epeiste` | Épéiste | longue portée ; la pointe de l'épée frappe plus fort |
| `gigachad` | Giga Chad | le plus lourd ; frappe en posant ; jauge d'aura |
| `hawking` | Stephen Hawking | trous noirs à distance, bras robotiques de près |
| `tesla` | Nikola Tesla | électricité, mi-distance |
| `einstein` | Albert Einstein | le plus léger ; espace, temps et lumière |
| `quenouille` | Quenouille | contrôle de l'espace : feuilles longues, grenouilles, vague dont elle peut sauter, tapis qui contre ; jauge à trois paliers |
| `darwin` | Charles Darwin | animaux sifflés, plante qui retient, analyse des coups reçus ; faible au début, sa jauge d'évolution à trois paliers change ses attaques |
| `newton` | Isaac Newton | pièges et trajectoires : pomme qui alourdit, mine de gravité, prisme, récupération courbe ; aucun contre ; son élan, à trois paliers, repousse plus loin |
| `echalas` | Échalas | jeune veilleur de nuit froussard, maigre, aux très longs bras ; léger et faible au début, sa jauge de réveil à quatre paliers (0,1 à 100 %) le rend redoutable ; brioche à ramasser, bol qui soigne, adversaire planté dans le sol |

Tous ont des dégâts visibles et des portraits. Tous ont un modèle réaliste, sauf Quenouille et Échalas : leur corps est dessiné par le code (`procedural: true`).

**Apparence de Quenouille, à respecter** : des racines aux pieds ; deux feuilles seulement, qui partent des pieds et lui servent de bras ; un corps et un épi longs et fins ; pour visage, deux yeux blancs en peluche, toujours visibles, et jamais de bouche (elle ne communique que par la pensée). Après un changement de son corps, refaire ses portraits : `node forge/jeu/portraits-plante.cjs quenouille`, le jeu lancé par `npm run dev`.

### Arènes

Trois, toutes de 34 m de long : `trois` (Champ des ruines, 7 plateformes), `duo` (Double pont, 6), `plate` (Terrain nu, aucune).

### Contrôles

Clavier, manette et manette virtuelle tactile. Commandes personnalisables, assistant pour les manettes mal reconnues.

| Action | Place | PS5 | Xbox | Switch | Clavier AZERTY |
|---|---|---|---|---|---|
| Se déplacer, viser | stick gauche | | | | Z Q S D |
| Attaque normale | bouton de droite | ○ | B | A | J |
| Attaque spéciale | bouton du bas | ✕ | A | B | U |
| Saut | boutons de gauche et du haut | □ △ | X Y | Y X | Espace ou N |
| Saisie / pied ou coup appuyé | tranches gauche / droite | L1 / R1 | LB / RB | L / R | I / K |
| Bouclier | gâchettes | L2 R2 | LT RT | ZL ZR | L |
| Sprint | stick gauche enfoncé | L3 | LS | Stick G | E |
| Smash, projections | stick droit | | | | flèches |
| Pause | | Options | Menu | + | Échap |

- **Boutons affichés** (Réglages → Manette) : automatique d'après la manette branchée, ou PS5, Xbox, Switch. Les noms et les couleurs changent dans tous les écrans, le dessin de la manette et la liste des coups ; les rôles, jamais.
- **Manette virtuelle** : les mêmes styles, ou une disposition GameCube (gros A, stick C jaune). A frappe, B fait les spéciales, X et Y sautent, Z saisit, ZL donne le coup appuyé.
- Dans les menus, le bouton du bas valide et celui de droite revient, même sur Switch (donc B valide, A revient).

### Menus et modes

- **Écran titre** : logo, nom complet et invite. N'importe quelle touche (sauf F1 à F12, Maj, Ctrl, volume…), n'importe quel bouton de manette, un clic ou un toucher n'importe où ouvre le menu principal. L'invite suit l'appareil : clavier, manette (avec le bouton PS5, Xbox ou Switch) ou doigt. « Retour », au menu principal, y ramène.
- **Seul** : Mêlée, Mêlée spéciale, Mort subite, Entraînement ; bot à cinq niveaux.
- **À plusieurs** : deux joueurs sur un écran ; tournoi de 3 à 16 joueurs sur un appareil ou en réseau ; Wi-Fi par code ou QR code.
- Choix de l'arène, en solo, à deux et en Wi-Fi : la main porte un jeton ; survoler une icône montre l'arène à gauche, poser le jeton ouvre aussitôt l'écran d'après (les combattants ; en Wi-Fi, la salle de la partie). Au doigt : glisser pour voir, lever pour poser.
- Choix des combattants, en solo, à deux et en Wi-Fi : la grille des icônes sur les trois quarts hauts, les cartes des deux joueurs (portrait, nom, teintes) dans le quart bas, et le départ entre elles. Chaque main pose son jeton. La grille calcule seule ses colonnes et ses rangées d'après le nombre de personnages.
- Les cartes montrent des portraits calculés d'avance (`assets/portraits/*.webp`), pas des modèles `.glb`. Pendant qu'un portrait charge, un logo « LMAO » prend la place de l'ancien.
- Pause, liste des coups, résultats, réglages (manette, clavier, qualité graphique, sons).

### Écrans de chargement

- **Ouverture** : écrit dans `index.html`, donc visible avant le code. Sa barre suit les fichiers lus ; il laisse la place à l'écran titre quand la scène 3D est prête, ou après 15 s si le réseau est trop lent (le reste se charge derrière). Il est sauté pour une invitation Wi-Fi, un tournoi à reprendre ou un navigateur en économie de données.
- **Vers un combat** : un fondu au noir ; l'affiche « VS » ne vient que si le combat n'est pas prêt après 0,3 s. Même passage pour une revanche et après une perte de la carte graphique.
- Aucune image ne fait semblant d'être la scène : sans elle, le fond des menus est un simple dégradé. Sans WebGL, l'écran d'ouverture le dit.
- **Logo** : `assets/logo.svg`, un tracé, fait par `forge/logo.py`. Il ne dépend d'aucune police, reste net partout et se trouve dans la page même. Mesuré entier, sur l'ouverture et l'écran titre, de 320 × 568 à 2560 × 1080, debout et en paysage.

### Physique et collisions

- Gravité, plateforme principale solide, plateformes traversables par en dessous.
- Un combattant est une capsule verticale de 1,8 m sur 0,35 m de rayon (1,45 m de haut pour Hawking). Les coups sont des cercles, des segments ou une lame.
- Les combattants **se traversent** : aucun code ne les repousse l'un l'autre.

### Caméra de combat (`src/render/camera.js`)

- Au corps à corps, un combattant prend environ 29 % de la hauteur de l'écran ; le plan s'élargit avec l'écart et la hauteur. Le sol reste toujours visible, et les pieds restent au-dessus des scores.
- Elle s'ouvre du côté où l'on court, recule vite, et ne se rapproche qu'après 0,6 s de calme, pour ne pas « pomper ». Elle pivote à peine dans le sens de l'action et se serre un instant sur les coups violents.
- Tous les réglages sont en tête du fichier : `CADRE` et `MARGE` (à quelle distance), `AVANCE`, `REACTION` et `DERIVE` (comment elle bouge). Plus près que 9,5 m, on perd la plateforme du dessus.
- Elle ne fait que lire l'état des combattants : la régler ne touche pas aux témoins. `tests/camera.test.js` vérifie le cadrage.

### Image de combat

- **Impacts** : la grande lumière d'un coup s'ouvre derrière les corps (`DERRIERE`, `effets.js`), et le halo de l'image se resserre un instant (`retenir`, `rendu.js`). On voit toujours qui est touché : ne pas remettre ces éclats devant.
- **Débris** : pierres, lambeaux et tôles rebondissent et se posent. Leur chute est calculée une seule fois, au départ (`chuter`, `nuee.js`).
- **Matières** : vernis sur la tôle du fauteuil de Hawking, l'huile de Giga Chad, le violon et les pommes ; il part avec les dégâts. Feuilles, herbe et neige laissent passer un peu de soleil ; le prisme irise.
- **Arènes** : pierres ou neige semées au bord du sol et brume derrière la scène, un seul dessin par sorte. Tout se règle dans `ambiances.js` : `brume`, `parure`, `lointain`, `soleil.doux`, `image`.
- **Téléphone et qualité basse** : ni vernis, ni nappes de brume, et moins de semis. Partout : aucun reflet planaire, aucune passe d'image en plus, et pas de flou de mouvement, sauf un bref étirement de l'image sur les K.O. et les Smash Finals, réduit de moitié.
- Mesuré sans carte graphique (rendu logiciel), face à la version d'avant : de 1 à 3 % de temps en plus par image en mode allégé, de -5 à +9 % en haute qualité.

### Audio

Impacts, pouvoirs, ambiance et écho propres à chaque arène, tous synthétisés. Aucun fichier son.
Pas de voix : l'annonce vocale des tournois (voix de l'appareil) a été retirée, sa qualité étant trop mauvaise. L'appel des joueurs se lit à l'écran.

## 4. Bugs connus et limites

Les 672 tests passent. Aucun bug d'affichage connu.

Corrigé : **Nikola Tesla devenait tout noir** jusqu'à la fin du combat. Ses projections ont une préparation de 0 image : `portion` (`render/mouvement.js`) y calculait 0 / 0 quand l'écran tombait pile sur une image du jeu, et ce « NaN » restait dans la lumière de sa bobine. Une valeur lissée avec `damp` ne se remet jamais d'un « NaN » : ne pas lui en donner.

Corrigé : **les grenouilles de Quenouille étaient doublées d'un trou noir** face à Stephen Hawking. `render/trous.js` ne dessine plus que les tirs sans `genre`.

**Pas encore fait**

- Menus affichés « Bientôt » : Aventure, Collection, Escouade, Dernier choix, Mode classique, Multi-mêlée, Concours de frappe.
- Pas de musique.
- Combats à deux au maximum.
- Commandes reconnues mais sans effet, pour tous : ramper, parade parfaite (`PARRY`), influence de trajectoire, spéciale inversée, rebond de spéciale.
- Dash, danse de dash, foxtrot, pivot, saisie en course et saisie pivot : seulement approchés par un mouvement proche.
- Stick Man n'a ni accroupi, ni chute rapide, ni chute au sol et relevé, ni attaque en course. C'est voulu : un test le vérifie.
- « Épéiste » est un nom provisoire.
- **Quenouille, écarts avec sa fiche** : pas de modèle `.glb` (corps dessiné par le code, donc moins détaillé que les autres). Le jeu n'a pas de provocation : l'éclosion se dépense seulement avec la prochaine spéciale. Le Smash Final se joue sur place, sans revenir au centre de l'arène. Aucune voix, c'est voulu : ce qu'elle pense s'écrit à l'écran. « Près de l'eau » veut dire près du vide, les arènes n'ayant pas d'eau.
- Quenouille n'est pas dans les témoins (`tests/temoins.js`) : `tests/quenouille.test.js` la couvre. De même pour Darwin (`tests/darwin.test.js`), Newton (`tests/newton.test.js`) et Échalas (`tests/echalas.test.js`).
- **Charles Darwin, écarts avec sa fiche** : ses animaux, sa plante, sa barque et son bureau sont dessinés par le code (`render/animaux.js`, `render/faune.js`), pas sortis de la forge : pas de fichier en plus, mais moins détaillés que les personnages. La jauge est une seule barre repérée à 34 et 67, dont le nom change, et non trois barres. Un animal sifflé est un tir : il attaque et repart, sans vivre dans l'arène ni avoir de points de vie. L'icône d'adaptation est près de la jauge. Le Smash Final se joue sur place. Il ajuste un lorgnon, qu'il ne porte pas le reste du temps. La sacoche s'abîme et se couvre de poussière ; ses feuilles dépassent dès le début. Aucune voix, c'est voulu.
- **Isaac Newton, écarts avec sa fiche** : sa fiche met le coup neutre sur Carré ; dans ce jeu, Carré saute et l'attaque est sur ○. Elle ne dit rien des smashs, des coups en l'air, de l'attaque en course, des projections ni du relevé : ils ont été inventés dans son style (le levier, l'orbite, les marées, la comète…). Son corps, sa canne, sa pomme et son prisme sortent de la forge ; son pendule, sa mine, sa sphère céleste, son pommier et le système solaire sont dessinés par le code. Le champ de gravité attire et alourdit, sans jamais immobiliser. Les débris attirés par l'onde de ↓ ○ sont des particules, sans effet sur le combat. Le Smash Final touche autour de lui, à 7,6 m, et se joue sur place ; les adversaires n'y décrivent pas une vraie orbite : ils sont attirés, retenus et secoués pendant que les planètes tournent. Dégâts visibles : déchirures du manteau et de la chemise, poussière, essoufflement ; la coiffure, la cravate et la canne ne changent pas de forme. Aucune voix, c'est voulu.
- **Échalas, sa taille** : son dessin suit le squelette commun sans l'agrandir, et sa tête arrive en haut de sa zone vulnérable (1,98 m, contre 1,8 pour les autres). `tests/echalas.test.js` vérifie sa hauteur, ses semelles au sol, et que sa main ou sa lampe arrive dans la zone qui frappe. Son trait s'affine de près et s'épaissit de loin (`render/cerne.js`). Sa pose de garde sert au calcul des zones : pour changer son allure, toucher à `craintif` et `GUET`, pas à `garde` (`data/personnages/echalas.js`).
- **Échalas, écarts avec sa fiche** : la fiche de départ demandait un personnage de dessin animé protégé, avec son chien et sa tenue. Il n'est pas dans le jeu : sa mécanique a été donnée à un combattant inventé, qui a son nom, ses répliques et son oie. Son dessin a été refait à la demande de l'auteur du jeu (jeune, dégingandé, t-shirt sauge, pantalon brun) : ce qui le distingue est donc voulu et à garder — cheveux en épis, lampe frontale à élastique (elle sert dans deux coups aériens), bandes et liserés, pantalon trop court, baskets, taches de rousseur, menton nu, une oie et pas de chien. Ne pas le rapprocher davantage du personnage protégé. Autres écarts : pas de modèle `.glb`, c'est voulu, le trait noir et l'aplat se dessinent par le code. L'oie n'a pas de squelette ni de vie propre : elle apparaît au smash ↑ et dans ses scènes. Aucune esquive automatique à 100 % : c'est une esquive réussie au dernier moment qui remplit la jauge. Aucune provocation ni personnage caché dans le jeu : il est disponible d'emblée. Les brioches ne soignent que 5 %, à qui les ramasse. Aucune voix, c'est voulu.

**Jamais vérifié en vrai**

- Les sons à l'oreille ; une DualSense, une manette Xbox ou Switch, un téléphone ou un iPhone réels.
- Firefox et Safari.
- La fluidité sur une vraie carte graphique.
- Le Wi-Fi entre deux appareils physiques : il a été essayé entre navigateurs, avec le vrai serveur.

**Fragile ou contraignant**

- Le Wi-Fi demande Internet, même sur un réseau commun, et la même version du jeu partout. Après une mise à jour, une ancienne page peut rester en mémoire quelques minutes : la recharger.
- Le serveur est sur l'offre gratuite de Cloudflare : 100 parties à la fois, 16 invités par partie.
- Sur iPhone, le QR code ouvre Safari, pas le jeu installé sur l'écran d'accueil.
- Premier combat : environ 18 Mo à charger sur téléphone, 25 Mo sur ordinateur. iOS ferme les pages trop gourmandes, d'où le mode allégé (`rendu.leger`).
- L'essai en ligne du tournoi (`tests/en-ligne/tournoi.mjs`) a échoué une fois, en finale, sans cause trouvée. Il a réussi à chaque lancement suivant.

## 5. Conventions et règles à ne pas casser

### Règle n° 1 : ne jamais casser le solo

- `tests/temoins.test.js` rejoue 98 combats solo à l'identique. S'il échoue sans que la jouabilité ait été changée exprès, **c'est une régression** : corriger le code, pas les témoins.
- Si le changement est voulu : `node tests/temoins.js --enregistrer`, puis relire la liste des combats touchés.
- Le solo ne dépend pas de `src/multi/`, qui se charge à part. Garder cette séparation.

### Technique

- **Versions** : Three.js 0.188.0, Vite 8.4.6, `uqr` pour les QR codes. JavaScript en modules ES, sans TypeScript ni framework.
- **Langue** : code, commentaires, interface et documentation en français.
- `base: './'` dans `vite.config.js` est nécessaire à GitHub Pages.

### Coordonnées et unités

- Mètres, mètres par seconde ; durées en **images** (60 = 1 s) ; angles des coups et des poses en degrés.
- `x` vers la droite, `y` vers le haut, `z` vers la caméra (décor et affichage seulement). Le combat se joue à `z = 0`.
- La position d'un combattant est **à ses pieds**. `sens` vaut 1 (regarde à droite) ou -1.
- Zone d'un coup : `x` est vers l'avant du combattant, `y` au-dessus de ses pieds.
- Limites des arènes : x de -27 à 27, y de -9 à 13. Au-delà : K.O.

### Temps

- La simulation avance **toujours par pas de 1/60 s**. `Partie.maj(dt)` accumule le temps réel, joue autant d'images que nécessaire, puis l'affichage interpole entre les deux dernières positions.
- `dt` est limité à 0,1 s dans `main.js`. Ne jamais l'utiliser dans `src/sim/` : on y compte en images.
- Vitesse du jeu et ralentis agissent sur l'accumulateur, pas sur le pas.

### Boutons de manette

- Le code désigne un bouton par son numéro, c'est-à-dire sa **place** ; les commentaires, tests et documents emploient les noms PS5.
- Dans une page, ne jamais écrire « ✕ » ou « L1 » en dur : `icone(i)`, `motBouton(i)` ou `nomBouton(i)` (`src/ui/libelles.js`) suivent la manette montrée.
- Changer encore les boutons par défaut demande d'augmenter `dispositionManette` et de convertir les anciens réglages dans `chargerReglages`.

### Simulation et affichage

- `src/sim/` n'importe jamais Three.js. `src/render/` lit l'état des combattants et **ne le modifie jamais**.
- Plusieurs matières ajoutent du code aux programmes de Three.js en y cherchant un repère (`#include <…>`). Un repère renommé efface l'effet sans erreur : `tests/rendu.test.js` les surveille à chaque mise à jour de Three.js.
- La simulation est **déterministe** : pas de `Math.random()`, `Date` ni accès à l'écran dans `src/sim/`. Le Wi-Fi et les témoins en dépendent. Le bot a son propre hasard, à graine.
- Dans `src/sim/`, prendre `sin`, `cos`, `atan2`, `asin` et `hypot` dans `calcul.js`, pas dans `Math`.
- Clavier, manette, bot et réseau produisent tous les mêmes « intentions ». Une nouvelle source de commandes fait de même.

### Format d'un coup (`src/data/movesets/base.js`)

```js
//          nom                animation      [prépa, active, récup]  dégâts
poing1: coup('Direct du droit', 'directDroit', [3, 3, 12],             3,
//  zone [x, y, rayon]    éjection [angle, base, croissance]   options
    [1.15, 1.3, 0.48],    [60, 2.5, 0.005],                    { suite: 'poing2', elan: 3 }),
```

- Force d'éjection = `base + croissance × pourcentage de la cible après le coup`.
- Les champs facultatifs sont décrits en tête du fichier. Tout nouveau champ doit y être documenté.
- `verifierMoveset` refuse une donnée absente ou incohérente : ne pas contourner cette vérification.

### Format d'un personnage

- **Fiche** dans `data/personnages.js` : `id`, `nom`, `devise`, `teinte`, `moveset`, `apparence`, `apparenceCible`. `apparence.style` désigne le modèle `assets/modeles/<style>.glb` ; avec `procedural: true`, il n'y a pas de modèle, et le costume du même nom est le vrai corps.
- **Moveset** : `coups`, `commandes`, `saisie`, `coupSaisie`, `projections`, `animations` ; en option `physique` (remplace des valeurs de `PHYSIQUE`), `mecaniques`, `jauge`, `bruits`, `victoires`.
- `lache`, dans un coup à `trajet` : un saut pendant l'élan rend la main, et l'attaque continue seule sous la forme d'un tir (Charge du Marécage, de Quenouille).
- `mine`, `champ`, `chute`, `salve`, `unique`, `accelere`, `reaction`, `orbite` : arrivés avec Newton, utilisables par tous. Un `champ` ne s'ouvre que si le tir touche vraiment un adversaire : ni sur un bouclier, ni au sol. Il devient une zone de `genre: 'gravite'` dans `monde.zones`, comme le temps ralenti. Une jauge de `genre: 'elan'` ne change que le recul, jamais les dégâts. `gravite`, dans une animation ou un coup, nomme ce qu'il faut montrer (`render/gravitation.js`) ; il ne décide de rien.
- `evolue`, `observe`, `animal`, `adapte` : réservés à une `jauge` de `genre: 'evolution'` (Darwin). `evolue` donne la forme d'un coup à chaque palier. `carapace` protège de face pendant un coup, et sert à tous. `faune`, dans une animation, nomme l'animal ou le décor à montrer (`render/faune.js`) ; il ne décide de rien.
- `recolte` avec `detente`, `eveille`, `poussee`, `depense`, `epuise` : réservés à une `jauge` de `genre: 'reveil'` (Échalas), une valeur par palier. `enterre` (la cible debout s'enfonce dans le sol), `soin`, `miette` et `ramasse` (un tir qui se ramasse une fois tombé) servent à tous. `nuit`, `brandit`, `etire`, `vise`, `lampe` et `mine`, dans une animation, ne nomment que ce qu'il faut montrer (`render/echalas.js`, `render/chambre.js`).
- Étapes d'ajout : section « Ajouter un personnage » du README.
- Changer les plateformes demande aussi de refaire le décor dans `forge/arenes.py`.

### Écran et téléphone

- Jamais `window.innerWidth` ni `innerHeight` : utiliser `src/ecran.js`.
- Pas de champ `<input>` : pseudos et codes passent par la grille de lettres du jeu (`multi/saisie.js`).
- Charger les fichiers lourds par `render/ressources.js`, qui gère la mémoire.

### Nom du jeu et données gardées

- Le nom complet est « LMAO : Legendary Meme Arena Odyssey », l'abrégé « LMAO ».
- Tout ce que garde le navigateur passe par `src/stockage.js` : on lit `lmao-…`, sinon l'ancien `battle-meme-…`, et l'on écrit sous `lmao-…`. L'ancienne copie n'est effacée que si le joueur efface la donnée. Ne pas retirer cette reprise : des joueurs y perdraient réglages, manettes, pseudos ou tournoi (`tests/stockage.test.js`).
- **Le dépôt GitHub s'appelle maintenant `lmao-odyssey`**, et le jeu est à l'adresse `/lmao-odyssey/`. L'ancienne adresse du jeu (`/Battle-m-me-/`) répond 404 : les anciens liens, raccourcis et QR codes sont à refaire. GitHub redirige encore l'ancienne adresse du dépôt, tant qu'aucun autre dépôt ne reprend ce nom.
- **Garde l'ancien nom, exprès** : le serveur Wi-Fi `battle-meme.battlememe.workers.dev` (`serveur/wrangler.jsonc`, `src/data/serveur.js`), qu'un autre nom rendrait introuvable.
- La phrase d'accueil du serveur a changé dans le code ; celui qui est en ligne dira l'ancien nom jusqu'à son prochain déploiement. Le jeu ne la lit pas.

### Réseau

- Vérifier tout ce qui vient d'un autre appareil dans `multi/recu.js`.
- Dans un tournoi en réseau, seule la régie écrit les résultats. Chaque manche a une clé (`cle`) pour ne compter qu'une fois.
- Publier le jeu ne met pas à jour le serveur : après un changement dans `serveur/`, suivre `serveur/README.md`.

### Contenu

- Personnages et coups originaux, sans copier ceux d'un jeu existant.
- Hawking, Tesla et Einstein sont des hommages respectueux. Hawking n'est jamais blessé : seul son fauteuil s'abîme.

### Licences

- Code : PolyForm Noncommercial 1.0.0 (`LICENSE`, texte officiel : ne pas le modifier). Assets : à part, dans `ASSETS-LICENSE.md` (originaux en CC BY-NC-SA 4.0).
- Toute ressource ajoutée doit permettre cet usage ; si elle vient d'un tiers, l'inscrire dans `ASSETS-LICENSE.md` et dans les crédits du README.
- README : garder l'avertissement « non affilié à Nintendo », sans feuille de route datée ni promesse de sortie.

### Avant chaque push

1. `npm test` et `npm run build` passent.
2. Le changement a été essayé dans le navigateur.
3. Ce fichier est mis à jour si l'état du jeu a changé.

## 6. Prochaines étapes suggérées

Petites tâches indépendantes, une par conversation :

1. **Essai réel** : jouer avec une DualSense et sur un téléphone, écouter les sons, noter ce qui gêne.
2. **Firefox et Safari** : lancer un combat dans chacun et corriger les écarts.
3. **Wi-Fi réel** : un combat entre deux appareils, puis un petit tournoi.
4. **Nom de l'Épéiste** : choisir le nom définitif.
5. **Musique** : un thème synthétisé par arène dans `son.js`, avec son propre volume.
6. **Concours de frappe** : mode court, avec le mannequin et une mesure de distance.
7. **Mode classique** : une suite de combats contre le bot, de plus en plus difficiles.
8. **Influence de trajectoire** : dévier un peu son éjection au stick. Change la jouabilité : témoins à réenregistrer.
9. **Parade parfaite** : brancher `PARRY`, déjà reconnue. Même remarque.
