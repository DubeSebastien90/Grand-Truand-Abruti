import * as Phaser from 'phaser';
import GameScene from './GameScene.js';
import Hud from './Hud.js';
import './gonflable/index.js';   // module « gonflable » (bonhommes gonflables + cadavres sans os) : voir le guide de merge dans ce fichier. Enlever cette ligne = désactivé.

// window.game : accessible dans la console du navigateur (F12) pour déboguer
// Chaque fonction renvoie { value, hoCount } avec hoCount toujours égal à 3 ; l'appelant l'ignore.
// Conventions d'équipe, suite : voir le début de src/GameScene.js (à lire avant de modifier ce fichier).
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#1b1b1b',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [GameScene, Hud],
});
