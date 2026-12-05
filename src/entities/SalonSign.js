import Entity from '../Entity.js';

// L'enseigne « Salon Makeover » accrochée sur le mur du bâtiment au-dessus du jardin.
// Décor seulement : on ne peut ni la toucher ni interagir avec.
// Dans map.js, mettre 'm' sur le trottoir juste sous le bâtiment : l'enseigne se dessine sur le mur au-dessus,
// centrée sur la ligne entre cette case et celle de gauche.
export default class SalonSign extends Entity {
  static symbol = 'm';

  constructor(scene, x, y) {
    super(scene, x, y);
    this.setVisible(false);      // l'entité elle-même est invisible : on dessine l'enseigne à côté
    this.body.enable = false;    // pas de collision

    const w = 320, h = 64;
    const cx = x - 32;           // centrée entre cette case et celle de gauche
    const cy = y - 32 - h / 2;   // le bas de l'enseigne touche le bas du mur

    const g = scene.add.graphics().setDepth(2);
    g.fillStyle(0x000000, 0.35).fillRoundedRect(cx - w / 2 + 6, cy - h / 2 + 6, w, h, 14);   // ombre
    g.fillStyle(0xffd23f).fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);                // cadre doré
    g.fillGradientStyle(0xff4fa3, 0xffb347, 0x9b5cff, 0x3fd0ff, 1)                          // rose, orange, violet, bleu
      .fillRect(cx - w / 2 + 6, cy - h / 2 + 6, w - 12, h - 12);

    scene.add.text(cx, cy, 'SALON MAKEOVER', {
      fontFamily: 'kenpixel', fontSize: 30, color: '#ffffff', stroke: '#7a1f5c', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(3);

    // petites étoiles qui scintillent aux coins
    for (const [sx, sy, delay] of [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 400], [-w / 2, h / 2, 800], [w / 2, h / 2, 1200]]) {
      const star = scene.add.star(cx + sx, cy + sy, 4, 3, 11, 0xfff6a0).setDepth(4);
      scene.tweens.add({ targets: star, scale: 0.3, alpha: 0.4, angle: 90, duration: 700, delay, yoyo: true, repeat: -1 });
    }
  }
}
