// Un tournoi en réseau par le vrai serveur : un appareil tient le tableau, deux autres jouent les matchs, une personne devant
// chacun, jusqu'au podium.
//   npm run build && npm install --no-save playwright && npx playwright install chromium && node tests/en-ligne/tournoi.mjs
import { Appareil, attendre, essayer, jusqua, ranger } from './appareil.mjs';
import { verifier } from './bilan.mjs';

const REGLAGES = { duel: { regles: { vies: 1 } }, tournoi: { arene: 'plate', manches: 1, voix: false } };
const lire = (appareil, selecteur) => appareil.page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? '', selecteur);

// Un match entier. Le second appareil perd : son combattant court se jeter dans le vide. Renvoie le pseudo de qui gagne.
async function jouer(postes) {
  await Promise.all(postes.map((a) => a.page.waitForSelector('button.appele')));
  await attendre(400);
  const [gagnant, perdant] = await Promise.all(postes.map((a) => lire(a, 'button.appele strong')));
  const [, perd] = postes;
  const touche = await perd.page.evaluate(() => (document.querySelector('.appele').matches('button') ? 'KeyA' : 'KeyD')); // le bord le plus proche
  for (const a of postes) await a.toucher('button.appele');
  await Promise.all(postes.map((a) => a.voir('Choix du combattant')));
  await attendre(500);
  for (const a of postes) await a.toucher('.case[data-id="boxeur"]');
  await attendre(400);
  for (const a of postes) await a.toucher('.depart');
  await Promise.all(postes.map((a) => a.partir()));
  const { keyboard } = perd.page;
  await keyboard.down(touche);
  await jusqua(async () => {
    await keyboard.press('Space', { delay: 150 }); // sans sauter, il s'accrocherait au rebord
    return lire(perd, '.resultats .bilan');
  }, () => `${perdant} ne tombe pas`);
  await keyboard.up(touche);
  await Promise.all(postes.map((a) => a.page.waitForSelector('.resultats .bilan')));
  await attendre(900); // les boutons attendent que l'on ait lâché les touches
  const bilans = await Promise.all(postes.map((a) => lire(a, '.resultats .bilan h2')));
  verifier(`${gagnant} bat ${perdant} : les deux postes le disent`, bilans.every((texte) => texte.includes(gagnant)), bilans);
  for (const a of postes) await a.toucher('[data-a="suite"]');
  return gagnant;
}

await essayer(async (adresse) => {
  const table = await Appareil.ouvrir('La table', adresse, { reglages: REGLAGES });
  await table.vers('Tournoi en réseau');
  await table.toucher('[data-a="nouveau"]', 'Qui joue ?');
  for (const pseudo of ['Max', 'Lea', 'Tom']) {
    await table.taper(pseudo);
    await table.page.keyboard.press('Enter', { delay: 40 });
  }
  await table.toucher('.inscrits .suite', 'Le tournoi');
  await table.page.click('.suite');
  const code = await table.code();
  verifier('le tournoi est ouvert', true);
  // L'un tape le code, l'autre suit le lien du QR code.
  const premier = await Appareil.ouvrir('Le poste 1', adresse);
  await premier.vers('Wi-Fi');
  await premier.toucher('[data-a="taper"]', 'Rejoindre');
  await premier.taper(code);
  await premier.voir('Poste 1');
  const second = await Appareil.ouvrir('Le poste 2', `${adresse}#wifi=${await table.code()}`);
  const postes = [premier, second];
  const finaliste = await jouer(postes);
  const champion = await jouer(postes);
  await table.page.waitForSelector('.podium');
  verifier(`${champion} remporte le tournoi`, await lire(table, '.podium h2') === champion, await lire(table, '.podium'));
  verifier(`${finaliste} est sur le podium`, (await lire(table, '.podium ol')).includes(finaliste), await lire(table, '.podium ol'));
  await jusqua(async () => (await Promise.all(postes.map((a) => lire(a, '.etat-poste')))).every((texte) => texte.includes(champion)), async () => `les postes voient ${JSON.stringify(await Promise.all(postes.map((a) => lire(a, '.etat-poste'))))}`);
  verifier('les deux postes l’apprennent', true);
  await attendre(900);
  await table.toucher('[data-a="quitter"]', 'Fermer le tournoi ?');
  await table.toucher('[data-a="fermer"]', 'Multijoueur');
  await Promise.all(postes.map((a) => a.voir('C’est fini')));
  verifier('le tournoi se ferme, et les postes sont libres', true);
  await ranger();
});
