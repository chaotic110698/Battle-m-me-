// Pose un vrai squelette (dos souple, clavicules, coudes, chevilles, orteils) sur la pose du jeu.
// Le jeu décide où sont les poings, les pieds et la lame : ils y restent exactement. Ce fichier ne
// fait que trouver une attitude humaine qui y mène. Purement visuel.
import * as THREE from 'three';
import { OS } from '../data/squelette.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const DEG = Math.PI / 180;
const COTES = [['G', -1], ['D', 1]];
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const PORTEE = OS.bras + OS.avantBras;
// L'épée du modèle pointe vers +X, dessus vers +Y ; celle du jeu pointe vers −Y du poignet.
const VERS_LAME = new THREE.Quaternion().setFromAxisAngle(Z, -Math.PI / 2);

// Temporaires : ce calcul tourne à chaque image pour chaque combattant, il ne crée aucun objet.
const vec = () => new THREE.Vector3();
const quat = () => new THREE.Quaternion();
const matrice = new THREE.Matrix4();
const [axe1, axe2, axe3, ligne, bout] = [vec(), vec(), vec(), vec(), vec()];
const [haut, etape, poing, relatif, epaule, epauleJeu, coudeJeu, coude, pli, but, lame, pouce, guide, sens, glisse] = Array.from({ length: 15 }, vec);
const [hanche, hancheJeu, chevilleJeu, genou, pied, jambe] = Array.from({ length: 6 }, vec);
const [qTorse, qTete, qBassin, qMel, qTour, qHaut, qBas, qMain, qLibre, qVrille, qSemelle] = Array.from({ length: 11 }, quat);

// Orientation dont le premier axe suit `axe` et dont le deuxième penche vers `versLe`.
function repere(axe, versLe, cible) {
  axe1.copy(axe).normalize();
  axe3.crossVectors(axe1, versLe);
  if (axe3.lengthSq() < 1e-10) axe3.crossVectors(axe1, Math.abs(axe1.y) < 0.9 ? Y : X);
  axe3.normalize();
  axe2.crossVectors(axe3, axe1);
  return cible.setFromRotationMatrix(matrice.makeBasis(axe1, axe2, axe3));
}

const tourner = (axe, angle) => qTour.setFromAxisAngle(axe, angle);

// Garde la partie de `v` perpendiculaire à `axe` (unitaire).
const redresser = (v, axe) => v.addScaledVector(axe, -v.dot(axe));

