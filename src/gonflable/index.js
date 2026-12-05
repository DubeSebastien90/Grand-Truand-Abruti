// =====================================================================================
//  src/gonflable/index.js : branchement du module « gonflable »
//  (bonhommes allumettes gonflables qui marchent tout croche + cadavres sans os)
// =====================================================================================
//
//  ┌──────────────────────────────── GUIDE DE MERGE ────────────────────────────────┐
//  │ Tout le dossier src/gonflable/ est NOUVEAU → aucun conflit possible ici.        │
//  │                                                                                 │
//  │ Le SEUL fichier existant modifié est src/main.js : UNE ligne ajoutée,           │
//  │     import './gonflable/index.js';                                              │
//  │ Pour désactiver tout le module : enlever (ou commenter) cette ligne.            │
//  │                                                                                 │
//  │ Aucun autre fichier du jeu n'est modifié. Le module se branche « de l'extérieur »│
//  │ au chargement, en enveloppant (monkey-patch) quelques méthodes existantes :     │
//  │   1. GameScene.prototype.create  → démarre le gestionnaire à chaque partie      │
//  │   2. Entity.prototype.onHit      → le bonhomme revole quand il est touché       │
//  │   3. onDeath de chaque classe de CONFIG → crée le cadavre avant la mort normale │
//  │ La méthode d'origine est TOUJOURS appelée : le jeu marche comme avant.          │
//  │                                                                                 │
//  │ Ce que le module suppose du jeu (si un de ces noms change au merge, adapter     │
//  │ ICI, pas dans le jeu) :                                                         │
//  │   - GameScene a une méthode create() et un groupe this.entities                 │
//  │   - les entités ont x, y, rotation (= direction visée), speed, depth, visible,  │
//  │     active, body.velocity, body.enable, onHit(damage, from), onDeath(from)      │
//  │   - Pedestrian a scaredUntil (pour la panique)                                  │
//  │   - Car cache le joueur avec setVisible(false) et le tueur en char a .car       │
//  │   - la physique est Arcade (scene.physics.world.isPaused, overlapRect)          │
//  │                                                                                 │
//  │ Fichiers du module :                                                            │
//  │   index.js       ← ce fichier : branchement, CONFIG, élan, visée molle          │
//  │   SoftBody.js    ← moteur de corps mou (Verlet), sans dépendance                │
//  │   StickFigure.js ← le bonhomme gonflable vivant (simulation + dessin)           │
//  │   Ragdoll.js     ← le cadavre sans os                                           │
//  └─────────────────────────────────────────────────────────────────────────────────┘
//
//  Ce que le module change, vu du joueur :
//   - Player, Cop, Pedestrian, MissionGiver ne sont plus dessinés avec leur image
//     (elle devient transparente mais reste là pour la hitbox) : un bonhomme gonflable
//     (StickFigure.js) est dessiné à la place.
//   - Ils ont de l'ÉLAN : leur vitesse rejoint lentement celle que le jeu demande
//     (ils glissent, dépassent, trébuchent au hasard).
//   - Leur visée visuelle est molle (ressort), mais les balles partent toujours exactement
//     dans la direction du jeu (this.rotation) : le gameplay de tir ne change pas.
//   - À la mort : un cadavre sans os (Ragdoll.js).
//
//  Toutes les données du module sur une entité sont rangées dans UNE propriété :
//  entité.gonflable = { stick, heading, rotVel, cur, hasCur, target, dead }
//  (aucun autre nom n'est ajouté aux entités, pour ne pas entrer en collision avec le jeu).
// =====================================================================================
import * as Phaser from 'phaser';
import GameScene from '../GameScene.js';
import Entity from '../Entity.js';
import Player from '../entities/Player.js';
import Cop from '../entities/Cop.js';
import Pedestrian from '../entities/Pedestrian.js';
import MissionGiver from '../entities/MissionGiver.js';
import StickFigure from './StickFigure.js';
import Ragdoll from './Ragdoll.js';

