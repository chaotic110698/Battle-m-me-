// Des appareils pour de vrai : chacun son navigateur, le jeu construit, et le serveur en ligne.
import { chromium } from 'playwright';
import { preview } from 'vite';
import { terminer, verifier } from './bilan.mjs';

const OPTIONS = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] };
const PATIENCE = 60000; // ms
export const attendre = (ms) => new Promise((fin) => { setTimeout(fin, ms); });
export async function jusqua(condition, quoi) {
  for (const limite = Date.now() + PATIENCE; Date.now() < limite; await attendre(60)) if (await condition()) return;
  throw new Error(await quoi());
}

const ouverts = [];

// Un appareil : sa page, ce qu'on y lit et ce qu'on y touche.
export class Appareil {
  // `direct` : le réseau du lieu laisse les appareils se parler. `reglages` : ceux du jeu.
  static async ouvrir(nom, adresse, { direct = true, reglages = {} } = {}) {
    const navigateur = await chromium.launch(OPTIONS);
    const page = await navigateur.newPage({ viewport: { width: 640, height: 360 } });
    const erreurs = [];
    const journal = [];
    page.setDefaultTimeout(PATIENCE);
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
    await page.addInitScript(([possible, choisis]) => {
      // Sans carte graphique, tout est lent : le décor animé des menus figerait la page des secondes entières.
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
      if (!localStorage.length) localStorage.setItem('battle-meme-reglages', JSON.stringify({ qualite: 'basse', ...choisis }));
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
    }, [direct, reglages]);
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
    await jusqua(async () => await this.titre() === titre, async () => `${this.nom} attend « ${titre} », et voit « ${await this.titre()} »`);
    await attendre(300); // l'écran finit d'entrer
  }

  async toucher(selecteur, titre) {
    await this.page.click(selecteur);
    if (titre) await this.voir(titre);
  }

  carte(nom, titre = nom) {
    return this.toucher(`.carte-menu:has(strong:text-is("${nom}"))`, titre);
  }

  // Du premier écran à une carte de « Multijoueur ».
  async vers(nom) {
    await this.toucher('.gros', 'Menu principal');
    await this.carte('Multijoueur');
    await this.carte(nom);
  }

  // Le code affiché par cet appareil.
  async code() {
    await this.page.waitForFunction(() => document.querySelector('.a-taper strong')?.textContent.length === 4);
    return this.page.textContent('.a-taper strong');
  }

  async taper(texte) {
    for (const signe of texte) await this.page.keyboard.press(signe.toLowerCase(), { delay: 40 });
  }

  // Attend que l'on puisse se battre.
  async partir() {
    const { page } = this;
    await page.waitForFunction(() => /GO/.test(document.querySelector('.annonce')?.textContent), null, { polling: 30, timeout: 2 * PATIENCE });
    await page.waitForFunction(() => !document.querySelector('.annonce').textContent, null, { polling: 30 });
  }

  // Où sont les combattants à l'écran, et leurs dégâts.
  lire() {
    return this.page.evaluate(() => ({
      x: [...document.querySelectorAll('.etiquette')].map((e) => parseFloat(e.style.transform.match(/[\d.]+(?=px)/)[0])),
      degats: [...document.querySelectorAll('#hud .carte')].map((e) => Number(e.textContent.match(/(\d+)\s*%/)?.[1])),
    }));
  }
}

// Sert le jeu construit, joue le `scenario(adresse)`, et raconte ce que voyaient les appareils s'il échoue.
export async function essayer(scenario) {
  const site = await preview({ preview: { port: 4180, open: false }, build: { outDir: process.env.DOSSIER ?? 'dist' }, logLevel: 'warn' });
  try {
    await scenario(site.resolvedUrls.local[0]);
  } catch (erreur) {
    verifier('jusqu’au bout', false, erreur.message.slice(0, 600));
    for (const appareil of ouverts) await appareil.raconter();
  }
  terminer();
}

// Personne n'a vu d'erreur, et tout le monde s'en va.
export async function ranger() {
  const erreurs = ouverts.flatMap((a) => a.erreurs);
  verifier('sans une erreur', !erreurs.length, erreurs.slice(0, 5));
  await Promise.all(ouverts.splice(0).map((a) => a.navigateur.close()));
}
