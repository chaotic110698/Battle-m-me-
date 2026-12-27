// Gravité et collisions avec les plateformes.
import { PHYSIQUE, CORPS } from '../data/config.js';

const EPSILON = 1e-6;
const DEBORD_SOLIDE = 0.2; // on tient encore un peu au-delà du bord de la plateforme principale

export function deplacer(c, arene, dt, gravite = 1) {
  c.vy = Math.max(c.vy - PHYSIQUE.gravite * gravite * dt, c.etourdissement > 0 ? -Infinity : -(c.chuteRapide ? 24 : PHYSIQUE.chuteMax));
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.sol = null;

  for (const p of arene.plateformes) {
    const solide = p.type === 'solide';
    const demi = p.largeur / 2 + (solide ? DEBORD_SOLIDE : 0);
    const dx = c.x - p.x;
    const auDessusAvant = c.yPrecedent >= p.y - EPSILON;

    if (!solide) {
      if (p !== c.plateformeIgnoree && c.vy <= 0 && auDessusAvant && c.y <= p.y && Math.abs(dx) <= demi) {
        poser(c, p);
      }
      continue;
    }

    const dessous = p.y - p.epaisseur;
    if (Math.abs(dx) >= demi || c.y >= p.y || c.y + CORPS.hauteur <= dessous) continue;
    if (auDessusAvant) {
      poser(c, p);
    } else if (c.yPrecedent + CORPS.hauteur <= dessous + EPSILON) {
      c.y = dessous - CORPS.hauteur;
      c.vy = Math.min(c.vy, 0);
    } else {
      c.x = p.x + Math.sign(c.xPrecedent - p.x) * demi;
      c.vx = 0;
    }
  }
}

function poser(c, plateforme) {
  c.y = plateforme.y;
  c.vy = 0;
  c.sol = plateforme;
}
