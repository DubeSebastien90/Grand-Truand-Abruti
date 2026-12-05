import * as Phaser from 'phaser';
import TalkingNpc from './TalkingNpc.js';
import Cop from '../entities/Cop.js';

// Tung, la bûche qui parle, au spawn.
// Après la première jasette, il rejoint ta gang : il te suit, embarque avec toi en voiture,
// et fesse les policiers à coups de bâton quand t'as des étoiles (ses victimes ne te donnent pas d'étoile).
const FOLLOW_GAP = 110;     // il se tient à cette distance du joueur (px)
const AGGRO_RANGE = 450;    // il charge les policiers à moins de ça (de lui ou du joueur)
const BAT_REACH = 30;       // portée du bâton, au-delà du contact des deux hitbox
const BAT_DAMAGE = 25;      // un policier a 40 PV : deux coups
const BAT_COOLDOWN = 700;   // ms entre deux coups
const BAT_KNOCKBACK = 350;  // le policier recule sous le choc
const SWING_MS = 250;       // durée de l'élan (le corps pivote)
const CHARGE_SPEED = 260;
const CRY_COOLDOWN = 8000;  // ms entre deux cris de guerre

export default class Tung extends TalkingNpc {
  static sprite = 'tung_top';
  static symbol = 'T';
  static npcName = 'Tung Tung Tung Sahur';
  static faces = ['tung_face_closed', 'tung_face_open'];
  static accent = 0xf0a030;
  static speed = 210;

  recruited = false;
  riding = false;     // assis dans la voiture du joueur
  lastSwing = -Infinity;
  lastCry = -Infinity;

  onUpdate(dt) {
    if (!this.recruited) {
      if (this.talks > 0 && !this.dialogue) this.recruit();
      return super.onUpdate(dt);
    }
    const player = this.scene.player;
    if (this.rideAlong(player)) return;
    if (this.dialogue) { this.stop(); return this.face(this.angleTo(player)); }

    const cop = this.findTarget(player);
    if (cop) this.fight(cop);
    else if (this.distanceTo(player) > FOLLOW_GAP) this.walk(this.angleTo(player), this.speed);
    else { this.stop(); this.face(this.angleTo(player)); }
    this.swingPose();
  }

  recruit() {
    this.recruited = true;
    this.body.setImmovable(false);   // sinon il traverse les murs (immobile contre immobile = pas de collision)
    this.scene.say('Tung Tung Tung Sahur rejoint ta gang ! Il fesse les policiers avec son bâton.');
  }

  // En voiture : il disparaît dedans, et ressort à côté du joueur quand celui-ci descend.
  rideAlong(player) {
    if (player.car) {
      if (!this.riding) { this.riding = true; this.stop(); this.setVisible(false).body.enable = false; }
      this.setPosition(player.car.x, player.car.y);
      return true;
    }
    if (this.riding) {
      this.riding = false;
      const back = player.rotation + Math.PI;
      this.body.reset(player.x + Math.cos(back) * 50, player.y + Math.sin(back) * 50);
      this.setVisible(true).body.enable = true;
    }
    return false;
  }

  findTarget(player) {
    if (this.scene.wanted === 0) return null;   // policiers pas fâchés : on les laisse tranquilles
    let best = null, bestD = Infinity;
    for (const e of this.scene.entities.getChildren()) {
      if (!(e instanceof Cop) || !e.active) continue;
      const d = this.distanceTo(e);
      if (d < bestD && (d < AGGRO_RANGE || player.distanceTo(e) < AGGRO_RANGE)) { best = e; bestD = d; }
    }
    return best;
  }

  fight(cop) {
    const now = this.scene.time.now;
    const angle = this.angleTo(cop);
    if (now - this.lastCry > CRY_COOLDOWN) {
      this.lastCry = now;
      this.scene.say('Tung : « TUNG TUNG TUNG SAHUR ! »', 1500);
    }
    const reach = this.body.halfWidth + cop.body.halfWidth + BAT_REACH;
    if (this.distanceTo(cop) > reach) return this.walk(angle, CHARGE_SPEED);
    this.stop();
    this.face(angle);
    if (now - this.lastSwing < BAT_COOLDOWN) return;
    this.lastSwing = now;
    this.scene.physics.velocityFromRotation(angle, BAT_KNOCKBACK, cop.body.velocity);
    this.scene.sound.play('hit', { volume: 0.5 });
    this.scene.cameras.main.shake(60, 0.003);
    cop.onHit(BAT_DAMAGE, this);   // from = Tung, pas le joueur : aucune étoile en plus
  }

  // Le sprite (et le modèle 3D) regarde vers le BAS : rotation = direction - 90°.
  face(angle) { this.rotation = angle - Math.PI / 2; }

  walk(angle, speed) {
    this.face(angle);
    this.scene.physics.velocityFromRotation(angle, speed, this.body.velocity);
  }

  // Élan du bâton : le corps pivote d'un coup puis revient (visible en 2D et en 3D).
  swingPose() {
    const t = (this.scene.time.now - this.lastSwing) / SWING_MS;
    if (t < 1) this.rotation += Math.sin(t * Math.PI) * 0.9;
  }

  static conversations = [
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

  static ouch = [
    'Ayoye ! Chu en bois, pas en béton !',
    'Arrête ! Tu vas me transformer en cure-dents !',
    "TUNG ! (ça, c'était un tung fâché)",
  ];
}
