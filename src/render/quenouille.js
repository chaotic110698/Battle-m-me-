// Le corps de Quenouille : ni fichier de modèle, ni squelette de chair. Une tige, un épi de velours, des racines et
// deux longues feuilles qui partent de ses pieds, redessinés à chaque image le long des articulations du squelette commun
// (costumes.js) ; ce qu'elle fait de son marais est dans marecage.js. Ce que demandent ses animations : voir l'en-tête de src/data/personnages/quenouille.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { frappeEnCours, zoneDe } from '../sim/moveset.js';
import { palierMarais } from '../sim/marais.js';
import { translucide } from './matiere.js';
import { Ressort, animationDe, portion, sceneDe } from './mouvement.js';
import { Feuillage, Tiges, courbe } from './vegetal.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const HAUT = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Toujours le même « hasard » pour le même numéro : deux portraits se ressemblent.
const sort = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

const EPI = { rayon: 0.094, longueur: 1.02, sous: 0.16, sommet: 0.3, pointe: 0.36 }; // m ; `sous` : il commence sous le torse
const ELANCE = 1.15; // elle est plus grande que le squelette commun : tout s'étire d'autant depuis ses pieds
const FEUILLES = 2; // elles lui servent de bras
const OEIL = { rayon: 0.056, ecart: 0.058, haut: 0.7 }; // `haut` : où sur l'épi, de sa base (0) à sa cime (1)
const RACINES = 8;
const TOUFFES = 150;
const SPORES = 46;
const STADES = [40, 80, 120]; // % de dégâts où son allure change
const SOUFFRANTS = new Set(['touche', 'etourdi', 'enfoui', 'tenu', 'captif', 'culbute', 'aterre']);

// L'épi est un velours : il accroche la lumière sur son pourtour. Là où il s'use, la bourre claire affleure, puis son cœur.
function velours({ couleur, duvet }) {
  const materiau = new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.96 });
  // `yeux` et `creux` : où ils se posent, et jusqu'où leur ombre s'étend. Sans elle, ils se perdraient sur un épi blanc.
  const reglages = { usure: { value: 0 }, duvet: { value: new THREE.Color(duvet) }, yeux: { value: [V(), V()] }, creux: { value: 1 } };
  materiau.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, reglages);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n  varying vec2 vEpi; varying vec3 vLieu;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEpi = uv; vLieu = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vEpi; varying vec3 vLieu; uniform float usure; uniform vec3 duvet; uniform vec3 yeux[2]; uniform float creux;
        float grain(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float nuage(vec3 p) {
          vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 lieu = vec3(cos(vEpi.x * 6.28318), sin(vEpi.x * 6.28318), vEpi.y * 5.0);
        float fin = nuage(lieu * vec3(26.0, 26.0, 17.0));
        diffuseColor.rgb *= 0.72 + 0.5 * fin * nuage(lieu * 7.0 + 4.0) + 0.16 * nuage(lieu * 2.2);
        float tache = nuage(lieu * 2.3 + 9.0) * 0.5 + nuage(lieu * 6.0) * 0.28 + nuage(lieu * 15.0) * 0.1 + lieu.y * 0.24;
        float nu = smoothstep(0.98 - usure * 0.54, 1.03 - usure * 0.54, tache);
        diffuseColor.rgb = mix(diffuseColor.rgb, duvet * (0.5 + 0.45 * fin), nu);
        float coeur = smoothstep(1.53 - usure * 0.8, 1.56 - usure * 0.8, tache);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.15, 0.035) * (0.6 + fin), coeur);
        diffuseColor.rgb *= 0.3 + 0.7 * smoothstep(0.85, 2.0, min(distance(vLieu, yeux[0]), distance(vLieu, yeux[1])) / creux);`)
      .replace('#include <opaque_fragment>', `
        float rasant = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.4);
        outgoingLight += diffuseColor.rgb * 0.12; // il reste lisible dans la pénombre
        outgoingLight += diffuseColor.rgb * rasant * 1.6 * (0.4 + dot(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse, vec3(0.33)));
        #include <opaque_fragment>`);
  };
  return Object.assign(materiau, { reglages });
}

