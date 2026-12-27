# Battle Même — prototype

Prototype d'un jeu de combat 2,5D « façon plateforme » jouable dans le navigateur, avec [Three.js](https://threejs.org/).
Faites monter le pourcentage du mannequin pour l'éjecter hors de l'arène.

## Lancer le jeu

Il faut [Node.js](https://nodejs.org/) 20.19 ou plus récent (ou 22.12+).

```bash
git clone -b claude/keen-dirac-xisi7m https://github.com/chaotic110698/Battle-m-me-.git
cd Battle-m-me-
npm install
npm run dev
```

Ouvrez ensuite l'adresse affichée (en général <http://localhost:5173>).
Ouvrir `index.html` directement depuis le disque ne fonctionne pas.

| Commande | Rôle |
|---|---|
| `npm run dev` | jeu en développement, rechargé à chaque modification |
| `npm test` | tests de la physique et du combat |
| `npm run build` puis `npm run preview` | version à mettre en ligne (dossier `dist/`) |

## Mettre en ligne (GitHub Pages)

Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
Chaque push teste, construit et publie ensuite le jeu (`.github/workflows/pages.yml`).
Le mode « Deploy from a branch » ne fonctionne pas : il publie les sources sans les construire.

## Menus

Tout se navigue à la souris, au clavier (flèches ou Z Q S D, Entrée, Échap) ou à la manette
(stick ou croix, A pour valider, B pour revenir). Un cadre jaune marqué « J1 » montre la sélection.

| Jouable | Détail |
|---|---|
| Combat → Mêlée | vies, chrono ou points de vie, force d'éjection réglable |
| Combat → Mêlée spéciale | en plus : gravité, vitesse du jeu, dégâts de départ |
| Combat → Mort subite | une vie, départ à 300 % |
| Jeux et bonus → Entraînement | sans limite, zones de frappe (H), mannequin réglable |
| Réglages | boutons et touches personnalisables, stick, aide, secousse de caméra |

Les autres modes sont affichés « Bientôt ». L'adversaire est pour l'instant le mannequin, immobile hors entraînement.
Il y a trois arènes. Les réglages sont conservés dans le navigateur.

## Commandes par défaut

| Action | Clavier (AZERTY) | Manette PS5 |
|---|---|---|
| Se déplacer, viser | Q / D / Z / S | Stick gauche ou croix |
| Sprint | deux appuis sur Q ou D, en maintenant le second | deux impulsions du stick, en maintenant la seconde |
| Saut, double saut | Espace | ✕ |
| Descendre d'une plateforme | S | Bas |
| Coup rapide (poings) | J | □ |
| Coup puissant (pieds) | K | ○ ou △ |
| Bouclier | L | R2 |
| Roulade d'esquive | L + Q ou D | R2 + stick à gauche ou à droite |
| Saisir | I | R1 |
| Smash, projection | Flèches | Stick droit |
| Replacer le mannequin | R | Create |
| Zones de frappe (entraînement) | H | — |
| Pause | Échap | Options |

Sur téléphone en paysage, l'affichage est compact, mais il n'y a pas encore de boutons tactiles pour combattre : il faut une manette.

Tout se change dans **Réglages** (le stick droit et la pause sont fixes). Les touches sont repérées par leur position (`event.code`).
La manette n'est détectée par le navigateur qu'après un premier appui sur un bouton.

## Combat

| Coup | Commande |
|---|---|
| Direct droit, direct gauche, uppercut | □ trois fois |
| Pied droit, pied gauche, coup de pied retourné | ○ trois fois |
| Poing en l'air / au ras du sol | haut ou bas + □ |
| Pied au ciel / balayage | haut ou bas + ○ |
| Attaques aériennes | en l'air : □ ou ○, avec ou sans direction |
| Smash pied (chargeable) | stick droit à gauche ou à droite, maintenu |
| Smash uppercut (chargeable) | stick droit en haut, maintenu |
| Smash balayette (chargeable) | stick droit en bas, maintenu |
| Projections | R1, puis stick droit dans la direction voulue |
| Coup de poing en saisie | □ pendant que vous tenez l'adversaire |
| Se dégager | stick à gauche puis à droite, rapidement |

- **Smash** : la charge ajoute jusqu'à 40 % de dégâts et de force, et part seule après 1,5 s. En l'air, le stick droit donne l'attaque aérienne de cette direction.
- **Bouclier** : il arrête 3 coups en ne laissant passer que 10 % des dégâts, puis se brise (3 s sans défense). Il récupère un coup toutes les 5 s.
- **Roulade** : 30 images au sol, 1,4 m, intouchable pendant 12 images. Vers l'avant, on finit dos à la direction prise ; vers l'arrière, l'orientation est conservée. Elle s'arrête au bord des plateformes. Réglages : `ROULADE` dans `src/data/config.js`.
- **Saisie** : elle traverse le bouclier. La victime se libère au bout de 2,5 s, plus tôt si elle se débat (chaque changement de côté compte). Chaque coup en saisie inflige 1,5 %.

À l'entraînement, le menu pause permet de choisir le mannequin : immobile, bouclier levé, riposte ou saisie. Il se débat quand vous le tenez, sauf sur « immobile ».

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
- Les poses sont dans `src/data/animations.js`. En entraînement, H affiche les zones de frappe.

## Organisation

```
src/
  data/     arènes, règles, menus, physique, animations, movesets
  sim/      physique, états et combat — sans aucune dépendance à Three.js
  input/    clavier et manette, traduits en « intentions »
  render/   arène, stickman, caméra, effets
  ui/       menus, curseur et navigation, informations en combat
  partie.js un combat : simulation à 60 images par seconde et affichage
  reglages.js préférences sauvegardées
  main.js   relie menus, combat et commandes
```

### Remplacer les stickmen par des modèles 3D

La simulation ignore l'apparence. Écrivez une classe avec la même interface que `StickmanVue`
(`src/render/stickman.js`) : `objet` (un `Object3D`), `maj(combattant, alpha, dt)` et `flash()`,
puis utilisez-la dans `main.js`. Le combattant fournit notamment `x`, `y`, `sens`, `etat`,
`imageEtat` et `action`.

### Ajouter un 2e joueur (non développé)

1. Ajouter les touches et boutons du 2e joueur dans `reglages.js`.
2. Dans `partie.js`, remplacer le `null` de `this.commandes` par des `CommandesJoueur`
   avec ces réglages et une `new Manette(reglages, 1)`, lue et vidée comme la première.
3. Ajouter son emplacement de réapparition dans `arena.js`.

Les coups entre joueurs fonctionnent déjà : la simulation traite une liste de combattants.
