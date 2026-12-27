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

## Commandes

| Action | Clavier (AZERTY) | Manette (type Xbox) |
|---|---|---|
| Courir | Q / D | Stick gauche ou croix |
| Saut, double saut | Espace ou Z | A |
| Descendre d'une plateforme | S | Stick ou croix vers le bas |
| Coup rapide | J | X |
| Coup puissant | K | B ou Y |
| Remettre le mannequin à zéro | R | Select / View |
| Afficher les zones de frappe | H | — |

Les touches sont repérées par leur position (`event.code`) : sur un clavier QWERTY, elles deviennent A / D / W / S.
La manette n'est détectée par le navigateur qu'après un premier appui sur un bouton.

## Définir vos attaques

Tout est dans [`src/data/movesets/base.js`](src/data/movesets/base.js) :

```js
rapide: {
  nom: 'Coup rapide',
  animation: 'coupDePoing',                                // voir src/data/animations.js
  duree: { preparation: 4, active: 3, recuperation: 9 },   // en images (60 = 1 s)
  degats: 4,                                               // en %
  zone: { x: 0.9, y: 1.2, rayon: 0.45 },                   // cercle : devant, au-dessus des pieds (m)
  ejection: { angle: 40, base: 4, croissance: 0.08 },      // 0° = devant, 90° = en haut
  arretImpact: 4,                                          // images de gel à l'impact
  secousse: 0.08,                                          // secousse de caméra
},
```

Force d'éjection (m/s) = `base + croissance × pourcentage de la cible après le coup`.
L'étourdissement est proportionnel à cette force. Une attaque touche chaque cible une seule fois.

- **Modifier une attaque** : changez ses valeurs, puis appuyez sur H en jeu pour voir sa zone.
- **Nouvelle animation** : ajoutez une entrée de type `attaque` (poses `preparation`, `active`, `recuperation`) dans `src/data/animations.js`.
- **Bouton supplémentaire** : pour l'instant, deux emplacements existent (`rapide`, `puissante`). Un troisième demande d'ajouter l'action dans `config.js`, `intentions.js`, `commandes.js`, `manette.js` et `combattant.js`.

Une donnée manquante dans un moveset arrête le jeu avec un message dans la console du navigateur.

Avec les valeurs actuelles, mannequin au centre, le coup puissant l'éjecte à partir d'environ 95 %
et le coup rapide à partir d'environ 155 % (pourcentage avant le coup).

## Organisation

```
src/
  data/     arène, réglages de physique, touches, animations, movesets
  sim/      physique, états et combat — sans aucune dépendance à Three.js
  input/    clavier et manette, traduits en « intentions »
  render/   arène, stickman, caméra, effets
  ui/       pourcentages et aide à l'écran
  main.js   boucle de jeu (simulation à 60 images par seconde)
```

### Remplacer les stickmen par des modèles 3D

La simulation ignore l'apparence. Écrivez une classe avec la même interface que `StickmanVue`
(`src/render/stickman.js`) : `objet` (un `Object3D`), `maj(combattant, alpha)` et `flash()`,
puis utilisez-la dans `main.js`. Le combattant fournit notamment `x`, `y`, `sens`, `etat`,
`imageEtat` et `action`.

### Ajouter un 2e joueur (non développé)

1. Ajouter `TOUCHES.joueur2` dans `config.js`.
2. Dans `main.js`, remplacer `commandes: null` du mannequin par des `CommandesJoueur`
   avec ces touches et `new Manette(1)`, et appeler sa lecture et son vidage comme pour la première.
3. Ajouter son emplacement de réapparition dans `arena.js` (le mannequin réapparaît au sol, un joueur plutôt en hauteur).

Les coups entre joueurs fonctionnent déjà : la simulation traite une liste de combattants.
