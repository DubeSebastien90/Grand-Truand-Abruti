import Entity from '../Entity.js';
import dressStreets from '../decor/streets.js';
import dressGarden from '../decor/garden.js';

// Embellit les immeubles de la ville : chaque bâtiment rectangulaire en « building » devient un immeuble de brique
// avec son propre style (couleur de brique, fenêtres droites ou en arc, corniche, balcons, porte).
// Le mur d'enceinte de la carte et les bâtiments déjà décorés (ex. : le Salon Makeover) ne sont pas touchés.
// Dans map.js, mettre 'h' UNE fois n'importe où sur la route : l'entité est invisible et décore toute la ville.
//
// Vue 3D : les murs reçoivent des images de façade (64 × 192 px = 1 m × 3 m) que View3D met sur les côtés des cubes.
// En 2D : un toit plat (parapet, gravier, climatiseurs…) est dessiné par-dessus.

// Un style par immeuble, dans l'ordre de la carte (de haut en bas, de gauche à droite), puis on recommence.
export const STYLES = [   // exporté : le mode infini (src/endless/World.js) habille ses immeubles avec
  { brick: 0xa4442f, frame: 0xffffff, arch: false, cornice: 0x2f2f2f, door: 0x2e5e3a, balcony: true, roof: 0x8a8a8a },
  { brick: 0x7a4a32, frame: 0xf3e6c8, arch: true, cornice: 0xf3eee4, door: 0x6b2b2b, balcony: false, roof: 0x6e6a66 },
  { brick: 0xc27a4a, frame: 0x2f4f6f, arch: false, cornice: 0xefe6d6, door: 0x2f4f6f, balcony: false, roof: 0x9a958c },
  { brick: 0xd8b56a, frame: 0xffffff, arch: true, cornice: 0x7a3b2e, door: 0x3b5d7a, balcony: true, roof: 0x7d8a7a },
  { brick: 0x6e2a2e, frame: 0xffffff, arch: false, cornice: 0xf3eee4, door: 0x1f1f1f, balcony: true, roof: 0x5e5e5e },
  { brick: 0xa89a88, frame: 0x3a3a3a, arch: true, cornice: 0x3a3a3a, door: 0xa83a3a, balcony: false, roof: 0xb0aaa0 },
  { brick: 0x8c3a24, frame: 0xe8e0cc, arch: true, cornice: 0x2f4a3a, door: 0x2a7a7a, balcony: true, roof: 0x77736d },
];

const css = (n) => '#' + n.toString(16).padStart(6, '0');
const shade = (n, f) => ((Math.min(255, (n >> 16) * f) << 16) | (Math.min(255, ((n >> 8) & 255) * f) << 8) | Math.min(255, (n & 255) * f));

export default class CityBuildings extends Entity {
  static symbol = 'h';

  constructor(scene, x, y) {
    super(scene, x, y);
    this.setVisible(false);
    this.body.enable = false;
    // On attend la fin de GameScene.create : tous les murs de la carte existent alors.
    scene.events.once('create', () => this.dressCity());
  }

  dressCity() {
    this.findBuildings().forEach((b, i) => {
      const n = i % STYLES.length, style = STYLES[n];
      makeFacades(this.scene, n, style);
      const doorX = b.left + Math.floor((b.right - b.left) / 128) * 64 + 32;   // porte au milieu de la façade du bas
      for (const w of b.walls) {
        const key = w.y + 32 === b.bottom && w.x === doorX ? 'brick' + n + '_door' : 'brick' + n + '_window';
        w.setTexture(key).setDisplaySize(64, 64);
      }
      this.drawRoof(b, style, i);
    });
    dressStreets(this.scene);   // lignes jaunes, bordures de trottoir, lampadaires
    dressGarden(this.scene);    // le jardin cottage anglais (après les rues : il garde leurs bordures)
  }

