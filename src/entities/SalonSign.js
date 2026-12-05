import Entity from '../Entity.js';
import with3D from '../decor/with3D.js';

// Le « Salon Makeover » : un cottage crème aux volets bleu pâle, avec son enseigne, son toit rose et ses pots de fleurs.
// Décor seulement : on ne peut ni le toucher ni interagir avec.
// Dans map.js, mettre 'm' sur le trottoir juste sous un bâtiment : ce bâtiment devient le salon.
// L'enseigne se dessine sur le mur, centrée sur la ligne entre la case du 'm' et celle de gauche.
//
// Vue 3D : les murs du salon reçoivent des images de façade (fenêtres à volets, porte avec auvent),
// que View3D affiche sur les côtés des cubes. En 2D, un toit dessiné par-dessus les cache.

const CREAM = '#f6ead0', CREAM_LINE = '#eadbb8', TRIM = '#fffaf0';
const BLUE = '#a9d1e3', BLUE_DARK = '#86b6cc', PINK = '#f4a7b9';
const FLOWERS = [0xf48fb1, 0xffffff, 0xc5a3e8, 0xa9d1e3, 0xffb3c7];

export default class SalonSign extends Entity {
  static symbol = 'm';

  constructor(scene, x, y) {
    super(scene, x, y);
    this.setVisible(false);      // l'entité elle-même est invisible : on dessine le salon autour
    this.body.enable = false;    // pas de collision

    const cx = x - 32;           // centre de l'enseigne et de la porte
    makeFacadeTextures(scene);
    const area = this.dressWalls(cx, y - 64);
    if (area) {
      this.drawRoof(area);
      this.drawPots(area, cx);
    }
    this.drawSign(cx, y - 32);
  }

  // Trouve tous les murs du bâtiment au-dessus de l'enseigne et leur donne une façade de cottage.
  dressWalls(cx, wallY) {
    const byPos = new Map(this.scene.walls.getChildren().map((w) => [w.x + ',' + w.y, w]));
    const start = byPos.get((cx + 32) + ',' + wallY);
    if (!start || start.texture.key !== 'building') return null;
    const found = new Set([start]), todo = [start];
    while (todo.length) {                                  // on suit les murs voisins (même bâtiment)
      const w = todo.pop();
      for (const [dx, dy] of [[64, 0], [-64, 0], [0, 64], [0, -64]]) {
        const n = byPos.get((w.x + dx) + ',' + (w.y + dy));
        if (n && !found.has(n) && n.texture.key === 'building') { found.add(n); todo.push(n); }
      }
    }
    const walls = [...found];
    const area = {
      left: Math.min(...walls.map((w) => w.x)) - 32, right: Math.max(...walls.map((w) => w.x)) + 32,
      top: Math.min(...walls.map((w) => w.y)) - 32, bottom: Math.max(...walls.map((w) => w.y)) + 32,
    };
    for (const w of walls) {
      const front = w.y + 32 === area.bottom;
      let key = (w.x / 64 + w.y / 64) % 2 < 1 ? 'salon_window' : 'salon_plain';   // en damier
      if (front && w.x === cx - 32) key = 'salon_door_left';
      if (front && w.x === cx + 32) key = 'salon_door_right';
      w.setTexture(key).setDisplaySize(64, 64);
    }
    return area;
  }

  // Toit vu du dessus : bardeaux roses en écailles, faîte, cheminée.
  drawRoof({ left, right, top, bottom }) {
    const g = this.scene.add.graphics().setDepth(-9);
    const w = right - left, h = bottom - top;
    g.fillStyle(0xf6bccb).fillRect(left, top, w, h);
    for (let ry = bottom - 8; ry >= top + 8; ry -= 12) {               // de bas en haut : chaque rang chevauche le précédent
      const shift = ((bottom - ry) / 12) % 2 ? 8 : 0;
      for (let rx = left + 8 + shift; rx <= right - 8; rx += 16) {
        g.fillStyle(0xe89aae).fillCircle(rx, ry, 8);
        g.fillStyle(0xf8c9d5).fillCircle(rx, ry - 1.5, 6.5);
      }
    }
    g.fillStyle(0xd97a95).fillRoundedRect(left + 6, top + h / 2 - 4, w - 12, 8, 4);   // faîte
    const chx = left + w * 0.75, chy = top + h * 0.28;                               // cheminée
    g.fillStyle(0xefe2c4).fillRect(chx - 12, chy - 12, 24, 24);
    g.lineStyle(2, 0xc9b48f).strokeRect(chx - 12, chy - 12, 24, 24);
    g.fillStyle(0x6d5a50).fillRect(chx - 7, chy - 7, 14, 14);
    g.lineStyle(6, 0xfff4e0).strokeRect(left + 3, top + 3, w - 6, h - 6);           // bordure crème
  }

