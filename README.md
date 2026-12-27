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
| Jeux et bonus → Entraînement | sans limite, avec les zones de frappe (H) |
| Réglages | boutons et touches personnalisables, stick, aide, secousse de caméra |

Les autres modes sont affichés « Bientôt ». L'adversaire est pour l'instant le mannequin, immobile.
Il y a trois arènes. Les réglages sont conservés dans le navigateur.

## Commandes par défaut

| Action | Clavier (AZERTY) | Manette (type Xbox) |
|---|---|---|
| Courir | Q / D | Stick gauche ou croix |
| Saut, double saut | Espace ou Z | A |
| Descendre d'une plateforme | S | Stick ou croix vers le bas |
| Coup rapide | J | X |
| Coup puissant | K | B ou Y |
| Replacer le mannequin | R | Select / View |
| Zones de frappe (entraînement) | H | — |
| Pause | Échap | Start |

Elles se changent dans **Réglages**. Les touches sont repérées par leur position (`event.code`).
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
- **Bouton supplémentaire** : pour l'instant, deux emplacements existent (`rapide`, `puissante`). Un troisième demande d'ajouter l'action dans `config.js`, `reglages.js`, `intentions.js`, `commandes.js` et `combattant.js`.

Une donnée manquante dans un moveset arrête le jeu avec un message dans la console du navigateur.

Avec les valeurs actuelles, mannequin au centre, le coup puissant l'éjecte à partir d'environ 95 %
et le coup rapide à partir d'environ 155 % (pourcentage avant le coup).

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
(`src/render/stickman.js`) : `objet` (un `Object3D`), `maj(combattant, alpha)` et `flash()`,
puis utilisez-la dans `main.js`. Le combattant fournit notamment `x`, `y`, `sens`, `etat`,
`imageEtat` et `action`.

### Ajouter un 2e joueur (non développé)

1. Ajouter les touches et boutons du 2e joueur dans `reglages.js`.
2. Dans `partie.js`, remplacer le `null` de `this.commandes` par des `CommandesJoueur`
   avec ces réglages et une `new Manette(reglages, 1)`, lue et vidée comme la première.
3. Ajouter son emplacement de réapparition dans `arena.js`.

Les coups entre joueurs fonctionnent déjà : la simulation traite une liste de combattants.