  // Groupes de murs « building » qui forment un rectangle plein (le mur d'enceinte est exclu).
  findBuildings() {
    const walls = this.scene.walls.getChildren().filter((w) => w.texture.key === 'building');
    const byPos = new Map(walls.map((w) => [w.x + ',' + w.y, w]));
    const seen = new Set(), buildings = [];
    for (const first of walls) {
      if (seen.has(first)) continue;
      const group = [first], todo = [first];
      seen.add(first);
      while (todo.length) {
        const w = todo.pop();
        for (const [dx, dy] of [[64, 0], [-64, 0], [0, 64], [0, -64]]) {
          const nb = byPos.get((w.x + dx) + ',' + (w.y + dy));
          if (nb && !seen.has(nb)) { seen.add(nb); group.push(nb); todo.push(nb); }
        }
      }
      const b = {
        walls: group,
        left: Math.min(...group.map((w) => w.x)) - 32, right: Math.max(...group.map((w) => w.x)) + 32,
        top: Math.min(...group.map((w) => w.y)) - 32, bottom: Math.max(...group.map((w) => w.y)) + 32,
      };
      // presque plein (un atelier peut faire une encoche dans le mur) ; le mur d'enceinte, lui, est vide au milieu
      const filled = group.length >= 0.8 * ((b.right - b.left) / 64) * ((b.bottom - b.top) / 64);
      if (filled && b.right - b.left >= 128 && b.bottom - b.top >= 128) buildings.push(b);
    }
    return buildings.sort((a, b) => a.top - b.top || a.left - b.left);
  }

  // Toit plat vu du dessus : parapet de brique, gravier, et des détails différents selon l'immeuble.
  drawRoof({ walls, left, right, top, bottom }, style, i) {
    const g = this.scene.add.graphics().setDepth(-9);
    const w = right - left, h = bottom - top;
    const isWall = new Set(walls.map((t) => t.x + ',' + t.y));
    for (const t of walls) {                                                         // case par case : suit les encoches
      const x0 = t.x - 32, y0 = t.y - 32;
      g.fillStyle(style.roof).fillRect(x0, y0, 64, 64);                              // toit
      g.fillStyle(shade(style.roof, 0.85));                                          // gravier
      for (let k = 0; k < 14; k++) g.fillRect(x0 + ((k * 23 + t.x) % 60), y0 + ((k * 41 + t.y) % 60), 2, 2);
      for (const [dx, dy] of [[64, 0], [-64, 0], [0, 64], [0, -64]]) {               // bord extérieur : parapet + corniche
        if (isWall.has((t.x + dx) + ',' + (t.y + dy))) continue;
        const px = dx > 0 ? x0 + 56 : x0, py = dy > 0 ? y0 + 56 : y0;
        const pw = dx ? 8 : 64, ph = dy ? 8 : 64;
        g.fillStyle(shade(style.brick, 0.85)).fillRect(px, py, pw, ph);
        g.fillStyle(style.cornice).fillRect(dx > 0 ? x0 + 62 : px, dy > 0 ? y0 + 62 : py, dx ? 2 : 64, dy ? 2 : 64);
      }
    }
    g.fillStyle(0x4a4a4a).fillRect(left + 24, top + 24, 22, 22);                      // trappe d'accès
    g.fillStyle(0x6a6a6a).fillRect(left + 27, top + 27, 16, 16);

    const cx = left + w / 2, cy = top + h / 2;
    switch (i % 4) {
      case 0:                                                                        // climatiseurs
        for (const dx of [-60, 40]) {
          g.fillStyle(0xd8d8d8).fillRect(cx + dx, cy - 22, 44, 44);
          g.fillStyle(0x9a9a9a).fillCircle(cx + dx + 22, cy, 15);
          g.fillStyle(0x5a5a5a).fillCircle(cx + dx + 22, cy, 4);
        }
        break;
      case 1:                                                                        // réservoir d'eau en bois
        g.fillStyle(0x000000, 0.2).fillCircle(cx + 64, cy + 6, 34);
        g.fillStyle(0x8b5a3c).fillCircle(cx + 60, cy, 34);
        g.lineStyle(3, 0x5e3a24).strokeCircle(cx + 60, cy, 26).strokeCircle(cx + 60, cy, 16);
        g.fillStyle(0x5e3a24).fillCircle(cx + 60, cy, 5);
        break;
      case 2:                                                                        // puits de lumière
        for (const dx of [-70, 20]) {
          g.fillStyle(0xe0e0e0).fillRect(cx + dx, cy - 26, 56, 52);
          g.fillStyle(0x9fc3d6).fillRect(cx + dx + 4, cy - 22, 48, 44);
          g.fillStyle(0xd8eef7).fillRect(cx + dx + 8, cy - 18, 12, 36);
        }
        break;
      default:                                                                       // toit vert
        for (const [dx, dy] of [[-80, -40], [10, -40], [-80, 10], [10, 10]]) {
          g.fillStyle(0x5e9a52).fillRoundedRect(cx + dx, cy + dy, 70, 34, 8);
          g.fillStyle(0x7cb87a);
          for (let k = 0; k < 5; k++) g.fillCircle(cx + dx + 10 + k * 12, cy + dy + 12 + (k % 2) * 10, 6);
        }
    }
  }
}

