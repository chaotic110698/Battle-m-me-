// L'adresse du serveur qui met deux appareils en relation (dossier `serveur` du dépôt), en wss://. Tant qu'elle est vide,
// le jeu en Wi-Fi reste « Bientôt ».
export const SERVEUR = import.meta.env?.VITE_SERVEUR ?? '';
