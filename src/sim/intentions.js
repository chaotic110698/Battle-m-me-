// Ce qu'un combattant « veut faire » pendant une image, quelle que soit la source
// (clavier, manette, plus tard IA ou réseau).
export function intentionsVides() {
  return {
    axeX: 0, // -1 (gauche) à 1 (droite)
    axeY: 0, // -1 (bas) à 1 (haut)
    saut: false, // ces booléens valent true seulement à l'image de l'appui
    bas: false,
    rapide: false,
    puissante: false,
    saisie: false,
    bouclier: false, // maintenu
    smashAppui: null, // 'gauche', 'droite', 'haut' ou 'bas' à l'image de l'appui
    smashTenu: null, // la même direction tant qu'elle est maintenue
    esquive: 0, // -1 ou 1 : roulade demandée
    projection: null, // direction d'une projection pendant une saisie
  };
}
