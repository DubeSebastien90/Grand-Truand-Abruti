import * as Phaser from 'phaser';
import Entity from '../Entity.js';
import DialogueBox from './DialogueBox.js';

// Tung, le PNJ du spawn. E pour lui parler : il ouvre une boîte de dialogue avec sa face.
// Chaque fois qu'on lui reparle, il passe à la conversation suivante.
const NAME = 'Tung Tung Tung Sahur';
const FACES = ['tung_face_closed', 'tung_face_open'];

const CONVERSATIONS = [
  [
    'Tung tung tung tung tung tung tung tung tung... SAHUR !',
    "Ah, 'scuse. C'est un tic. Chu une bûche de Noël qui a pris vie, pis personne m'a jamais dit d'arrêter.",
    "Tu veux faire du trouble en ville ? Moi aussi. Mais j'ai pas de jambes, ça fait que j'attends icitte depuis 2019.",
  ],
  [
    'Le savais-tu ? Je suis 100 % bois franc. Les termites me suivent sur Instagram.',
    "Si la police te court après, dis-leur que t'es une planche. Ça marche à tout coup.",
    '...',
    'Ça a jamais marché.',
  ],
  [
    'TUNG.',
    '...',
    "Désolé. Il me restait un « tung » de la dernière fois, fallait qu'il sorte.",
  ],
  [
    "J'ai essayé de voler un char une fois. Le volant était trop loin. J'ai pas de bras longs. J'ai pas de bras, en fait.",
    'Va donc voler une voiture pour moi. Pis klaxonne trois fois en passant : tung, tung, tung.',
  ],
];

const OUCH = [
  'Ayoye ! Chu en bois, pas en béton !',
  "Arrête ! Tu vas me transformer en cure-dents !",
  'TUNG ! (ça, c\'était un tung fâché)',
];

export default class Tung extends Entity {
  static sprite = 'tung_top';
  static symbol = 'T';
  static solid = true;

  dialogue = null;
  talks = 0;

  constructor(scene, x, y) {
    super(scene, x, y);
    this.body.setImmovable(true);   // on ne peut pas le pousser
  }

  onInteract(player) {
    if (this.dialogue) return this.dialogue.next();
    player.stop();
    player.body.moves = false;   // le joueur reste figé pendant la jasette
    this.dialogue = new DialogueBox(this.scene, {
      name: NAME,
      faces: FACES,
      lines: CONVERSATIONS[this.talks++ % CONVERSATIONS.length],
      onClose: () => {
        this.dialogue = null;
        if (player.active) player.body.moves = true;
      },
    });
  }

  onUpdate(dt) {
    // il tourne la tête vers le joueur quand il est proche (le sprite regarde vers le bas = angle + 90°)
    const player = this.scene.player;
    if (this.distanceTo(player) < 250) {
      const target = this.angleTo(player) - Math.PI / 2;
      this.rotation = Phaser.Math.Angle.RotateTo(this.rotation, target, 6 * dt);
    }
  }

  onHit(damage, from) {   // invincible, mais il chiale
    if (!from?.isPlayer) return;
    this.scene.say(`Tung : « ${Phaser.Utils.Array.GetRandom(OUCH)} »`);
  }

  destroy(fromScene) {
    this.dialogue?.close();
    super.destroy(fromScene);
  }
}
