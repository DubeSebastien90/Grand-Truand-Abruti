// =====================================================================================
//  src/gonflable/StickFigure.js : le bonhomme allumette GONFLABLE (vivant)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « gonflable ») : aucun conflit de merge possible.
//
//  Comme les bonhommes gonflables devant les garages de chars usagés :
//   - seules les HANCHES et les PIEDS suivent l'entité du jeu ;
//   - tout le reste (colonne, tête, bras) est un corps mou poussé par un « souffleur »
//     plein de rafales : il s'écrase, revient, et les bras partent dans tous les sens.
//
//  Qui crée ce bonhomme ? index.js (le gestionnaire), pour chaque entité listée dans sa CONFIG.
//  Qui l'anime ? index.js appelle update(delta) à chaque image.
//  Qui le détruit ? lui-même, quand l'entité est détruite (événement 'destroy' de Phaser).
//  À la mort, Ragdoll.js récupère son corps avec detach().
//
//  Le bonhomme est dessiné DEBOUT, VU DE CÔTÉ (même si le jeu est vu de haut) : ses pieds
//  sont sur une ligne « sol » un peu sous le centre de l'entité (voir floorY).
//
//  Ce qu'il lit de l'entité (si ces noms changent au merge, adapter ici) :
//    who.x, who.y, who.depth, who.active, who.visible, who.speed, who.body.velocity, who.scene
//    who.gonflable.heading (direction de visée lissée, calculée par index.js)
// =====================================================================================
import * as Phaser from 'phaser';
import { SoftBody, STEP, noise } from './SoftBody.js';

export const H = 56;   // hauteur du bonhomme au repos, en pixels (une case de la map = 64)
const G = 900;         // gravité en px/s², vers le bas de l'écran

// Index des 18 points du corps dans body.pts.
//   0 hanches, 1-3 colonne (3 = poitrine), 4 cou, 5 tête,
//   6-9 bras gauche (9 = main), 10-13 bras droit (13 = main, tient le pistolet),
//   14-15 jambe gauche (genou, pied), 16-17 jambe droite (genou, pied)
export const IDX = {
  hips: 0, spine: [1, 2, 3], chest: 3, neck: 4, head: 5,
  armL: [6, 7, 8, 9], armR: [10, 11, 12, 13],
  kneeL: 14, footL: 15, kneeR: 16, footR: 17,
};

// Les « traits » à dessiner : chaque chaîne de points devient une ligne brisée.
const CHAINS = [
  [IDX.hips, IDX.kneeL, IDX.footL], [IDX.hips, IDX.kneeR, IDX.footR],   // jambes
  [IDX.hips, 1, 2, IDX.chest, IDX.neck, IDX.head],                      // colonne jusqu'à la tête
  [IDX.chest, ...IDX.armL], [IDX.chest, ...IDX.armR],                   // bras
];

// Construit un bonhomme debout au repos, centré en x, pieds sur la ligne floorY.
// Les raideurs (3e argument de link) règlent le côté « nouille » : plus bas = plus mou.
export function buildTubeMan(x, floorY) {
  const b = new SoftBody(), hipY = floorY - H * 0.4;
  b.add(x, hipY);                                                         // 0 hanches
  for (let i = 1; i <= 4; i++) b.add(x, hipY - H * 0.1 * i);              // 1-3 colonne, 4 cou
  b.add(x, hipY - H * 0.52);                                              // 5 tête
  for (const side of [-1, 1]) {                                           // 6-9 bras G, 10-13 bras D (pendent un peu)
    for (let j = 1; j <= 4; j++) b.add(x + side * H * 0.04 * j, hipY - H * 0.3 + H * 0.07 * j);
  }
  b.add(x - H * 0.05, hipY + H * 0.2); b.add(x - H * 0.07, floorY);       // 14-15 jambe G
  b.add(x + H * 0.05, hipY + H * 0.2); b.add(x + H * 0.07, floorY);       // 16-17 jambe D

  [[0, 1], [1, 2], [2, 3], [3, 4]].forEach(([a, c]) => b.link(a, c, 0.7));    // colonne en nouille (0.7)
  b.link(4, 5, 1);                                                            // cou → tête : rigide
  for (const arm of [IDX.armL, IDX.armR]) {                                   // bras très mous (0.5)
    [IDX.chest, ...arm].reduce((a, c) => (b.link(a, c, 0.5), c));
  }
  b.link(IDX.hips, IDX.kneeL, 0.8); b.link(IDX.kneeL, IDX.footL, 0.8);        // jambes (0.8)
  b.link(IDX.hips, IDX.kneeR, 0.8); b.link(IDX.kneeR, IDX.footR, 0.8);
  return b;
}

