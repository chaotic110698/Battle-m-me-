// Les trous noirs, comme on les verrait vraiment : chaque pixel suit un rayon de lumière que la gravité dévie, et ce
// rayon rencontre — ou non — le disque de gaz brûlant qui tourne autour. C'est ce qui fait passer l'arrière du disque
// par-dessus l'ombre, cerne celle-ci d'un anneau de lumière, et rend plus vif le côté où le gaz vient vers nous.
// Ils ne font qu'afficher ce que décide src/sim/projectiles.js.
import * as THREE from 'three';
import { BRUIT } from './flammes.js';
import { deLumiere } from './lumiere.js';
import { deFoudre } from './spheres.js';

const { clamp, damp } = THREE.MathUtils;
// L'unité est le rayon de Schwarzschild. L'ombre en fait 2,6 ; le gaz tourne de `INTERIEUR` à `EXTERIEUR`.
const INTERIEUR = 2.7;
const EXTERIEUR = 5.7;
const OMBRE = 2.598;
const UNITE = 0.62 / OMBRE; // part du rayon du jeu : l'ombre en occupe les 62 %, le disque le déborde
const DEMI = 7.4; // moitié du carré dessiné
const DUREE_FIN = 0.24; // s que met un trou noir à s'évaporer
const EN_RESERVE = 5;

const SOMMETS = `
  uniform float taille; uniform float avance; varying vec2 vPlan;
  void main() {
    vec4 vue = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vPlan = position.xy * ${(2 * DEMI).toFixed(1)};
    vue.xy += vPlan * taille;
    vue.z += avance;
    gl_Position = projectionMatrix * vue;
  }`;

// `couche` : 0 tout, 1 ce qui est derrière celui qu'il retient, 2 ce qui passe devant.
const PIXELS = `
  uniform vec3 couleur; uniform float temps; uniform float force; uniform float chaleur; uniform float couche; uniform float roulis; uniform float graine;
  varying vec2 vPlan;
  ${BRUIT}
  // Bruit qui se referme sur lui-même autour du cercle.
  float anneau(vec2 p, float n) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mod(i.x, n), b = mod(i.x + 1.0, n);
    return mix(mix(alea(vec2(a, i.y)), alea(vec2(b, i.y)), f.x), mix(alea(vec2(a, i.y + 1.0)), alea(vec2(b, i.y + 1.0)), f.x), f.y);
  }
  // Lumière et opacité du gaz là où un rayon, qui va vers \`v\`, traverse le disque de normale \`n\`.
  vec4 gaz(vec3 lieu, vec3 v, vec3 n, vec3 e) {
    float rho = length(lieu);
    float dedans = smoothstep(${INTERIEUR.toFixed(2)}, ${(INTERIEUR + 0.3).toFixed(2)}, rho) * (1.0 - smoothstep(${(EXTERIEUR * 0.58).toFixed(2)}, ${EXTERIEUR.toFixed(2)}, rho));
    if (dedans <= 0.0) return vec4(0.0);
    float tour = atan(dot(lieu, cross(n, e)), dot(lieu, e)) / 6.2831853 + 0.5;
    float filets = anneau(vec2(tour * 14.0 - temps * 9.0, rho * 4.2 + graine), 14.0) * 0.6 + anneau(vec2(tour * 37.0 - temps * 17.0, rho * 11.0 + graine), 37.0) * 0.4;
    float proche = pow(${INTERIEUR.toFixed(2)} / rho, 1.7);
    float dense = dedans * (0.25 + 1.15 * filets);
    // Le gaz qui vient vers nous paraît plus vif, celui qui s'éloigne plus sombre.
    float vers = dot(normalize(cross(n, lieu)), -v);
    float effet = pow(1.0 / (1.0 - 0.36 * sqrt(proche) * vers), 2.6);
    vec3 teinte = mix(couleur * couleur, couleur, clamp(proche * 1.2, 0.0, 1.0));
    teinte = mix(teinte, vec3(1.0, 0.93, 0.82), clamp(proche * proche * 0.42 * effet, 0.0, 0.7));
    teinte = mix(teinte, vec3(0.72, 0.88, 1.25), chaleur * 0.85);
    return vec4(teinte * dense * (0.34 + 1.05 * proche) * effet * (1.0 + 3.4 * chaleur), clamp(dense * 1.1, 0.0, 0.94));
  }
  void main() {
    float b = length(vPlan);
    float cadre = 1.0 - smoothstep(0.80, 0.99, b / ${DEMI.toFixed(1)});
    if (cadre <= 0.0) discard;
    vec3 n = normalize(vec3(-0.985 * sin(roulis), 0.985 * cos(roulis), 0.175)); // le disque, vu presque par la tranche
    vec3 e = normalize(cross(n, vec3(0.0, 0.0, 1.0)));
    vec3 p = vec3(vPlan, 6.0), v = vec3(0.0, 0.0, -1.0);
    vec3 lumiere = vec3(0.0);
    float opaque = 0.0, r = length(p), cote = dot(p, n);
    bool passe = false;
    // Tout au bord de l'ombre, les images du disque se répètent sans fin : l'anneau de lumière les résume.
    float lisse = smoothstep(${(OMBRE + 0.02).toFixed(3)}, ${(OMBRE + 0.42).toFixed(3)}, b);
    for (int i = 0; i < 30; i++) {
      float pas = clamp(r * 0.2, 0.16, 1.1);
      v -= p * (1.5 * b * b * pas / pow(r, 5.0));
      vec3 q = p + v * pas;
      float c = dot(q, n);
      if (c * cote < 0.0) {
        vec3 lieu = mix(p, q, cote / (cote - c));
        bool devant = !passe && lieu.z > 0.0;
        if (couche < 0.5 || (couche > 1.5) == devant) {
          vec4 g = gaz(lieu, normalize(v), n, e) * (devant ? 1.0 : lisse);
          lumiere += (1.0 - opaque) * g.rgb;
          opaque += (1.0 - opaque) * g.a;
        }
      }
      if (q.z < 0.0) passe = true;
      p = q;
      cote = c;
      r = length(p);
      if (r < 1.0 || opaque > 0.97 || (passe && r > 6.4)) break;
    }
    if (couche < 1.5) {
      float net = max(fwidth(b), 0.02);
      float ombre = 1.0 - smoothstep(${OMBRE.toFixed(3)} - net, ${OMBRE.toFixed(3)} + net, b);
      float cerne = exp(-pow((b - ${(OMBRE + 0.07).toFixed(3)}) / max(0.06, net), 2.0));
      vec3 blanc = mix(mix(couleur, vec3(1.0), 0.6), vec3(0.8, 0.92, 1.2), chaleur);
      float lueur = exp(-max(b - ${OMBRE.toFixed(3)}, 0.0) * 0.85) * (1.0 - ombre);
      lumiere += (1.0 - opaque) * (blanc * cerne * (1.5 + 3.4 * chaleur) + mix(couleur, vec3(0.6, 0.8, 1.2), chaleur) * lueur * (0.16 + 0.9 * chaleur));
      opaque += (1.0 - opaque) * ombre;
    }
    gl_FragColor = vec4(lumiere, opaque) * force * cadre;
  }`;

