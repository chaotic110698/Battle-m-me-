// Apparence « stickman ». Pour passer à des modèles 3D, écrivez une classe avec la même
// interface : `objet` (Object3D), `maj(combattant, alpha)` et `flash()`.
import * as THREE from 'three';
import { ANIMATIONS } from '../data/animations.js';
import { phaseAttaque } from '../sim/moveset.js';

const DEG = Math.PI / 180;
const ARTICULATIONS = ['buste', 'tete', 'epauleG', 'coudeG', 'epauleD', 'coudeD', 'hancheG', 'genouG', 'hancheD', 'genouD', 'bassin', 'avance', 'bascule'];
const HAUTEUR_BASSIN = 0.84;

function interpoler(a, b, t) {
  const pose = {};
  for (const cle of ARTICULATIONS) pose[cle] = (a[cle] ?? 0) * (1 - t) + (b[cle] ?? 0) * t;
  return pose;
}

function poseCycle(animation, image) {
  const t = (1 - Math.cos((image / animation.periode) * Math.PI * 2)) / 2;
  return interpoler(animation.poses[0], animation.poses[1], t);
}

export function poseDe(combattant) {
  if (combattant.etat !== 'attaque' || !combattant.action) {
    const animation = ANIMATIONS[combattant.etat] ?? ANIMATIONS.repos;
    return animation.type === 'cycle' ? poseCycle(animation, combattant.imageEtat) : interpoler(animation.pose, {}, 0);
  }

  const attaque = combattant.attaqueEnCours;
  const animation = ANIMATIONS[attaque.animation];
  const { preparation, active, recuperation } = attaque.duree;
  const image = combattant.action.image;
  const neutre = ANIMATIONS.repos.poses[0];
  switch (phaseAttaque(attaque, image)) {
    case 'preparation':
      return interpoler(neutre, animation.preparation, Math.min(1, (image + 1) / (preparation * 0.7)));
    case 'active':
      return interpoler(animation.active, {}, 0);
    default: {
      const t = (image - preparation - active) / recuperation;
      return t < 0.5
        ? interpoler(animation.active, animation.recuperation, t * 2)
        : interpoler(animation.recuperation, neutre, t * 2 - 1);
    }
  }
}

// Toupie ou salto pendant que le coup part.
function rotationDe(combattant, cle) {
  const attaque = combattant.etat === 'attaque' && combattant.attaqueEnCours;
  const total = attaque && ANIMATIONS[attaque.animation]?.[cle];
  if (!total) return 0;
  const { preparation, active } = attaque.duree;
  return total * Math.min(1, combattant.action.image / (preparation + active)) * DEG;
}

