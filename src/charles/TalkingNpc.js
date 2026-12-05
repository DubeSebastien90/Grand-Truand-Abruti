import * as Phaser from 'phaser';
import Entity from '../Entity.js';
import DialogueBox from './DialogueBox.js';

// Un PNJ qui jase : E ouvre une boîte de dialogue avec sa face (bouche qui bouge).
// Chaque fois qu'on lui reparle, il passe à la conversation suivante.
//
// Pour en créer un : hériter de cette classe et remplir les static ci-dessous.
// Le sprite vu de haut doit regarder vers le BAS (il se tourne vers le joueur tout seul).
export default class TalkingNpc extends Entity {
  static solid = true;
  static npcName = '???';
  static faces = [];           // [bouche fermée, bouche ouverte]
  static accent = 0xf0a030;    // couleur du cadre et de l'étiquette du nom
  static conversations = [];   // tableau de conversations, une conversation = tableau de lignes
  static ouch = [];            // ce qu'il dit quand le joueur lui tire dessus

  dialogue = null;
  talks = 0;

  constructor(scene, x, y) {
    super(scene, x, y);
    this.body.setImmovable(true);   // on ne peut pas le pousser
  }

  onInteract(player) {
    if (this.dialogue) return this.dialogue.next();
    const C = this.constructor;
    player.stop();
    player.body.moves = false;   // le joueur reste figé pendant la jasette
    this.dialogue = new DialogueBox(this.scene, {
      name: C.npcName,
      faces: C.faces,
      accent: C.accent,
      lines: C.conversations[this.talks++ % C.conversations.length],
      onClose: () => {
        this.dialogue = null;
        if (player.active) player.body.moves = true;
      },
    });
  }

  onUpdate(dt) {
    // il tourne la tête vers le joueur quand il est proche (le sprite regarde vers le bas = angle - 90°)
    const player = this.scene.player;
    if (this.distanceTo(player) < 250) {
      const target = this.angleTo(player) - Math.PI / 2;
      this.rotation = Phaser.Math.Angle.RotateTo(this.rotation, target, 6 * dt);
    }
  }

  onHit(damage, from) {   // invincible, mais il chiale
    const ouch = this.constructor.ouch;
    if (!from?.isPlayer || !ouch.length) return;
    this.scene.say(`${this.constructor.npcName} : « ${Phaser.Utils.Array.GetRandom(ouch)} »`);
  }

  destroy(fromScene) {
    this.dialogue?.close();
    super.destroy(fromScene);
  }
}