export default class StickFigure {
  // who  : l'entité du jeu (Player, Cop…)
  // opts : sa ligne de CONFIG dans index.js → { color, gun, hat, panic }
  constructor(who, opts) {
    this.who = who;
    this.scene = who.scene;
    this.color = Array.isArray(opts.color) ? Phaser.Utils.Array.GetRandom(opts.color) : opts.color ?? 0xdddddd;
    this.hat = opts.hat ?? null;        // couleur du chapeau, ou null
    this.gun = !!opts.gun;              // tient un pistolet ?
    this.panic = opts.panic ?? null;    // fonction (entité) → true quand elle panique (bras en l'air, hystérique)
    this.seed = Math.random() * 100;    // graine de bruit : chaque bonhomme gigote différemment
    this.t = this.seed;                 // temps du bruit (avance plus vite quand il court/panique)
    this.walkT = 0;                     // phase de marche (pas des pieds)
    this.acc = 0;                       // temps accumulé pas encore simulé
    this.facing = 1;                    // 1 = regarde à droite, -1 = à gauche
    this.hidden = false;                // vrai pendant que l'entité est invisible (dans un char)
    this.body = buildTubeMan(who.x, this.floorY);
    this.gfx = this.scene.add.graphics();
    who.once('destroy', this.destroy, this);   // l'entité disparaît → on efface le dessin
  }

  // La ligne du sol sous ses pieds (un peu sous le centre de la hitbox).
  get floorY() { return this.who.y + H * 0.42; }

  // Appelé par index.js à chaque image (delta en ms).
  update(delta) {
    const w = this.who;
    if (!this.body || !w.active) return;   // corps déjà donné au cadavre, ou entité détruite
    if (!w.visible) {                      // invisible (ex. : le joueur est dans un char) → on cache le dessin
      this.hidden = true;
      return this.gfx.setVisible(false);
    }
    if (this.hidden) {                     // il réapparaît (sort du char) : on recolle le corps sur lui
      this.hidden = false;
      const h = this.body.pts[IDX.hips];
      this.body.translate(w.x - h.x, this.floorY - H * 0.4 - h.y);
    }
    // pas fixes de 1/60 s (max 0.1 s de rattrapage pour ne pas exploser après un lag)
    this.acc += Math.min(delta / 1000, 0.1);
    while (this.acc >= STEP) { this.step(); this.acc -= STEP; }
    this.draw();
  }

  // Un pas de simulation (1/60 s).
  step() {
    const w = this.who, B = this.body, P = B.pts;
    const heading = w.gonflable?.heading ?? w.rotation;
    const v = w.body.velocity, speed = v.length();
    const walk = Math.min(speed / Math.max(w.speed, 1), 1.5);   // 0 = immobile, 1 = vitesse normale
    const panic = !!this.panic?.(w);
    const frenzy = 1 + walk * 0.8 + (panic ? 1.5 : 0);         // multiplicateur de chaos
    this.t += STEP * frenzy;
    this.walkT += STEP * (3 + walk * 11);

    // De quel côté il regarde : vers où il vise (pistolet ou immobile), sinon vers où il marche.
    if (this.gun || Math.abs(v.x) < 15) this.facing = Math.cos(heading) >= 0 ? 1 : -1;
    else this.facing = Math.sign(v.x);
    const f = this.facing, fy = this.floorY;
    const n = (k) => noise(this.t, this.seed + k);   // raccourci : bruit propre au membre k

    B.integrate(0.97);   // frottement de l'air

    // 1) HANCHES : collées à l'entité, avec un rebond à chaque pas. On efface leur élan (px = x).
    const hip = P[IDX.hips];
    hip.x += (w.x - hip.x) * 0.5;
    hip.y += (fy - H * 0.4 - Math.abs(Math.cos(this.walkT)) * 8 * walk - hip.y) * 0.5;
    hip.px = hip.x; hip.py = hip.y;

    // 2) PIEDS : grands pas ridicules. Chaque pied est tiré (mollement, 30 %) vers sa cible.
    for (const [foot, phase] of [[IDX.footL, 0], [IDX.footR, Math.PI]]) {
      const p = P[foot], s = Math.sin(this.walkT + phase), c = Math.cos(this.walkT + phase);
      const tx = w.x + f * s * H * 0.4 * walk + (phase ? 6 : -6);   // avant/arrière
      const ty = fy - Math.max(0, c) * H * 0.35 * walk;             // lève le pied haut
      p.x += (tx - p.x) * 0.3; p.y += (ty - p.y) * 0.3;
    }
    // genoux : gravité + un peu de bruit sur le côté (genoux qui partent n'importe où)
    for (const k of [IDX.kneeL, IDX.kneeR]) B.force(P[k], G * 0.8 * n(k), G);

    // 3) LE SOUFFLEUR : pousse la colonne vers le haut. Force verticale = G - G × pression :
    //    pression > 1 → monte ; pression < 1 → s'écrase. Elle varie avec le bruit (rafales).
    //    En x : bruit (se tortille) et « vent » opposé à la marche (le haut du corps traîne derrière).
    const pressure = 1.3 + 0.9 * n(1) + (panic ? 0.6 : 0) + walk * 0.3;
    [...IDX.spine, IDX.neck, IDX.head].forEach((i, k) => {
      const h = (k + 1) / 5;   // plus c'est haut, plus ça bouge
      B.force(P[i], G * 1.4 * n(2 + k * 0.4) * h * frenzy - v.x * 4 * h, G - G * pressure);
    });

    // 4) LES BRAS : chaque morceau reçoit sa propre rafale, dans toutes les directions.
    [IDX.armL, IDX.armR].forEach((arm, a) => arm.forEach((i, j) => {
      const lift = pressure * 0.9 + 0.9 * n(20 + a * 7 + j);
      B.force(P[i], G * 2.2 * n(10 + a * 7 + j * 1.3) * frenzy, G - G * lift);
    }));

    // 5) PISTOLET : la main droite est tirée (25 %) vers un point devant la poitrine, dans la direction visée.
    //    Purement visuel : les balles du jeu partent toujours du centre de l'entité, dans la vraie direction.
    if (this.gun) {
      const hand = P[IDX.armR[3]], chest = P[IDX.chest];
      hand.x += (chest.x + Math.cos(heading) * H * 0.32 - hand.x) * 0.25;
      hand.y += (chest.y + Math.sin(heading) * H * 0.32 - hand.y) * 0.25;
    }

    B.constrain(5, 1.4);       // 5 passes, étirement max 140 %
    B.floor(fy, 0.7, 0.2);     // rien ne passe sous ses pieds
  }

