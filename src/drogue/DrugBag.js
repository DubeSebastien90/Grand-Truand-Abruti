// =====================================================================================
//  src/drogue/DrugBag.js : le sac de drogue par terre
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « drogue ») : aucun conflit de merge possible.
//
//  C'est une Entity comme les autres (même base que Cash, HealthPack…), mais :
//   - elle n'est PAS dans src/entities/ → la map ne la place pas, elle n'a pas de symbole ;
//     c'est index.js qui la crée par code au début de chaque partie (map.js n'est pas modifié) ;
//   - son image n'existe pas dans bibliotheque/ : elle est DESSINÉE par code (makeTexture)
//     dans une texture nommée 'drug_bag'. La vue 3D la réutilise toute seule (petit cube).
//
//  Quand le joueur marche dessus : on appelle onPickup(sac) (fourni par index.js), qui gèle
//  le jeu et ouvre le dialogue. Le sac ne se redéclenche pas tant que le joueur ne s'est pas
//  éloigné (sinon le dialogue rouvrirait en boucle après « Non »).
// =====================================================================================
import Entity from '../Entity.js';

const KEY = 'drug_bag';   // nom de la texture dessinée par code
const REARM_DISTANCE = 80; // px : distance à laquelle le joueur doit s'éloigner pour réarmer le sac

export default class DrugBag extends Entity {
  static sprite = KEY;    // Entity lit ce nom pour choisir l'image (créée par makeTexture avant le new)
  // pas de static symbol : la map ne le place pas (voir index.js)
  // solid = false (hérité) : on passe à travers, comme l'argent

  armed = true;           // false juste après un déclenchement, jusqu'à ce que le joueur s'éloigne
  onPickup = null;        // fonction (sac) appelée au contact du joueur ; posée par index.js

  constructor(scene, x, y) {
    DrugBag.makeTexture(scene);   // la texture doit exister AVANT super() (Entity l'utilise tout de suite)
    super(scene, x, y);
    this.setDepth(6);   // au-dessus du sol et de l'argent (5), sous les personnages (10)
    // il flotte et brille un peu pour attirer l'œil (tweens de la scène du jeu)
    scene.tweens.add({ targets: this, y: y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: this, angle: 8, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // Appelé chaque image par GameScene (hook onUpdate d'Entity) : réarme quand le joueur est loin.
  onUpdate() {
    if (!this.armed && this.distanceTo(this.scene.player) > REARM_DISTANCE) this.armed = true;
  }

  // Appelé par les collisions de GameScene quand quelque chose me touche.
  onTouch(other) {
    if (!other.isPlayer || !this.armed) return;   // seulement le joueur à pied (en char, il est caché/désactivé)
    this.armed = false;
    this.onPickup?.(this);
  }

  // Dessine un petit sac « ziploc » avec de la poudre blanche, dans une texture Phaser (une seule fois).
  static makeTexture(scene) {
    if (scene.textures.exists(KEY)) return;          // déjà fait (les textures restent d'une partie à l'autre)
    const w = 44, h = 40;
    const tex = scene.textures.createCanvas(KEY, w, h);
    const ctx = tex.getContext();
    // le sac : plastique transparent bleuté avec contour
    ctx.fillStyle = 'rgba(220, 235, 255, 0.55)';
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(4, 6, w - 8, h - 10, 6);
    ctx.fill();
    ctx.stroke();
    // la poudre au fond du sac
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(7, h - 7);
    ctx.quadraticCurveTo(w / 2, h - 22, w - 7, h - 7);
    ctx.closePath();
    ctx.fill();
    // la fermeture « zip » rouge en haut
    ctx.strokeStyle = '#e02424';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(7, 12);
    ctx.lineTo(w - 7, 12);
    ctx.stroke();
    // une étiquette jaune avec un point d'interrogation
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(w / 2 - 7, 16, 14, 11);
    ctx.fillStyle = '#1b1b1b';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('?', w / 2, 25);
    tex.refresh();   // envoie le dessin au GPU
  }
}
