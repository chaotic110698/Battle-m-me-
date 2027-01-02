// Moveset du combattant. Ce fichier ne contient que des données : modifiez-le librement.
//
// duree       : en images (60 = 1 seconde). La zone ne frappe que pendant `active`.
// degats      : pourcentage ajouté à la cible.
// zone        : cercle de frappe. x = devant (négatif = derrière), y = au-dessus des pieds.
//               Avec x2 et y2, elle frappe tout le long du trait, de (x, y) à (x2, y2) : un éclair.
// miroir      : frappe aussi la zone symétrique derrière soi.
// ejection    : angle en degrés (0 = vers l'avant, 90 = vers le haut) ;
//               force en m/s = base + croissance × pourcentage de la cible après le coup.
// suite       : coup suivant de l'enchaînement, en rappuyant sur le même bouton.
// elan        : petit pas en avant (m/s) au moment de frapper, au sol.
// charge      : coup smash, se charge tant que la direction est maintenue.
// animation   : nom d'une animation de src/data/animations.js.
//
// Champs facultatifs, utilisés par les autres personnages (src/data/personnages/) :
// frappes     : plusieurs frappes dans un même coup, chacune avec ses `images` [début, fin[ comptées
//               depuis le début de la phase active, et ses propres dégâts, zone, éjection.
//               `unique` : elles comptent comme un seul coup. `dos` : donnée en se retournant.
// rehit       : frappe de nouveau toutes les N images ; `dernier` remplace la dernière frappe ;
//               `aspire` { x, y } garde la cible à portée entre deux frappes ; avec `porte`, elle suit la zone qui bouge.
// zoneFin     : la zone glisse de `zone` à `zoneFin` pendant le coup.
// avance, stature : de combien le corps se penche en avant, et sa taille ; la zone vulnérable les suit.
// etourdissement : durée minimale, en images, pendant laquelle la cible ne peut pas agir.
// armure, intangible : [début, fin[ images où l'on n'est pas interrompu, ou pas touché.
// contre      : { debut, fin, riposte, facteur }. `mot` s'affiche en grand quand il réussit ; `secousse` : celle de la caméra.
// trajet      : { debut, duree, vx, vy, vxFin, vyFin } déplacement imposé, et vitesse gardée en sortant.
//               `incline` : ce que le stick ajoute ou retire à vx (m/s), poussé à fond.
// lache       : un saut pendant le `trajet` rend la main au combattant, et l'attaque continue seule : un tir, avec les mêmes champs que
//               `tir` (sans `images`). Il ne touche pas ceux que le coup a déjà touchés. Il faut avoir encore un saut.
// pointe      : le bout d'un coup frappe autrement : ses propres `degats`, `ejection`… Avec une `zone`, c'est un deuxième cercle,
//               essayé avant l'autre ; sans elle, c'est la pointe de l'épée (src/sim/lame.js).
// prolonge    : { max, gain, puissance } l'élan dure tant que le stick reste poussé vers l'avant, au plus `max` images ; il
//               gagne alors jusqu'à `gain` en vitesse et `puissance` en force ; toucher quelqu'un y met fin. `glisse` : freinage (m/s²) après l'élan.
// transport   : { image, x, y, vy } à cette image, il est d'un coup `y` m plus haut, et jusqu'à `x` m du côté du stick.
// boucle      : { max, sortie } recommence tant que ○ est tenu ou martelé (✕ tenu, pour une spéciale).
// maintien, martele : coup lancé si ○ reste tenu, ou s'il est appuyé très vite plusieurs fois.
// suite       : peut dépendre de la direction { neutre, haut, bas } ; fenetreSuite : [début, fin[.
// chargeTouche: 'speciale' si la charge se fait avec ✕, 'rapide' si c'est en gardant ○ ; chargeEn : images pour une charge complète
//               (90 si rien n'est dit) ; bonusCharge : puissance ajoutée au maximum.
// uneFois     : une seule fois par saut. chuteLibre : plus d'action jusqu'au sol ensuite.
// suspend     : vitesse verticale minimale en l'air. persiste : l'atterrissage n'interrompt pas.
// degatsBouclier, chargeBouclier : points de bouclier retirés. briseGarde : passe à travers.
//               `genre: 'bourre'` : un nuage de graines, qui freine de la même façon sans toucher au temps.
// marais, duvet, sature, eclosion : pour une jauge `genre: 'marais'` (src/sim/marais.js). `marais` : points gagnés en touchant ;
//               `duvet` : la portée grandit dès le deuxième palier ; `sature` : coup qui remplace celui-ci dès ce palier ;
//               `eclosion` : forme que prend cette spéciale quand la jauge est pleine, et qui la vide.
// tapis       : { image, rayon, duree, contre } déroule au sol un tapis ; tant qu'il est dessus sans attaquer, un coup reçu est
//               rendu (`contre`, une seule fois) et les tirs nourrissent sa jauge. Saisies, brise-garde et explosions passent.
// evolue, observe, animal, adapte : pour une jauge `genre: 'evolution'` (src/sim/evolution.js). `evolue` : un coup par palier, qui
//               remplace celui-ci (null : lui-même) ; `observe` : points gagnés en touchant, de moins en moins s'il se répète ;
//               `animal` : ce coup est donné par un animal, un peu plus vigoureux à chaque palier ;
//               `adapte` { debut, fin, part, observe } : touché entre ces deux images, il n'encaisse que cette part des dégâts
//               (une par palier), n'est pas interrompu, et retient la catégorie du coup : physique, projectile ou aérienne.
// recolte, detente, eveille, poussee, depense, epuise : pour une jauge `genre: 'reveil'` (src/sim/reveil.js). `detente` : ✕ relâché après la
//               `recolte`, un coup par palier (quatre) ; `eveille` : un coup par palier, qui remplace celui-ci (null : lui-même) ;
//               `poussee` : par quoi chaque palier multiplie le recul ; `depense` : part de la jauge que coûte le coup ;
//               `epuise` : il la ramène à 0,1, et laisse une courte fatigue.
// soin, miette: `soin` { image, points } : santé rendue à cette image, si rien ne l'a interrompu ; sinon, `miette` : ce qui en tombe,
//               avec les mêmes champs que `tir` (sans `images`).
// enterre     : { images, parPourcent } une cible debout sur un vrai sol s'y enfonce au lieu d'être projetée, d'autant plus longtemps
//               qu'elle est blessée ; elle se débat pour en sortir, et le coup suivant l'en arrache.
// sansRebord  : images, depuis le début du coup, pendant lesquelles il ne s'accroche à aucun rebord.
// accelere    : { elan, puissance } le stick poussé vers l'avant au moment de frapper, il avance à cette vitesse et frappe plus fort.
// reaction    : m/s dont celui qui frappe est repoussé quand il touche, bouclier compris.
// carapace    : { debut, fin, part } entre ces images, un coup venu de devant ne l'interrompt pas, et ne fait
//               que cette part de ses dégâts ; de dos, rien ne change.
// abrege      : { des, vx, vy } rappuyer sur ✕ à partir de l'image `des` met fin au `trajet` ; il garde cette vitesse, puis retombe.
// attire      : { images, x, y, portee, force } entre ces images, tout ce qui est à portée glisse vers ce point, devant lui.
// fend        : les tirs adverses jusqu'à ce rayon disparaissent devant lui pendant qu'il frappe.
// recharge    : images avant de pouvoir refaire ce coup spécial ; `etiquette` : le nom, très court, de sa jauge à l'écran.
// declenche, fige, enchaine, ultime : étapes d'une attaque ultime ; `titre` : son nom s'affiche quand elle commence à frapper, après son `cri`.
// zoneCharge  : ce que la charge ajoute à la zone d'arrivée, quand elle est complète.
// vise        : { max, angle, portee } on garde ✕ jusqu'à `max` images pour orienter le coup au stick ; il part de `angle`
//               si le stick est au repos, et frappe à `portee` m de l'épaule. Le trajet se règle alors avec `vitesse`, et peut avoir
//               une `orbite` { rayon, periode } : il tourne en visant ; et une `courbe` : degrés par image dont sa course s'incline.
// tient       : le geste reste en place tant que ✕ est tenu, au plus ce nombre d'images.
// trebuche    : celui qui est touché debout sur le sol tombe. pesanteur : { portee, force } ceux qui sont en l'air autour
//               de lui tombent plus vite (m/s de plus à chaque image) pendant qu'il frappe.
// devie       : { rayon, parImage, max } les tirs adverses, jusqu'à ce rayon, s'inclinent vers le haut en passant dans la
//               zone, de tant de degrés par image ; ils ne sont pas renvoyés.
// ralentit    : { image, rayon, duree, part } ouvre autour de lui une zone où l'adversaire et ses tirs ne gardent que
//               cette part de leur vitesse (src/sim/temps.js).
// absorbe     : [début, fin[ images où les coups reçus disparaissent, sans dégâts ni riposte ; `absorbeUne` : une seule attaque.
// tir         : ce que le coup lance dans l'arène (src/sim/projectiles.js). Une valeur, ou deux : sans charge et à pleine charge.
//               `images` où il part, `x` et `y` d'où il part, `ecart` : d'un tir à l'autre, un peu plus haut puis un peu plus bas ;
//               `rayon`, `vitesse`, `portee` (m), `degats`, `ejection`. `immobilise` : images pendant lesquelles il retient sa
//               victime, en son centre ou, avec `colle`, là où elle est. Il peut aussi rester sur place `duree` images et
//               attirer { portee, force }, puis éclater { rayon }.
//               `paliers` : la charge ne compte que par paliers, [{ des: images de charge, … }], chacun avec ses propres valeurs.
//               `explose` : il éclate dès qu'il touche. `longueur` : un faisceau, qui touche sur toute sa longueur ;
//               `traverse` : il passe au travers des tirs jusqu'à ce rayon. `lumiere` : le temps ralenti ne le freine pas.
//               `bonds` : { gravite, depart, elan, nombre } il retombe et rebondit sur les plateformes, `nombre` fois ;
//               `nuage` : la zone `ralentit` qu'il laisse en éclatant.
//               `rampe` : { gravite } il court sur le sol, et tombe au bord ; `encaisse` : combien de tirs plus petits il avale
//               avant de s'arrêter (sans ce champ, autant qu'il en rencontre).
//               `chute` : { gravite, depart } il tombe, au travers des plateformes que l'on traverse, jusqu'au bout de sa `portee`.
//               `salve` : plusieurs tirs différents, un par nombre de `images` (le même, répété, les fait partir ensemble) ;
//               chacun complète ou remplace les valeurs communes. `angle` : il part incliné, en degrés vers le haut.
//               `unique` : un seul à la fois ; 'attend' : pas de nouveau tant qu'il est dehors, 'remplace' : le nouveau l'efface.
//               `champ` : { rayon, duree, force, poids } la gravité augmente là où il touche un adversaire, et là seulement : on y
//               est tiré vers le centre (m/s) et on y retombe plus vite (m/s² ajoutés) ; un peu plus s'il a rebondi avant.
//               `mine` : { armement, portee, delai, attire, gravite, frein } il glisse au sol et s'arrête ; passé `armement` images,
//               un adversaire à moins de `portee` m la réveille : elle attire pendant `delai` images, puis éclate (`eclatement`).
//               `duree` : le temps qu'elle attend, au plus.
//               `ramasse` : { duree, soin, portee, delai, inerte } arrivé au bout de ses `bonds`, il reste par terre `duree` images ; passé
//               `delai`, le premier qui vient à moins de `portee` m le prend et se soigne. `inerte` : même en vol, il ne blesse pas.
//               `genre` : 'foudre' pour une sphère électrique (src/render/spheres.js), 'lumiere' (src/render/lumiere.js),
//               'grenouille' ou 'vague' (src/render/marecage.js), 'pinson', 'lezard', 'iguane', 'tortue' ou 'liane' (src/render/faune.js),
//               'pomme', 'fruit', 'pendule', 'rayon' ou 'mine' (src/render/gravitation.js),
//               'pantoufle', 'brioche' ou 'miette' (src/render/chambre.js) ;
//               un trou noir si rien n'est dit.
// recolte     : jauge gagnée à chaque image où ✕ reste tenu. aura : part à pleine puissance si la jauge est pleine.
// effets      : ce coup a ses effets détaillés, même si le reste du moveset garde les impacts simples.
// sons        : [[image, nom], …] sons propres au coup (src/son.js).
// efface      : [début, fin] images où le corps est gommé (visuel ; `intangible` dit s'il peut être touché).
// victoires, accueil, bruits : dans le moveset lui-même. Ses animations de victoire, celle qu'il joue derrière les menus, et les sons qui remplacent les sons habituels.
// Effets visuels : niveau ('faible', 'moyen', 'fort', 'ko'), couleur, ascendant (particules qui montent),
//               rasant (poussière au sol), vrille (anneaux autour du corps), concentration (éclat à la
//               préparation), ralenti (images), cinema (plan rapproché), critique (grande balafre),
//               stand (double d'aura, avec son `echelle`), onde (vague d'aura), dessin (tracé au crayon, src/render/crayon.js),
//               foudre (éclairs, src/render/foudre.js), phenomene (lois de la physique, src/render/phenomenes.js),
//               marecage ('pluie' ou 'choc', src/render/marecage.js), nuit, oie, plumes, traverse (src/render/chambre.js).

