// Les portraits d'un personnage dessiné par le code (`procedural` : Quenouille, Échalas), dans ses huit teintes, rangés directement dans
// src/assets/portraits. Le jeu doit tourner (`npm run dev`), et Playwright être installé. usage : node portraits-plante.cjs quenouille
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ADRESSE = process.env.JEU ?? 'http://localhost:5173/';
const DOSSIER = path.join(__dirname, '..', '..', 'src', 'assets', 'portraits');
const SUITES = ['', '-cible', '-3', '-4', '-5', '-6', '-7', '-8'];
// `cadre` : le point visé, puis la hauteur montrée, en mètres. En entier ; puis le visage.
const POSES = { quenouille: { scene: 'victoire', image: 128, regard: -1.1 }, echalas: { coup: 'sieste', image: 3, regard: -0.75 } };
const CADRES = {
  quenouille: { corps: { cote: 1200, cadre: [0.02, 1.17, 2.56] }, tete: { cote: 320, cadre: [0.03, 1.55, 1.2] } },
  echalas: { corps: { cote: 1200, cadre: [0.1, 1.34, 2.94] }, tete: { cote: 320, cadre: [0.42, 1.94, 1.62] } },
};

(async () => {
  const id = process.argv[2] ?? 'quenouille';
  const navigateur = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await navigateur.newPage();
  page.on('pageerror', (e) => console.error('erreur :', e.message));
  // Une page vide à l'adresse du jeu : seul le studio tourne.
  await page.route('**/studio-vide', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(`${ADRESSE}studio-vide`);
  await page.addScriptTag({ type: 'module', url: '/forge/jeu/studio.js' });
  await page.waitForFunction(() => window.studio);
  for (const [teinte, suite] of SUITES.entries()) {
    for (const [nom, cadre] of Object.entries(CADRES[id])) {
      const image = await page.evaluate((plan) => window.studio(plan), { id, teinte, ...POSES[id], ...cadre });
      fs.writeFileSync(path.join(DOSSIER, `${id}${suite}-${nom}.webp`), Buffer.from(image.split(',')[1], 'base64'));
    }
  }
  await navigateur.close();
})();
