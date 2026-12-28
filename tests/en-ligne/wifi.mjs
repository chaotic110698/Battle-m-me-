// Deux navigateurs se retrouvent par le vrai serveur et se battent, comme deux téléphones dans un salon : une fois en direct,
// une fois par le serveur, comme si le réseau du lieu les séparait.
//   npm run build && npm install --no-save playwright && npx playwright install chromium && node tests/en-ligne/wifi.mjs
import { chromium } from 'playwright';
import { preview } from 'vite';
import { terminer, verifier } from './bilan.mjs';

const OPTIONS = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] };
const attendre = (ms) => new Promise((fin) => { setTimeout(fin, ms); });

const ouverts = [];

// Un appareil : sa page, ce qu'on y lit et ce qu'on y touche.
class Appareil {
  static async ouvrir(nom, adresse, direct) {
    const navigateur = await chromium.launch(OPTIONS);
    const page = await navigateur.newPage({ viewport: { width: 640, height: 360 } });
    const erreurs = [];
    const journal = [];
    page.setDefaultTimeout(45000);
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    page.on('websocket', (prise) => {
      const noter = (texte) => journal.push(`${new Date().toISOString().slice(14, 23)} ${texte}`);
      const contenu = ({ payload }) => (typeof payload === 'string' ? payload.slice(0, 170) : `${payload.length} octets`);
      noter(`ouvre ${prise.url().replace(/cle=\w+/, 'cle=…')}`);
      prise.on('framesent', (trame) => noter(`→ ${contenu(trame)}`));
      prise.on('framereceived', (trame) => noter(`← ${contenu(trame)}`));
      prise.on('socketerror', (erreur) => noter(`erreur ${erreur}`));
      prise.on('close', () => noter('fermée'));
    });
    await page.addInitScript((possible) => {
      localStorage.setItem('battle-meme-reglages', JSON.stringify({ qualite: 'basse' }));
      if (!possible) window.RTCPeerConnection = undefined;
      else {
        window.liaisons = [];
        window.RTCPeerConnection = class extends window.RTCPeerConnection {
          constructor(...options) {
            super(...options);
            window.liaisons.push(this);
          }
        };
      }
    }, direct);
    await page.goto(adresse);
    const appareil = Object.assign(new Appareil(), { nom, navigateur, page, erreurs, journal });
    ouverts.push(appareil);
    return appareil;
  }

  // Ce qui lui est arrivé, quand l'essai échoue.
  async raconter() {
    console.log(`\n${this.nom} voit : ${await this.page.evaluate(() => document.querySelector('#menus').innerText.replace(/\s+/g, ' ').slice(0, 300))}`);
    for (const ligne of [...this.erreurs.slice(0, 10), ...this.journal.slice(0, 80)]) console.log(`  ${ligne}`);
  }

  titre() {
    return this.page.evaluate(() => (document.querySelector('#menus').hidden ? 'le combat' : document.querySelector('#menus h1, #menus h2')?.textContent));
  }

  async voir(titre) {
    for (const limite = Date.now() + 45000; (await this.titre()) !== titre; await attendre(60)) if (Date.now() > limite) throw new Error(`${this.nom} attend « ${titre} », et voit « ${await this.titre()} »`);
    await attendre(300); // l'écran finit d'entrer
  }

  async toucher(selecteur, titre) {
    await this.page.click(selecteur);
    if (titre) await this.voir(titre);
  }

  carte(nom, titre = nom) {
    return this.toucher(`.carte-menu:has(strong:text-is("${nom}"))`, titre);
  }

  async versLeWifi() {
    await this.toucher('.gros', 'Menu principal');
    await this.carte('Multijoueur');
    await this.carte('Wi-Fi');
  }

  // Où sont les combattants à l'écran, et leurs dégâts.
  lire() {
    return this.page.evaluate(() => ({
      x: [...document.querySelectorAll('.etiquette')].map((e) => parseFloat(e.style.transform.match(/[\d.]+(?=px)/)[0])),
      degats: [...document.querySelectorAll('#hud .carte')].map((e) => Number(e.textContent.match(/(\d+)\s*%/)?.[1])),
    }));
  }
}

