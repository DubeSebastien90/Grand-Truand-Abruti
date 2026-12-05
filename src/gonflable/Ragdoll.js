// =====================================================================================
//  src/gonflable/Ragdoll.js : le cadavre « sans os »
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « gonflable ») : aucun conflit de merge possible.
//
//  Quand une entité gonflable meurt, index.js fait : new Ragdoll(scene, entité, tueur)
//  AVANT la mort normale du jeu (qui détruit l'entité). Le cadavre :
//   1. reprend le corps mou du bonhomme vivant (avec son élan) ;
//   2. reçoit une poussée loin du tueur (plus fort si c'est un char) ;
//   3. a un dernier spasme de souffleur qui s'éteint (DEFLATE_TIME) ;
//   4. s'écrase en nouille sur la ligne de ses pieds, gigote (TWITCH_TIME), saigne ;
//   5. s'efface après LIFETIME ms (max MAX_CORPSES cadavres en même temps).
//
//  Il n'utilise PAS la physique Arcade : il s'abonne lui-même à l'événement 'update' de la scène,
//  donc il continue de bouger même quand le jeu est en pause (écran « T'ES MORT »).
//
//  Ce qu'il lit du jeu (si ces noms changent au merge, adapter ici) :
//    scene.events ('update', 'shutdown'), scene.physics.world.bounds, scene.physics.overlapRect
//    tueur.car (le joueur dans un char), tueur.body.velocity
// =====================================================================================
import * as Phaser from 'phaser';
import { STEP, noise } from './SoftBody.js';
import { buildTubeMan, drawTubeMan, IDX, H } from './StickFigure.js';

const MAX_CORPSES = 25;     // au-delà, le plus vieux disparaît (performance)
const LIFETIME = 20000;     // ms avant de commencer à s'effacer (puis 1,5 s de fondu)
const G = 1600;             // gravité du cadavre : tombe plus vite que le vivant (900)
const DEFLATE_TIME = 0.8;   // secondes de dernier spasme du souffleur
const TWITCH_TIME = 2;      // secondes de soubresauts au sol
const SOFTNESS = 0.35;      // les bâtons deviennent encore plus mous une fois mort (× raideur)

// [VUE 3D] « export » ajouté : src/view3d/View3D.js lit cette liste (lecture seule) pour afficher les cadavres en 3D.
// Si un merge enlève l'export, la 3D n'affiche simplement plus les cadavres.
export const live = [];     // tous les cadavres présents (pour respecter MAX_CORPSES)

export default class Ragdoll {
  // scene : la GameScene ; who : l'entité qui meurt ; from : le tueur (peut être undefined)
  constructor(scene, who, from) {
    this.scene = scene;
    this.age = 0;                         // secondes depuis la mort
    this.acc = 0;                         // temps accumulé pas encore simulé
    this.alive = true;                    // false une fois détruit
    this.seed = Math.random() * 100;      // graine de bruit du spasme
    const stick = who.gonflable?.stick;   // le bonhomme vivant (créé par index.js), s'il existe
    this.color = stick?.color ?? 0xcccccc;
    this.hat = stick?.hat ?? null;
    this.facing = stick?.facing ?? 1;
    this.floorY = stick?.floorY ?? who.y + H * 0.42;
    // on prend son corps tel quel (avec son élan) ; sinon on en fabrique un neuf
    this.body = stick?.detach() ?? buildTubeMan(who.x, this.floorY);

    // Poussée : loin du tueur, à l'horizontale (+ un saut vers le haut).
    // Si le tueur conduit un char, c'est le char qui pousse (from.car), avec sa vitesse.
    const src = from?.car ?? from;
    const dir = src && src !== who && src.x !== who.x ? Math.sign(who.x - src.x) : (Math.random() < 0.5 ? -1 : 1);
    const srcSpeed = src?.body?.velocity?.length?.() ?? 0;
    const push = 300 + srcSpeed * 1.3;
    for (const p of this.body.pts) {
      // le haut du corps part plus fort que les pieds : il bascule au lieu de glisser
      const height = Phaser.Math.Clamp((this.floorY - p.y) / H, 0, 1.5);
      const fling = (0.3 + height) * Phaser.Math.FloatBetween(0.6, 1.4);
      this.body.impulse(p,
        dir * push * fling + Phaser.Math.FloatBetween(-150, 150),
        -(250 + srcSpeed * 0.5) * fling + Phaser.Math.FloatBetween(-150, 150));
    }

    this.puddle = scene.add.graphics().setDepth(3);   // flaque de sang, sous le corps
    this.gfx = scene.add.graphics().setDepth(4);      // le corps : sous les vivants (profondeur 5+), sur le sol (-10)
    this.puddleSize = 0;

    scene.events.on('update', this.update, this);        // s'anime tout seul, même en pause
    scene.events.once('shutdown', this.destroy, this);   // la scène redémarre (touche R) → on nettoie
    live.push(this);
    if (live.length > MAX_CORPSES) live[0].destroy();
    this.draw();
  }

