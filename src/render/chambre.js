// Tout ce qui accompagne les nuits d'Échalas : Édredon, son oie ; son traversin, sa brioche, son bol de lait, sa basket ; la bulle
// de sa sieste ; l'étoile de son Grand Réveil, et le « 100 % » de son Smash Final. Rien ici ne décide : tout suit la simulation
// (projectiles, jauge, coup en cours) ou la mise en scène. Ses plumes et ses miettes sont dans plumes.js, son corps dans echalas.js.
// Mêmes traits et mêmes aplats que lui. Dans une animation, `nuit` nomme ce qui l'accompagne, `brandit` ce qu'il a en main.
import * as THREE from 'three';
import { Boudin, EPAIS, ecriteau, rayures, souder } from './cerne.js';
import { outillage } from './costumes.js';
import { basket } from './echalas.js';
import { portion, sceneDe } from './mouvement.js';
import { courbe } from './vegetal.js';

const { clamp, lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sort = (i, k = 0) => { const s = Math.sin(i * 73.3 + k * 191.9) * 31415.9265; return s - Math.floor(s); };
const TIRS = ['pantoufle', 'brioche', 'miette'];
const PAR_TIR = 3; // combien de chaque on voit à la fois
const POINGS = 16;
const OIE = 0.8; // dans ses scènes : elle lui arrive à la taille
const BIAIS = 0.35; // l'oie aussi se tient de trois quarts
const rebond = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2); // dépasse, puis se cale

