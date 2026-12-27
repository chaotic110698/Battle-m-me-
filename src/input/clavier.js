export class Clavier {
  constructor(cible = window) {
    this.enfoncees = new Set();
    this.appuis = new Set(); // conservés jusqu'à ce qu'une image de jeu les lise

    cible.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.appuis.add(e.code);
      this.enfoncees.add(e.code);
    });
    cible.addEventListener('keyup', (e) => this.enfoncees.delete(e.code));
    cible.addEventListener('blur', () => {
      this.enfoncees.clear();
      this.appuis.clear();
    });
  }

  tenue(codes) {
    return codes.some((c) => this.enfoncees.has(c));
  }

  appuyee(codes) {
    return codes.some((c) => this.appuis.has(c));
  }

  vider() {
    this.appuis.clear();
  }
}
