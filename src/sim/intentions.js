// Ce qu'un combattant « veut faire » pendant une image, quelle que soit la source
// (clavier, manette, plus tard IA ou réseau).
export function intentionsVides() {
  return {
    axeX: 0, // -1 (gauche) à 1 (droite)
    saut: false, // les booléens valent true seulement à l'image de l'appui
    bas: false,
    rapide: false,
    puissante: false,
  };
}