export const coup = (nom, animation, [preparation, active, recuperation], degats, [x, y, rayon], [angle, base, croissance], options = {}) => ({
  nom,
  animation,
  duree: { preparation, active, recuperation },
  degats,
  zone: { x, y, rayon },
  ejection: { angle, base, croissance },
  arretImpact: Math.round(2 + degats * 0.5),
  secousse: Math.round(degats * 2) / 100,
  ...options,
});

export const COUPS = {
  // Coup rapide : droite, gauche, uppercut.
  poing1: coup('Direct du droit', 'directDroit', [3, 3, 12], 3, [1.15, 1.3, 0.48], [60, 2.5, 0.005], { suite: 'poing2', elan: 3 }),
  poing2: coup('Direct du gauche', 'directGauche', [4, 3, 12], 3, [1.15, 1.3, 0.48], [60, 2.5, 0.005], { suite: 'poing3', elan: 5 }),
  poing3: coup('Uppercut', 'uppercut', [6, 4, 20], 7, [0.95, 1.5, 0.65], [78, 7, 0.07], { elan: 6 }),
  // Coup puissant : pied droit, pied gauche, coup de pied retourné.
  pied1: coup('Pied droit', 'piedDroit', [8, 4, 14], 5, [1.15, 1.0, 0.52], [55, 3, 0.005], { suite: 'pied2', elan: 3 }),
  pied2: coup('Pied gauche', 'piedGauche', [7, 4, 15], 6, [1.15, 1.1, 0.52], [55, 3, 0.005], { suite: 'pied3', elan: 5 }),
  pied3: coup('Coup de pied retourné', 'piedRetourne', [12, 5, 24], 11, [1.15, 1.2, 0.65], [38, 7.5, 0.085], { elan: 7 }),

  // Vers le haut et vers le bas.
  poingHaut: coup('Poing vers le haut', 'poingHaut', [5, 4, 14], 5, [0.3, 2.1, 0.6], [88, 5, 0.04]),
  poingBas: coup('Poing au ras du sol', 'poingBas', [4, 3, 12], 4, [1.1, 0.4, 0.45], [70, 3.5, 0.03]),
  piedHaut: coup('Pied au ciel', 'piedHaut', [9, 5, 20], 9, [0.35, 2.15, 0.7], [86, 6.5, 0.085]),
  piedBas: coup('Balayage', 'balayage', [8, 4, 20], 8, [1.2, 0.3, 0.5], [25, 6, 0.05]),

  // En l'air.
  airPoing: coup('Poing aérien', 'directDroit', [4, 6, 12], 5, [1.0, 1.2, 0.5], [45, 4.5, 0.05]),
  airPoingHaut: coup('Poing aérien haut', 'poingHaut', [5, 5, 12], 6, [0.2, 2.1, 0.6], [85, 5, 0.06]),
  airMarteau: coup('Marteau', 'marteau', [10, 6, 18], 9, [0.55, 0.3, 0.6], [-70, 5, 0.06]),
  airPied: coup('Pied sauté', 'piedSaute', [7, 8, 16], 8, [1.1, 0.9, 0.55], [42, 6, 0.08]),
  airPiedArriere: coup('Pied arrière', 'piedArriere', [8, 5, 16], 10, [-1.1, 0.95, 0.55], [140, 6.5, 0.09]),
  airPiedHaut: coup('Salto', 'salto', [6, 6, 18], 9, [0.1, 2.15, 0.7], [87, 6, 0.08]),
  airPiedBas: coup('Plongeon', 'piedPlongeant', [12, 8, 18], 11, [0.35, 0.05, 0.55], [-75, 6, 0.07]),

  // Coups smash (joystick droit).
  smashCote: coup('Smash de côté', 'smashPied', [14, 5, 28], 16, [1.25, 1.0, 0.68], [38, 8, 0.11], { charge: true, elan: 6 }),
  smashHaut: coup('Smash uppercut', 'smashUppercut', [12, 6, 28], 15, [0.45, 2.0, 0.8], [88, 8, 0.11], { charge: true }),
  smashBas: coup('Smash balayette', 'balayage', [10, 5, 30], 13, [1.15, 0.3, 0.55], [28, 7, 0.09], { charge: true, miroir: true }),
};