// Une feuille : nervure claire, bords plus sombres, reflet bleuté vers la pointe.
function feuille(couleur) {
  const materiau = new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.62, side: THREE.DoubleSide });
  materiau.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n  varying vec2 vFeuille;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFeuille = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n  varying vec2 vFeuille;').replace('#include <color_fragment>', `#include <color_fragment>
      float bord = abs(vFeuille.x * 2.0 - 1.0);
      diffuseColor.rgb *= 0.62 + 0.3 * vFeuille.y + 0.14 * step(0.5, fract(bord * 3.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.02, 1.0 - smoothstep(0.0, 0.14, bord));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.3, 0.33), 0.35 * smoothstep(0.55, 1.0, vFeuille.y));`);
  };
  return translucide(materiau, { teinte: [1.08, 1.05, 0.8], force: 0.5 });
}

// L'étiquette de raphia qu'elle porte depuis la douane.
function etiquette() {
  const materiau = new THREE.MeshStandardMaterial({ color: 0xe2cf9f, roughness: 0.9, side: THREE.DoubleSide });
  const toile = globalThis.document?.createElement('canvas');
  const ctx = toile?.getContext?.('2d');
  if (ctx) {
    [toile.width, toile.height] = [256, 128];
    ctx.fillStyle = '#e2cf9f';
    ctx.fillRect(0, 0, 256, 128);
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#8d6f3c';
    for (let i = 0; i < 40; i += 1) { ctx.beginPath(); ctx.moveTo(0, i * 3.3); ctx.lineTo(256, i * 3.3 + 2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#5a2a18';
    ctx.textAlign = 'center';
    ctx.font = '900 46px sans-serif';
    ctx.fillText('IMPORT', 128, 56);
    ctx.fillText('ITALIA', 128, 106);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#5a2a18';
    ctx.strokeRect(6, 6, 244, 116);
    materiau.map = new THREE.CanvasTexture(toile);
    materiau.map.colorSpace = THREE.SRGBColorSpace;
    materiau.color.set(0xffffff);
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), materiau);
}

// Un œil : une boule de peluche, blanche, sans pupille. Des mèches courtes tout autour d'un cœur rond.
function peluche() {
  const meches = Array.from({ length: 620 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 620;
    const a = i * 2.39996;
    const dehors = V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    const penche = dehors.clone().add(V(sort(i, 1) - 0.5, sort(i, 2) - 0.6, sort(i, 3) - 0.5).multiplyScalar(1.5)).normalize();
    const meche = new THREE.ConeGeometry(0.055, 0.2 + 0.2 * sort(i, 4), 3, 1, true).translate(0, 0.08, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, penche)).translate(...dehors.clone().multiplyScalar(0.84).toArray());
    // Éclairée comme une boule : les mèches ne se voient qu'au contour et dans leur ombre.
    const { position, normal } = meche.attributes;
    for (let k = 0; k < position.count; k += 1) normal.setXYZ(k, ...V().fromBufferAttribute(position, k).normalize().lerp(V().fromBufferAttribute(normal, k), 0.35).normalize().toArray());
    return meche;
  });
  return mergeGeometries([new THREE.SphereGeometry(0.9, 20, 15), ...meches]);
}

// Un grain de lumière, rond et fondu.
export function grainDeLumiere() {
  const [n, octets] = [16, []];
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) octets.push(255, 255, 255, 255 * Math.max(0, 1 - Math.hypot(x - 7.5, y - 7.5) / 7.5) ** 1.6);
  const texture = new THREE.DataTexture(new Uint8Array(octets), n, n);
  texture.needsUpdate = true;
  return texture;
}

export class Plante {
  // `s` : les articulations (costumes.js) ; `racine` : le groupe orienté qui les porte.
  constructor(s, racine, apparence) {
    this.s = s;
    this.racine = racine;
    this.degats = 0;
    this.temps = 0;
    this.tourne = 0; // angle de ses racines
    this.regard = 1; // à quel point ses yeux sont ouverts
    this.rayonEpi = EPI.rayon;
    this.traine = { x: new Ressort(0), y: new Ressort(0) }; // ses feuilles suivent en retard
    this.gonfle = new Ressort(1);
    this.bouts = {}; // où finissent ses feuilles et son épi, dans son repère : les traînées en partent

    this.epi = velours(apparence);
    this.vert = new THREE.MeshStandardMaterial({ color: new THREE.Color(apparence.accent).lerp(new THREE.Color(0xa9c85e), 0.4), roughness: 0.55 });
    this.feuille = feuille(apparence.accent);
    const bois = new THREE.MeshStandardMaterial({ color: new THREE.Color(apparence.accent).lerp(new THREE.Color(0x5a4326), 0.72), roughness: 0.85 });
    const paille = new THREE.MeshStandardMaterial({ color: new THREE.Color(apparence.duvet).lerp(new THREE.Color(0xb08a45), 0.55), roughness: 0.9 });
    const bourre = new THREE.MeshStandardMaterial({ color: apparence.duvet, roughness: 1 });
    this.tige = new Tiges(1, 26, 12, this.vert);
    this.velours = new Tiges(1, 34, 26, this.epi);
    this.pointe = new Tiges(1, 13, 8, paille);
    this.racines = new Tiges(RACINES, 7, 7, bois);
    this.feuillage = new Feuillage(FEUILLES, 26, this.feuille);
    const cordon = new Tiges(1, 5, 5, paille);
    this.cordon = cordon;
    this.touffes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1, 4).translate(0, 0.45, 0), bourre, TOUFFES);
    this.touffes.frustumCulled = false;
    this.touffes.castShadow = true;

    // Son visage : deux yeux de peluche, et rien d'autre. Elle ne parle que par la pensée.
    this.visage = new THREE.Group();
    const blanc = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.16 });
    const boule = peluche();
    this.yeux = [-1, 1].map((cote) => {
      const oeil = new THREE.Mesh(boule, blanc);
      oeil.position.set(0.012, 0, cote * OEIL.ecart);
      this.visage.add(oeil);
      return oeil;
    });
    this.etiquette = etiquette();

    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPORES * 3), 3));
    this.spores = new THREE.Points(points, new THREE.PointsMaterial({ color: 0xffcf5a, size: 0.17, map: grainDeLumiere(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.spores.frustumCulled = false;

    racine.add(this.tige.maille, this.velours.maille, this.pointe.maille, this.racines.maille, this.feuillage.maille, cordon.maille, this.touffes, this.visage, this.etiquette, this.spores);
    this.lumineux = [this.epi, this.vert, this.feuille];
  }

  // Ce que son usure montre, de 0 à 1.
  get usure() {
    return clamp(this.degats / 130, 0, 1);
  }

  // Bout et attache du membre qui frappe, dans le monde.
  membre(nom) {
    const { bout, axe } = this.bouts[nom];
    return { bout: this.racine.localToWorld(bout.clone()), axe: this.racine.localToWorld(axe.clone()), enVolume: false };
  }

  // Le lieu d'une articulation, dans le repère de son corps.
  lieu(articulation, x = 0, y = 0, z = 0) {
    return this.racine.worldToLocal(articulation.localToWorld(V(x, y, z)));
  }

  maj(vue, c, attaque, h) {
    this.temps += h;
    const { s, temps } = this;
    const animation = animationDe(c) ?? {};
    const scene = sceneDe(c);
    const image = scene ? c.imageEtat : c.action?.image ?? 0;
    this.degats += ((c.pourcentage ?? 0) - this.degats) * (h > 0 ? 1 - Math.exp(-h * 7) : 0);
    const { degats, usure } = this;
    const maigre = smoothstep(degats, STADES[2] - 12, STADES[2] + 20); // sa silhouette se clairseme
    const part = attaque ? this.elan(attaque, image) : 0;
    const geste = attaque ? animation : {};
    vue.objet.updateMatrixWorld(true);
    // Une flaque s'ouvre : elle en jaillit.
    const sortie = scene?.jaillit ? portion(image, ...scene.jaillit) : 1;
    const enfouie = (1 - sortie) * -2.2 + Math.sin(sortie * Math.PI) * 0.2;

    const suivre = (ressort, but) => clamp(ressort.suivre(clamp(but, -1, 1), 15, h, 0.42), -1.3, 1.3);
    const lacet = vue.rotation.rotation.y;
    const fuite = V(-suivre(this.traine.x, (c.vx ?? 0) * 0.07), -suivre(this.traine.y, (c.vy ?? 0) * 0.06), 0).applyAxisAngle(HAUT, -lacet);
    const camera = V(0, 0, 1).applyAxisAngle(HAUT, -lacet); // d'où on la regarde
    const vent = (i) => Math.sin(temps * 1.5 + i * 1.7) * 0.5 + Math.sin(temps * 2.7 + i * 2.9) * 0.3;

    // ---------- la tige et l'épi ----------
    const pied = this.lieu(s.extremites.botteG).add(this.lieu(s.extremites.botteD)).multiplyScalar(0.5);
    const bassin = this.lieu(s.bassin);
    const torse = this.lieu(s.torse);
    const cou = this.lieu(s.tete);
    const cime = this.lieu(s.tete, 0, EPI.sommet, 0);
    for (const p of [bassin, torse, cou, cime]) p.sub(pied).multiplyScalar(ELANCE).add(pied);
    cime.add(V(vent(0) * 0.03, 0, vent(3) * 0.02)).addScaledVector(fuite, 0.13);
    const cible = part > 0 && !attaque.sansZone ? this.cible(c, attaque, image, geste, vue) : null;
    if (cible && geste.epi) {
      const milieu = torse.clone().lerp(cible.centre, 0.5);
      milieu.addScaledVector(V(-(cible.centre.y - torse.y), cible.centre.x - torse.x, 0).normalize(), 0.1);
      cou.lerp(milieu, part * 0.8);
      cime.lerp(cible.centre, part);
    }
    const cles = [pied, pied.clone().lerp(bassin, 0.5).add(V(vent(5) * 0.02, 0, 0)), bassin, torse, cou, cime];
    for (const p of cles) p.y += enfouie;
    const corps = courbe(cles, 60);
    const longueur = corps.reduce((l, p, i) => (i ? l + p.distanceTo(corps[i - 1]) : 0), 0);
    let proche = 0;
    corps.forEach((p, i) => { if (p.distanceTo(torse) < corps[proche].distanceTo(torse)) proche = i; });
    const naissance = clamp(proche / 59 - EPI.sous / longueur, 0.2, 0.8);
    const tige = courbe(cles, 26, 0, naissance + 0.02);
    // Un bulbe à la base, puis des nœuds jusqu'en haut.
    const noeud = (t, a) => Math.exp(-(((t - a) * 30) ** 2));
    this.tige.poser(0, tige, (t) => (0.032 - 0.008 * t + 0.024 * Math.exp(-(((t - 0.06) * 13) ** 2)) + 0.005 * (noeud(t, 0.36) + noeud(t, 0.64))) * Math.min(1, 0.25 + t * 22), V(0, 0, 1));

    // Il gonfle d'excitation, s'étire sans grossir, halète quand il est à bout.
    const charge = attaque && image < attaque.duree.preparation ? (c.action.charge ?? 0) / 90 : 0;
    const souffle = Math.sin(temps * (degats > STADES[1] ? 9 : 2.3)) * (degats > STADES[1] ? 0.045 : 0.014);
    const panique = c.sol || attaque ? 0 : Math.sin(temps * 46) * 0.02;
    let but = 1 + charge * 0.34 + (palierMarais(c) ? 0.05 + 0.03 * Math.sin(temps * 6) : 0) + (geste.gonfle ? part * 0.5 : 0);
    if (scene?.gonfle) {
      const [debut, plein, vide] = scene.gonfle;
      but += 0.95 * portion(image, debut, plein) * (1 - portion(image, plein, vide)) - 0.32 * portion(image, plein, vide) * (1 - portion(image, vide + 20, vide + 70));
    }
    const gros = this.gonfle.suivre(but, 24, h, 0.4) * (1 + souffle + panique) * (1 - 0.2 * maigre);
    const long = longueur * (1 - naissance);
    const r = this.rayonEpi = EPI.rayon * gros * clamp(Math.sqrt(EPI.longueur / long), 0.62, 1.3);
    const bout = (t) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 8)) ** 2));
    const epi = courbe(cles, 34, naissance, 1);
    // D'un côté, il s'effiloche.
    const rayon = (t) => r * bout(t) * bout(1 - t) * (0.94 + 0.1 * Math.sin(t * Math.PI) - usure * 0.13 * Math.max(0, Math.sin(t * 17 + 1) * Math.sin(t * 7)));
    this.velours.poser(0, epi, rayon, camera);
    this.epi.reglages.usure.value = usure * 0.92;
    const axe = epi[33].clone().sub(epi[30]).normalize();
    const fin = Array.from({ length: 13 }, (_, i) => epi[33].clone().addScaledVector(axe, (i / 12) * EPI.pointe - 0.02).addScaledVector(fuite, 0.1 * (i / 12) ** 2));
    // Une tige nue, puis l'épi mâle, fin et pâle.
    this.pointe.poser(0, fin, (t) => 0.007 * (1 - 0.8 * t) + 0.014 * Math.sin(clamp((t - 0.2) / 0.72, 0, 1) * Math.PI) ** 0.6, camera);
    this.bouts.epi = { bout: fin[12].clone(), axe: torse.clone() };

    // ---------- les feuilles ----------
    const dechire = (n, t) => 1 - smoothstep(degats, STADES[0] - 6, STADES[1]) * 0.75 * Math.max(0, Math.sin(t * 23 + n * 5)) ** 6;
    for (const [k, cote, z] of [[0, 'G', -1], [1, 'D', 1]]) {
      const coude = this.lieu(s[`coude${cote}`]);
      const main = this.lieu(s.extremites[`gant${cote}`]);
      const depart = pied.clone().add(V(0, 0.05, z * 0.04));
      coude.y += enfouie - 0.1;
      main.y += enfouie;
      // Bras ballant, la feuille ne se replie pas : elle s'arque vers l'extérieur, comme un roseau.
      const arque = smoothstep(coude.y - main.y, -0.1, 0.2);
      const ecarte = V(Math.sign(coude.x - bassin.x) || 1, 0, z * 0.2).multiplyScalar(arque);
      main.addScaledVector(ecarte, Math.max(0, 0.24 - (main.x - coude.x) * ecarte.x)).add(V(0, (coude.y - main.y) * arque * 0.85, 0));
      const elance = main.clone().sub(coude).normalize();
      const pointe = main.clone().addScaledVector(elance, 0.3).add(V(0, -0.15, 0)).addScaledVector(fuite, 0.35).add(V(vent(k * 3) * 0.05, 0, 0));
      const vise = cible && (geste.membre === `gant${cote}` || geste.membre2 === `gant${cote}`) && !geste.courte;
      if (vise) {
        const vers = this.boutDe(cible, k, torse);
        const arc = V(-(vers.y - depart.y), vers.x - depart.x, 0).normalize().multiplyScalar(0.16 * (vers.x >= 0 ? 1 : -1));
        coude.lerp(depart.clone().lerp(vers, 0.35).add(arc), part);
        main.lerp(depart.clone().lerp(vers, 0.72).addScaledVector(arc, 0.8), part);
        pointe.lerp(vers, part);
      }
      this.bouts[`gant${cote}`] = { bout: pointe.clone(), axe: depart };
      const entiere = 1 - 0.14 * maigre * k; // la plus abîmée a perdu son bout
      this.feuillage.poser(k, courbe([depart, coude, main, pointe], 26, 0, vise ? 1 : entiere), (t) => 0.105 * Math.sin((0.18 + 0.82 * t) * Math.PI) ** 0.6 * dechire(k, t), camera);
    }

    // ---------- les racines ----------
    const tournoie = geste.racines ? part : 0;
    this.tourne += h * (tournoie * 24 + (c.sol ? (c.vx ?? 0) * (c.sens ?? 1) * 1.1 : 0));
    const portee = lerp(0.24, tournoie && cible ? Math.max(0.3, Math.abs(cible.zone.x) + cible.zone.rayon * 0.8) : 0.24, tournoie);
    const debout = tige[4].clone().sub(tige[0]).normalize();
    const [ax, az] = [V(1, 0, 0).addScaledVector(debout, -debout.x).normalize(), V()];
    az.crossVectors(ax, debout);
    for (let i = 0; i < RACINES; i += 1) {
      const a = (i / RACINES) * TOUR + this.tourne + sort(i) * 0.5;
      const l = portee * (0.75 + 0.45 * sort(i, 1));
      const pendant = c.sol ? 0 : 0.2;
      const points = [[0.06, 0.1], [0.36, 0.1 - pendant * 0.3], [0.68, 0.02 - pendant * 0.7], [1, -0.02 - pendant]].map(([t, y]) => {
        const angle = a - tournoie * t * 0.9;
        return pied.clone().addScaledVector(ax, Math.cos(angle) * l * t).addScaledVector(az, Math.sin(angle) * l * t).addScaledVector(debout, y);
      });
      this.racines.poser(i, courbe(points, 7), (t) => (0.036 + 0.009 * Math.sin(t * 9 + i)) * (1 - t * 0.9), debout);
    }

    this.majVisage(c, { epi, camera, scene, geste, attaque, image, charge }, h);
    this.majTouffes(epi, camera, rayon, fuite);
    this.majEtiquette(tige, camera, fuite, degats, temps);
    this.majSpores(c, bassin, scene);
  }

  // Avancement d'un coup, de 0 (en garde) à 1 (tendu) : juste avant la phase active, puis un retour plus lent.
  elan({ duree: { preparation, active, recuperation } }, image) {
    const fin = preparation + active;
    if (image < preparation) return smoothstep(image, preparation - 4, preparation);
    return image < fin ? 1 : 1 - smoothstep(image, fin, fin + Math.max(5, recuperation * 0.5));
  }

  // Là où le coup frappe vraiment, dans le repère de son corps.
  cible(c, attaque, image, animation, vue) {
    const { preparation, active } = attaque.duree;
    const action = { ...c.action, image: clamp(image, preparation, preparation + active - 1) };
    const frappe = frappeEnCours(action)?.detail ?? { ...attaque, ...attaque.frappes?.[0] };
    const zone = frappe.pointe?.zone ? zoneDe({ ...frappe, zone: frappe.pointe.zone, zoneFin: null }, action) : zoneDe(frappe, action);
    if (!zone) return null;
    // Quand elle tourne sur elle-même, le coup tourne avec elle.
    const { x, y, z } = vue.objet.position;
    const centre = animation.tour ? V(zone.x, zone.y, 0) : this.racine.worldToLocal(V(x + zone.x * c.sens, y + zone.y, z));
    const avant = animation.tour ? V(1, 0, 0) : V(c.sens, 0, 0).applyAxisAngle(HAUT, -vue.rotation.rotation.y);
    return { zone, centre, avant, miroir: Boolean(attaque.miroir) };
  }

  // Où va la pointe de la k-ième feuille : au bout de la zone, ou de chaque côté si le coup entoure le corps.
  boutDe({ zone, centre, avant, miroir }, k, torse) {
    const cote = k ? 1 : -1;
    const entoure = Math.abs(zone.x) < 0.35 && zone.y < 1.6;
    if (entoure) return centre.clone().addScaledVector(avant, cote * zone.rayon * 0.9).add(V(0, 0.1, 0));
    if (miroir && !k) return centre.clone().addScaledVector(avant, -2 * zone.x);
    const vers = centre.clone().sub(torse).normalize();
    return centre.clone().addScaledVector(vers, zone.rayon * 0.55).add(V(0, miroir ? 0 : -cote * 0.07, 0));
  }

  // Ses deux yeux disent tout : ronds d'ordinaire, grands quand elle vise, se concentre ou se réjouit, plissés quand elle souffre.
  majVisage(c, { epi, camera, scene, geste, attaque, image, charge }, h) {
    let ouverts = 1;
    if (scene) ouverts = scene.yeux?.some(([de, a]) => image >= de && image < a) ? 1.22 : 1;
    else if (SOUFFRANTS.has(c.etat)) ouverts = 0.42;
    else if (c.etat === 'garde') ouverts = 0.6;
    else if ((attaque && (geste.yeux || charge > 0)) || palierMarais(c) === 2) ouverts = 1.22;
    const cligne = this.temps % 3.7 < 0.13 ? 0.12 : 1;
    this.regard += (ouverts - this.regard) * (h > 0 ? 1 - Math.exp(-h * 22) : 0);
    const grand = OEIL.rayon * Math.max(1, this.regard);
    for (const oeil of this.yeux) oeil.scale.set(grand, grand * Math.min(1, this.regard) * cligne, grand);

    const [n, t] = [Math.round(OEIL.haut * 33), V()];
    t.copy(epi[n + 1]).sub(epi[n - 1]).normalize();
    const face = V(1, 0, 0).addScaledVector(camera, 0.9);
    face.addScaledVector(t, -face.dot(t)).normalize();
    this.visage.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(face, t, V().crossVectors(face, t)));
    this.visage.position.copy(epi[n]).addScaledVector(face, this.rayonEpi * 0.86);
    this.visage.scale.setScalar(clamp(this.rayonEpi / EPI.rayon, 0.85, 1.5));
    this.visage.updateMatrix();
    const { yeux, creux } = this.epi.reglages;
    this.yeux.forEach((oeil, i) => yeux.value[i].copy(oeil.position).applyMatrix4(this.visage.matrix));
    creux.value = grand * this.visage.scale.x;
  }

  // La bourre qui s'échappe : rien tant qu'elle est intacte, puis de plus en plus, d'un côté surtout.
  majTouffes(epi, camera, rayon, fuite) {
    const [matrice, lieu, tourne, taille] = [new THREE.Matrix4(), V(), new THREE.Quaternion(), V()];
    const [t, n, b] = [V(), V(), V()];
    for (let i = 0; i < TOUFFES; i += 1) {
      const sortie = smoothstep(this.degats, 14 + i * 0.8, 24 + i * 0.8);
      const k = 2 + Math.floor(sort(i, 1) * 29);
      t.copy(epi[k + 1]).sub(epi[k - 1]).normalize();
      n.copy(camera).addScaledVector(t, -camera.dot(t)).normalize();
      b.crossVectors(t, n);
      const angle = 1.5 + (sort(i, 2) + sort(i, 5) - 1) * (i < 110 ? 1.5 : 3);
      const dehors = n.multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle));
      lieu.copy(epi[k]).addScaledVector(dehors, rayon(k / 33) - 0.006).addScaledVector(fuite, 0.05 * sortie);
      const g = sortie * (0.04 + 0.055 * sort(i, 3) ** 2);
      dehors.add(V(sort(i, 6) - 0.5, sort(i, 7) - 0.65, sort(i, 8) - 0.5).multiplyScalar(0.9)).normalize();
      matrice.compose(lieu, tourne.setFromUnitVectors(HAUT, dehors), taille.set(g * 0.7, g, g * 0.7));
      this.touffes.setMatrixAt(i, matrice);
    }
    this.touffes.visible = this.degats > 14;
    this.touffes.instanceMatrix.needsUpdate = true;
  }

  // Elle pend à son cordon ; un coup de trop, et la voilà de travers.
  majEtiquette(tige, camera, fuite, degats, temps) {
    const attache = tige[18].clone().addScaledVector(camera, 0.05);
    const travers = smoothstep(degats, STADES[0] - 4, STADES[0] + 8);
    const face = V(1, 0, 0).multiplyScalar(0.35).add(camera).setY(0).normalize();
    const cote = V().crossVectors(HAUT, face);
    const bas = attache.clone().addScaledVector(face, 0.16).add(V(0, -0.13, 0)).addScaledVector(fuite, 0.12);
    this.cordon.poser(0, courbe([attache, attache.clone().lerp(bas, 0.5).addScaledVector(face, 0.05), bas], 5), () => 0.005, camera);
    const angle = Math.sin(temps * 1.9) * 0.07 - 0.1 - travers * 0.75 + fuite.x * 0.3;
    const haut = HAUT.clone().multiplyScalar(Math.cos(angle)).addScaledVector(cote, -Math.sin(angle));
    this.etiquette.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(haut, face), haut, face));
    this.etiquette.position.copy(bas).addScaledVector(haut, -0.045);
  }

  // Un halo doré l'entoure, d'autant plus dense que son marais s'agite.
  majSpores(c, centre, scene) {
    const { position } = this.spores.geometry.attributes;
    const palier = palierMarais(c);
    const force = scene?.marais === 'pollen' ? 1.5 * portion(c.imageEtat, 22, 70) + 0.3 : [0.3, 0.7, 1.15][palier];
    for (let i = 0; i < SPORES; i += 1) {
      const t = this.temps * (0.25 + 0.3 * sort(i)) * (1 + palier * 0.5) + sort(i, 1) * 9;
      const a = t * 1.7 + sort(i, 2) * TOUR;
      const loin = 0.28 + 0.42 * sort(i, 3) * (0.7 + 0.5 * force);
      position.setXYZ(i, centre.x + Math.cos(a) * loin, centre.y - 0.6 + ((t * 0.7 + sort(i, 4)) % 1) * 1.9, centre.z + Math.sin(a) * loin);
    }
    position.needsUpdate = true;
    this.spores.geometry.setDrawRange(0, Math.round(SPORES * Math.min(1, 0.25 + force * 0.65)));
    this.spores.material.opacity = Math.min(1, 0.4 + force * 0.5);
  }
}

// Habille le squelette commun (voir COSTUMES, costumes.js).
export function quenouille(s, _, apparence) {
  s.plante = new Plante(s, s.pivot.parent, apparence);
  s.lumineux = s.plante.lumineux;
  s.etoffes = [];
}