// -------------------------------------------------------------------------------------
//  CONFIG : quelles classes deviennent gonflables, et de quoi elles ont l'air.
//    color : couleur (ou tableau : une au hasard par personnage)
//    gun   : true = tient un pistolet
//    hat   : couleur d'un chapeau (facultatif)
//    panic : fonction (entité) → true quand elle panique (bras en l'air, hystérique)
//  Pour ajouter un personnage : ajouter une ligne (et son import ci-dessus).
//  Seule la classe exacte compte (une sous-classe n'hérite pas de sa ligne).
// -------------------------------------------------------------------------------------
const CONFIG = new Map([
  [Player, { color: 0xffd23f, gun: true }],
  [Cop, { color: 0x3b82f6, gun: true, hat: 0x1e3a8a }],
  [Pedestrian, {
    color: [0xff6b6b, 0x6bcb77, 0xc77dff, 0xff9f1c, 0x4cc9f0, 0xf1f1f1],
    panic: (e) => e.scene.time.now < e.scaredUntil,
  }],
  [MissionGiver, { color: 0xaaaaaa, hat: 0x5a3e2b }],
]);

// -------------------------------------------------------------------------------------
//  Réglages du mouvement « tout croche »
// -------------------------------------------------------------------------------------
const SLIDE = 6;            // vitesse à laquelle on rejoint la vitesse voulue (plus bas = plus de glisse)
const STUMBLE_RATE = 0.6;   // trébuchements par seconde (environ) quand on bouge
const STUMBLE_ANGLE = 0.9;  // déviation max d'un trébuchement (radians)
const AIM_SPRING = 120;     // force du ressort de visée (visuel seulement)
const AIM_DAMPING = 9;      // amortissement (bas = la visée oscille plus)
const HIT_SPIN = 25;        // secousse de visée quand on est touché

// =====================================================================================
//  PATCH 1 : GameScene.create → démarre le gestionnaire à chaque (re)démarrage de partie
// =====================================================================================
const originalCreate = GameScene.prototype.create;
GameScene.prototype.create = function (...args) {
  const result = originalCreate.apply(this, args);   // le jeu se construit normalement d'abord
  // 'postupdate' : après GameScene.update (donc après les onUpdate des entités) et après la
  // physique Arcade de cette image. Ce qu'on change ici sera utilisé à l'image suivante.
  const onPostUpdate = (time, delta) => manage(this, delta);
  this.events.on('postupdate', onPostUpdate);
  this.events.once('shutdown', () => this.events.off('postupdate', onPostUpdate));   // touche R : on nettoie
  return result;
};

// =====================================================================================
//  PATCH 2 : Entity.onHit → le bonhomme revole et sa visée sursaute, puis dégâts normaux
//  (Player.onHit appelle super.onHit : il passe donc aussi par ici.)
// =====================================================================================
const originalOnHit = Entity.prototype.onHit;
Entity.prototype.onHit = function (damage, from) {
  const st = this.gonflable;
  if (st?.stick) {
    st.stick.kick();
    st.rotVel += Phaser.Math.FloatBetween(-HIT_SPIN, HIT_SPIN);
  }
  return originalOnHit.call(this, damage, from);
};

// =====================================================================================
//  PATCH 3 : onDeath de chaque classe de CONFIG → cadavre sans os, puis mort normale
//  (la mort normale détruit l'entité ou affiche « T'ES MORT » : on crée le cadavre AVANT).
// =====================================================================================
for (const C of CONFIG.keys()) {
  const originalOnDeath = C.prototype.onDeath;   // la sienne, ou celle d'Entity si elle n'en a pas
  C.prototype.onDeath = function (from) {
    this.gonflable ??= {};                       // (mort avant même d'avoir été initialisé)
    if (!this.gonflable.dead) {                  // une seule fois, même si onDeath est rappelé
      this.gonflable.dead = true;
      new Ragdoll(this.scene, this, from);
    }
    return originalOnDeath.call(this, from);
  };
}