async function jouer(adresse, direct) {
  console.log(direct ? '\nEn direct' : '\nPar le serveur');
  const max = await Appareil.ouvrir('Max', adresse, direct);
  await max.versLeWifi();
  await max.toucher('[data-a="creer"]', 'Votre partie');
  await max.page.waitForFunction(() => document.querySelector('.a-taper strong').textContent.length === 4);
  const code = await max.page.textContent('.a-taper strong');
  // La première fois, on tape le code ; la seconde, on suit le lien du QR code.
  const lea = await Appareil.ouvrir('Léa', direct ? adresse : `${adresse}#wifi=${code}`, direct);
  if (direct) {
    await lea.versLeWifi();
    await lea.toucher('[data-a="taper"]', 'Rejoindre');
    for (const signe of code) await lea.page.keyboard.press(signe.toLowerCase(), { delay: 40 });
  }
  const deux = [max, lea];
  await Promise.all(deux.map((a) => a.voir('Choix du combattant')));
  verifier('ils se trouvent', true);
  await attendre(500);
  await max.toucher('.case[data-id="boxeur"]');
  await lea.toucher('.case[data-id="tesla"]');
  await attendre(400);
  for (const a of deux) await a.toucher('.depart');
  await Promise.all(deux.map(async ({ page }) => {
    await page.waitForFunction(() => /GO/.test(document.querySelector('.annonce')?.textContent), null, { polling: 30, timeout: 90000 });
    await page.waitForFunction(() => !document.querySelector('.annonce').textContent, null, { polling: 30 });
  }));
  verifier('le combat commence sur les deux écrans', true);
  if (direct) verifier('d’un appareil à l’autre, sans passer par le serveur', await max.page.evaluate(() => window.liaisons.some((l) => l.connectionState === 'connected')));

  const avant = await Promise.all(deux.map((a) => a.lire()));
  await max.page.keyboard.press('KeyD', { delay: 500 });
  await attendre(1500);
  await lea.page.keyboard.press('KeyU', { delay: 120 }); // un éclair de Tesla
  await attendre(3000);
  const apres = await Promise.all(deux.map((a) => a.lire()));
  const ecart = ({ x: [a, b] }) => b - a;
  verifier('Max avance sur les deux écrans', [0, 1].every((i) => ecart(apres[i]) < ecart(avant[i]) - 10), [avant, apres]);
  verifier(`Léa le touche : ${apres[0].degats[0]} % sur les deux écrans`, apres[0].degats[0] > 0 && String(apres[0].degats) === String(apres[1].degats), apres);

  await lea.page.keyboard.press('Escape', { delay: 60 });
  await Promise.all(deux.map((a) => a.voir('Pause')));
  for (const a of deux) await a.toucher('[data-a="reprendre"]');
  await Promise.all(deux.map((a) => a.voir('le combat')));
  verifier('la pause vaut pour les deux, et ils repartent ensemble', true);
  await lea.page.keyboard.press('Escape', { delay: 60 });
  await lea.voir('Pause');
  await lea.toucher('[data-a="quitter"]', 'Wi-Fi');
  await max.voir('Votre partie');
  verifier('Max apprend le départ de Léa', /a quitté la partie/.test(await max.page.textContent('.preparer')));
  const erreurs = deux.flatMap((a) => a.erreurs);
  verifier('sans une erreur', !erreurs.length, erreurs.slice(0, 5));
  await Promise.all(ouverts.splice(0).map((a) => a.navigateur.close()));
}

const site = await preview({ preview: { port: 4180, open: false }, build: { outDir: process.env.DOSSIER ?? 'dist' }, logLevel: 'warn' });
try {
  const [adresse] = site.resolvedUrls.local;
  await jouer(adresse, true);
  await jouer(adresse, false);
} catch (erreur) {
  verifier('jusqu’au bout', false, erreur.message.slice(0, 600));
  for (const appareil of ouverts) await appareil.raconter();
}
terminer();
