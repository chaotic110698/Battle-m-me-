export default {
  // Chemins relatifs : la version construite peut être hébergée dans un sous-dossier.
  base: './',
  // Three.js dépasse à lui seul la limite habituelle de 500 Ko.
  build: { chunkSizeWarningLimit: 1200 },
};