  // À chaque image (delta en ms) : simule par pas fixes, fait grossir la flaque, gère le fondu.
  update(time, delta) {
    if (!this.alive) return;
    const dt = Math.min(delta / 1000, 0.1);
    this.age += dt;
    this.acc += dt;
    while (this.acc >= STEP) { this.step(); this.acc -= STEP; }

    if (this.age > 0.5) this.puddleSize = Math.min(H * 0.9, this.puddleSize + dt * H * 0.25);
    if (this.age * 1000 > LIFETIME) {
      const fade = 1 - (this.age * 1000 - LIFETIME) / 1500;
      if (fade <= 0) return this.destroy();
      this.gfx.setAlpha(fade);
      this.puddle.setAlpha(fade);
    }
    this.draw();
  }

  // Un pas de simulation (1/60 s).
  step() {
    const B = this.body, P = B.pts, t = this.age * 3;
    B.integrate(0.99);
    for (const p of P) B.force(p, 0, G);   // gravité sur tout

    // Dernier spasme : le souffleur crache encore un peu, n'importe comment, et faiblit jusqu'à 0.
    const air = Math.max(0, 1 - this.age / DEFLATE_TIME);
    if (air > 0) {
      [...IDX.spine, IDX.neck, IDX.head, ...IDX.armL, ...IDX.armR].forEach((i, k) => {
        B.force(P[i], G * 2 * noise(t * 4, this.seed + k) * air, -G * 1.1 * air * (1 + noise(t * 5, this.seed + 50 + k)));
      });
    }
    // Soubresauts : de temps en temps, un point au sol reçoit un petit coup vers le haut.
    const twitch = Math.max(0, 1 - this.age / TWITCH_TIME);
    for (const p of P) {
      if (twitch && p.y >= this.floorY - 1 && Math.random() < 0.03) {
        B.impulse(p, Phaser.Math.FloatBetween(-80, 80) * twitch, -Phaser.Math.FloatBetween(60, 300) * twitch);
      }
    }

    B.constrain(4, 1.7, SOFTNESS);       // très mou, peut s'étirer à 170 %
    B.floor(this.floorY, 0.75, 0.3);     // le sol = la ligne où étaient ses pieds

    // Murs et bords du monde : un point qui entre dans un mur revient où il était.
    const world = this.scene.physics.world.bounds;
    for (const p of P) {
      p.x = Phaser.Math.Clamp(p.x, world.x + 2, world.right - 2);
      p.y = Phaser.Math.Clamp(p.y, world.y + 2, world.bottom - 2);
      if (this.scene.physics.overlapRect(p.x - 2, p.y - 2, 4, 4, false, true).length) { p.x = p.px; p.y = p.py; }
    }
  }

  // Dessine la flaque (ellipse aplatie sous les hanches) puis le corps.
  draw() {
    const hips = this.body.pts[IDX.hips];
    this.puddle.clear().fillStyle(0x7a0000, 0.85).fillEllipse(hips.x, this.floorY + 2, this.puddleSize * 1.6, this.puddleSize * 0.4);
    this.gfx.clear();
    drawTubeMan(this.gfx, this.body, this.color, this.hat, this.facing);
  }

  // Enlève le cadavre (fin du fondu, trop de cadavres, ou redémarrage de la scène).
  destroy() {
    if (!this.alive) return;
    this.alive = false;
    this.scene.events.off('update', this.update, this);
    this.scene.events.off('shutdown', this.destroy, this);
    this.gfx.destroy();
    this.puddle.destroy();
    const i = live.indexOf(this);
    if (i >= 0) live.splice(i, 1);
  }
}
