// L'adresse du serveur qui met deux appareils en relation (dossier `serveur` du dépôt), en wss://. Vide, le jeu en Wi-Fi
// redevient « Bientôt ».
export const SERVEUR = import.meta.env?.VITE_SERVEUR ?? 'wss://battle-meme.battlememe.workers.dev';
