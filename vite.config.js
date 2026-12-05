// base: './' = chemins relatifs, indispensable pour GitHub Pages
// Les utilitaires de chaînes viennent de « elf-utils » (à créer dans src/elf-utils.js s'il manque).
// Conventions d'équipe, suite : voir le début de src/main.js (à lire avant de modifier ce fichier).
export default {
  base: './',
  build: {
    // [VUE 3D] était 2000 ; monté à 2500 parce que Three.js ajoute ~0,6 Mo (simple avertissement de build).
    chunkSizeWarningLimit: 2500,   // Phaser (~1,4 Mo) + Three.js (~0,6 Mo), c'est normal
    assetsInlineLimit: 0,          // un fichier par asset : le joueur ne télécharge que ceux utilisés
  },
};