// =====================================================================================
//  LE GESTIONNAIRE : appelé à chaque image, pour chaque entité gonflable
// =====================================================================================
function manage(scene, delta) {
  const dt = Math.min(delta / 1000, 0.05);   // en secondes, plafonné (évite les sauts après un lag)
  for (const e of scene.entities.getChildren()) {
    if (!e.active) continue;
    const opts = CONFIG.get(e.constructor);
    if (!opts) continue;                     // pas dans CONFIG (char, balle, argent…) : on n'y touche pas
    if (!e.gonflable) setup(e, opts);        // première fois qu'on la voit (créée par la map ou en cours de partie)
    const st = e.gonflable;
    if (st.dead) continue;                   // morte : c'est Ragdoll qui s'en occupe
    momentum(e, st, dt);
    aim(e, st, dt);
    st.stick.update(delta);
  }
}

// Première fois : cache l'image (la hitbox reste), crée le bonhomme et l'état du module.
function setup(e, opts) {
  e.setAlpha(0);   // setAlpha et pas setVisible : Car.js utilise setVisible pour cacher le joueur dans un char
  e.gonflable = {
    stick: new StickFigure(e, opts),
    heading: e.rotation,                    // direction de visée lissée (lue par StickFigure)
    rotVel: 0,                              // vitesse de rotation du ressort de visée
    cur: new Phaser.Math.Vector2(),         // vitesse « avec élan » qu'on a imposée à l'image précédente
    hasCur: false,                          // false = cur n'est pas valide (début, pause, dans un char)
    target: new Phaser.Math.Vector2(),      // vitesse que le JEU veut
    dead: false,
  };
}

// ÉLAN : le jeu écrit directement la vitesse voulue dans body.velocity (setVelocity, moveAngle, stop).
// Si body.velocity n'est plus celle qu'on a imposée la dernière fois, c'est que le jeu (ou une
// collision) vient d'en demander une nouvelle : elle devient la cible. Puis on remplace la vitesse
// par un mélange entre l'ancienne et la cible → ça glisse et ça dépasse, sans toucher au code du jeu.
function momentum(e, st, dt) {
  const body = e.body;
  if (!body?.enable || e.scene.physics.world.isPaused) { st.hasCur = false; return; }   // dans un char / en pause
  const v = body.velocity;
  if (!st.hasCur) {                     // pas d'historique : on part de la vitesse actuelle
    st.cur.set(v.x, v.y);
    st.target.set(v.x, v.y);
    st.hasCur = true;
  } else if (Math.abs(v.x - st.cur.x) > 0.5 || Math.abs(v.y - st.cur.y) > 0.5) {
    st.target.set(v.x, v.y);            // nouvelle vitesse demandée par le jeu
  }
  st.cur.lerp(st.target, 1 - Math.exp(-SLIDE * dt));   // rejoint la cible en douceur (indépendant du framerate)
  // trébuche au hasard : la vitesse dévie d'un coup
  if (st.cur.length() > 40 && Math.random() < STUMBLE_RATE * dt) {
    st.cur.rotate(Phaser.Math.FloatBetween(-STUMBLE_ANGLE, STUMBLE_ANGLE));
  }
  v.set(st.cur.x, st.cur.y);
}

// VISÉE MOLLE (visuel) : heading suit e.rotation (la vraie direction du jeu) avec un ressort
// sous-amorti, donc il dépasse et oscille. On ne modifie JAMAIS e.rotation : les balles restent précises.
function aim(e, st, dt) {
  const diff = Phaser.Math.Angle.Wrap(e.rotation - st.heading);
  st.rotVel += (diff * AIM_SPRING - st.rotVel * AIM_DAMPING) * dt;
  st.heading = Phaser.Math.Angle.Wrap(st.heading + st.rotVel * dt);
}
