import Entity from '../Entity.js';

// Entrée du Salon Makeover : appuyer sur E pour ouvrir l'écran de personnalisation.
// Se place à côté du SalonSign (m) sur la map.
export default class DressShop extends Entity {
  static sprite = 'sidewalk';
  static symbol = 'F';

  constructor(scene, x, y) {
    super(scene, x, y);
    this.setVisible(false);
    this.body.setImmovable(true);
    this.solid = false;

    // Indicateur [E] quand le joueur est proche
    this.hint = scene.add.text(x, y - 20, 'Appuie sur E', {
      fontFamily: 'monospace', fontSize: 11, color: '#ffd23f',
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(20).setVisible(false);
  }

  onUpdate(dt) {
    const dist = this.distanceTo(this.scene.player);
    this.hint.setVisible(dist < 100 && !this.scene.player.car);
  }

  onInteract(player) {
    if (player.car) return this.scene.say('Descends de ta voiture d\'abord !');
    this.scene.scene.pause('game');
    this.scene.scene.pause('hud');
    this.scene.scene.launch('dress');
  }
}
