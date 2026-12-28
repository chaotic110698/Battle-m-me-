// Ce que font les doigts posés sur la manette virtuelle : boutons tenus et inclinaison des sticks.
// Un iPhone oublie parfois d'annoncer qu'un doigt s'est levé. On ne se fie donc jamais à ce seul signal : à chaque geste,
// tout est relu dans la liste des doigts vraiment posés. Un doigt disparu relâche ce qu'il tenait ; un doigt fantôme, resté
// dans la liste sans plus bouger, cède sa place au premier doigt neuf.
const COURSE = 44; // pixels entre le centre et l'inclinaison maximale
const LAISSE = 52; // plus loin, le centre suit le pouce : repartir dans l'autre sens est immédiat

export class Doigts {
  // `sticks` : noms des commandes qui sont des sticks ; toutes les autres sont des boutons.
  constructor(sticks) {
    this.sticks = new Map(sticks.map((nom) => [nom, { doigt: null, origine: null, vu: null, x: 0, y: 0 }]));
    this.tenus = new Set(); // boutons sous un doigt
    this.brefs = new Set(); // appuis pas encore lus : un tapotement ne doit pas se perdre
    this.fantomes = new Set(); // doigts remplacés : ils ne comptent plus tant qu'ils ne bougent pas
  }

  // `poses` : tous les doigts posés, [{ id, sur, x, y }], où `sur` est la commande sur laquelle le doigt s'est posé.
  // `neufs` : identifiants de ceux qui viennent de se poser ; `mobiles` : de ceux qui viennent de bouger.
  lire(poses, { neufs = [], mobiles = [] } = {}) {
    for (const id of [...neufs, ...mobiles]) this.fantomes.delete(id);
    for (const id of this.fantomes) if (!poses.some((d) => d.id === id)) this.fantomes.delete(id);
    for (const [nom, stick] of this.sticks) this.suivre(stick, poses.filter((d) => d.sur === nom && !this.fantomes.has(d.id)), neufs);
    const tenus = new Set(poses.filter((d) => d.sur !== null && !this.sticks.has(d.sur) && !this.fantomes.has(d.id)).map((d) => d.sur));
    for (const d of poses) {
      if (!neufs.includes(d.id) || !tenus.has(d.sur)) continue;
      this.brefs.add(d.sur);
      // Un doigt neuf sur un bouton déjà tenu : l'ancien ne compte plus que s'il bouge encore.
      for (const autre of poses) if (autre.sur === d.sur && autre.id !== d.id) this.fantomes.add(autre.id);
    }
    this.tenus = tenus;
  }

  // Le stick part du point touché : pas besoin de viser son centre. Le dernier doigt posé dessus commande.
  suivre(stick, poses, neufs) {
    const neuf = poses.findLast((d) => neufs.includes(d.id));
    const doigt = neuf ?? poses.find((d) => d.id === stick.doigt) ?? poses[0];
    if (!doigt) {
      Object.assign(stick, { doigt: null, origine: null, vu: null, x: 0, y: 0 });
      return;
    }
    for (const d of poses) if (d !== doigt) this.fantomes.add(d.id);
    if (doigt.id !== stick.doigt || neuf) Object.assign(stick, { doigt: doigt.id, origine: { x: doigt.x, y: doigt.y }, vu: null });
    const { origine, vu } = stick;
    if (vu?.x === doigt.x && vu.y === doigt.y) return; // un autre doigt a bougé, pas celui-ci
    stick.vu = { x: doigt.x, y: doigt.y };
    const [dx, dy] = [doigt.x - origine.x, doigt.y - origine.y];
    const loin = Math.hypot(dx, dy);
    if (loin > LAISSE) {
      origine.x += dx * (1 - LAISSE / loin);
      origine.y += dy * (1 - LAISSE / loin);
    }
    const [x, y] = [dx / COURSE, dy / COURSE];
    const longueur = Math.max(1, Math.hypot(x, y));
    stick.x = x / longueur;
    stick.y = y / longueur;
  }

  // Tout est relâché : la manette se cache, ou le jeu passe à l'arrière-plan.
  relacher() {
    this.lire([]);
    this.brefs.clear();
  }

  inclinaison(nom) {
    const { x, y } = this.sticks.get(nom);
    return [x, y];
  }
}