// ---------- Images de façade d'un style (n = numéro du style) ----------
function makeFacades(scene, n, style) {
  const draw = (key, paint) => {
    if (scene.textures.exists(key)) return;   // déjà créée (partie recommencée)
    const tex = scene.textures.createCanvas(key, 64, 192);
    const ctx = tex.getContext();
    bricks(ctx, style, n);
    paint(ctx);
    tex.refresh();
  };
  draw('brick' + n + '_window', (ctx) => { windowAt(ctx, style, 30, style.balcony); windowAt(ctx, style, 104, false); });
  draw('brick' + n + '_door', (ctx) => { windowAt(ctx, style, 30, style.balcony); door(ctx, style); });
}

function rect(ctx, color, x, y, w, h) { ctx.fillStyle = typeof color === 'number' ? css(color) : color; ctx.fillRect(x, y, w, h); }

function bricks(ctx, style, n) {
  rect(ctx, shade(style.brick, 1.6), 0, 0, 64, 192);                         // mortier
  for (let row = 0, y = 0; y < 192; row++, y += 6) {
    for (let x = row % 2 ? -6 : 0; x < 64; x += 12) {
      const v = 0.88 + (((x * 7 + y * 13 + n * 5) % 9) / 9) * 0.24;          // briques un peu différentes
      rect(ctx, shade(style.brick, v), x + 1, y + 1, 10, 4);
    }
  }
  rect(ctx, style.cornice, 0, 0, 64, 10);                                    // corniche avec denticules
  for (let x = 2; x < 64; x += 8) rect(ctx, shade(style.cornice, 0.75), x, 10, 4, 4);
  rect(ctx, '#8d8a84', 0, 182, 64, 10);                                      // soubassement en pierre
}

function windowAt(ctx, style, y, balcony) {
  const x = 17, w = 30, h = 50;
  if (style.arch) {                                                          // arc en pierre au-dessus
    ctx.fillStyle = '#d9d2c3';
    ctx.beginPath(); ctx.arc(x + w / 2, y + 15, w / 2 + 4, Math.PI, 0); ctx.fill();
  } else {
    rect(ctx, '#d9d2c3', x - 3, y - 4, w + 6, 5);                            // linteau en pierre
  }
  ctx.fillStyle = css(style.frame);                                          // cadre
  if (style.arch) { ctx.beginPath(); ctx.arc(x + w / 2, y + 15, w / 2, Math.PI, 0); ctx.fill(); }
  rect(ctx, style.frame, x, y + (style.arch ? 15 : 0), w, h - (style.arch ? 15 : 0));
  ctx.fillStyle = '#9fc3d6';                                                 // vitre
  if (style.arch) { ctx.beginPath(); ctx.arc(x + w / 2, y + 15, w / 2 - 3, Math.PI, 0); ctx.fill(); }
  rect(ctx, '#9fc3d6', x + 3, y + (style.arch ? 15 : 3), w - 6, h - (style.arch ? 18 : 6));
  rect(ctx, '#d8eef7', x + 5, y + 18, 5, 16);                                // reflet
  rect(ctx, style.frame, x + w / 2 - 1, y + 3, 2, h - 6);                    // croisillons
  rect(ctx, style.frame, x + 3, y + 28, w - 6, 2);
  rect(ctx, '#d9d2c3', x - 4, y + h, w + 8, 4);                              // rebord
  if (balcony) {                                                             // balcon en fer forgé
    rect(ctx, '#1f1f1f', 4, y + h + 4, 56, 3);
    rect(ctx, '#1f1f1f', 4, y + h - 12, 56, 2);
    for (let bx = 6; bx < 60; bx += 6) rect(ctx, '#1f1f1f', bx, y + h - 12, 1, 16);
  }
}

function door(ctx, style) {
  rect(ctx, '#d9d2c3', 14, 96, 36, 86);                                      // encadrement en pierre
  rect(ctx, style.frame, 17, 99, 30, 10);                                    // imposte vitrée
  rect(ctx, '#9fc3d6', 19, 101, 26, 6);
  rect(ctx, style.door, 17, 110, 30, 72);                                    // porte
  rect(ctx, shade(style.door, 1.3), 21, 116, 22, 26);
  rect(ctx, shade(style.door, 1.3), 21, 148, 22, 28);
  rect(ctx, '#e8c25a', 41, 146, 3, 3);                                       // poignée
  rect(ctx, '#a8a49c', 10, 182, 44, 10);                                     // marche
}