const PLAN = new THREE.PlaneGeometry(1, 1);
PLAN.userData = { partage: true };

export class TrouNoir {
  // `couleur` : la lumière de son disque.
  constructor(couleur) {
    this.objet = new THREE.Group();
    this.objet.visible = false;
    const u = {
      couleur: { value: new THREE.Color(couleur) }, taille: { value: 0.1 }, temps: { value: 0 }, force: { value: 1 }, chaleur: { value: 0 },
      roulis: { value: -0.22 }, graine: { value: Math.random() * 40 },
    };
    this.uniforms = u;
    this.couches = [0, 2].map((couche) => {
      const matiere = new THREE.ShaderMaterial({
        uniforms: { ...u, couche: { value: couche }, avance: { value: 0 } },
        vertexShader: SOMMETS, fragmentShader: PIXELS, transparent: true, premultipliedAlpha: true, depthWrite: false,
      });
      const maille = new THREE.Mesh(PLAN, matiere);
      maille.userData.partage = true;
      Object.assign(maille, { frustumCulled: false, renderOrder: 7 });
      this.objet.add(maille);
      return maille;
    });
    this.rayon = 0;
  }

  // `retient` : quelqu'un se trouve en son centre, on le voit entre le fond et l'avant du disque.
  poser({ x, y, z = 0, rayon, force = 1, chaleur = 0, retient = false }) {
    this.rayon = rayon;
    this.objet.visible = rayon > 0.004 && force > 0.01;
    if (!this.objet.visible) return;
    this.objet.position.set(x, y, z);
    const { taille, force: f, chaleur: chaud } = this.uniforms;
    taille.value = rayon * UNITE;
    f.value = force;
    chaud.value = chaleur;
    const [fond, devant] = this.couches;
    devant.visible = retient;
    fond.material.uniforms.couche.value = retient ? 1 : 0;
    fond.material.uniforms.avance.value = retient ? -0.55 : 0.5;
    devant.material.uniforms.avance.value = 0.6;
  }

  maj(h) {
    this.uniforms.temps.value = (this.uniforms.temps.value + h * 0.1) % 14;
  }

  // Ce qu'il dévie de l'image autour de lui (rendu.js).
  get lentille() {
    if (!this.objet.visible || this.rayon < 0.24) return null;
    const { x, y, z } = this.objet.getWorldPosition(new THREE.Vector3());
    return { x, y, z, rayon: this.rayon, force: this.uniforms.force.value };
  }

