// Le serveur du jeu en réseau. Il met des appareils en relation, puis s'efface : le combat passe directement de l'un à
// l'autre par leur Wi-Fi. Si ce n'est pas possible, il fait suivre leurs messages.
// Il ne garde rien : ni compte, ni nom, ni résultat. Tout ce qu'il sait tient dans les connexions ouvertes.
import { Salons } from './salons.js';

export { Salons };

const CLE = /^[\w-]{20,80}$/;

// D'où vient la page ? Des sites permis (`SITES`, dans wrangler.jsonc), ou d'un ordinateur de la maison pour les essais.
const CHEZ_SOI = /^https?:\/\/(localhost|127\.0\.0\.1|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})(:\d+)?$/;
const permise = (origine, sites) => Boolean(origine) && (sites.split(/[\s,]+/).includes(origine) || CHEZ_SOI.test(origine));

// Chacun garde pour lui sa clé ; les autres ne connaissent que ceci.
async function identite(cle) {
  const octets = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle)));
  return [...octets.subarray(0, 12)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(requete, env) {
    const { pathname, searchParams } = new URL(requete.url);
    if (requete.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      if (pathname !== '/') return new Response('Rien ici.', { status: 404 });
      return new Response('Le serveur de Battle même est en ligne.\nIl attend les joueurs : ouvrez le jeu, puis Multijoueur, Wi-Fi.\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (!permise(requete.headers.get('Origin'), env.SITES)) return new Response('Ce site ne peut pas utiliser ce serveur.', { status: 403 });
    const role = { '/hote': 'hote', '/invite': 'invite' }[pathname];
    const cle = searchParams.get('cle') ?? '';
    if (!role || !CLE.test(cle)) return new Response('Demande incomplète.', { status: 400 });
    const adresse = new URL('https://salons/');
    adresse.search = new URLSearchParams({
      role,
      id: await identite(cle),
      ip: requete.headers.get('CF-Connecting-IP') ?? '',
      code: searchParams.get('code') ?? '',
      salon: searchParams.get('salon') ?? '',
      places: searchParams.get('places') ?? '',
    });
    // Un seul objet pour tout le monde, en Europe de l'Ouest : il retrouve un code sans chercher ailleurs.
    const salons = env.SALONS.get(env.SALONS.idFromName('tous'), { locationHint: 'weur' });
    return salons.fetch(new Request(adresse, { headers: { Upgrade: 'websocket' } }));
  },
};
