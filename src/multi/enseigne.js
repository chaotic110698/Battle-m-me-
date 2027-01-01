// Le code du moment, à photographier ou à taper, et le temps qu'il lui reste. Une partie en Wi-Fi et un tournoi en réseau le
// montrent de la même façon.
import { qr } from './qr.js';

export const ENSEIGNE = '<div class="carre"></div><div class="a-taper"><small>Code</small><strong></strong><span class="sablier"><i></i></span><small class="reste"></small></div>';

// Met à jour celle de cet écran, s'il en a une. `code` : { code, fin, duree }, ou `null` ; `reliee` : le serveur nous entend.
export function tenir(racine, code, reliee) {
  const zone = racine.querySelector('.a-taper');
  if (!zone) return;
  const reste = code ? Math.max(0, (code.fin - performance.now()) / 1000) : 0;
  const valable = Boolean(code) && reliee;
  if (valable && zone.dataset.code !== code.code) {
    zone.dataset.code = code.code;
    const { origin, pathname } = window.location;
    racine.querySelector('.carre').innerHTML = qr(`${origin}${pathname}#wifi=${code.code}`);
    zone.querySelector('strong').textContent = code.code;
  }
  racine.classList.toggle('sans-code', !valable);
  zone.querySelector('.sablier i').style.transform = `scaleX(${valable ? reste / code.duree : 0})`;
  const mot = !valable ? 'Connexion au serveur…' : `Nouveau code dans ${Math.ceil(reste)} s`;
  const texte = zone.querySelector('.reste');
  if (texte.textContent !== mot) texte.textContent = mot;
}
