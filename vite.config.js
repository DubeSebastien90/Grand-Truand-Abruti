// base: './' = chemins relatifs, indispensable pour GitHub Pages
export default {
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,   // Phaser pèse ~1,4 Mo, c'est normal
    assetsInlineLimit: 0,          // un fichier par asset : le joueur ne télécharge que ceux utilisés
  },
};
