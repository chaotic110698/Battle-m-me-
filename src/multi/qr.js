// Le carré que l'autre appareil photographie pour ouvrir la partie.
import { encode } from 'uqr';

// Les modules noirs d'une même ligne se dessinent d'un trait. Le blanc autour fait partie du code : sans lui, il se lit mal.
export function qr(texte) {
  const { data, size } = encode(texte, { ecc: 'M', border: 3 });
  let trait = '';
  data.forEach((ligne, y) => {
    for (let x = 0; x < size; x += 1) {
      const debut = x;
      while (ligne[x]) x += 1;
      if (x > debut) trait += `M${debut} ${y}h${x - debut}v1H${debut}z`;
    }
  });
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${trait}"/></svg>`;
}