  // Appelé par index.js quand l'entité reçoit des dégâts : chaque point reçoit un coup au hasard.
  kick(strength = 350) {
    if (!this.body) return;
    for (const p of this.body.pts) {
      this.body.impulse(p, Phaser.Math.FloatBetween(-strength, strength), Phaser.Math.FloatBetween(-strength, strength * 0.3));
    }
  }

  // Dessine le bonhomme + son ombre + son pistolet.
  draw() {
    const w = this.who, g = this.gfx, P = this.body.pts;
    // profondeur : celle de l'entité, + un tout petit peu selon y (ceux plus bas à l'écran passent devant)
    g.setVisible(true).setDepth(w.depth + w.y * 1e-5).clear();
    g.fillStyle(0x000000, 0.35).fillEllipse(w.x, this.floorY, 26, 8);   // ombre au sol
    drawTubeMan(g, this.body, this.color, this.hat, this.facing);
    if (this.gun) {   // un petit trait gris (contour noir) dans la direction visée
      const a = w.gonflable?.heading ?? w.rotation, hand = P[IDX.armR[3]];
      const tx = hand.x + Math.cos(a) * 12, ty = hand.y + Math.sin(a) * 12;
      g.lineStyle(6, 0x111111, 1).lineBetween(hand.x, hand.y, tx, ty);
      g.lineStyle(3, 0x555555, 1).lineBetween(hand.x, hand.y, tx, ty);
    }
  }

  // Ragdoll.js prend le corps (avec son élan) quand l'entité meurt. Après ça, ce bonhomme ne fait plus rien.
  detach() {
    const b = this.body;
    this.body = null;
    this.gfx.setVisible(false);
    return b;
  }

  destroy() { this.gfx.destroy(); }
}

// Dessine un bonhomme (vivant ou mort) dans un Graphics de Phaser :
// tous les traits en noir épais (contour), puis en couleur par-dessus, puis la tête (avec œil et chapeau).
//   f : 1 = regarde à droite, -1 = à gauche (côté de l'œil et de la visière)
export function drawTubeMan(g, body, color, hat, f) {
  const P = body.pts;
  for (const [width, c] of [[7, 0x111111], [4, color]]) {
    g.lineStyle(width, c, 1);
    for (const chain of CHAINS) {
      g.beginPath().moveTo(P[chain[0]].x, P[chain[0]].y);
      for (const i of chain.slice(1)) g.lineTo(P[i].x, P[i].y);
      g.strokePath();
    }
    g.fillStyle(c, 1);
    for (const p of P) g.fillCircle(p.x, p.y, width / 2);   // articulations arrondies (sinon les coins font des trous)
  }
  const head = P[IDX.head], r = H * 0.11;
  g.fillStyle(0x111111, 1).fillCircle(head.x, head.y, r + 1.5);                          // contour de la tête
  g.fillStyle(color, 1).fillCircle(head.x, head.y, r);                                     // la tête
  g.fillStyle(0x111111, 1).fillCircle(head.x + f * r * 0.45, head.y - r * 0.15, 1.6);      // l'œil
  if (hat !== null && hat !== undefined) {
    g.fillStyle(hat, 1).fillRect(head.x - r, head.y - r * 1.5, r * 2, r * 0.9);           // le haut du chapeau
    g.fillRect(head.x - r + f * r * 0.4, head.y - r * 0.7, r * 2, r * 0.3);              // la visière, vers l'avant
  }
}
