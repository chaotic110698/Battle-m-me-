# Le serveur du jeu en Wi-Fi

Deux navigateurs ne se trouvent pas tout seuls, même sur le même Wi-Fi. Ce petit serveur les présente l'un à l'autre grâce au code affiché par l'hôte, puis s'efface : le combat passe directement d'un appareil à l'autre. Si leur réseau l'interdit (hôtel, école), il fait suivre leurs messages. Dans un tournoi en réseau, il fait aussi suivre ce que se disent le tableau et les postes.

Il tourne chez [Cloudflare](https://www.cloudflare.com/), à l'adresse [battle-meme.battlememe.workers.dev](https://battle-meme.battlememe.workers.dev/), et **ne garde rien** : ni compte, ni pseudo, ni résultat, ni base de données. Tout ce qu'il sait tient dans les connexions ouvertes, et disparaît avec elles.

| Fichier | Rôle |
|---|---|
| `src/index.js` | reçoit les connexions, et n'accepte que celles du jeu |
| `src/salons.js` | les parties ouvertes, leurs codes, et les messages à faire suivre |
| `wrangler.jsonc` | le nom du serveur et les sites autorisés (`SITES`) |

## Le mettre à jour, ou en installer un autre

L'offre gratuite de Cloudflare suffit largement : sa limite est de 100 000 demandes par jour, et une partie en consomme quelques dizaines quand les appareils se voient directement. Même un tournoi de toute une soirée en reste loin.

**Depuis un ordinateur**, avec [Node.js](https://nodejs.org/) et ce dépôt :

```bash
cd serveur
npx wrangler login    # ouvre Cloudflare dans le navigateur, pour autoriser
npx wrangler deploy
```

La dernière commande affiche l'adresse du serveur, en `https://battle-meme.….workers.dev`. Ouverte dans un navigateur, elle répond « Le serveur de Battle même est en ligne ».

**Ou depuis [le site de Cloudflare](https://dash.cloudflare.com/)**, qui le mettra ensuite à jour à chaque push : *Workers & Pages*, créer une application en important ce dépôt, avec ces réglages :

| Réglage | Valeur |
|---|---|
| Nom du projet | `battle-meme` |
| Branche de production | `claude/keen-dirac-xisi7m` |
| Dossier racine (*root directory*) | `serveur` |
| Commande de déploiement | `npx wrangler deploy` |

## Le donner au jeu

Son adresse est dans `src/data/serveur.js`, avec `wss` à la place de `https` :

```js
export const SERVEUR = import.meta.env?.VITE_SERVEUR ?? 'wss://battle-meme.battlememe.workers.dev';
```

Si elle est vide, les cartes « Wi-Fi » et « Tournoi en réseau » affichent « Bientôt ».

Si le jeu change d'adresse, ajoutez la nouvelle dans `SITES`, puis redéployez : le serveur refuse les autres sites.

## L'essayer chez soi

```bash
cd serveur && npx wrangler dev                          # le serveur, sur cette machine
VITE_SERVEUR=ws://localhost:8787 npm run dev -- --host  # le jeu, dans un autre terminal, à la racine du dépôt
```

Les réponses du serveur sont vérifiées par `tests/serveur.test.js`, avec le vrai code et de fausses connexions. `tests/en-ligne` essaie celui qui est en ligne : ses réponses, un combat entre deux navigateurs, puis un petit tournoi entre trois.

## Ce qui le protège

- Un code vaut 80 secondes au plus. Après 12 codes faux en une minute, il faut attendre.
- 100 parties à la fois, 16 invités par partie, 120 messages par seconde et par appareil.
- Un appareil sans signe de vie depuis 50 secondes est déconnecté. Il revient sans nouveau code : chacun garde une clé, que les autres ne connaissent pas.