  // Pots de fleurs tout autour, sur le trottoir.
  drawPots({ left, right, top, bottom }, cx) {
    const spots = [[left - 18, top - 18], [right + 18, top - 18], [left - 18, bottom + 18], [right + 18, bottom + 18],
      [cx - 88, bottom + 18], [cx + 88, bottom + 18]];                                // de chaque côté de la porte
    for (let px = left + 64; px < right - 32; px += 128) spots.push([px, top - 18]);
    for (let py = top + 64; py < bottom - 32; py += 128) spots.push([left - 18, py], [right + 18, py]);
    const g = this.scene.add.graphics().setDepth(1);
    spots.forEach(([px, py], i) => {
      g.fillStyle(0x000000, 0.2).fillCircle(px + 2, py + 3, 14);                     // ombre
      g.fillStyle(0xd9825b).fillCircle(px, py, 13);                                  // pot en terre cuite
      g.fillStyle(0xb5643f).fillCircle(px, py, 10);
      g.fillStyle(0x6fb36a);                                                         // feuilles
      for (let a = 0; a < 6; a++) g.fillCircle(px + Math.cos(a) * 6, py + Math.sin(a) * 6, 5);
      for (let f = 0; f < 3; f++) {                                                  // 3 fleurs
        const fx = px + Math.cos(f * 2.1 + i) * 5, fy = py + Math.sin(f * 2.1 + i) * 5;
        g.fillStyle(FLOWERS[(i + f) % FLOWERS.length]);
        for (let p = 0; p < 5; p++) g.fillCircle(fx + Math.cos(p * 1.26) * 2.5, fy + Math.sin(p * 1.26) * 2.5, 2.2);
        g.fillStyle(0xffd54f).fillCircle(fx, fy, 1.5);
      }
    });
    addPots3D(this.scene, spots);
  }

  // Enseigne pastel : cadre bleu pâle, fond crème, lettres roses, petits cœurs qui battent.
  drawSign(cx, wallBottom) {
    const scene = this.scene;
    const w = 320, h = 60;
    const cy = wallBottom - h / 2 - 4;
    const g = scene.add.graphics().setDepth(2);
    g.fillStyle(0x000000, 0.25).fillRoundedRect(cx - w / 2 + 5, cy - h / 2 + 5, w, h, 30);   // ombre
    g.fillStyle(0xa9d1e3).fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 30);                 // cadre bleu pâle
    g.fillStyle(0xfff6e6).fillRoundedRect(cx - w / 2 + 6, cy - h / 2 + 6, w - 12, h - 12, 24);
    g.lineStyle(2, 0xf4a7b9).strokeRoundedRect(cx - w / 2 + 10, cy - h / 2 + 10, w - 20, h - 20, 20);

