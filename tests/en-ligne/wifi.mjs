// Deux navigateurs se retrouvent par le vrai serveur et se battent, comme deux téléphones dans un salon : une fois en direct,
// une fois par le serveur, comme si le réseau du lieu les séparait.
//   npm run build && npm install --no-save playwright && npx playwright install chromium && node tests/en-ligne/wifi.mjs
import { Appareil, attendre, essayer, jusqua, ranger } from './appareil.mjs';
import { verifier } from './bilan.mjs';

async function jouer(adresse, direct) {
  console.log(direct ? '\nEn direct' : '\nPar le serveur');
  const max = await Appareil.ouvrir('Max', adresse, { direct });
  await max.vers('Wi-Fi');
  await max.toucher('[data-a="creer"]', 'Votre partie');
  const code = await max.code();
  // La première fois, on tape le code ; la seconde, on suit le lien du QR code.
  const lea = await Appareil.ouvrir('Léa', direct ? adresse : `${adresse}#wifi=${code}`, { direct });
  if (direct) {
    await lea.vers('Wi-Fi');
    await lea.toucher('[data-a="taper"]', 'Rejoindre');
    await lea.taper(code);
  }
  const deux = [max, lea];
  await Promise.all(deux.map((a) => a.voir('Choix du combattant')));
  verifier('ils se trouvent', true);
  await attendre(500);
  await max.toucher('.case[data-id="boxeur"]');
  await lea.toucher('.case[data-id="tesla"]');
  await attendre(400);
  for (const a of deux) await a.toucher('.depart');
  await Promise.all(deux.map((a) => a.partir()));
  verifier('le combat commence sur les deux écrans', true);
  if (direct) verifier('d’un appareil à l’autre, sans passer par le serveur', await max.page.evaluate(() => window.liaisons.some((l) => l.connectionState === 'connected')));

  const lire = () => Promise.all(deux.map((a) => a.lire()));
  const ecart = ({ x: [a, b] }) => b - a;
  const avant = await lire();
  await max.page.keyboard.down('KeyD');
  await jusqua(async () => (await lire()).every((vue, i) => ecart(vue) < ecart(avant[i]) - 10), () => 'Max n’avance pas sur les deux écrans');
  await max.page.keyboard.up('KeyD');
  verifier('Max avance sur les deux écrans', true);
  // Les éclairs de Tesla : les dégâts sont les mêmes partout.
  for (let i = 0; i < 12 && !(await max.lire()).degats[0]; i += 1) {
    await lea.page.keyboard.press('KeyU', { delay: 150 });
    await attendre(1500);
  }
  await jusqua(async () => { const [a, b] = await lire(); return a.degats[0] > 0 && String(a.degats) === String(b.degats); }, async () => `les dégâts diffèrent : ${JSON.stringify(await lire())}`);
  verifier(`Léa le touche : ${(await max.lire()).degats[0]} % sur les deux écrans`, true);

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
  await ranger();
}

await essayer(async (adresse) => {
  await jouer(adresse, true);
  await jouer(adresse, false);
});
