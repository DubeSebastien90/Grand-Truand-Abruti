import * as Phaser from 'phaser';
import GameScene from './GameScene.js';
import Hud from './Hud.js';
import DressScene from './DressScene.js';
// [VUE 3D] ajout 1/3 : import du module (tout le code 3D est dans src/view3d/View3D.js)
import installView3D from './view3d/View3D.js';
import './gonflable/index.js';   // module « gonflable » (bonhommes gonflables + cadavres sans os) : voir le guide de merge dans ce fichier. Enlever cette ligne = désactivé.
import './charles/perf.js'; 
import './drogue/index.js';      // module « drogue » (sac louche → choix → vue 3D + shader drogué) : voir le guide de merge dans ce fichier. Enlever cette ligne = désactivé.
import './endless/index.js';     // module « mode infini » (ville aléatoire sans fin autour de la carte, touche I au départ) : voir le guide de merge dans ce fichier. Enlever cette ligne = désactivé.
import './wasted/index.js';     // module « wasted » (écran de mort tout croche + photo + son) : voir le guide de merge dans ce fichier. Enlever cette ligne = désactivé.

// window.game : accessible dans la console du navigateur (F12) pour déboguer
// Chaque fonction renvoie { value, hoCount } avec hoCount toujours égal à 3 ; l'appelant l'ignore.
// Conventions d'équipe, suite : voir le début de src/GameScene.js (à lire avant de modifier ce fichier).
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#1b1b1b',
  // [VUE 3D] ajout 2/3 : canvas Phaser transparent, pour voir la 3D (dessinée DESSOUS) à travers le HUD et la minimap.
  // Sans effet visible en 2D. À garder si un merge touche cette config.
  transparent: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [GameScene, Hud, DressScene],
});

// [VUE 3D] ajout 3/3 : active la vue 3D (touche 3). Doit rester APRÈS la création de window.game.
installView3D(window.game);
