# LMAO : Legendary Meme Arena Odyssey

![LMAO](src/assets/logo.svg)

Prototype d'un jeu de combat 2,5D « façon plateforme » jouable dans le navigateur, avec [Three.js](https://threejs.org/).
Onze combattants : Stick Man, le Boxeur, l'Épéiste, le Giga Chad, Stephen Hawking, Nikola Tesla, Albert Einstein, Quenouille, Charles Darwin, Isaac Newton et Échalas. Faites monter le pourcentage de l'adversaire pour l'éjecter hors de l'arène.
On joue seul contre un bot, à cinq niveaux de difficulté, à deux sur le même écran, ou en Wi-Fi, chacun sur le sien. Les tournois vont jusqu'à 16 joueurs, sur un ou plusieurs appareils.

**Jouer en ligne : <https://chaotic110698.github.io/lmao-odyssey/>**

> **Projet de fan, gratuit et non officiel.** Ce jeu n'est ni affilié à Nintendo, ni approuvé ou soutenu par Nintendo. [Détails](#avertissement)

## Lancer le jeu

Il faut [Node.js](https://nodejs.org/) 20.19 ou plus récent (ou 22.12+).

```bash
git clone -b claude/keen-dirac-xisi7m https://github.com/chaotic110698/lmao-odyssey.git
cd lmao-odyssey
npm install
npm run dev
```

Ouvrez ensuite l'adresse affichée (en général <http://localhost:5173>).
Ouvrir `index.html` directement depuis le disque ne fonctionne pas.

| Commande | Rôle |
|---|---|
| `npm run dev` | jeu en développement, rechargé à chaque modification |
| `npm test` | tests de la physique, du combat, des commandes, des personnages et de leurs fichiers |
| `npm run build` puis `npm run preview` | version à mettre en ligne (dossier `dist/`) |

## Mettre en ligne (GitHub Pages)

Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
Chaque push teste, construit et publie ensuite le jeu (`.github/workflows/pages.yml`).
Quand le Wi-Fi change, des navigateurs s'affrontent en plus par [le vrai serveur](serveur/README.md), puis y jouent un petit tournoi (`.github/workflows/wifi.yml`) ; un échec n'empêche pas de publier.
Le mode « Deploy from a branch » ne fonctionne pas : il publie les sources sans les construire.

## Menus

Le jeu s'ouvre sur son **écran titre** : n'importe quelle touche, n'importe quel bouton de manette, un clic ou un toucher n'importe où mène au menu.

Tout se navigue à la souris, au clavier (flèches ou Z Q S D, Entrée, Échap) ou à la manette
(stick ou croix, ✕ pour valider, ○ pour revenir). Un cadre jaune marqué « J1 » montre la sélection.

| Jouable | Détail |
|---|---|
| Combat → Mêlée | vies, chrono ou points de vie, force d'éjection réglable |
| Combat → Mêlée spéciale | en plus : gravité, vitesse du jeu, dégâts de départ |
| Combat → Mort subite | une vie, départ à 300 % |
| Jeux et bonus → Entraînement | sans limite, zones de frappe (H), mannequin réglable, Smash Final à volonté |
| Multijoueur → Deux joueurs | sur cet écran, chacun son appareil, avec ses propres règles |
| Multijoueur → Tournoi | sur cet appareil, de 3 à 16 joueurs, en élimination directe ou en poules |
| Multijoueur → Wi-Fi | deux appareils, chacun son écran, reliés par un code ou un QR code |
| Multijoueur → Tournoi en réseau | un appareil tient le tableau et envoie les matchs aux autres |
| Réglages | boutons et touches personnalisables, stick, aide, qualité graphique, sons, secousse de caméra |

Les autres modes sont affichés « Bientôt ». Seul, l'adversaire est un bot ; à l'entraînement, c'est un mannequin réglable.
Les réglages sont conservés dans le navigateur. Ceux d'avant le changement de nom du jeu sont repris.

**Trois arènes** de 34 m de long : *Champ des ruines* a sept plateformes sur deux étages, *Double pont* en a six, *Terrain nu* n'en a aucune.

**Niveau du bot** : Débutant, Facile, Normal, Difficile ou Expert. Il se choisit avec les règles, sur l'écran des combattants ou en pause.
Le bot joue avec vos commandes et vos règles, sans dégâts ni vitesse en plus : seuls changent ses réflexes et la justesse de ses choix.
Aux niveaux élevés il se protège beaucoup : la saisie (L1) est la meilleure réponse.

**Choix de l'arène** : une main porte votre jeton. Survolez une icône, à droite, pour voir l'arène en grand à gauche ; posez-y le jeton (✕), et vous passez aux combattants.

**Choix des combattants** : les icônes remplissent le haut de l'écran, les cartes du Joueur 1 et de son adversaire le bas. Posez votre jeton (✕) sur un personnage ; pour changer l'adversaire, choisissez sa carte, puis posez le sien.
Au doigt, glissez d'une icône à l'autre pour les voir : lever le doigt pose le jeton.

**Choix du combattant** : la même main se déplace au stick, à la souris, au doigt ou au clavier.
Posez votre jeton sur un personnage (✕), reprenez-le avec ○. Pour changer l'adversaire, choisissez son cadre.
Chaque personnage a huit teintes : L1 et R1 (A et E au clavier), ou les pastilles. Deux personnages identiques ne portent jamais la même.
Le menu pause permet de changer de combattant et affiche la **liste des coups**.

### À deux sur le même écran

Chacun prend un appareil : deux manettes, une manette et le clavier, ou une manette et l'écran tactile d'un téléphone.

- **Pour s'installer**, appuyez sur ✕ dans l'écran des combattants. Chacun a sa main et son jeton, et choisit en même temps que l'autre. ○ reprend le jeton, puis laisse la place.
- **En combat**, une étiquette J1 ou J2 suit chaque combattant. N'importe qui peut mettre en pause.
- **Un appareil n'appartient à personne** : en pause, « Changer de manettes » les redistribue. Si une manette se débranche, le jeu se met en pause ; rebranchée, elle reprend sa place.
- Les résultats comptent les victoires de chacun, de revanche en revanche.

Le joueur du clavier choisit aussi à la souris. Les choix faits à deux sont retenus à part : ceux du solo ne changent pas.

### Chacun son écran, en Wi-Fi

1. Sur le premier appareil : **Multijoueur → Wi-Fi → Créer une partie**. Un code de quatre signes et un QR code s'affichent.
2. Sur le second : photographiez le QR code, ou **Multijoueur → Wi-Fi → Rejoindre une partie**, puis tapez le code.
3. Chacun choisit son combattant sur son écran. Le combat commence quand les deux sont prêts.

- **Le code change toutes les minutes**, sans déconnecter personne : il ne sert qu'à entrer.
- **Le combat passe directement d'un appareil à l'autre.** Si le réseau l'interdit (hôtel, école), il passe par le serveur. Internet reste nécessaire pour se trouver, même sur le même Wi-Fi.
- **La pause vaut pour les deux**, et l'on repart quand les deux sont prêts. Une revanche se veut à deux ; un seul suffit pour changer de combattants.
- **Un appareil qui se coupe revient tout seul**, et le combat reprend là où il en était. S'il a fermé le jeu, le code affiché par l'hôte lui rend sa place.
- Sur un téléphone sans manette, la manette virtuelle s'affiche d'elle-même.
- Les deux appareils doivent avoir la même version du jeu. Sinon, ils le disent et proposent de le relancer.
- Sur iPhone, le QR code ouvre Safari. Si le jeu est sur votre écran d'accueil, ouvrez-le et tapez plutôt le code.

### Un tournoi sur un seul appareil

1. **Écrivez les pseudos** à la manette, au doigt ou au clavier. Ceux qui sont déjà venus s'ajoutent d'un appui.
2. **Choisissez la formule**, le nombre de manches et l'arène, puis tirez au sort.
3. **Le jeu appelle les joueurs** : « Léa, manette 1. Tom, manette 2. » Chacun prend l'appareil annoncé et appuie sur ✕.
4. Le résultat s'inscrit tout seul dans le tableau, jusqu'au podium.

- **Un pseudo n'est lié à aucune manette.** Un appui à gauche ou à droite pendant l'appel échange les côtés, et un joueur peut prendre l'appareil qu'il veut.
- **Tout s'enregistre à mesure** : fermez le jeu, le tournoi reprendra où il en était. Une égalité se rejoue.
- **Poules** : une seule jusqu'à 5 joueurs, puis deux, trois ou quatre. Le classement compare les victoires, les matchs entre joueurs à égalité, l'écart de manches, puis l'écart de K.O.
- **En cas d'erreur**, on annule la dernière manche. Un joueur peut changer de pseudo, déclarer forfait ou revenir.

### Un tournoi sur plusieurs appareils

Un appareil tient le tableau. Les autres lui sont prêtés : ce sont des « postes », et plusieurs matchs se jouent en même temps.

1. Sur l'appareil qui organise : **Multijoueur → Tournoi en réseau → Organiser un tournoi**, puis les pseudos et le tirage au sort.
2. **Prêtez des appareils** : téléphone, tablette ou ordinateur. Photographiez le QR code de la page « Postes », ou **Multijoueur → Wi-Fi → Rejoindre une partie**, puis tapez le code.
3. **Les matchs partent tout seuls**, dès que deux joueurs et un poste sont libres. Le poste affiche leurs noms ; chacun vient y jouer et répond à l'appel.
4. Le résultat s'inscrit dans le tableau, et le match suivant part, jusqu'au podium.

- **Où se joue un match** : à deux sur un poste qui a deux manettes, ou un clavier et une manette. Sinon sur deux postes, avec un joueur devant chacun.
- **La page « Postes »** montre qui joue où. On peut y choisir d'envoyer les matchs à la main, ou de jouer aussi sur l'appareil qui organise.
- **Un match peut changer de poste** : choisissez-le dans le tableau, puis « Rappeler ce match ». Un joueur en retard ? Son match se reporte.
- **Rien ne se perd** : un poste coupé, verrouillé ou rechargé retrouve sa place et son match. Si l'appareil qui organise se ferme, « Reprendre » rouvre le tournoi, et les postes y reviennent.
- C'est le même tournoi que sur un seul appareil : on peut le commencer d'une façon et le finir de l'autre.
- Tous les appareils ont besoin d'Internet, et de la même version du jeu. Le tableau accepte 16 postes.

## Graphismes

Combattants en maillage à squelette, avec visage expressif et vêtements animés ; arènes en matières photographiées, avec ombres et reflets.

**Les corps ont un poids.** Un coup plie le corps là où il touche. Un combattant projeté culbute, s'affale et se relève ; tombé de haut, il se reçoit un genou et une main au sol. C'est visuel : ni dégâts, ni temps perdu.

**Les dégâts se voient.** La partie touchée s'abîme la première, puis tout le corps à mesure que le pourcentage monte. Une nouvelle vie efface tout.
La peau du Boxeur, qui est un robot, se déchire sur son squelette de métal. Stick Man se couvre de plaies d'où le sang coule jusqu'au sol, et son casque se fêle. L'Épéiste, un mousquetaire à la d'Artagnan, voit sa tenue se déchirer : casaque, manches, culotte, plumes et cape. La peau huilée du Giga Chad ternit et s'érafle.
Stephen Hawking, lui, n'est jamais blessé : c'est son fauteuil qui se détériore. La peinture saute, le cuir se fend, l'écran se fêle, les tôles des bras se percent puis s'arrachent, une roue se voile, et la machine se met à fumer.
Nikola Tesla, lui, est en surcharge : sa bobine jette des étincelles, puis fume ; ses gants brûlent, son costume se déchire, et les arcs finissent par partir jusqu'au sol. La force de ses coups ne change pas.
Albert Einstein se débraille : ses cheveux s'ébouriffent, sa veste se froisse et se couvre de poussière, un pan de chemise sort du pantalon, puis le pull et la veste s'accrochent. Très touché, il souffle entre deux coups, mais ses pouvoirs restent les mêmes.

**Réglages → Jeu et debug → Qualité graphique** : `Automatique` part d'une estimation de l'appareil, puis dessine plus ou moins fin pour rester fluide. Si l'image saccade, choisissez `Basse` : seule l'image change, jamais les règles ni les durées des coups.

Le premier combat charge environ 18 Mo sur téléphone et 25 Mo sur ordinateur, gardés ensuite par le navigateur. Si un modèle n'arrive pas, le combat démarre avec un corps simple.
Un écran de chargement se montre à l'ouverture, puis avant un combat seulement s'il se fait attendre.

## Commandes par défaut

| Action | Clavier (AZERTY) | PS5 | Xbox | Switch |
|---|---|---|---|---|
| Se déplacer, viser | Q / D / Z / S | Stick gauche ou croix | idem | idem |
| Marcher, incliner à peine | Maj gauche + direction | Stick incliné | idem | idem |
| Se retourner sur place | bref appui | petit coup de stick | idem | idem |
| Sprint | E avec une direction, ou deux appuis en maintenant le second | L3 (stick gauche enfoncé), ou deux impulsions en maintenant la seconde | LS | stick gauche enfoncé |
| Attaque normale (bouton de droite) | J | ○ | B | A |
| Attaque spéciale (bouton du bas) | U | ✕ | A | B |
| Saut, double saut (boutons de gauche et du haut) | Espace (2e bouton : N) | □ ou △ | X ou Y | Y ou X |
| Saisir | I | L1 | LB | L |
| Coup de pied (Stick Man), coup appuyé (les autres) | K | R1 | RB | R |
| Bouclier | L | L2 ou R2 | LT ou RT | ZL ou ZR |
| Roulade d'esquive | L + Q ou D | bouclier + stick ← → | idem | idem |
| Smash, projection | Flèches | Stick droit (ou stick gauche vif + ○) | idem, avec B | idem, avec A |
| Replacer le mannequin (entraînement) | R | Create | Affichage | − |
| Zones de frappe / mode debug | H / F2 | — | — | — |
| Pause | Échap | Options | Menu | + |

Un bouton a le même rôle à la même place sur les trois manettes ; dans les menus, celui du bas valide et celui de droite revient. Plus loin, ce document emploie les noms PS5.
Qui n'avait jamais changé les anciens boutons par défaut reçoit ceux-ci ; des boutons choisis soi-même sont gardés.

**Réglages → Manette → Boutons affichés** : `Automatique` reconnaît la manette branchée et montre ses noms et ses couleurs dans tous les écrans. Si elle est mal reconnue (Steam, par exemple, présente souvent une DualSense comme une Xbox), choisissez `PS5`, `Xbox` ou `Switch`. Seul l'affichage change.

Tout se change dans **Réglages** (le stick droit et la pause sont fixes). La manette n'est détectée qu'après un premier appui sur un bouton.

### Ma manette ne répond pas bien ?

Les navigateurs ne rangent pas tous les boutons dans le même ordre : le jeu traduit les ordres connus, et suit toujours la dernière manette touchée. **Réglages → Manette** la dessine en direct : chaque bouton pressé doit allumer le même à l'écran. Sinon, **Configurer ma manette** demande chaque bouton l'un après l'autre et retient la réponse. Si la manette est débranchée en plein combat, le jeu se met en pause.

### Manette virtuelle (téléphone, tablette)

**Réglages → Manette → Manette virtuelle** : deux sticks (déplacement, smash) et les boutons s'affichent pendant le combat. Elle se comporte comme une vraie manette et peut s'utiliser en même temps. Le bouton ↺ replace le mannequin ; la pause est le bouton en haut à droite.

**Disposition de la manette virtuelle** : les boutons d'une PS5, d'une Xbox ou d'une Switch, ou une vraie disposition GameCube, avec un gros A entouré de B, X et Y. A frappe, B fait les spéciales, X et Y sautent, Z saisit, L et R protègent, le stick C donne les smash ; ZL, ajouté à gauche, donne le coup appuyé.

Un stick part de l'endroit touché et suit le pouce : inutile de viser son centre. Il arrive qu'un téléphone ne signale pas qu'un doigt s'est levé ; le toucher suivant, n'importe où sur l'écran, relâche alors tout ce qui était resté enfoncé.

Pour jouer en plein écran sur iPhone : dans Safari, **Partager → Sur l'écran d'accueil**. La page ne se zoome pas, même en appuyant très vite ou avec deux doigts. Sur téléphone, le jeu garde en mémoire seulement ce qui sert au combat en cours, avec des images un peu plus petites : iOS ferme sans prévenir une page trop gourmande. L'accueil n'y montre donc que trois combattants. Si le téléphone reprend la carte graphique en cours de partie, le combat se met en pause, puis reprend là où il en était.

## Reconnaissance des commandes

Le jeu reconnaît 70 commandes, même sans animation : liste et état pour chaque personnage dans [`docs/COMMANDES.md`](docs/COMMANDES.md).

- `src/commandes/entrees.js` (**InputManager**) : appuis, relâchements, durées, gestes des sticks.
- `src/commandes/etats.js` (**CharacterStateManager**) : les 16 états du personnage.
- `src/commandes/reconnaissance.js` (**MovementRecognizer**) : contexte, priorités, mémoire.
- `src/commandes/parametres.js` : seuils et fenêtres. Ce sont des valeurs de départ, pas celles de SSBU.

Pour brancher une future mécanique : `systeme.surCommande('PARRY', (evenement) => { … })`.
Le mode debug (F2 ou Réglages → Jeu et debug) affiche en direct ce que le jeu comprend.

## Personnages

Coups et valeurs propres à ce jeu. Tous les coups et leurs dégâts : pause, puis « Liste des coups ».

**Stick Man**, polyvalent. ○ enchaîne les poings, R1 les pieds.

| Coup | Commande |
|---|---|
| Direct droit, direct gauche, uppercut | ○ trois fois |
| Pied droit, pied gauche, coup de pied retourné | R1 trois fois |
| Poing en l'air / au ras du sol | haut ou bas + ○ |
| Pied au ciel / balayage | haut ou bas + R1 |

Avec ✕, il dessine ses attaques :

- ✕ **trait de génie** : une flèche qui part devant lui. Maintenu, le trait est plus épais, plus fort et plus long.
- → ✕ **flip-book** : une ruée en quatre poses, une page par coup.
- ↑ ✕ **gribouillis** : une tornade de traits l'emporte vers le haut, avec ceux qu'elle touche.
- ↓ ✕ **coup de gomme** : il s'efface, traverse l'adversaire et le frappe dans le dos.
- Smash Final, **point final** : il rature l'adversaire, puis met un point énorme à la fin.

**Boxeur**, robot à peau humaine, très rapide et puissant au sol, faible en l'air.

- ○ maintenu ou martelé : rafale de jabs. Le smash de côté s'incline vers le haut ou le bas.
- **Super-armure** : pendant ses smash, un coup reçu fait des dégâts mais ne l'interrompt pas.
- ✕ direct chargé, → ✕ crochet bondissant, ↑ ✕ uppercut ascendant, ↓ ✕ esquive et contre.
- **Jauge KO** : elle se remplit en frappant et en encaissant. Pleine, ✕ devient un uppercut qui traverse le bouclier. Trop encaisser en la gardant la fait retomber.

**Épéiste** (nom provisoire), mousquetaire du roi ; ses adversaires portent le rouge des gardes du Cardinal. Longue portée et précision.

- **Pointe** : le bout de la lame frappe bien plus fort que la lame, et la poignée un peu moins.
- ✕ perce-bouclier (chargé, il brise un bouclier entier), ↑ ✕ envolée tranchante, ↓ ✕ parade et riposte.
- → ✕ **danse des lames** : jusqu'à quatre pas en rappuyant sur ✕, avec ↑ ou ↓ pour varier chaque pas.
- ↓ ○ en l'air, pointe juste sous les pieds : l'adversaire est rabattu vers le bas.
- En course, il range son épée à la ceinture. Une attaque la dégaine aussitôt, sans perdre une image.

**Giga Chad**, le plus lourd : un peu lent, très difficile à faire sortir. Il frappe en posant, et son aura frappe pour lui.

- ○ ○ ○ : trois coups de poing, l'autre main sur la hanche. → ○ ○ ○ : *crab*, *side triceps*, *abdominals & thigh*. Une petite aura prend la même pose et frappe devant lui.
- ↓ ○ grand écart immédiat, qui touche des deux côtés. ↑ ○ *front double biceps* : l'aura le soulève et il frappe au-dessus de lui.
- ✕ *Arnold* : une parade. Touché, il répond par une vague d'aura.
- → ✕ *side chest* : son aura traverse le terrain sur une courte distance, plus claire et plus forte selon la charge.
- ↑ ✕ *archer* : gardez ✕ et orientez le stick, il s'envole dans la direction de son bras tendu.
- ↓ ✕ maintenu, les doigts sous le menton : la **jauge d'aura** monte. Pleine, ses trois prochaines spéciales partent à pleine puissance, sans charge.

**Stephen Hawking**, en hommage à l'astrophysicien. Dans son fauteuil, il tient ses adversaires à distance avec ses trous noirs ; de près, deux bras robotiques frappent pour lui. Assis, il est plus difficile à toucher en hauteur.

- ○ ○ ○ : une pince, l'autre, puis les deux. → ○ ○ : les bras s'allongent, étage après étage, pour toucher de loin.
- ↓ ○ *décollage* : les bras soulèvent le fauteuil et le propulseur crache une flamme de chaque côté. ↑ ○ *big crunch* : les deux bras partent de la droite et de la gauche, et se rejoignent au-dessus de lui.
- ✕ *trou noir* : maintenez pour le faire grossir. Plus il est gros, plus il va loin, fait mal et retient longtemps sa victime ; puis il s'évapore.
- → ✕ *micro-trous noirs* : gardez ✕, ils partent l'un après l'autre et explosent au contact.
- ↓ ✕ *horizon des événements* : le trou noir avale le coup, sans dégâts et sans rien renvoyer. Gardez ✕ pour le tenir plus longtemps.
- ↑ ✕ *mise à feu* : le propulseur l'emporte vers le haut, avec ceux qu'il touche.
- Smash Final, *singularité* : un trou noir énorme attire tout ce qui l'entoure, puis s'évapore d'un coup.

**Nikola Tesla**, en hommage à l'ingénieur et inventeur. Des gants électromagnétiques aux poignets, une grande bobine portée comme un sac à dos : redoutable à moyenne distance, plus fragile de près contre les rapides.

- ○ ○ ○ : un poing, une petite décharge, puis ses deux mains libèrent une impulsion qui repousse.
- → ○ *arc électrique* : un éclair relie un instant sa main à l'adversaire, un peu plus loin qu'un coup ordinaire.
- ↑ ○ *décharge verticale* : un arc part de chaque main, et les deux se rejoignent au-dessus de lui. ↓ ○ *champ électromagnétique* : une main vers le sol, l'impulsion court à ras de terre des deux côtés.
- ✕ *bobine de Tesla*, maintenu : trois paliers. Une petite sphère rapide, une sphère entourée d'arcs qui va plus loin, puis une grosse sphère qui électrocute un instant.
- → ✕ *transmission sans fil* : gardez ✕, de petites impulsions se suivent très vite.
- ↓ ✕ *dôme électromagnétique* : il avale une attaque sans rien renvoyer. La jauge « Dôme » montre quand il est de nouveau prêt.
- ↑ ✕ *ascension* : un anneau magnétique le propulse presque droit vers le haut, une colonne d'électricité sous lui.
- Smash Final, *l'orage artificiel* : une bobine géante se dresse derrière lui et la foudre tombe partout.

**Albert Einstein**, en hommage au physicien. Le plus léger et le plus insaisissable : il courbe l'espace, ralentit le temps et disparaît. Ses poings ne font pas grand mal ; tout est dans le bon moment. Difficile pour débuter.

- ○ ○ ○ *la démonstration* : un coup de coude, un coup de livre, puis le livre s'ouvre d'un coup et ses pages repoussent l'adversaire.
- → ○ *la courbure de l'espace* : une lentille d'espace pousse devant lui. Elle dévie aussi les petits tirs, sans les renvoyer.
- ↑ ○ *l'ascenseur* : une cabine transparente monte devant lui et soulève l'adversaire. ↓ ○ *le principe d'équivalence* : il tape du pied, l'onde touche des deux côtés et fait retomber plus vite ceux qui sont en l'air.
- ✕ *l'effet photoélectrique*, maintenu : trois comportements. Un photon très rapide, un faisceau qui traverse les petits tirs, puis une impulsion qui explose et touche tout autour.
- → ✕ *la relativité restreinte* : une ruée. Gardez la direction pour aller plus loin, mais il s'arrêtera plus difficilement : gare au bord.
- ↓ ✕ *la dilatation du temps* : pendant deux secondes, les adversaires et leurs tirs ralentissent dans un cercle autour de sa montre. On peut s'y défendre, et en sortir. La jauge « Temps » montre quand il peut recommencer.
- ↑ ✕ *la courbure de l'espace-temps* : il disparaît et réapparaît plus haut ; le stick l'oriente un peu.
- **Paradoxe temporel** : une esquive réussie au dernier moment laisse sa silhouette sur place pendant une seconde. Elle ne frappe pas, elle trompe, même le bot.
- Smash Final, *E = mc²* : il écrit l'équation dans l'air, une sphère attire tout ce qui l'entoure, puis libère son énergie.

**Quenouille**, le totem velouté du marécage intergalactique. Une plante longue et fine : des racines, deux grandes feuilles qui partent de ses pieds, et deux yeux blancs en peluche sur son épi. Pas de bouche : elle ne communique que par la pensée. Mi-lourde, elle tient l'espace avec ses feuilles, ses grenouilles et son tapis ; elle se déplace mal en l'air, et n'aime pas qu'on lui colle aux racines.

- ○ ○ ○ *rafale de roseaux* : deux feuilles, puis l'épi. Gardez ○ : un nuage de bourre ralentit ceux qui y restent.
- → ○ *fouet du marais* : le bout des feuilles frappe plus fort que leur milieu, et fait trébucher.
- ↓ ○ *balayage de tourbe* : les racines fauchent des deux côtés. ↑ ○ *bourgeon fusée* : haut, mais étroit.
- ✕ *éclosion amphibi-spore*, maintenu : une petite grenouille au ras du sol, un crapaud qui rebondit deux fois et avale les petits tirs, puis une grenouille-canon qui éclate en nuage.
- → ✕ *charge du marécage* : elle surfe sur une vague de vase, qui fend les petits tirs. Sautez en chemin : la vague continue seule, aussi forte, et Quenouille est de nouveau libre. Sinon, une fois arrêtée, elle est à découvert.
- ↓ ✕ *barrière d'importation* : deux secondes de tapis. Qui la frappe dessus est renvoyé (« Ren-ver-sant ! »), et les tirs la nourrissent ; les saisies, les brise-garde et les explosions passent. La jauge « Tapis » montre quand il est de nouveau prêt.
- ↑ ✕ *tourbillon de duvet* : elle monte en diagonale, et le stick l'incline. Rien ne la protège.
- **Jauge de marais** : elle monte en touchant avec les feuilles, en buvant des tirs et près du vide ; elle redescend loin du combat. À la moitié, les coups de feuilles portent 15 % plus loin et le bourgeon frappe deux fois. Pleine, la prochaine spéciale est plus grande, puis la jauge se vide.
- Smash Final, *planète G / planète C* : « Ils sont là ! » Le ciel du marais descend, des géantes s'y dressent, les épis pleuvent, et tout éclate en spores.

**Charles Darwin**, le maître de l'évolution, en hommage au naturaliste. Ni foudre ni gravité : il observe, siffle dans un sifflet de laiton, et laisse le vivant faire le reste. Ses poings ne valent pas grand-chose et ses animaux demandent de la préparation ; mais plus il observe, plus il est dangereux. Difficulté intermédiaire à exigeante.

- ○ ○ ○ *le naturaliste* : le carnet fermé, la sacoche, puis un fossile qui fait voler les pages.
- → ○ *le bec du pinson* : un pinson file droit devant. Bec fin : plus rapide et plus loin ; bec moyen : équilibré ; gros bec : plus lent et plus fort.
- ↓ ○ *la tortue des Galápagos* : elle avance en poussant, et sa carapace protège Darwin de face. ↑ ○ *l'envol des espèces* : trois oiseaux en éventail.
- ✕ *la sélection naturelle* : l'animal dépend de la jauge. Un lézard très vif ; un iguane marin, dont la queue frappe tout autour de lui ; une tortue géante, lente, qui encaisse un petit tir et projette loin.
- → ✕ *la lutte pour l'existence* : une plante grimpante retient un court instant celui qu'elle touche. Elle ne traverse pas les murs.
- ↓ ✕ *l'adaptation* : carnet ouvert, il encaisse la moitié d'un coup et en note la catégorie, affichée près de son portrait. La leçon sert une fois : le prochain coup physique fait moins mal, la prochaine esquive va plus loin, ou le prochain saut monte plus haut. Les saisies et les brise-garde passent.
- ↑ ✕ *l'envol du Beagle* : un grand oiseau marin le soulève par les bretelles de sa sacoche. ✕ de nouveau : il lâche prise et garde un peu d'élan. Rien ne le protège au-dessus.
- **Jauge d'évolution** (Observation, Adaptation, Sélection) : elle monte quand un animal ou la plante touche, quand il analyse un coup, quand il esquive au dernier moment ; répéter la même chose rapporte de moins en moins. Elle choisit la forme de ses animaux et les renforce un peu. Perdre une vie n'en coûte que 30 %.
- Smash Final, *l'Origine des espèces* : la lumière du livre attire ceux qui sont proches, les pages tournent de l'océan ancien aux Galápagos, puis l'arbre du vivant rejette tout.

**Isaac Newton**, le maître des lois du mouvement, en hommage au savant. Il pose des pièges, plie les trajectoires et attend qu'on y tombe. Ses gestes sont comptés et ses attaques se préparent : il craint ceux qui lui collent au corps. Difficulté intermédiaire à exigeante.

- ○ ○ ○ *les trois lois du mouvement* : l'inertie, rapide ; l'accélération, plus forte s'il avance ; l'action et la réaction, du pommeau de sa canne, qui le repousse un peu lui aussi.
- → ○ *le pendule de Newton* : cinq sphères, et la dernière s'échappe. ○ gardé un instant : elle part plus vite et repousse plus fort.
- ↓ ○ *le centre de gravité* : un coup de canne au sol, une onde courte des deux côtés, qui couche. ↑ ○ *la chute des corps* : trois pommes tombent, la dernière est la plus lourde.
- ✕ *la pomme de Newton* : elle rebondit une fois ; chargée, jusqu'à trois, plus vite et plus loin. Si elle touche un adversaire, et seulement alors, la gravité augmente un instant autour de lui : il est attiré et alourdi, un peu plus encore si elle avait rebondi. Une seule pomme à la fois.
- → ✕ *le prisme optique* : sept rayons se croisent devant lui, puis se dispersent. De près, presque tous touchent ; de loin, un ou deux. Les murs les arrêtent, et il reste immobile.
- ↓ ✕ *le puits de Newton* : une mine glisse au ras du sol, se pose et s'arme. Qui passe trop près est attiré, puis plaqué au sol. Une seule à la fois : la nouvelle remplace l'ancienne. Ce n'est pas un contre, et il n'en a aucun.
- ↑ ✕ *la fronde gravitationnelle* : il tourne autour d'une sphère céleste, puis s'élance où le stick le montre, sur une course qui s'incline. Ensuite, il retombe sans pouvoir agir.
- **Quantité de mouvement** : un cercle, à côté de son portrait. Il se remplit quand il court, roule ou esquive en bougeant, se vide à l'arrêt, et perd une part à chaque coup reçu. À moitié, ses coups classiques repoussent un peu plus loin ; au maximum, le prochain qui projette emporte tout le bonus, et le cercle se vide. Ses tirs, ses spéciales et sa mine n'en profitent pas.
- Smash Final, *la gravitation universelle* : sa pomme tombe, le ciel s'ouvre, le système solaire se met à tourner autour d'elle avec ses adversaires, puis tout s'effondre au même point et repart.

**Échalas**, le froussard à 0,1 %. Un jeune veilleur de nuit maigre et voûté : tignasse en pétard, t-shirt sauge, pantalon trop court, lampe frontale, et des bras qui s'allongent comme du caoutchouc. Il a peur du noir, n'a pas dormi depuis trois jours, s'endort debout et retient presque toute sa force. Léger et fragile au début, il devient redoutable si on le laisse se réveiller. Son oie, Édredon, ne le quitte pas. Difficulté intermédiaire.

- ○ ○ ○ *claques de dormeur* : deux claques, puis les deux bras.
- → ○ *le bras qui traîne* : longue portée, et le bout claque plus fort. ↑ ○ *le grand étirement* : contre ceux qui arrivent d'en haut.
- ↓ ○ *la basket perdue* : elle file au ras du sol et fait trébucher. Il faut sauter.
- Smash → *coup de traversin* : il envoie plus loin à chaque palier de la jauge. Smash ↑ *l'oie qui veille* : Édredon donne un coup de bec. Smash ↓ *la chute du lit* : qui est debout à côté s'enfonce un instant dans le plancher, et s'en dégage en secouant le stick.
- En l'air, ← ○ *la frontale à retardement* et ↑ ○ *la frontale au plafond* : sa lampe part au bout de son élastique. ↓ ○ *les pieds froids* : à partir d'« Échauffé », ils précipitent vers le bas.
- ✕ *encore cinq minutes*, maintenu : il dort et la jauge monte, mais le premier coup venu le cueille. Relâché, il se réveille selon ce qu'il a dormi : un bâillement, un sursaut, un vrai coup, ou, à 100 %, une comète qui traverse tout et vide la jauge.
- → ✕ *la brioche de minuit* : lancée en cloche. Tombée par terre, n'importe qui peut la ramasser pour se soigner. Une seule à la fois.
- ↓ ✕ *la fringale de minuit* : un grand bol, long à boire, qui rend 10 %. Interrompu, il n'en reste qu'une miette, à qui la prend.
- ↑ ✕ *le saut du lit* : très haut, presque droit. Il ne s'accroche au rebord qu'après être bien retombé.
- **Jauge de Réveil**, de 0,1 à 100 % (Retenu, Échauffé à 10, Sérieux à 50, Réveillé à 100) : elle monte en touchant et en esquivant au dernier moment, baisse dans l'inaction, et s'effondre avec une vie perdue. Elle rend ses coups plus forts et ses pas plus vifs. À 100 %, le Grand Réveil dure huit secondes ; puis retour à 0,1 %, avec un moment de fatigue.
- Smash Final, *100 %* : « Debout ! » Un doigt levé, une rafale de poings, et tout part. Il se rendort aussitôt, à 0,1 %.

Tesla, Einstein, Quenouille, Darwin, Newton et Échalas font leur entrée avant chaque combat et ont trois façons de fêter une victoire. Laissés tranquilles, Tesla joue avec une étincelle ou consulte sa montre, qui donne l'heure ; Einstein a une idée, ou regarde la sienne tourner à l'envers ; Quenouille se balance et cligne des yeux ; Darwin note la visite d'un papillon, ou examine une feuille à la loupe ; Newton jongle avec sa pomme, ou lance un petit pendule ; Échalas pique du nez et se réveille en sursaut, ou se gratte le ventre.

**Smash Final** : une jauge se remplit pendant les combats (option « Jauge de Smash Final »). Pleine, ✕ seul le déclenche.

**Déplacements avancés**, pour tous : petit saut (appui bref), esquive sur place (bouclier + ↓), esquive aérienne (bouclier en l'air, avec ou sans direction), accrochage au rebord. Du rebord : ← ou → vers le terrain remonte, ○ attaque en remontant, le bouclier roule, □ saute, ↓ lâche.
Pour tous sauf Stick Man, qui garde un jeu plus simple : marche, accroupi, chute rapide (↓ en retombant), chute au sol et relevé, réception au bouclier.

## Règles du combat

| Action | Commande |
|---|---|
| Attaques aériennes | en l'air : ○ ou R1, avec ou sans direction |
| Smash (chargeable) | stick droit, maintenu |
| Projections | L1, puis stick droit dans la direction voulue |
| Coup en saisie | ○ pendant que vous tenez l'adversaire |
| Se dégager | stick à gauche puis à droite, rapidement |

- **Smash** : la charge ajoute jusqu'à 40 % de dégâts et de force, et part seule après 1,5 s. En l'air, le stick droit donne l'attaque aérienne de cette direction.
- **Bouclier** : il arrête 3 coups en ne laissant passer que 10 % des dégâts, puis se brise (3 s sans défense). Il récupère un coup toutes les 5 s.
- **Roulade** : 30 images au sol, 1,4 m, intouchable pendant 12 images. Vers l'avant, on finit dos à la direction prise ; vers l'arrière, l'orientation est conservée. Elle s'arrête au bord des plateformes. Réglages : `ROULADE` dans `src/data/config.js`.
- **Saisie** : elle traverse le bouclier. La victime se libère au bout de 2,5 s, plus tôt si elle se débat (chaque changement de côté compte). Chaque coup en saisie inflige environ 1,5 %. Deux saisies données au même instant se défont.

À l'entraînement, le menu pause permet de choisir le mannequin : immobile, bouclier levé, riposte, saisie, ou combat (il joue alors comme le bot). Il se débat quand vous le tenez, sauf sur « immobile ».

## Définir vos attaques

Tout est dans [`src/data/movesets/base.js`](src/data/movesets/base.js). Une ligne par coup :

```js
//             nom               animation      préparation, active, récupération   dégâts
poing1: coup('Direct du droit', 'directDroit', [3, 3, 12],                          3,
//  zone : devant, hauteur, rayon    éjection : angle, base, croissance
    [1.15, 1.3, 0.48],               [60, 2.5, 0.005],  { suite: 'poing2', elan: 3 }),
```

Durées en images (60 = 1 s). Force d'éjection = `base + croissance × pourcentage de la cible`.

- `commandes` indique quel coup sort pour chaque bouton et direction.
- `suite` enchaîne sur un autre coup quand on rappuie ; `charge: true` rend un smash chargeable.
- `projections` règle les quatre projections, et `BOUCLIER`, `SAISIE`, `CHARGE` sont dans `src/data/config.js`.
- Les poses sont dans `src/data/animations.js`, celles qui se tournent vers la caméra (Giga Chad, Tesla, Einstein, Darwin, Newton) dans `src/data/figures.js`. En entraînement, H affiche les zones de frappe.
- Une entrée en scène, une attente ou une victoire est une animation comme les autres ; ses champs sont décrits en tête de `animations.js`.
- Les champs facultatifs (coups multiples, armure, contre, charge spéciale, déplacement imposé, tir, absorption…) sont décrits en tête du fichier.
  Une donnée oubliée ou incohérente est signalée au lancement du combat.

### Ajouter un personnage

1. Un moveset dans `src/data/personnages/` : ses coups, ses commandes, sa physique et ses `mecaniques`.
   `boxeur.js` calcule ses zones de frappe depuis les poses ; `epeiste.js` les calcule depuis la lame, `hawking.js` depuis la place de ses pinces, et `tesla.js` le long de ses éclairs. `einstein.js` donne ses effets par leur nom (`phenomene`).
2. Une fiche dans `src/data/personnages.js` : il apparaît alors dans l'écran de choix, la liste des coups et les tests.
   Avec le `style` d'un personnage existant, il est déjà jouable sous cette apparence.
3. Son propre modèle, fabriqué dans [`forge/`](forge/README.md) : `src/assets/modeles/<style>.glb` et ses textures, puis ses portraits.
   Cape, écharpe et rubans se décrivent dans `src/data/etoffes.js`.
4. Un corps de secours dans `src/render/costumes.js`, montré si le modèle ne se charge pas.

Sans modèle 3D, un personnage peut être entièrement dessiné par le code, comme `quenouille` (`src/render/quenouille.js`) ou `echalas` (`src/render/echalas.js`, façon dessin animé, cerné de noir par `src/render/cerne.js`) : sa fiche porte alors `procedural: true`, et ses portraits viennent de `forge/jeu/portraits-plante.cjs`.

## Organisation

```
src/
  commandes/ reconnaissance des 70 commandes
  data/      arènes, règles, menus, physique, animations, movesets, personnages
  sim/       physique, états et combat — sans aucune dépendance à Three.js
  ia/        le bot : ce qu'il voit, ce qu'il prévoit, ce qu'il décide
  input/     clavier, manette et manette virtuelle, traduits en « intentions »
  render/    arène, combattants, étoffes, caméra, effets, image finale
  ui/        menus, curseur et navigation, informations en combat
  multi/     écrans à plusieurs, chargés seulement quand on les ouvre
  reseau/    ce qui relie deux appareils, et leur fait jouer le même combat
  assets/    modèles, textures, arènes, portraits
  partie.js  un combat : simulation à 60 images par seconde et affichage
  ecran.js   taille de l'écran, et zoom interdit sur téléphone
  son.js     sons synthétisés, aucun fichier audio
  reglages.js préférences sauvegardées
  stockage.js noms des données gardées dans le navigateur, et reprise des anciennes
  main.js    relie menus, combat et commandes
serveur/     met deux appareils en relation ; tourne chez Cloudflare
forge/       outils qui fabriquent les fichiers de src/assets/ (inutiles pour jouer)
```

| Rôle | Où |
|---|---|
| Entrées, états, reconnaissance | `commandes/entrees.js`, `commandes/etats.js`, `commandes/reconnaissance.js` |
| Movesets et enchaînements | `data/movesets/`, `data/personnages/`, `sim/moveset.js` |
| Zones de frappe et zones vulnérables | `sim/combat.js`, `sim/lame.js` (épée et pointe) |
| Tirs : vol, contact, immobilisation, absorption, déviation | `sim/projectiles.js` |
| Zones où le temps ralentit | `sim/temps.js` |
| Dégâts, éjection, armure, jauges | `sim/combattant.js` |
| Bot et niveaux de difficulté | `ia/bot.js`, `ia/prevision.js`, `ia/connaissances.js`, `data/bots.js` |
| Animations | `data/animations.js`, `data/squelette.js`, `render/mouvement.js`, `render/posture.js` |
| Poids du corps : chocs, chutes, réceptions | `render/souplesse.js` |
| Modèles, étoffes et dégâts visibles | `render/combattant.js`, `render/modele.js`, `render/tissu.js`, `render/blessures.js` |
| Fauteuil et bras robotiques, trous noirs, flammes | `render/fauteuil.js`, `render/trous.js`, `render/flammes.js` |
| Éclairs, sphères, dôme et bobine | `render/electricite.js`, `render/foudre.js`, `render/plasma.js`, `render/spheres.js`, `render/etincelles.js` |
| Lentilles, lumière, temps ralenti, images laissées derrière lui | `render/phenomenes.js`, `render/espace.js`, `render/lumiere.js`, `render/rayonnement.js`, `render/reflet.js` |
| Marais : jauge et tapis ; corps de Quenouille, grenouilles, spores | `sim/marais.js` ; `render/quenouille.js`, `render/vegetal.js`, `render/marecage.js`, `render/spores.js` |
| Évolution : jauge, analyse et adaptations ; animaux, plante et scènes de Darwin, sa sacoche, son Smash Final, ses particules | `sim/evolution.js` ; `render/animaux.js`, `render/faune.js`, `render/sacoche.js`, `render/epoques.js`, `render/naturaliste.js` |
| Mécanique : élan, champs de gravité et mines ; pommes, pendule, prisme et scènes de Newton, son Smash Final, ses particules | `sim/elan.js`, `sim/gravite.js`, `sim/projectiles.js` ; `render/gravitation.js`, `render/systeme.js`, `render/mecanicien.js` |
| Réveil : jauge, paliers, sieste, repas, adversaire enfoui ; corps d'Échalas, son trait noir, son oie et ses scènes, ses particules | `sim/reveil.js` ; `render/echalas.js`, `render/cerne.js`, `render/chambre.js`, `render/plumes.js` |
| Formules tracées à la main | `data/ecriture.js` (les signes et les formules), `render/ecriture.js` |
| Objets tenus en main (montre, livre, craie, violon, carnet, loupe, canne, pomme, prisme…) | `render/accessoires.js`, `render/objets.js`, `render/feuilles.js` |
| Arènes, lumière, image finale | `data/ambiances.js`, `render/arene.js`, `render/air.js`, `render/rendu.js` |
| Doigts posés sur la manette virtuelle | `input/doigts.js`, `input/virtuelle.js` |
| Écrans de chargement | `ui/chargement.js`, `ouvrirJeu` dans `main.js` |
| Fichiers lourds et mémoire | `render/ressources.js`, `charger` et `remonter` dans `main.js` |
| Effets et sons | `render/effets.js`, `render/nuee.js`, `render/sillage.js`, `render/aura.js`, `render/crayon.js`, `son.js` |

La simulation ignore l'apparence : `render/combattant.js` lit `x`, `y`, `sens`, `etat`, `imageEtat` et `action`, sans jamais les modifier.

### Vérifier que le solo n'a pas bougé

`tests/temoins.js` rejoue 98 combats en solo, avec tous les personnages, contre le bot et à l'entraînement, à la manette et au clavier. `tests/temoins.json` en garde l'empreinte : si un seul coup, une seule position ou un seul pourcentage change, `npm test` échoue, et rien n'est publié.
Quand le changement est voulu, `node tests/temoins.js --enregistrer` refait l'enregistrement et cite les combats touchés.

`tests/affichage.test.js` affiche ces combats sans navigateur, pour qu'aucune situation ne puisse figer l'image.

### À plusieurs

Tout est dans `src/multi/`. Le solo n'en charge rien : une erreur là-bas ne peut pas l'empêcher de démarrer.

- `appareils.js` : le clavier, chaque manette et l'écran tactile. `commandes(appareil)` donne des commandes qui n'écoutent que lui.
- `choix.js` : l'écran des combattants à deux mains. `appel.js` : qui prend quel appareil. `multi.js` : règles, pause et résultats.
- `tournoi.js` : tirage, poules, tableau, forfaits et podium, sans rien afficher. `tournois.js` : ses écrans. `feuille.js` : un match, de l'appel au résultat. `pseudos.js` et `saisie.js` : les noms et leur grille de lettres.
- `partie.js` reçoit `duel`, la liste des personnes et de leurs commandes. Sans elle, le second combattant est le bot ou le mannequin.
- `tests/multi.test.js` vérifie que chaque appareil ne commande que son joueur, et qu'aucun camp n'est avantagé : deux joueurs aux gestes en miroir obtiennent toujours le même résultat. `tests/tournoi.test.js` joue des tournois entiers, de 3 à 16 joueurs.

### En Wi-Fi

Chaque appareil a son propre combat, et n'envoie à l'autre que ses commandes. Quand celles de l'autre tardent, le jeu suppose qu'il continue ce qu'il faisait ; s'il s'est trompé, il revient en arrière et rejoue les dernières images avant de les afficher.

- `reseau/ligne.js` parle au [serveur](serveur/README.md), `lien.js` à l'autre appareil, en direct dès que possible. `courrier.js` garantit que les messages arrivent tous, dans l'ordre. `salon.js` réunit le tout.
- `reseau/session.js` : le combat partagé. `photo.js` note l'état du monde et le remet comme il était ; `paquets.js` range les commandes en quelques octets.
- `sim/calcul.js` : Safari et Chrome n'ont pas tout à fait le même sinus. Pendant ces combats, et seulement là, le jeu utilise le sien.
- `multi/rencontre.js` : qui est là, qui est prêt, qui a mis en pause, sans rien afficher. `vis-a-vis.js`, `wifi.js` et `choix-reseau.js` : les écrans. `partie-reseau.js` : le combat affiché.
- `multi/recu.js` vérifie tout ce qui vient d'un autre appareil, comme n'importe quelle saisie.
- `tests/reseau.test.js` joue des combats entiers entre deux mondes séparés par un réseau lent qui perd des paquets : ils doivent finir identiques. `salon.test.js`, `rencontre.test.js` et `serveur.test.js` coupent les lignes, relisent les pages et tapent de faux codes.

### Un tournoi en réseau

- `multi/regie.js` tourne sur l'appareil qui organise : quels postes sont là, qui joue où. `poste.js` tourne sur chaque appareil prêté. Chacun répète tout son état, et l'autre s'y conforme : une coupure ou un message perdu ne laisse rien de faux. Seule la régie écrit dans le tournoi.
- `organisateur.js` : les écrans de `tournois.js`, plus les postes. `renfort.js` : l'attente d'un appareil prêté. `service.js` : ce qu'il montre quand un match arrive.
- `a-distance.js` : un match joué sur deux postes. Il s'appuie sur `vis-a-vis.js`, comme une partie en Wi-Fi.
- `tests/regie.test.js` joue des tournois entiers entre une régie et des postes qui se coupent, se rechargent, se font rappeler ou s'en vont : pas une manche ne doit manquer, ni compter deux fois.

## Crédits

Les personnages et leurs coups sont propres à ce jeu.

Stephen Hawking (1942-2018) y figure en hommage. Son visage a été sculpté pour ce jeu, sans partir d'une photo ; son fauteuil et ses pouvoirs sont inventés. Ce projet n'est lié ni à ses proches ni à ses ayants droit : pour un usage commercial, il faudrait leur accord.

Nikola Tesla (1856-1943) y figure dans le même esprit. Son visage a lui aussi été sculpté pour ce jeu, sans partir d'une photo ; ses appareils et ses pouvoirs sont inventés.

Albert Einstein (1879-1955) aussi. Son visage a été sculpté pour ce jeu, sans partir d'une photo, et la victoire où il tire la langue est un clin d'œil, dans une pose propre au jeu. Son image est gérée par des ayants droit, sans lien avec ce projet : tout usage commercial demande leur accord.

Charles Darwin (1809-1882) y figure en hommage, lui aussi. Son visage a été sculpté pour ce jeu, sans partir d'une photo ; ses animaux sont dessinés par le code, et ses pouvoirs sont inventés.

Isaac Newton (1643-1727) aussi, dans le même esprit. Son visage a été sculpté pour ce jeu, sans partir d'un portrait ni d'une photo ; ses pouvoirs sont inventés.

Les formules sont des lois de la physique, dans une écriture dessinée pour ce jeu. L'air de violon a été composé pour lui.

Les ressources de départ sont libres de droits :

| Ressource | Source | Licence |
|---|---|---|
| Base des corps, peaux, yeux, cils, sourcils | [MakeHuman](http://www.makehumancommunity.org), via [ara3d-data](https://www.npmjs.com/package/ara3d-data) | CC0 |
| Photos de ciels et de matières | [Poly Haven](https://polyhaven.com/) et [ambientCG](https://ambientcg.com/), via [aframe-enviropacks](https://www.npmjs.com/package/aframe-enviropacks) | CC0 |
| Polices Chakra Petch et Press Start 2P | [Fontsource](https://fontsource.org/) | OFL 1.1 |
| Moteur 3D | [Three.js](https://threejs.org/) | MIT |
| QR codes | [uqr](https://www.npmjs.com/package/uqr) | MIT |

## Licence

- **Code** : [PolyForm Noncommercial 1.0.0](LICENSE), Copyright (c) 2027 Chaotic. Le code est lisible et modifiable par tous, mais tout usage commercial est exclu : ce n'est donc pas une licence « open source » au sens strict.
- **Assets** (modèles, textures, images, sons…) : ils ne sont pas couverts par la licence du code. Les originaux sont sous CC BY-NC-SA 4.0 ; voir [`ASSETS-LICENSE.md`](ASSETS-LICENSE.md).
- **Mèmes et personnalités** : ils appartiennent à leurs ayants droit. [Retrait sur demande](ASSETS-LICENSE.md#retrait-sur-demande).

## Reprendre le projet

Vous pouvez reprendre ce jeu et en faire votre propre version, gratuitement et sans demander la permission.

| Autorisé, sans but commercial | Interdit |
|---|---|
| copier le dépôt (fork) | vendre le jeu, son code, ses assets ou une version modifiée |
| modifier le code et les assets | en tirer un autre usage commercial |
| redistribuer gratuitement le jeu ou votre version | appeler votre version « LMAO » ou « Legendary Meme Arena Odyssey », ou utiliser son logo |

Si vous redistribuez le jeu ou votre version :

1. donnez-lui **un autre nom et un autre logo** ; vous pouvez dire qu'elle est basée sur ce projet, sans laisser croire qu'elle est officielle ;
2. joignez [`LICENSE`](LICENSE), avec sa ligne « Required Notice », et [`ASSETS-LICENSE.md`](ASSETS-LICENSE.md) ;
3. créditez Chaotic, signalez vos changements et gardez la licence CC BY-NC-SA 4.0 pour les assets modifiés.

Ce tableau est un résumé : les textes des licences font foi. Les droits sur les mèmes et les personnalités ne sont pas à nous, et ne sont donc pas transmis.

## Avertissement

**LMAO : Legendary Meme Arena Odyssey** est un projet de fan, gratuit et non officiel. Il n'est **ni affilié à Nintendo, ni approuvé, soutenu ou sponsorisé par Nintendo**. Nintendo, Nintendo Switch et Super Smash Bros. sont des marques de Nintendo.

Les autres marques citées, comme PlayStation et Xbox, appartiennent à leurs propriétaires respectifs. Elles ne servent qu'à désigner les manettes compatibles.