export class StickmanVue {
  constructor({ couleur, accent, cible = false }) {
    this.objet = new THREE.Group();
    this.rotation = new THREE.Group(); // orientation gauche / droite
    this.objet.add(this.rotation);
    this.flashRestant = 0;
    this.pose = null;

    this.corps = new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.55 });
    this.detail = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 });

    const os = (longueur, rayon, materiau = this.corps) => {
      const maille = new THREE.Mesh(new THREE.CapsuleGeometry(rayon, longueur, 4, 10), materiau);
      maille.castShadow = true;
      return maille;
    };
    const bille = (rayon, materiau) => {
      const maille = new THREE.Mesh(new THREE.SphereGeometry(rayon, 20, 16), materiau);
      maille.castShadow = true;
      return maille;
    };
    const membre = (parent, position, longueurs, rayon, extremite) => {
      const haut = new THREE.Group();
      haut.position.set(...position);
      parent.add(haut);
      const bas = new THREE.Group();
      bas.position.y = -longueurs[0];
      haut.add(bas);
      for (const [groupe, longueur] of [[haut, longueurs[0]], [bas, longueurs[1]]]) {
        const segment = os(longueur, rayon);
        segment.position.y = -longueur / 2;
        groupe.add(segment);
      }
      extremite.position.y += -longueurs[1];
      bas.add(extremite);
      return [haut, bas];
    };

    this.bassin = new THREE.Group();
    this.pivot = new THREE.Group(); // centre du corps, pour les saltos
    this.pivot.position.y = HAUTEUR_BASSIN;
    this.rotation.add(this.pivot);
    this.pivot.add(this.bassin);

    this.bulle = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 32, 24),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.bulle.position.y = 0.95;
    this.objet.add(this.bulle);
    this.buste = new THREE.Group();
    this.bassin.add(this.buste);
    const tronc = os(0.44, 0.13);
    tronc.position.y = 0.28;
    this.buste.add(tronc);

    // Tête : boule, visière et petite antenne.
    this.tete = new THREE.Group();
    this.tete.position.y = 0.6;
    this.buste.add(this.tete);
    const crane = bille(0.23, this.corps);
    crane.position.y = 0.18;
    const visiere = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.045, 8, 24, Math.PI), this.detail);
    visiere.position.y = 0.2;
    visiere.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
    const antenne = os(0.14, 0.02, this.detail);
    antenne.position.set(-0.06, 0.45, 0);
    antenne.rotation.z = 0.45;
    this.tete.add(crane, visiere, antenne);

    if (cible) {
      // Cible peinte sur le torse, sur la face visible.
      for (const [rayon, z, materiau] of [[0.16, 0.135, this.detail], [0.1, 0.14, this.corps], [0.045, 0.145, this.detail]]) {
        const disque = new THREE.Mesh(new THREE.CircleGeometry(rayon, 24), materiau);
        disque.position.set(0, 0.32, z);
        this.buste.add(disque);
      }
    }

    const gant = () => bille(0.11, this.detail);
    const botte = () => {
      const maille = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.17), this.detail);
      maille.position.set(0.05, 0.02, 0);
      maille.castShadow = true;
      return maille;
    };
    [this.epauleG, this.coudeG] = membre(this.buste, [0, 0.5, -0.19], [0.34, 0.34], 0.065, gant());
    [this.epauleD, this.coudeD] = membre(this.buste, [0, 0.5, 0.19], [0.34, 0.34], 0.065, gant());
    [this.hancheG, this.genouG] = membre(this.bassin, [0, 0, -0.11], [0.4, 0.4], 0.08, botte());
    [this.hancheD, this.genouD] = membre(this.bassin, [0, 0, 0.11], [0.4, 0.4], 0.08, botte());
  }

  flash() {
    this.flashRestant = 8;
  }

  maj(c, alpha) {
    this.objet.visible = !c.estKO && !(c.invincibilite > 0 && Math.floor(c.invincibilite / 5) % 2 === 1);
    this.objet.position.set(
      c.xPrecedent + (c.x - c.xPrecedent) * alpha,
      c.yPrecedent + (c.y - c.yPrecedent) * alpha,
      0,
    );
    this.rotation.rotation.y = (c.sens > 0 ? -0.35 : Math.PI + 0.35) + rotationDe(c, 'tour');

    this.bulle.visible = c.etat === 'garde';
    if (this.bulle.visible) {
      this.bulle.material.color.set([0xff4d5e, 0xffc93c, 0x3cc8ff][Math.min(c.bouclier, 3) - 1]);
      this.bulle.scale.setScalar(0.75 + c.bouclier * 0.09);
    }

    const voulue = poseDe(c);
    // Fondu court entre deux animations ; les attaques restent nettes.
    this.pose = this.pose ? interpoler(this.pose, voulue, c.etat === 'attaque' ? 0.8 : 0.35) : voulue;
    const p = this.pose;
    this.bassin.position.set(p.avance, p.bassin, 0);
    this.pivot.rotation.z = -p.bascule * DEG - rotationDe(c, 'salto');
    this.buste.rotation.z = -p.buste * DEG;
    this.tete.rotation.z = -p.tete * DEG;
    for (const cote of ['G', 'D']) {
      this[`epaule${cote}`].rotation.z = p[`epaule${cote}`] * DEG;
      this[`coude${cote}`].rotation.z = p[`coude${cote}`] * DEG;
      this[`hanche${cote}`].rotation.z = p[`hanche${cote}`] * DEG;
      this[`genou${cote}`].rotation.z = -p[`genou${cote}`] * DEG;
    }

    // Un smash en charge scintille et tremble.
    const charge = c.action?.charge ?? 0;
    const enCharge = charge > 0 && c.action.image < c.attaqueEnCours.duree.preparation;
    if (enCharge) this.objet.position.x += Math.sin(charge * 2.4) * 0.04;
    const lueur = enCharge && charge % 10 < 5 ? 0.25 + charge / 200 : 0;
    const intensite = Math.max(this.flashRestant > 0 ? this.flashRestant / 8 : 0, lueur);
    for (const materiau of [this.corps, this.detail]) materiau.emissive.setScalar(intensite);
    if (this.flashRestant > 0) this.flashRestant -= 0.5;
  }
}
