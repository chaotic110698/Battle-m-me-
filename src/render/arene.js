// Décor : une île de pierre flottante au milieu de ruines, sous un ciel nuageux.
import * as THREE from 'three';

// Hasard reproductible : le décor est le même à chaque partie.
function hasard(graine) {
  let n = graine;
  return () => {
    n = (n * 16807) % 2147483647;
    return (n - 1) / 2147483646;
  };
}

function ciel(haut, horizon) {
  const toile = document.createElement('canvas');
  toile.width = 4;
  toile.height = 512;
  const dessin = toile.getContext('2d');
  const degrade = dessin.createLinearGradient(0, 0, 0, 512);
  const css = (c) => `#${c.toString(16).padStart(6, '0')}`;
  degrade.addColorStop(0, css(haut));
  degrade.addColorStop(0.72, css(horizon));
  degrade.addColorStop(1, css(haut));
  dessin.fillStyle = degrade;
  dessin.fillRect(0, 0, 4, 512);
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function creerDecor(scene, arene) {
  const alea = hasard(7919);
  scene.background = ciel(arene.ciel, arene.horizon);
  scene.fog = new THREE.Fog(arene.horizon, 45, 150);

  scene.add(new THREE.HemisphereLight(0xdcebff, 0x6a4a52, 1.5));
  const soleil = new THREE.DirectionalLight(0xffe4bd, 2.2);
  soleil.position.set(-8, 14, 10);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048);
  Object.assign(soleil.shadow.camera, { left: -14, right: 14, top: 12, bottom: -8 });
  scene.add(soleil);

  const matiere = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...options });
  const pierre = matiere(0x9a93a6);
  const pierreClaire = matiere(0xbdb6c4);
  const pierreSombre = matiere(0x6d6580);
  const roche = matiere(0x5a4a5e);
  const herbe = matiere(arene.sol);
  const lueur = matiere(arene.lueur, { emissive: arene.lueur, emissiveIntensity: 0.9 });
  const lointain = matiere(0x7d7398);

  const ajouter = (geometrie, materiau, x, y, z, parent = scene) => {
    const maille = new THREE.Mesh(geometrie, materiau);
    maille.position.set(x, y, z);
    parent.add(maille);
    return maille;
  };
  const bloc = (l, h, p, materiau, x, y, z = 0, parent = scene) => {
    const maille = ajouter(new THREE.BoxGeometry(l, h, p), materiau, x, y, z, parent);
    maille.receiveShadow = true;
    return maille;
  };
  // Pointe de rocher tournée vers le bas.
  const stalactite = (rayon, hauteur, x, y, z, parent = scene) => {
    const maille = ajouter(new THREE.ConeGeometry(rayon, hauteur, 6), roche, x, y - hauteur / 2, z, parent);
    maille.rotation.set(Math.PI, alea() * Math.PI, 0);
  };

  // ---------- terrain de jeu ----------
  for (const p of arene.plateformes) {
    const gauche = p.x - p.largeur / 2;
    if (p.type === 'solide') {
      // Herbe en surface, puis deux assises de pierres taillées.
      bloc(p.largeur, 0.16, 3.6, herbe, p.x, p.y - 0.08, -0.25);
      for (const [rang, hauteur, materiau] of [[0, 0.5, pierreClaire], [1, 0.54, pierre]]) {
        const y = p.y - 0.16 - rang * 0.5 - hauteur / 2;
        const nombre = 10 + rang;
        const pas = p.largeur / nombre;
        for (let i = 0; i < nombre; i += 1) {
          bloc(pas - 0.06, hauteur - 0.05, 3.3 - rang * 0.25 + (i % 2) * 0.1, materiau, gauche + pas * (i + 0.5), y, -0.25);
        }
      }
      // Bande gravée lumineuse sur la face avant.
      for (let i = 0; i < 11; i += 1) {
        const losange = bloc(0.17, 0.17, 0.05, lueur, gauche + (p.largeur / 11) * (i + 0.5), p.y - 0.42, 1.45);
        losange.rotation.z = Math.PI / 4;
      }
      // Touffes d'herbe au bord arrière.
      for (let i = 0; i < 60; i += 1) {
        const touffe = ajouter(new THREE.ConeGeometry(0.07, 0.18 + alea() * 0.22, 4), herbe,
          gauche + alea() * p.largeur, p.y + 0.08, -0.9 - alea() * 1.1);
        touffe.rotation.z = (alea() - 0.5) * 0.5;
      }
      // Dessous de l'île : un rocher qui s'effile.
      const base = p.y - p.epaisseur;
      stalactite(p.largeur * 0.36, 5.5, p.x, base, -0.9);
      for (let i = 0; i < 16; i += 1) {
        const x = p.x + (i / 15 - 0.5) * p.largeur * 0.88;
        stalactite(0.5 + alea() * 0.8, 1 + alea() * 2.2, x, base, -0.7 + (alea() - 0.5));
      }
      ajouter(new THREE.OctahedronGeometry(0.55), lueur, p.x, base - 1.6, 1.1).scale.y = 1.7;
    } else {
      // Dalle de pierre flottante, soutenue par un cristal.
      bloc(p.largeur, p.epaisseur, 1.8, pierreClaire, p.x, p.y - p.epaisseur / 2);
      bloc(p.largeur - 0.5, 0.06, 0.05, lueur, p.x, p.y - p.epaisseur / 2, 0.92);
      for (const cote of [-1, 1]) {
        bloc(0.22, p.epaisseur + 0.1, 1.95, pierreSombre, p.x + cote * (p.largeur / 2 - 0.11), p.y - p.epaisseur / 2);
      }
      ajouter(new THREE.OctahedronGeometry(0.2), lueur, p.x, p.y - p.epaisseur - 0.3, -0.3).scale.y = 1.6;
    }
  }

  // ---------- ruines lointaines ----------
  const colonne = (x, y, z, hauteur, parent) => {
    ajouter(new THREE.CylinderGeometry(0.55, 0.65, hauteur, 8), lointain, x, y + hauteur / 2, z, parent);
    bloc(1.6, 0.4, 1.6, lointain, x, y + hauteur + 0.2, z, parent);
  };
  const ilots = [];
  const ilot = (x, y, z, largeur) => {
    const groupe = new THREE.Group();
    groupe.position.set(x, y, z);
    bloc(largeur, 0.6, 4, lointain, 0, 0, 0, groupe);
    bloc(largeur * 0.96, 0.2, 4.1, herbe, 0, 0.4, 0, groupe);
    stalactite(largeur * 0.45, largeur * 0.6, 0, -0.3, 0, groupe);
    scene.add(groupe);
    ilots.push({ groupe, y, phase: alea() * 6 });
    return groupe;
  };
  // Arche brisée à gauche, colonnade à droite.
  const arche = ilot(-19, -1, -24, 9);
  colonne(-2.6, 0.5, 0, 7, arche);
  colonne(2.6, 0.5, 0, 7, arche);
  const voute = ajouter(new THREE.TorusGeometry(2.6, 0.45, 6, 14, Math.PI * 0.8), lointain, 0, 7.9, 0, arche);
  voute.rotation.z = Math.PI * 0.2;
  const colonnade = ilot(18, 1, -28, 12);
  [6.5, 8, 5, 2.5].forEach((h, i) => colonne(-4.2 + i * 2.8, 0.5, 0, h, colonnade));
  const tour = ilot(3, 3, -52, 8);
  colonne(-1.5, 0.5, 0, 10, tour);
  colonne(1.8, 0.5, 0, 6, tour);
  ilot(-34, 9, -45, 6);
  ilot(33, 11, -55, 7);

  // Montagnes à l'horizon.
  for (let i = 0; i < 16; i += 1) {
    const hauteur = 14 + alea() * 18;
    const mont = ajouter(new THREE.ConeGeometry(9 + alea() * 7, hauteur, 5), lointain,
      -90 + i * 12 + alea() * 6, -34 + hauteur / 2, -80 - alea() * 15);
    mont.rotation.y = alea() * 3;
  }

  // ---------- nuages ----------
  const blanc = new THREE.MeshBasicMaterial({ color: 0xfff1e6, transparent: true, opacity: 0.55, depthWrite: false });
  const boule = new THREE.IcosahedronGeometry(1, 2);
  const nuages = [];
  for (let i = 0; i < 16; i += 1) {
    const groupe = new THREE.Group();
    // La moitié en « mer de nuages » sous l'île, les autres haut dans le ciel.
    const bas = i % 2 === 0;
    groupe.position.set(-60 + alea() * 120, bas ? -13 - alea() * 5 : 9 + alea() * 16, -25 - alea() * 35);
    for (let j = 0; j < 6; j += 1) {
      const morceau = ajouter(boule, blanc, (j - 2.5) * 1.6, alea() * 0.6, alea(), groupe);
      morceau.scale.set(1.6 + alea() * 1.4, 0.6 + alea() * 0.7, 1);
    }
    groupe.scale.setScalar(bas ? 1.7 : 0.9);
    scene.add(groupe);
    nuages.push({ groupe, vitesse: 0.25 + alea() * 0.5 });
  }

  let temps = 0;
  return {
    // Les nuages dérivent et les îlots flottent.
    maj(dt) {
      temps += dt;
      for (const { groupe, vitesse } of nuages) {
        groupe.position.x += vitesse * dt;
        if (groupe.position.x > 70) groupe.position.x = -70;
      }
      for (const { groupe, y, phase } of ilots) groupe.position.y = y + Math.sin(temps * 0.5 + phase) * 0.35;
    },
  };
}
