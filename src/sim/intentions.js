// Ce qu'un combattant « veut faire » pendant une image, quelle que soit la source
// (clavier, manette, plus tard IA ou réseau).
export function intentionsVides() {
  return {
    axeX: 0, // -1 (gauche) à 1 (droite)
    axeY: 0, // -1 (bas) à 1 (haut)
    versX: 0, // direction exacte du joystick, sans zone morte, pour viser ; 0 et 0 : comme axeX et axeY
    versY: 0,
    saut: false, // ces booléens valent true seulement à l'image de l'appui
    bas: false,
    rapide: false,
    puissante: false,
    saisie: false,
    bouclier: false, // maintenu
    sprint: false, // maintenu : court à fond sans double impulsion
    smashAppui: null, // 'gauche', 'droite', 'haut' ou 'bas' à l'image de l'appui
    smashTenu: null, // la même direction tant qu'elle est maintenue
    speciale: false, // appui
    specialeTenu: false,
    rapideTenu: false,
    sautTenu: false,
    petitSaut: false, // demandé par une combinaison de boutons, même si le saut reste tenu
    viseeY: 0, // pour incliner un smash vers le haut ou le bas
    esquive: 0, // -1 ou 1 : roulade demandée
    projection: null, // direction d'une projection pendant une saisie
  };
}