  detruire() {
    for (const { material } of this.couches) material.dispose();
  }
}

// Tous ceux qui volent dans l'arène.
export class TrousNoirs {
  // `eclats` : la couleur de la lumière de chaque combattant.
  constructor(eclats) {
    this.eclats = eclats;
    this.couleurs = eclats.map((c) => new THREE.Color(c));
    this.objet = new THREE.Group(); // à placer dans la scène
    this.libres = [];
    this.vivants = new Map(); // identifiant du tir → { trou, x, y, rayon, fin }
    for (let i = 0; i < EN_RESERVE; i += 1) this.libres.push(this.creer()); // prêts avant le premier tir : pas d'à-coup
  }

  creer() {
    const trou = new TrouNoir(0xffffff);
    this.objet.add(trou.objet);
    return trou;
  }

  // `alpha` : part écoulée entre deux images du jeu ; `h` : secondes écoulées.
  maj(projectiles, alpha, h) {
    const { vivants } = this;
    for (const p of projectiles) {
      if (deFoudre(p) || deLumiere(p)) continue; // les sphères électriques : spheres.js ; la lumière : lumiere.js
      let v = vivants.get(p.id);
      if (!v) {
        v = { trou: this.libres.pop() ?? this.creer(), fin: null, retient: 0, couleur: this.eclats[p.auteur], attire: Boolean(p.tir.attire) };
        v.trou.uniforms.couleur.value.copy(this.couleurs[p.auteur]);
        v.trou.uniforms.roulis.value = p.vx ? -0.22 * p.sens : 0.24;
        vivants.set(p.id, v);
      }
      const surPlace = Boolean(p.tir.duree);
      // Celui du Smash Final naît d'un point ; les autres étaient déjà entre les pinces.
      const ne = surPlace ? clamp((p.age + alpha) / 22, 0, 1) : p.tir.immobilise ? 1 : clamp((p.age + 1 + alpha) / 3, 0, 1);
      const elan = 1 - (1 - ne) ** 3;
      v.retient = p.captif === null ? 0 : p.tenue + alpha;
      const bat = v.retient ? 1 + 0.05 * Math.sin(v.retient * 0.55) : 1;
      Object.assign(v, { x: p.xPrecedent + (p.x - p.xPrecedent) * alpha, y: p.yPrecedent + (p.y - p.yPrecedent) * alpha, rayon: p.rayon * elan * bat, vu: true });
    }
    for (const [id, v] of vivants) {
      v.trou.maj(h);
      if (v.vu) v.trou.poser({ x: v.x, y: v.y, rayon: v.rayon, retient: v.retient > 0 });
      else {
        // Il s'évapore : plus il rapetisse, plus il est chaud et plus il brille.
        v.fin = (v.fin ?? 0) + h / DUREE_FIN;
        const reste = 1 - v.fin;
        v.trou.poser({ x: v.x, y: v.y, rayon: v.rayon * Math.sqrt(Math.max(0, reste)), chaleur: Math.min(1, v.fin * 2.2), force: Math.min(1, reste * 3), retient: v.retient > 0 });
        if (reste <= 0) {
          v.trou.poser({ x: 0, y: 0, rayon: 0 });
          this.libres.push(v.trou);
          vivants.delete(id);
        }
      }
      v.vu = false;
    }
  }

  // Ceux qui n'ont pas fini leur vie, pour le gaz et la poussière qui tombent dedans (effets.js).
  get actifs() {
    return [...this.vivants.values()].filter((v) => v.fin === null && v.rayon > 0.02);
  }

  get lentilles() {
    return [...this.vivants.values()].map((v) => v.trou.lentille).filter(Boolean);
  }

  detruire() {
    for (const trou of [...this.libres, ...[...this.vivants.values()].map((v) => v.trou)]) trou.detruire();
  }
}

// Celui qu'un combattant garde entre ses pinces, tant qu'il ne l'a pas lancé. Il suit sa place en douceur.
export class TrouTenu extends TrouNoir {
  // `voulu` : { x, y, rayon } depuis les pieds du combattant, ou rien ; `net` : disparaît d'un coup, il vient de partir.
  suivre(voulu, sens, h, net = false) {
    this.maj(h);
    if (voulu) this.place = voulu;
    const vise = voulu?.rayon ?? 0;
    this.taille = net ? 0 : damp(this.taille ?? 0, vise, vise > (this.taille ?? 0) ? 22 : 16, h);
    if (this.taille < 0.012 && !voulu) this.taille = 0;
    const { x = 0, y = 0 } = this.place ?? {};
    this.uniforms.roulis.value = -0.22 * sens;
    this.poser({ x: x * sens, y, rayon: this.taille, chaleur: voulu ? 0 : 1 - clamp(this.taille / 0.2, 0, 1) });
  }
}