const aerien = (neutre, haut, bas, arriere = neutre) => ({ neutre, avant: neutre, arriere, haut, bas });

export const MOVESET_BASE = {
  coups: COUPS,
  // Quel coup sort pour chaque bouton et chaque direction.
  commandes: {
    sol: {
      rapide: { neutre: 'poing1', haut: 'poingHaut', bas: 'poingBas' },
      puissante: { neutre: 'pied1', haut: 'piedHaut', bas: 'piedBas' },
    },
    air: {
      rapide: aerien('airPoing', 'airPoingHaut', 'airMarteau'),
      puissante: aerien('airPied', 'airPiedHaut', 'airPiedBas', 'airPiedArriere'),
    },
    smash: { cote: 'smashCote', haut: 'smashHaut', bas: 'smashBas' },
  },
  // La saisie passe à travers le bouclier.
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 6, active: 4, recuperation: 24 }, zone: { x: 0.85, y: 1.15, rayon: 0.4 } },
  // Coup donné en tenant l'adversaire (bouton du coup rapide).
  coupSaisie: { nom: 'Coup en saisie', degats: 1.5, delai: 16 }, // delai : images entre deux coups
  projections: {
    avant: coup('Projection avant', 'saisie', [0, 1, 20], 8, [0, 0, 0], [40, 7, 0.07]),
    arriere: coup('Projection arrière', 'saisie', [0, 1, 20], 10, [0, 0, 0], [40, 7.5, 0.08]),
    haut: coup('Projection en l’air', 'saisie', [0, 1, 20], 7, [0, 0, 0], [88, 8, 0.07]),
    bas: coup('Plaquage au sol', 'saisie', [0, 1, 20], 6, [0, 0, 0], [72, 6, 0.05]),
  },
};
