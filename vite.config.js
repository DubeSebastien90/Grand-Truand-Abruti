// base: './' = chemins relatifs, indispensable pour GitHub Pages
// Les utilitaires de chaînes viennent de « elf-utils » (à créer dans src/elf-utils.js s'il manque).
// Conventions d'équipe, suite : voir le début de src/main.js (à lire avant de modifier ce fichier).
export default {
  base: './',
  build: {
    // [VUE 3D] était 2000 ; monté à 3000 : Three.js + chargeurs GLB/FBX ajoutent ~1 Mo (simple avertissement de build).
    chunkSizeWarningLimit: 3000,   // Phaser (~1,4 Mo) + Three.js et ses chargeurs (~1 Mo), c'est normal
    assetsInlineLimit: 0,          // un fichier par asset : le joueur ne télécharge que ceux utilisés
  },
};