    scene.add.text(cx, cy, 'Salon Makeover', {
      fontFamily: 'kenpixel', fontSize: 28, color: '#e8799a', stroke: '#ffffff', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(3);

    [[-w / 2 - 4, 0], [w / 2 + 4, 400]].forEach(([dx, delay]) => {
      const heart = scene.add.text(cx + dx, cy, '♥', {
        fontFamily: 'monospace', fontSize: 30, color: '#f48fb1', stroke: '#ffffff', strokeThickness: 4,
      }).setOrigin(0.5).setDepth(4);
      scene.tweens.add({ targets: heart, scale: 1.3, duration: 450, delay, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
  }
}

// ---------- Pots de fleurs dans la vue 3D (mêmes places qu'en 2D) ----------
function addPots3D(scene, spots) {
  with3D(scene, 'pots-salon', (THREE, world, group, toM) => {   // toM : pixels 2D → mètres 3D
    const clay = new THREE.MeshLambertMaterial({ color: 0xd9825b });
    const soil = new THREE.MeshLambertMaterial({ color: 0x6b4a35 });
    const leaf = new THREE.MeshLambertMaterial({ color: 0x6fb36a });
    const pot = new THREE.CylinderGeometry(0.2, 0.14, 0.32, 12).translate(0, 0.16, 0);
    const rim = new THREE.CylinderGeometry(0.23, 0.23, 0.06, 12).translate(0, 0.32, 0);
    const dirt = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 12).translate(0, 0.34, 0);
    const bush = new THREE.SphereGeometry(0.11, 8, 6);
    const bloom = new THREE.SphereGeometry(0.055, 8, 6);
    const flowerMats = FLOWERS.map((c) => new THREE.MeshLambertMaterial({ color: c }));
    spots.forEach(([px, py], i) => {
      const p = new THREE.Group();
      p.add(new THREE.Mesh(pot, clay), new THREE.Mesh(rim, clay), new THREE.Mesh(dirt, soil));
      for (let a = 0; a < 5; a++) {                                     // feuillage
        const m = new THREE.Mesh(bush, leaf);
        m.position.set(Math.cos(a * 1.26) * 0.09, 0.43 + (a % 2) * 0.04, Math.sin(a * 1.26) * 0.09);
        p.add(m);
      }
      for (let f = 0; f < 5; f++) {                                     // fleurs
        const m = new THREE.Mesh(bloom, flowerMats[(i + f) % flowerMats.length]);
        m.position.set(Math.cos(f * 1.26 + i) * 0.12, 0.52 + (f % 2) * 0.05, Math.sin(f * 1.26 + i) * 0.12);
        p.add(m);
      }
      p.position.set(toM(px), 0, toM(py));
      group.add(p);
    });
  });
}

// ---------- Images de façade (64 × 192 px = 1 m de large × 3 m de haut dans la vue 3D) ----------
function makeFacadeTextures(scene) {
  const draw = (key, paint) => {
    if (scene.textures.exists(key)) return;   // déjà créées (partie recommencée)
    const tex = scene.textures.createCanvas(key, 64, 192);
    const ctx = tex.getContext();
    wall(ctx);
    paint(ctx);
    tex.refresh();
  };
  draw('salon_window', windowWithShutters);
  draw('salon_plain', hangingBasket);
  draw('salon_door_left', (ctx) => door(ctx, 8));
  draw('salon_door_right', (ctx) => door(ctx, 0));
}

function rect(ctx, color, x, y, w, h) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function circle(ctx, color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

function wall(ctx) {
  rect(ctx, CREAM, 0, 0, 64, 192);
  for (let y = 14; y < 180; y += 12) rect(ctx, CREAM_LINE, 0, y, 64, 1);   // planches horizontales
  rect(ctx, TRIM, 0, 0, 64, 8);                                              // corniche
  rect(ctx, PINK, 0, 8, 64, 3);
  rect(ctx, '#cdbfa8', 0, 180, 64, 12);                                      // soubassement en pierre
}

function windowWithShutters(ctx) {
  for (const sx of [5, 47]) {                                                // volets bleu pâle à lattes
    rect(ctx, BLUE_DARK, sx, 52, 12, 72);
    rect(ctx, BLUE, sx + 1, 53, 10, 70);
    for (let y = 57; y < 122; y += 6) rect(ctx, BLUE_DARK, sx + 2, y, 8, 1);
  }
  rect(ctx, '#ffffff', 18, 50, 28, 76);                                      // cadre blanc
  rect(ctx, '#bfe3f0', 21, 53, 22, 70);                                      // vitre
  rect(ctx, '#e6f6fb', 23, 55, 6, 20);                                       // reflet
  rect(ctx, '#ffffff', 31, 53, 2, 70);                                       // croisillons
  rect(ctx, '#ffffff', 21, 87, 22, 2);
  rect(ctx, BLUE_DARK, 13, 126, 38, 11);                                     // jardinière
  rect(ctx, BLUE, 14, 127, 36, 9);
  for (let i = 0; i < 7; i++) {
    circle(ctx, '#7cb87a', 17 + i * 5, 125, 3);
    circle(ctx, ['#f48fb1', '#ffffff', '#ffd54f'][i % 3], 17 + i * 5, 121 + (i % 2) * 2, 2.5);
  }
}

function hangingBasket(ctx) {
  rect(ctx, '#9a8a78', 31, 30, 2, 34);                                       // crochet et chaîne
  circle(ctx, '#7cb87a', 24, 82, 3);                                         // feuilles qui retombent
  circle(ctx, '#7cb87a', 40, 84, 3);
  circle(ctx, '#7cb87a', 23, 89, 2.5);
  ctx.fillStyle = '#b97a4a';                                                 // panier
  ctx.beginPath(); ctx.arc(32, 70, 12, 0, Math.PI); ctx.fill();
  for (let i = 0; i < 5; i++) circle(ctx, ['#f48fb1', '#c5a3e8', '#ffffff'][i % 3], 22 + i * 5, 67 - (i % 2) * 3, 3.5);
  circle(ctx, '#ffd54f', 32, 65, 2);
}

function door(ctx, x0) {                                                     // moitié de porte double (x0 = 8 : gauche, 0 : droite)
  rect(ctx, BLUE_DARK, x0, 64, 56, 116);
  rect(ctx, BLUE, x0 + 3, 67, 50, 113);
  rect(ctx, '#dff3fa', x0 + 10, 76, 36, 44);                                 // vitre
  rect(ctx, '#ffffff', x0 + 27, 76, 2, 44);
  rect(ctx, BLUE_DARK, x0 + 10, 130, 36, 40);                                // panneau du bas
  rect(ctx, BLUE, x0 + 12, 132, 32, 36);
  circle(ctx, '#e8c25a', x0 === 8 ? 58 : 6, 128, 3);                         // poignée (au centre de la porte double)
  for (let x = 0; x < 64; x += 8) rect(ctx, (x / 8) % 2 ? '#ffffff' : PINK, x, 44, 8, 16);   // auvent rayé
  for (let x = 4; x < 64; x += 8) circle(ctx, (x / 8 | 0) % 2 ? '#ffffff' : PINK, x, 60, 4);
}
