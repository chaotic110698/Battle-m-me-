// Ce que les essais en ligne ont vérifié.
let rates = 0;

export function verifier(nom, vrai, vu = '') {
  console.log(vrai ? `✓ ${nom}` : `✗ ${nom} : ${JSON.stringify(vu)}`);
  if (!vrai) rates += 1;
}

export function terminer() {
  console.log(rates ? `${rates} échec(s)` : 'Tout va bien.');
  process.exit(rates ? 1 : 0);
}