// Une étoile à pointes inégales, comme derrière une onomatopée.
function etoile(pointes, creux) {
  const forme = new THREE.Shape();
  for (let i = 0; i < pointes * 2; i += 1) {
    const a = (i / (pointes * 2)) * TOUR;
    const r = i % 2 ? creux : 0.84 + 0.16 * sort(i);
    forme[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(forme);
}

// Le fond du Smash Final : la nuit, déchirée de grands rayons plats.
const rayonnement = (couleur) => new THREE.ShaderMaterial({
  uniforms: { force: { value: 0 }, temps: { value: 0 }, teinte: { value: new THREE.Color(couleur) } },
  vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float force; uniform float temps; uniform vec3 teinte; varying vec2 vLieu;
    void main() {
      vec2 p = vLieu * vec2(2.0, 1.0);
      float a = atan(p.y, p.x) / 6.28318 * 18.0 + temps * 0.35;
      float clair = step(0.5, fract(a));
      float d = length(p);
      vec3 nuit = mix(vec3(0.05, 0.05, 0.17), vec3(0.10, 0.09, 0.30), clair);
      nuit = mix(teinte * mix(0.62, 0.95, clair), nuit, smoothstep(0.18, 0.95, d));
      gl_FragColor = vec4(nuit, force * (1.0 - smoothstep(1.05, 1.9, d)));
    }`,
  transparent: true, depthWrite: false,
});

export class Chambre {
  constructor(vue, apparence) {
    this.vue = vue;
    this.eclat = new THREE.Color(apparence.eclat);
    this.temps = 0;
    this.frappe = null; // le coup dont l'impact a déjà été montré (plumes.js)
    // Ce que lui prête le combat en cours (partie.js) ; dans une vitrine, il n'y a rien.
    this.tirs = () => [];
    const o = this.o = outillage();
    const m = this.m = {
      plume: o.toon(0xffffff), gris: o.toon(0xd5dcef), bec: o.toon(0xffa62b), noir: o.toon(0x17131a), blanc: o.toon(0xfff8ea), toile: rayures(o.toon, 0xffffff, apparence.accent, 7),
      mie: o.toon(0xe79a3f), dore: o.toon(0xffd083), sucre: o.toon(0xfff6e0), faience: o.toon(0x8fd6ea), lait: o.toon(0xfffdf4), cuir: o.toon(0x2e2833), accent: o.toon(apparence.accent), peau: o.toon(apparence.couleur),
    };
    // `taille` : ce que mesurera à l'écran un mètre de ce dessin ; son trait garde ainsi l'épaisseur des autres.
    const lot = (dessiner, taille = 1) => {
      const g = new THREE.Group();
      dessiner(g);
      souder(g, EPAIS / taille);
      return g;
    };
    const { forme, bille, tube } = o;
    const brioche = (g) => {
      bille(1, m.mie, g, 0, -0.1, 0).scale.set(1, 0.72, 1);
      bille(0.72, m.dore, g, 0, 0.32, 0).scale.set(1, 0.68, 1);
      bille(0.4, m.mie, g, 0, 0.86, 0);
      for (let i = 0; i < 9; i += 1) bille(0.09, m.sucre, g, Math.cos(i * 2.4) * (0.35 + 0.3 * sort(i)), 0.68 - 0.16 * sort(i), Math.sin(i * 2.4) * (0.35 + 0.3 * sort(i)));
    };
    const pantoufle = (g) => {
      const pied = new THREE.Group();
      basket(o, m, pied);
      for (const piece of [...pied.children]) { piece.position.x -= 0.06; piece.position.multiplyScalar(8); piece.scale.multiplyScalar(8); g.add(piece); }
    };
    const dessins = { brioche, pantoufle, miette: (g) => { bille(0.8, m.dore, g, 0, 0, 0).scale.set(1.2, 0.8, 1); bille(0.45, m.mie, g, 0.6, 0.3, 0.2); } };
    this.vols = Object.fromEntries(TIRS.map((genre) => [genre, Array.from({ length: PAR_TIR }, () => lot(dessins[genre], 0.2))]));

    // Ce qu'il a en main.
    this.mains = {
      traversin: lot((g) => {
        const sac = forme(new THREE.CapsuleGeometry(0.19, 0.78, 8, 20), m.toile, g, 0, -0.52, 0);
        sac.scale.z = 0.86;
        for (const y of [-0.02, -1.02]) bille(0.07, m.blanc, g, 0, y, 0);
      }),
      brioche: lot((g) => { const centre = new THREE.Group(); brioche(centre); for (const piece of [...centre.children]) { piece.position.multiplyScalar(0.2); piece.scale.multiplyScalar(0.2); g.add(piece); } }),
      bol: lot((g) => {
        forme(new THREE.SphereGeometry(0.33, 26, 12, 0, TOUR, Math.PI / 2, Math.PI / 2), m.faience, g);
        forme(new THREE.TorusGeometry(0.325, 0.024, 8, 30), m.blanc, g).rotation.x = Math.PI / 2;
        forme(new THREE.CylinderGeometry(0.31, 0.31, 0.01, 26), m.lait, g, 0, -0.03, 0, false);
        tube(0.13, 0.16, 0.06, m.faience, g, 0, -0.34, 0);
      }),
    };
    this.mains.brioche.position.y = -0.12;
    for (const nom of ['traversin', 'brioche']) vue.extremites.gantD.add(this.mains[nom]);

    this.creerOie(o, m, lot);
    this.creerNuit(o, m);
    this.objets = [...Object.values(this.vols).flat(), this.mains.bol, this.oie, ...this.cou.mailles, this.bulle, ...this.zzz, this.astre, this.bord, this.cent, this.dixieme, this.nuit, ...this.poings];
  }

  // Édredon : un œuf de plumes, un cou élastique, un bec, et l'air de ne pas approuver.
  creerOie({ forme, bille, groupe }, m, lot) {
    this.oie = lot((g) => {
      bille(0.32, m.plume, g, 0, 0.36, 0).scale.set(1.3, 0.96, 0.95);
      const queue = forme(new THREE.ConeGeometry(0.15, 0.3, 10), m.plume, g, -0.42, 0.5, 0);
      queue.rotation.z = 1;
      for (const z of [-1, 1]) {
        forme(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 8), m.bec, g, 0.02, 0.06, z * 0.12);
        bille(0.085, m.bec, g, 0.07, 0.015, z * 0.12).scale.set(1.25, 0.3, 1);
        const aile = this[z < 0 ? 'aileG' : 'aileD'] = groupe(g, 0.08, 0.5, z * 0.27);
        const plume = bille(0.22, m.gris, aile, -0.16, -0.08, 0);
        plume.scale.set(1.25, 0.72, 0.3);
      }
      this.tete = groupe(g);
      bille(0.14, m.plume, this.tete, 0, 0, 0).scale.set(1.08, 1, 0.94);
      for (const z of [-1, 1]) {
        bille(0.045, m.blanc, this.tete, 0.075, 0.055, z * 0.082);
        bille(0.024, m.noir, this.tete, 0.108, 0.055, z * 0.094);
        const sourcil = forme(new THREE.CapsuleGeometry(0.012, 0.07, 4, 8), m.noir, this.tete, 0.09, 0.118, z * 0.08, false);
        sourcil.rotation.z = -1.15;
      }
      // Un petit nœud, assorti à la lampe de son protégé.
      for (const z of [-1, 1]) forme(new THREE.ConeGeometry(0.05, 0.1, 8), m.accent, this.tete, 0.02, -0.15, z * 0.055).rotation.x = -z * Math.PI / 2;
      for (const [nom, signe] of [['haut', 1], ['bas', -1]]) {
        const g2 = this[`bec${nom}`] = groupe(this.tete, 0.11, -0.012, 0);
        const bec = forme(new THREE.SphereGeometry(0.075, 14, 8), m.bec, g2, 0.075, signe * 0.014, 0);
        bec.scale.set(1.45, signe > 0 ? 0.42 : 0.28, 0.85);
      }
    });
    this.cou = new Boudin(14, 12, m.plume);
  }

  creerNuit({ forme, bille, groupe }, m) {
    const plat = (couleur, opacity = 1) => new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.bulle = new THREE.Group();
    const peau = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), plat(0xbfe8ff, 0.5));
    const trait = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.05, 40), plat(0x17131a));
    const reflet = new THREE.Mesh(new THREE.CircleGeometry(0.2, 18), plat(0xffffff, 0.95));
    reflet.position.set(-0.38, 0.42, 0.92);
    reflet.scale.set(1, 0.6, 1);
    reflet.rotation.z = 0.7;
    this.bulle.add(peau, trait, reflet);
    this.zzz = [0, 1, 2].map(() => ecriteau('Z', 0xbfe0ff, { large: 1 }));
    // L'étoile du Grand Réveil, et son bord noir : deux aplats derrière lui.
    const forme14 = etoile(13, 0.56);
    this.astre = new THREE.Mesh(forme14, plat(this.eclat, 0.85));
    this.bord = new THREE.Mesh(forme14, plat(0x17131a, 0.85));
    [this.bord.renderOrder, this.astre.renderOrder] = [-1, 0];
    this.cent = ecriteau('100 %', 0xffc62e, { large: 3.2 });
    this.dixieme = ecriteau('0,1 %', 0xbfe0ff, { large: 2.8 });
    this.nuit = new THREE.Mesh(new THREE.PlaneGeometry(64, 32), rayonnement(this.eclat));
    this.nuit.renderOrder = -3;
    // La rafale : des poings géants, tous pareils, dessinés en deux fois (le plein, puis le trait).
    const poing = groupe(new THREE.Group());
    bille(0.3, m.peau, poing, 0, 0, 0).scale.set(1, 1, 0.9);
    for (let i = 0; i < 4; i += 1) bille(0.11, m.peau, poing, 0.24, 0.17 - i * 0.115, 0.02).scale.set(1, 0.8, 1.9);
    forme(new THREE.CylinderGeometry(0.2, 0.26, 0.16, 16).rotateZ(Math.PI / 2), m.accent, poing, -0.3, 0, 0);
    souder(poing);
    this.poings = poing.children.map(({ geometry, material }) => {
      const serie = new THREE.InstancedMesh(geometry, material, POINGS);
      serie.frustumCulled = false;
      return serie;
    });
  }

  // `lieu` : où la vue dessine le combattant ; `h` : secondes écoulées.
  maj(c, attaque, lieu, visible, alpha, h) {
    this.temps += h;
    for (const o of this.objets) o.visible = false;
    for (const o of Object.values(this.mains)) o.visible = false;
    const scene = sceneDe(c);
    const animation = scene ?? (attaque && c.moveset.animations[attaque.animation]);
    const image = scene ? c.imageEtat : attaque ? Math.max(0, c.action.image - 1 + alpha) : 0;
    this.majTirs(alpha);
    if (visible && !c.estKO) {
      this.majMains(animation, attaque, scene, image);
      this.majSommeil(c, attaque, scene, image);
      if (attaque?.oie) this.majMorsure(c, attaque, image, lieu);
      if (scene) this.jouer(scene, image, lieu);
      if (c.eveille > 0 || attaque?.traverse) this.briller(lieu, 1.25, 1);
    }
    this.majFinal(c, attaque, image, lieu);
  }

  majTirs(alpha) {
    const places = Object.fromEntries(TIRS.map((genre) => [genre, 0]));
    let partie = false; // sa basket droite : au pied, ou en vol
    for (const p of this.tirs()) {
      const { genre, ramasse } = p.tir;
      const objet = this.vols[genre]?.[places[genre]];
      if (!objet) continue;
      places[genre] += 1;
      partie ||= genre === 'pantoufle';
      const [x, y] = [lerp(p.xPrecedent, p.x, alpha), lerp(p.yPrecedent, p.y, alpha)];
      const parTerre = p.pose > 0;
      objet.visible = !(ramasse && ramasse.duree - p.pose < 70 && Math.floor(p.pose / 5) % 2); // sur le point de disparaître, elle clignote
      const saute = parTerre ? 0.04 * Math.abs(Math.sin(this.temps * 5)) : 0;
      objet.position.set(x, y + saute, 0.08);
      objet.scale.setScalar(p.rayon * (genre === 'pantoufle' ? 0.82 : 1.05) * (parTerre ? 1 + 0.05 * Math.sin(this.temps * 10) : 1));
      if (genre === 'pantoufle') objet.rotation.set(0, p.sens > 0 ? -BIAIS : Math.PI + BIAIS, 0.16 * Math.sin(this.temps * 30));
      else objet.rotation.set(0, parTerre ? this.temps : 0, parTerre ? 0 : -p.sens * p.age * 0.2);
    }
    const { chaussonD } = this.vue.dormeur;
    chaussonD.visible = !partie;
  }

  majMains(animation, attaque, scene, image) {
    const nom = animation?.brandit;
    if (!nom) return;
    const { preparation = 0, active = 0, recuperation = 0 } = attaque?.duree ?? {};
    if (nom === 'brioche' && image >= preparation) return; // elle est partie
    const la = scene ? portion(image, 18, 30) : portion(image, 0, 6) * (1 - portion(image, preparation + active + recuperation * 0.6, preparation + active + recuperation * 0.95));
    const objet = this.mains[nom];
    objet.visible = la > 0.02;
    objet.scale.setScalar(Math.max(0.01, rebond(la)) * (nom === 'bol' && scene ? 1.7 : 1));
    if (nom !== 'bol') return;
    // Entre ses deux mains, et qui se penche à chaque gorgée.
    const { gantG, gantD } = this.vue.extremites;
    const [g, d] = [gantG, gantD].map((main) => main.getWorldPosition(V()));
    const boit = scene ? portion(image, 50, 64) * (1 - portion(image, 122, 136)) : portion(image, 6, 16) * (1 - portion(image, preparation, preparation + 6));
    objet.position.copy(g).add(d).multiplyScalar(0.5);
    objet.position.y += scene ? 0.02 : 0.06;
    objet.rotation.set(0, 0, (this.vue.objet.position.x < objet.position.x ? 1 : -1) * boit * (0.75 + 0.06 * Math.sin(this.temps * 16)));
  }

  // Sa bulle grossit tant qu'il dort, de plus en plus près d'éclater ; des Z s'en échappent. Quand il pique du nez, debout, elle est petite.
  majSommeil(c, attaque, scene, image) {
    const sieste = attaque?.recolte ? portion(image, 6, 14) : 0;
    const assoupi = !sieste && !scene && !attaque && c.etat === 'repos' && this.vue.dormeur.humeur === 'dort';
    if (!sieste && !assoupi) return;
    const nez = this.vue.dormeur.nez.getWorldPosition(V());
    const souffle = 0.5 + 0.5 * Math.sin(this.temps * (sieste ? 5 : 2.2));
    const rayon = sieste ? sieste * (0.13 + 0.3 * (c.jauge / 100)) * (1 + 0.1 * souffle) : 0.02 + 0.055 * souffle;
    this.bulle.visible = true;
    this.bulle.position.set(nez.x + c.sens * rayon * 0.9, nez.y - rayon * 0.15, nez.z + 0.06 + rayon * 0.3);
    this.bulle.scale.setScalar(rayon);
    this.zzz.forEach((z, i) => {
      const t = (this.temps * (sieste ? 0.75 : 0.38) + i / 3) % 1;
      z.visible = true;
      z.position.set(nez.x + c.sens * (0.3 + 0.5 * t) + 0.08 * Math.sin(t * 9 + i), nez.y + 0.3 + t * 0.9, 0.3);
      z.scale.setScalar((sieste ? 0.34 : 0.2) * (0.4 + 0.9 * t) * (sieste || 1));
      z.rotation.z = -0.2 * c.sens + 0.25 * Math.sin(t * 7 + i);
      z.material.opacity = Math.sin(t * Math.PI) * (z.material.map ? 1 : 0);
    });
  }

  // L'oie : où sont ses pattes, et où va sa tête, comptée depuis ses pattes. `bec` : 0 fermé, 1 grand ouvert.
  poserOie(x, y, sens, { taille = 1, tete = V(0.34, 0.95, 0), bec = 0, ailes = 0, tasse = 1, z = -0.28 } = {}) {
    if (taille < 0.02) return;
    const { oie, cou } = this;
    oie.visible = true;
    cou.visible = true;
    oie.position.set(x, y, z);
    oie.rotation.y = sens > 0 ? -BIAIS : Math.PI + BIAIS;
    oie.scale.set(taille / Math.sqrt(tasse), taille * tasse, taille / Math.sqrt(tasse));
    this.tete.position.copy(tete);
    this.tete.rotation.z = tete.y > 1.3 ? 1.1 : -0.06;
    this.bechaut.rotation.z = bec * 0.55;
    this.becbas.rotation.z = -bec * 0.6;
    this.aileG.rotation.set(-ailes, 0, 0);
    this.aileD.rotation.set(ailes, 0, 0);
    oie.updateMatrixWorld(true);
    const long = tete.y - 0.5;
    const ondule = Math.min(0.22, long * 0.08);
    const points = courbe([V(0.2, 0.42, 0), V(0.36, 0.5 + long * 0.28, 0), V(lerp(0.36, tete.x, 0.5) - ondule, 0.5 + long * 0.65, 0), tete.clone().add(V(0, -0.02, 0))], 14).map((p) => oie.localToWorld(p));
    cou.poser(points, (t) => taille * lerp(0.125, 0.075, Math.min(1, t * 1.8)), V(0, 0, 1));
  }

  // Smash haut : elle surgit derrière lui, et son cou se détend jusqu'à la zone de frappe.
  majMorsure(c, { duree: { preparation, active, recuperation }, zone, zoneFin }, image, { x, y }) {
    const fin = preparation + active;
    const la = rebond(clamp(image / 8, 0, 1)) * (1 - portion(image, fin + recuperation * 0.55, fin + recuperation * 0.9));
    const tendu = portion(image, preparation - 3, preparation + 1) * (1 - portion(image, fin, fin + 12));
    const t = clamp((image - preparation) / Math.max(1, active - 1), 0, 1);
    const [px, taille] = [x - c.sens * 0.5, 1.2];
    const but = V((zone.x + 0.5) / taille, (lerp(zone.y, zoneFin.y, t) - 0.12) / taille, 0);
    const charge = (c.action.charge ?? 0) / 90;
    const repli = V(0.3 + 0.03 * Math.sin(this.temps * 50) * charge, 0.78 - 0.14 * portion(image, 4, preparation - 3), 0);
    const mord = image >= preparation + active * 0.55;
    this.poserOie(px, y, c.sens, { taille: la * taille, tete: repli.lerp(but, tendu), bec: image < preparation - 3 ? 0.25 + charge * 0.5 : mord ? 0.1 : 1, ailes: tendu * (0.9 + 0.35 * Math.sin(this.temps * 44)), tasse: 1 - 0.18 * portion(image, 2, preparation - 3) * (1 - tendu) });
  }

  briller({ x, y }, taille, force) {
    const cran = Math.floor(this.temps * 12); // elle tressaute, comme dessinée douze fois par seconde
    const grand = taille * (1 + 0.1 * sort(cran)) * force;
    for (const [aplat, k, z] of [[this.bord, 1.07, -0.74], [this.astre, 1, -0.7]]) {
      aplat.visible = grand > 0.02;
      aplat.position.set(x, y + 1.02, z);
      aplat.scale.set(grand * k, grand * 1.12 * k, 1);
      aplat.rotation.z = Math.floor(sort(cran, 1) * 13) * (TOUR / 26);
    }
  }

  ecrire(panneau, x, y, z, hauteur, force = 1, penche = 0) {
    panneau.visible = hauteur > 0.02 && force > 0;
    panneau.position.set(x, y, z);
    panneau.scale.setScalar(hauteur);
    panneau.rotation.z = penche;
    panneau.material.opacity = panneau.material.map ? force : 0;
  }

  // Son entrée et ses victoires. Édredon n'est jamais loin.
  jouer({ nuit }, t, { x, y }) {
    const respire = 1 + 0.03 * Math.sin(this.temps * 4);
    if (nuit === 'glissade') {
      // Elle l'attend, il lui tombe dessus.
      const ecrase = portion(t, 44, 48) * (1 - portion(t, 62, 70));
      const part = portion(t, 88, 104);
      this.poserOie(x + 0.55 + part * 0.2, y, -1, { taille: OIE * (1 - part), tasse: (1 - 0.55 * ecrase) * respire, bec: ecrase, ailes: 0.9 * ecrase + 0.6 * portion(t, 62, 70) * (1 - portion(t, 84, 90)), tete: V(0.34, 0.95 - 0.1 * ecrase, 0) });
      return;
    }
    const cote = nuit === 'festin' ? 1 : -1;
    const lape = nuit === 'festin' ? 0.5 + 0.5 * Math.sin(this.temps * 7) : 0;
    this.poserOie(x + cote * 0.95, y, -cote, { taille: OIE * rebond(clamp(t / 16, 0, 1)), tasse: respire, bec: lape * 0.7 * portion(t, 120, 134), ailes: nuit === 'eclair' ? 0.7 * portion(t, 34, 40) * (1 - portion(t, 104, 116)) : 0, tete: V(0.34, 0.95 + 0.05 * lape, 0) });
    if (nuit === 'affiche') this.ecrire(this.dixieme, x + 0.1, y + 2.55, 0.1, 0.62 * rebond(clamp((t - 26) / 14, 0, 1)), 1, 0.05 * Math.sin(this.temps * 2));
    if (nuit === 'eclair') {
      const force = portion(t, 34, 40) * (1 - portion(t, 104, 122));
      this.briller({ x, y }, 1.5 * force, 1);
      if (t > 124) this.ecrire(this.dixieme, x, y + 2.5, 0.1, 0.5 * rebond(clamp((t - 124) / 14, 0, 1)));
    }
  }

  // Le doigt levé, le chiffre qui claque, la rafale ; puis tout part, et il ne reste que 0,1 %.
  majFinal(c, attaque, image, { x, y }) {
    const { preparation = 0, active = 0, recuperation = 0 } = attaque?.duree ?? {};
    const fin = preparation + active;
    const acte = attaque?.nuit;
    const ciel = acte === 'cent' ? portion(image, 4, 26) : acte === 'centFin' ? 1 - portion(image, fin + 8, fin + 30) : 0;
    const { force, temps } = this.nuit.material.uniforms;
    force.value = ciel * 0.96;
    temps.value = this.temps;
    if (ciel <= 0 && acte !== 'centFin') return;
    this.nuit.visible = ciel > 0;
    this.nuit.position.set(x, y + 3, -12);
    const tremble = acte === 'cent' && image < preparation ? 0 : 0.05 * Math.sin(this.temps * 60);
    // Dans son dos, devant les plateformes et les poings : il se lit partout dans l'arène, même sous les bandes de cinéma.
    if (acte === 'cent') this.ecrire(this.cent, x - c.sens * 1.15 + tremble, y + 2.3, 1.9, 0.62 * rebond(clamp((image - 26) / 12, 0, 1)), 1, -0.06);
    else if (ciel > 0) this.ecrire(this.cent, x - c.sens * 1.15 + tremble, y + 2.3, 1.9, 0.62 + 0.3 * portion(image, 0, fin) - 0.2 * portion(image, fin, fin + 30), ciel, -0.06);
    if (acte === 'centFin' && image > fin + 26) this.ecrire(this.dixieme, x, y + 2.5, 0.2, 0.5 * rebond(clamp((image - fin - 26) / 12, 0, 1)), 1 - portion(image, fin + recuperation - 8, fin + recuperation));
    if (ciel > 0) this.briller({ x, y }, acte === 'cent' ? 1.9 : 2.4, ciel);
    if (acte === 'cent' && image >= preparation) this.majRafale(c, image - preparation, x, y);
  }

  // Chaque poing jaillit de lui, grossit, disparaît, et renaît ailleurs : à gauche, à droite, jamais devant son visage.
  majRafale(c, t, x, y) {
    const [matrice, lieu, tourne, taille] = [new THREE.Matrix4(), V(), new THREE.Quaternion(), V()];
    for (let i = 0; i < POINGS; i += 1) {
      const age = (t + i * (9 / POINGS)) / 9;
      const [salve, k] = [Math.floor(age), age % 1];
      const a = (i % 2) * Math.PI + (sort(salve * 31 + i) - 0.5) * 1.5;
      const loin = lerp(1.1, 2.8 + 4.2 * sort(salve * 17 + i, 2), 1 - (1 - k) ** 2);
      lieu.set(x + Math.cos(a) * loin, y + 1.5 + Math.sin(a) * loin * 0.72, 0.3 + sort(i, 4) * 0.6);
      const g = (t < 2 ? 0.2 : 1) * (0.9 + 0.9 * k) * (k > 0.88 ? 0.3 : 1);
      matrice.compose(lieu, tourne.setFromAxisAngle(V(0, 0, 1), a), taille.setScalar(g));
      for (const serie of this.poings) serie.setMatrixAt(i, matrice);
    }
    for (const serie of this.poings) {
      serie.visible = true;
      serie.instanceMatrix.needsUpdate = true;
    }
  }

  detruire() {
    const vus = new Set();
    for (const objet of [...this.objets, ...Object.values(this.mains)]) {
      objet.traverse(({ geometry, material }) => { if (geometry) vus.add(geometry).add(material); });
      if (objet.isInstancedMesh) objet.dispose();
    }
    for (const ressource of vus) {
      ressource.map?.dispose();
      ressource.dispose();
    }
  }
}
