// Particules, éclairs d'impact et affichage des zones (touche H).
import * as THREE from 'three';
import { CORPS } from '../data/config.js';
import { zonesActives } from '../sim/combat.js';

export class Effets {
  constructor(scene) {
    this.scene = scene;
    this.elements = []; // { maille, vie, duree, vx, vy, grossit }
    this.cube = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.nuage = new THREE.IcosahedronGeometry(1, 1);
    this.anneau = new THREE.RingGeometry(0.7, 1, 32);
    this.disque = new THREE.CircleGeometry(1, 8);
    this.zonesVisibles = false;
    this.zones = [];
  }

  ajouter(geometrie, couleur, x, y, z, options) {
    const materiau = new THREE.MeshBasicMaterial({ color: couleur, transparent: true, depthWrite: false });
    const maille = new THREE.Mesh(geometrie, materiau);
    maille.position.set(x, y, z);
    this.scene.add(maille);
    this.elements.push({ maille, vie: 0, vx: 0, vy: 0, gravite: 0, grossit: 0, taille: 1, ...options });
    maille.scale.setScalar(options.taille ?? 1);
  }

  gerbe(x, y, nombre, couleur, vitesse, angleCentral = 0, ouverture = Math.PI * 2) {
    for (let i = 0; i < nombre; i += 1) {
      const angle = angleCentral + (Math.random() - 0.5) * ouverture;
      const v = vitesse * (0.4 + Math.random() * 0.6);
      this.ajouter(this.cube, couleur, x, y, 0.3 + Math.random() * 0.4, {
        duree: 0.25 + Math.random() * 0.3,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        gravite: 14,
      });
    }
  }

  // Bouffées de poussière soulevées derrière le coureur.
  poussiere(x, y, sens, echelle = 1) {
    for (let i = 0; i < 14; i += 1) {
      const t = i / 14;
      this.ajouter(this.nuage, i % 3 ? 0xe8d8b8 : 0xbfa985, x - sens * (0.1 + t * 0.9), y + 0.1 + Math.random() * 0.25,
        (Math.random() - 0.5) * 1.2, {
          duree: 0.35 + Math.random() * 0.35,
          taille: (0.2 + Math.random() * 0.28) * echelle,
          grossit: 0.6,
          opacite: 0.85,
          vx: -sens * (1 + Math.random() * 3.5),
          vy: 0.4 + Math.random() * 1.8,
          gravite: 2,
        });
    }
  }

  reagir(evenement) {
    const { type, x, y } = evenement;
    if (type === 'coup') {
      const taille = 0.35 + evenement.force * 0.03;
      this.ajouter(this.disque, 0xffffff, x, y, 0.8, { duree: 0.1, taille, grossit: 3 });
      this.ajouter(this.anneau, 0xffd34d, x, y, 0.75, { duree: 0.25, taille: taille * 0.8, grossit: 8 });
      this.gerbe(x, y, 8 + Math.round(evenement.force), 0xffb13b, 5 + evenement.force * 0.4,
        evenement.sens > 0 ? 0.6 : Math.PI - 0.6, 2);
    } else if (type === 'sprint') {
      this.poussiere(x, y, evenement.sens);
    } else if (type === 'roulade') {
      this.poussiere(x, y, evenement.sens, 0.55);
    } else if (type === 'bouclier') {
      this.ajouter(this.anneau, 0x3cc8ff, x, y, 0.9, { duree: 0.25, taille: 0.4, grossit: 5 });
      this.gerbe(x, y, 6, 0x8ff0ff, 6);
    } else if (type === 'brisure') {
      this.ajouter(this.anneau, 0xff4d5e, x, y, 0.9, { duree: 0.5, taille: 0.8, grossit: 9 });
      this.gerbe(x, y, 30, 0x3cc8ff, 12);
    } else if (type === 'saisie') {
      this.ajouter(this.anneau, 0xffffff, x, y, 0.9, { duree: 0.2, taille: 0.7, grossit: -2 });
    } else if (type === 'ko') {
      const cx = THREE.MathUtils.clamp(x, -15, 15);
      const cy = THREE.MathUtils.clamp(y, -7, 11);
      this.ajouter(this.anneau, 0xff5d73, cx, cy, 1, { duree: 0.6, taille: 1, grossit: 12 });
      this.gerbe(cx, cy, 45, 0xff5d73, 18);
    } else if (type === 'reapparition') {
      this.ajouter(this.anneau, 0x8ff0ff, x, y, 0.5, { duree: 0.5, taille: 0.5, grossit: 4 });
    } else if (type === 'doubleSaut') {
      this.gerbe(x, y, 8, 0x8ff0ff, 4, -Math.PI / 2, 2.4);
    } else if (type === 'atterrissage') {
      this.gerbe(x, y + 0.05, 6, 0xd9dcef, 3, Math.PI / 2, 2.8);
    }
  }

  maj(dt, combattants) {
    this.elements = this.elements.filter((e) => {
      e.vie += dt;
      if (e.vie >= e.duree) {
        this.scene.remove(e.maille);
        e.maille.material.dispose();
        return false;
      }
      e.vy -= e.gravite * dt;
      e.maille.position.x += e.vx * dt;
      e.maille.position.y += e.vy * dt;
      if (e.grossit) e.maille.scale.addScalar(e.grossit * dt);
      e.maille.material.opacity = (e.opacite ?? 1) * (1 - e.vie / e.duree);
      return true;
    });
    this.majZones(combattants);
  }

  majZones(combattants) {
    for (const maille of this.zones) {
      this.scene.remove(maille);
      maille.geometry.dispose();
      maille.material.dispose();
    }
    this.zones = [];
    if (!this.zonesVisibles) return;

    const filaire = (geometrie, couleur, x, y) => {
      const materiau = new THREE.MeshBasicMaterial({ color: couleur, wireframe: true, depthTest: false });
      const maille = new THREE.Mesh(geometrie, materiau);
      maille.position.set(x, y, 0);
      this.scene.add(maille);
      this.zones.push(maille);
    };
    for (const c of combattants) {
      if (c.estKO) continue;
      const capsule = new THREE.CapsuleGeometry(CORPS.rayon, CORPS.hauteur - 2 * CORPS.rayon, 3, 8);
      filaire(capsule, 0x55ff88, c.x, c.y + CORPS.hauteur / 2);
      for (const zone of zonesActives(c)) filaire(new THREE.SphereGeometry(zone.rayon, 10, 8), 0xff3355, zone.x, zone.y);
    }
  }
}