// Plie deux segments l1 et l2 de `depart` vers `cible`, du côté de `cote`.
// Écrit `coudeOuGenou`, `pli` (côté de pliure) et `bout` (extrémité atteinte).
function plier(depart, cible, l1, l2, cote, coudeOuGenou) {
  ligne.subVectors(cible, depart);
  const distance = Math.max(ligne.length(), 1e-4);
  ligne.divideScalar(distance);
  redresser(pli.copy(cote), ligne);
  if (pli.lengthSq() < 1e-8) redresser(pli.set(0.01, -1, 0.01), ligne);
  pli.normalize();
  const d = clamp(distance, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995);
  const x = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  coudeOuGenou.copy(depart).addScaledVector(ligne, x).addScaledVector(pli, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
  bout.copy(depart).addScaledVector(ligne, d);
}

export class Posture {
  // `os` : articulations du modèle par nom, au repos sans rotation ; `infos` : mesures jointes au modèle.
  constructor(os, infos) {
    this.os = os;
    this.repos = Object.fromEntries(Object.entries(os).map(([nom, o]) => [nom, o.position.clone()]));
    this.q = Object.fromEntries(Object.keys(os).map((nom) => [nom, quat()])); // orientation dans le repère du corps
    this.inverse = new THREE.Matrix4();
    this.altitudes = { G: 0, D: 0 }; // hauteur de chaque pied au-dessus du sol
    const place = (nom) => {
      const p = vec();
      for (let o = os[nom]; o?.isBone; o = o.parent) p.add(o.position);
      return p;
    };
    // Repère au repos, inversé : `repere(voulu) × inverse` donne la rotation à appliquer à l'os.
    const inverse = (axe, versLe) => repere(axe, versLe, quat()).invert();
    const trait = (de, a) => vec().subVectors(place(a), place(de));
    this.membres = Object.fromEntries(COTES.map(([c, cote]) => {
      const main = infos.mains[c];
      const [bras, avant, cuisse, tibia, pointe] = [['bras', 'avant'], ['avant', 'main'], ['cuisse', 'tibia'], ['tibia', 'pied'], ['pied', 'orteils']].map(([a, b]) => trait(a + c, b + c));
      const pliBras = redresser(bras.clone(), trait(`bras${c}`, `main${c}`).normalize());
      const versPouce = vec().fromArray(main.pouce);
      return [c, {
        cote, bras, cuisse, pouce: versPouce,
        lBras: bras.length(), lAvant: avant.length(), lCuisse: cuisse.length(), lTibia: tibia.length(),
        lPoing: main.poing ?? 0.1,
        lPied: Math.hypot(pointe.x, pointe.z),
        lacet: Math.atan2(-pointe.z, pointe.x),
        cheville: place(`pied${c}`).y + infos.semelle,
        rBras: inverse(bras, pliBras), rAvant: inverse(avant, pliBras), rMain: inverse(avant, versPouce),
        rCuisse: inverse(cuisse, X), rTibia: inverse(tibia, X),
        // Main armée : direction de la lame et place de la poignée dans la main.
        rPrise: main.lame && inverse(vec().fromArray(main.lame), versPouce),
        prise: main.prise && vec().fromArray(main.prise),
      }];
    }));
    // Les jambes du modèle sont plus longues que celles du jeu ; debout, elles ne sont jamais tout à fait tendues.
    const { lCuisse, lTibia } = this.membres.D;
    this.echelle = ((lCuisse + lTibia) * 0.988) / (OS.bassin - 0.055);
  }

  // Donne à un os son orientation dans le repère du corps.
  orienter(nom, parent, q) {
    this.q[nom].copy(q);
    this.os[nom].quaternion.copy(this.q[parent]).invert().multiply(q);
  }

  // Mélange entre « suivre la direction sans tourner sur soi » et l'orientation complète : l'épaule et
  // la hanche restent lisses, la vrille se fait plus bas dans le membre.
  attenuer(parent, axe, direction, complet, part) {
    axe1.copy(axe).normalize().applyQuaternion(parent);
    axe2.copy(direction).normalize();
    return qLibre.setFromUnitVectors(axe1, axe2).multiply(parent).slerp(complet, part);
  }

  dansLeCorps(objet, cible) {
    return cible.setFromMatrixPosition(objet.matrixWorld).applyMatrix4(this.inverse);
  }

  // `vue` : squelette simple du jeu, déjà posé. `p` : la pose.
  // `etat` : { souffle, boule, course, auSol, membre, frappe } — ce qui nuance l'attitude.
  appliquer(vue, p, etat) {
    const { os, q, repos } = this;
    vue.rotation.updateMatrixWorld(true);
    this.inverse.copy(vue.rotation.matrixWorld).invert();
    const pivot = vue.pivot.quaternion;

    // Bassin : à la hauteur que demandent les jambes du modèle, il suit un peu la torsion.
    const { x: avance, y: bassinJeu } = vue.bassin.position;
    this.hauteur = this.membres.D.cheville - OS.bassin + (bassinJeu + OS.bassin - 0.055) * this.echelle;
    os.bassin.position.set(avance, this.hauteur, 0).applyQuaternion(pivot).add(vue.pivot.position);
    qBassin.copy(pivot).multiply(tourner(Y, p.torsion * 0.32 * DEG)).multiply(tourner(Z, -clamp(p.buste, -30, 45) * 0.16 * DEG));
    q.bassin.copy(qBassin);
    os.bassin.quaternion.copy(qBassin);

    // Le dos se courbe en trois étages.
    qTorse.copy(pivot).multiply(vue.buste.quaternion).multiply(vue.torse.quaternion).multiply(tourner(Z, etat.souffle * 0.022));
    this.orienter('dos1', 'bassin', qMel.slerpQuaternions(qBassin, qTorse, 0.3));
    this.orienter('dos2', 'dos1', qMel.slerpQuaternions(qBassin, qTorse, 0.64));
    this.orienter('torse', 'dos2', qTorse);

    // Le regard reste sur l'adversaire, sauf en roulade où le menton rentre.
    const suit = lerp(0.42, 1, etat.boule);
    qTete.copy(pivot).multiply(tourner(Y, p.torsion * 0.16 * DEG)).multiply(tourner(Z, (-p.buste * suit - p.tete * 0.85 - etat.souffle * 0.5) * DEG));
    this.orienter('cou', 'torse', qMel.slerpQuaternions(qTorse, qTete, 0.5));
    this.orienter('tete', 'cou', qTete);

    haut.copy(repos.torse).applyQuaternion(q.dos2)
      .add(etape.copy(repos.dos2).applyQuaternion(q.dos1))
      .add(etape.copy(repos.dos1).applyQuaternion(q.bassin)).add(os.bassin.position);
    for (const [c] of COTES) {
      this.poserBras(c, vue, etat);
      this.poserJambe(c, vue, etat);
    }
    // L'arme suit le poignet du jeu, jamais la main : la lame reste exactement sur ses zones de frappe.
    if (os.arme && vue.poignet) {
      matrice.extractRotation(vue.poignet.matrixWorld);
      qMain.setFromRotationMatrix(matrice).premultiply(qMel.setFromRotationMatrix(matrice.extractRotation(this.inverse))).multiply(VERS_LAME);
      this.orienter('arme', 'bassin', qMain);
      this.dansLeCorps(vue.poignet, but);
      os.arme.position.copy(but.sub(os.bassin.position).applyQuaternion(qMel.copy(q.bassin).invert()));
    }
  }

  poserBras(c, vue, etat) {
    const m = this.membres[c];
    const { os, q, repos } = this;
    const arme = Boolean(m.rPrise && vue.poignet);
    this.dansLeCorps(vue.extremites[`gant${c}`], poing);
    this.dansLeCorps(vue[`epaule${c}`], epauleJeu);
    this.dansLeCorps(vue[`coude${c}`], coudeJeu);
    // Le coude garde le côté de pliure du jeu.
    sens.subVectors(poing, epauleJeu).normalize();
    redresser(coudeJeu.sub(epauleJeu), sens);

    // Écart du poing : au centre quand il frappe ou protège le visage, à l'extérieur le long du corps.
    relatif.subVectors(poing, epauleJeu).applyQuaternion(qMel.copy(q.torse).invert());
    if (!arme) {
      const garde = smoothstep(relatif.x, 0.02, 0.3);
      const direct = smoothstep(relatif.x, 0.36, 0.58);
      const leve = smoothstep(relatif.y, 0.18, 0.5);
      const ecart = lerp(lerp(lerp(0.3, 0.125, garde), 0.05, direct), 0.17, leve);
      poing.z = m.cote * lerp(ecart, 0.2, etat.boule);
    }

    // La clavicule accompagne : elle avance avec un direct, se lève avec un bras levé.
    const avance = clamp(relatif.x / PORTEE, -0.5, 1) * 17 * DEG;
    const monte = (clamp(relatif.y / PORTEE, -0.2, 1) * 22 + etat.souffle * 0.7) * DEG;
    qMel.copy(q.torse).multiply(tourner(Y, m.cote * avance)).multiply(tourner(X, -m.cote * monte));
    this.orienter(`clavicule${c}`, 'torse', qMel);
    epaule.copy(repos[`bras${c}`]).applyQuaternion(qMel).add(etape.copy(repos[`clavicule${c}`]).applyQuaternion(q.torse)).add(haut);

    // Où doit aller le poignet. Avec une arme, c'est la lame qui commande l'orientation de la main.
    let l2 = m.lAvant;
    but.copy(poing);
    if (arme) {
      lame.set(0, -1, 0).transformDirection(vue.poignet.matrixWorld).transformDirection(this.inverse);
      pouce.set(1, 0, 0).transformDirection(vue.poignet.matrixWorld).transformDirection(this.inverse);
      repere(lame, pouce, qMain).multiply(m.rPrise);
      but.sub(etape.copy(m.prise).applyQuaternion(qMain));
    } else l2 += m.lPoing;

    // Un bras un peu court avance l'épaule plutôt que de manquer sa cible.
    const manque = but.distanceTo(epaule) - (m.lBras + l2) * 0.998;
    os[`bras${c}`].position.copy(repos[`bras${c}`]);
    if (manque > 0) {
      glisse.subVectors(but, epaule).setLength(Math.min(manque, 0.075));
      epaule.add(glisse);
      os[`bras${c}`].position.add(glisse.applyQuaternion(qMel.copy(q[`clavicule${c}`]).invert()));
    }
    // Coude : du côté du jeu, un peu ouvert et tiré vers le bas.
    guide.copy(coudeJeu).multiplyScalar(1.4);
    guide.add(etape.set(-0.02, -0.05, m.cote * lerp(0.075, 0.03, etat.boule)));
    plier(epaule, but, m.lBras, l2, guide, coude);

    sens.subVectors(coude, epaule);
    repere(sens, pli, qHaut).multiply(m.rBras);
    this.orienter(`bras${c}`, `clavicule${c}`, this.attenuer(q[`clavicule${c}`], m.bras, sens, qHaut, 0.4));
    this.orienter(`brasV${c}`, `bras${c}`, qHaut);
    sens.subVectors(bout, coude).normalize();
    repere(sens, pli, qBas).multiply(m.rAvant);
    this.orienter(`avant${c}`, `brasV${c}`, qBas);

    if (!arme) {
      // Pouce vers le visage en garde, paume vers le sol quand le poing part.
      const direct = smoothstep(but.distanceTo(epaule) / (m.lBras + l2), 0.72, 0.98) * smoothstep(sens.x, 0.2, 0.7);
      pouce.set(-sens.y * 1.1, lerp(1, 0.25, direct), -m.cote * lerp(0.55, 1.3, direct));
      repere(sens, pouce, qMain).multiply(m.rMain);
    }
    // L'avant-bras se vrille à mi-chemin entre le coude et la main.
    pouce.copy(m.pouce).applyQuaternion(qMain);
    repere(sens, pouce, qVrille).multiply(m.rMain).slerp(qBas, 0.5);
    this.orienter(`avantV${c}`, `avant${c}`, qVrille);
    this.orienter(`main${c}`, `avantV${c}`, qMain);
  }

  poserJambe(c, vue, etat) {
    const m = this.membres[c];
    const { os, q, repos, echelle } = this;
    const pivot = vue.pivot.quaternion;
    hanche.copy(repos[`cuisse${c}`]).applyQuaternion(q.bassin).add(os.bassin.position);

    // Cheville du jeu, agrandie autour de la hanche à la mesure des jambes du modèle.
    this.dansLeCorps(vue.extremites[`botte${c}`], chevilleJeu);
    this.dansLeCorps(vue[`hanche${c}`], hancheJeu);
    pied.subVectors(chevilleJeu, hancheJeu).applyQuaternion(qMel.copy(pivot).invert());
    const ecart = lerp(lerp(0.125, 0.07, etat.course), 0.1, etat.boule);
    but.set(vue.bassin.position.x + pied.x * echelle, this.hauteur + pied.y * echelle, m.cote * ecart)
      .applyQuaternion(pivot).add(vue.pivot.position);
    // Un coup de pied touche exactement là où le jeu le décide.
    const frappe = etat.membre === `botte${c}` ? etat.frappe : 0;
    but.x = lerp(but.x, chevilleJeu.x, frappe);
    but.y = lerp(but.y, chevilleJeu.y, frappe);
    const altitude = etat.auSol ? Math.max(0, but.y - m.cheville) : 1;
    if (etat.auSol) but.y = m.cheville + altitude;
    this.altitudes[c] = altitude;

    guide.set(1, 0.12, m.cote * lerp(0.26, 0.1, etat.course)).applyQuaternion(pivot);
    plier(hanche, but, m.lCuisse, m.lTibia, guide, genou);
    sens.subVectors(genou, hanche);
    repere(sens, pli, qHaut).multiply(m.rCuisse);
    this.orienter(`cuisse${c}`, 'bassin', this.attenuer(q.bassin, m.cuisse, sens, qHaut, 0.5));
    this.orienter(`cuisseV${c}`, `cuisse${c}`, qHaut);
    sens.subVectors(bout, genou).normalize();
    repere(sens, pli, qBas).multiply(m.rTibia);
    this.orienter(`tibia${c}`, `cuisseV${c}`, qBas);

    // Pied : à plat ou sur la pointe s'il est au sol, relâché en l'air, ferme quand il frappe.
    jambe.copy(sens).applyQuaternion(qMel.copy(pivot).invert());
    const contact = etat.auSol ? 1 - smoothstep(altitude, 0.1, 0.17) : 0;
    const surLaPointe = -Math.asin(clamp(altitude / m.lPied, 0, 0.93));
    const talonDabord = etat.course * smoothstep(pied.x, 0.16, 0.36) * 0.3;
    const relache = Math.atan2(jambe.x, -jambe.y) - lerp(0.55, 0.02, frappe);
    const tangage = lerp(relache, surLaPointe + talonDabord, contact);
    qMain.copy(pivot).multiply(tourner(Y, -m.cote * lerp(0.24, 0.07, Math.max(etat.course, frappe))));
    // Les orteils restent à plat quand le talon se lève.
    qSemelle.copy(qMain).multiply(tourner(Z, lerp(tangage - 0.1, Math.max(0, tangage), contact))).multiply(tourner(Y, -m.lacet));
    qMain.multiply(tourner(Z, tangage)).multiply(tourner(Y, -m.lacet));
    this.orienter(`pied${c}`, `tibia${c}`, qMain);
    this.orienter(`orteils${c}`, `pied${c}`, qSemelle);
  }
}
