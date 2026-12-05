import with3D from './with3D.js';
import { drawCurb } from './streets.js';

// Le jardin du milieu de la carte devient un jardin « cottage anglais » (en 2D et dans la vue 3D) :
// gazon fleuri, allées en dalles de pierre autour de l'étang, plates-bandes de fleurs, pommiers en fleurs
// aux coins, arches fleuries aux entrées, deux bancs face à l'étang, nénuphars.
// Appelé par src/entities/CityBuildings.js, après streets.js (on garde les bordures de trottoir).
// Décor seulement : rien ne bloque les piétons ni le joueur.

const TILE = 64;
const FLOWER_COLORS = [0xf48fb1, 0xffffff, 0xffd54f, 0xe57373, 0xc5a3e8, 0xff8a65, 0xf8bbd0];
const LEAF_COLORS = [0x4f8a3f, 0x5e9a4a, 0x6fae55];

// petit générateur de hasard qui donne toujours la même suite (le jardin est le même à chaque partie)
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function dressGarden(scene) {
  // ---------- Trouver le jardin : le plus grand groupe de cases de gazon ----------
  const grass = new Map();
  for (const o of scene.children.list) {
    if (o.depth === -10 && !o.isWall && o.texture && o.texture.key.startsWith('grass')) {
      grass.set(Math.floor(o.x / TILE) + ',' + Math.floor(o.y / TILE), o);
    }
  }
  if (!grass.size) return;
  const seen = new Set();
  let garden = [];
  for (const start of grass.keys()) {
    if (seen.has(start)) continue;
    const group = [start], todo = [start];
    seen.add(start);
    while (todo.length) {
      const [tx, ty] = todo.pop().split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (tx + dx) + ',' + (ty + dy);
        if (grass.has(k) && !seen.has(k)) { seen.add(k); group.push(k); todo.push(k); }
      }
    }
    if (group.length > garden.length) garden = group;
  }
  const tiles = garden.map((k) => k.split(',').map(Number));
  const minX = Math.min(...tiles.map((t) => t[0])), maxX = Math.max(...tiles.map((t) => t[0]));
  const minY = Math.min(...tiles.map((t) => t[1])), maxY = Math.max(...tiles.map((t) => t[1]));

  // l'étang : les cases d'eau dans le jardin (sinon, le centre)
  const water = scene.walls.getChildren().filter((w) => w.texture.key === 'water'
    && w.x > minX * TILE && w.x < (maxX + 1) * TILE && w.y > minY * TILE && w.y < (maxY + 1) * TILE);
  const wt = water.map((w) => [Math.floor(w.x / TILE), Math.floor(w.y / TILE)]);
  const midX = Math.round((minX + maxX) / 2), midY = Math.round((minY + maxY) / 2);
  const pond = wt.length
    ? { x0: Math.min(...wt.map((t) => t[0])), x1: Math.max(...wt.map((t) => t[0])), y0: Math.min(...wt.map((t) => t[1])), y1: Math.max(...wt.map((t) => t[1])) }
    : { x0: midX, x1: midX, y0: midY, y1: midY };

  // ---------- Plan du jardin ----------
  const pathCol = Math.round((pond.x0 + pond.x1) / 2);
  const role = new Map();   // 'x,y' -> path | tree | bench | lawn | bed
  for (const [tx, ty] of tiles) {
    const k = tx + ',' + ty;
    const ring = tx >= pond.x0 - 1 && tx <= pond.x1 + 1 && ty >= pond.y0 - 1 && ty <= pond.y1 + 1;
    const entrance = tx === pathCol && (ty < pond.y0 || ty > pond.y1);
    if (ring || entrance) role.set(k, 'path');
    else if ((tx === minX || tx === maxX) && (ty === minY || ty === maxY)) role.set(k, 'tree');
    else if (ty === pond.y0 && (tx === pond.x0 - 2 || tx === pond.x1 + 2)) role.set(k, 'bench');
    else role.set(k, (tx * 7 + ty * 3) % 5 === 0 ? 'lawn' : 'bed');
  }

  // ---------- Sol : gazon fleuri ou allée de dalles (les bordures de trottoir sont gardées) ----------
  for (const [tx, ty] of tiles) {
    const img = grass.get(tx + ',' + ty);
    const old = img.texture.key;
    const sides = old.startsWith('grass_curb_') ? old.slice('grass_curb_'.length) : '';
    const path = role.get(tx + ',' + ty) === 'path';
    const key = (path ? 'garden_path' : 'garden_lawn') + (sides ? '_' + sides : '');
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, TILE, TILE);
      const ctx = tex.getContext();
      ctx.drawImage(scene.textures.get('grass').getSourceImage(), 0, 0, TILE, TILE);
      paintLawn(ctx);
      if (path) paintFlagstones(ctx);
      drawCurb(ctx, sides);
      tex.refresh();
    }
    const w = img.displayWidth, h = img.displayHeight;
    img.setTexture(key).setDisplaySize(w, h);
  }

  // ---------- Décor 2D ----------
  const low = scene.add.graphics().setDepth(-9);    // plates-bandes, nénuphars (sous les personnages)
  const mid = scene.add.graphics().setDepth(3);     // bancs
  const high = scene.add.graphics().setDepth(25);   // feuillage des arbres, arches (par-dessus les personnages)
  const things = [];                                // tout ce qu'il faut aussi construire en 3D
  const r = rng(1234);
  for (const [tx, ty] of tiles) {
    const cx = tx * TILE + 32, cy = ty * TILE + 32;
    const what = role.get(tx + ',' + ty);
    if (what === 'bed') {
      const plants = [];
      for (let i = 0; i < 6; i++) plants.push({ kind: 'leaf', x: cx + (r() - 0.5) * 44, y: cy + (r() - 0.5) * 44, s: 8 + r() * 4, c: LEAF_COLORS[i % 3] });
      for (let i = 0; i < 12; i++) plants.push({ kind: 'flower', x: cx + (r() - 0.5) * 50, y: cy + (r() - 0.5) * 50, s: 2.5 + r(), c: FLOWER_COLORS[Math.floor(r() * FLOWER_COLORS.length)], h: r() });
      for (let i = 0; i < 2; i++) plants.push({ kind: 'lavender', x: cx + (r() - 0.5) * 40, y: cy + (r() - 0.5) * 40 });
      for (const p of plants) {
        if (p.kind === 'leaf') low.fillStyle(p.c).fillCircle(p.x, p.y, p.s);
        else if (p.kind === 'flower') { low.fillStyle(p.c).fillCircle(p.x, p.y, p.s); low.fillStyle(0xffe082).fillCircle(p.x, p.y, 1); }
        else for (let k = 0; k < 4; k++) low.fillStyle(0x9575cd).fillCircle(p.x + k * 2, p.y - k * 3, 2);
      }
      things.push({ type: 'bed', plants });
    } else if (what === 'tree') {
      high.fillStyle(0x000000, 0.18).fillCircle(cx + 6, cy + 8, 30);
      for (let i = 0; i < 6; i++) high.fillStyle(LEAF_COLORS[i % 3]).fillCircle(cx + Math.cos(i) * 14, cy + Math.sin(i) * 14, 18);
      for (let i = 0; i < 14; i++) high.fillStyle(i % 2 ? 0xf8bbd0 : 0xffffff).fillCircle(cx + (r() - 0.5) * 50, cy + (r() - 0.5) * 50, 2.5);
      things.push({ type: 'tree', x: cx, y: cy });
    } else if (what === 'bench') {
      const face = tx < pond.x0 ? 1 : -1;   // +1 = regarde vers l'est (l'étang est à droite)
      mid.fillStyle(0x8d5a3b).fillRect(cx - 8, cy - 24, 16, 48);                 // assise
      mid.fillStyle(0x6d4029).fillRect(face > 0 ? cx - 14 : cx + 10, cy - 24, 4, 48);   // dossier (dos à l'étang)
      for (let k = -18; k <= 18; k += 9) mid.fillStyle(0x6d4029).fillRect(cx - 8, cy + k, 16, 1);
      things.push({ type: 'bench', x: cx, y: cy, face });
    } else if (what === 'path' && tx === pathCol && (ty === minY || ty === maxY)) {
      high.fillStyle(0xf5f0e6).fillRect(cx - 28, cy - 4, 56, 8);                 // arche vue du dessus
      for (let k = -26; k <= 26; k += 5) high.fillStyle(FLOWER_COLORS[Math.abs(k) % 4]).fillCircle(cx + k, cy + (k % 2 ? 3 : -3), 3);
      things.push({ type: 'arch', x: cx, y: cy });
    }
  }
  // nénuphars sur l'étang
  const pads = [];
  for (let i = 0; i < 8; i++) {
    const x = (pond.x0 * TILE + 12) + r() * ((pond.x1 - pond.x0 + 1) * TILE - 24);
    const y = (pond.y0 * TILE + 12) + r() * ((pond.y1 - pond.y0 + 1) * TILE - 24);
    const size = 8 + r() * 5, rot = r() * Math.PI * 2, bloom = i % 3 === 0;
    low.fillStyle(0x4c9a4c).slice(x, y, size, rot + 0.3, rot + Math.PI * 2 - 0.3).fillPath();
    if (bloom) for (let p = 0; p < 5; p++) low.fillStyle(p % 2 ? 0xf8bbd0 : 0xf48fb1).fillCircle(x + Math.cos(p * 1.26) * 3, y + Math.sin(p * 1.26) * 3, 2.5);
    pads.push({ x, y, size, rot, bloom });
  }
  things.push({ type: 'pads', pads });

  build3D(scene, things);
}

// ---------- Peinture des cases de sol ----------
function paintLawn(ctx) {
  const r = rng(77);
  for (let i = 0; i < 60; i++) {                       // brins d'herbe plus foncés et plus clairs
    ctx.fillStyle = i % 2 ? 'rgba(40,110,40,0.35)' : 'rgba(170,230,120,0.35)';
    ctx.fillRect(Math.floor(r() * 63), Math.floor(r() * 61), 1, 3);
  }
  for (let i = 0; i < 4; i++) {                        // petites marguerites
    const x = 4 + r() * 56, y = 4 + r() * 56;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 1, y - 2, 2, 4); ctx.fillRect(x - 2, y - 1, 4, 2);
    ctx.fillStyle = '#ffd54f'; ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
  }
}

function paintFlagstones(ctx) {
  const stones = [[3, 3, 27, 25], [33, 3, 28, 18], [33, 24, 28, 37], [3, 31, 27, 30]];
  stones.forEach(([x, y, w, h], i) => {
    ctx.fillStyle = '#9e9483';
    ctx.beginPath(); ctx.roundRect(x - 1, y - 1, w + 2, h + 2, 6); ctx.fill();
    ctx.fillStyle = ['#d9d1c0', '#cfc6b4', '#c4baa6', '#d4cbb8'][i];
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + 3, y + 3, w / 3, 2);
  });
}

// ---------- Vue 3D ----------
function build3D(scene, things) {
  with3D(scene, 'jardin', (THREE, world, group, px) => {
    const mats = new Map();
    const mat = (c) => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c);
    const sphere = new THREE.SphereGeometry(1, 10, 7);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
    const add = (geo, color, x, y, z, sx, sy = sx, sz = sx, parent = group) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      parent.add(m);
      return m;
    };
    const U = px;   // pixels 2D → mètres 3D

    for (const t of things) {
      if (t.type === 'bed') {
        for (const p of t.plants) {
          if (p.kind === 'leaf') add(sphere, p.c, U(p.x), 0.12, U(p.y), U(p.s) * 1.4, U(p.s) * 1.0, U(p.s) * 1.4);
          else if (p.kind === 'flower') add(sphere, p.c, U(p.x), 0.25 + p.h * 0.25, U(p.y), 0.045);
          else {                                                                   // lavande : tige + épi violet
            add(cyl, 0x5e9a4a, U(p.x), 0.25, U(p.y), 0.012, 0.5, 0.012);
            add(sphere, 0x9575cd, U(p.x), 0.52, U(p.y), 0.035, 0.1, 0.035);
          }
        }
      } else if (t.type === 'tree') {                                              // pommier en fleurs
        add(cyl, 0x7a5236, U(t.x), 0.8, U(t.y), 0.1, 1.6, 0.1);
        for (let i = 0; i < 6; i++) add(sphere, LEAF_COLORS[i % 3], U(t.x) + Math.cos(i) * 0.35, 1.9 + (i % 2) * 0.3, U(t.y) + Math.sin(i) * 0.35, 0.5);
        for (let i = 0; i < 18; i++) {
          const a = i * 2.4, b = (i % 5) * 0.5 - 0.5;
          add(sphere, i % 2 ? 0xf8bbd0 : 0xffffff, U(t.x) + Math.cos(a) * 0.75, 2.05 + b * 0.5, U(t.y) + Math.sin(a) * 0.75, 0.06);
        }
      } else if (t.type === 'bench') {                                             // banc en bois face à l'étang
        const bench = new THREE.Group();
        const box = new THREE.BoxGeometry(1, 1, 1);
        add(box, 0x8d5a3b, 0, 0.45, 0, 0.35, 0.05, 1.1, bench);                    // assise
        add(box, 0x6d4029, -0.17, 0.72, 0, 0.05, 0.4, 1.1, bench);                 // dossier
        for (const [lx, lz] of [[-0.14, -0.48], [0.14, -0.48], [-0.14, 0.48], [0.14, 0.48]]) add(box, 0x3a3a3a, lx, 0.22, lz, 0.05, 0.45, 0.05, bench);
        bench.position.set(U(t.x), 0, U(t.y));
        bench.rotation.y = t.face > 0 ? 0 : Math.PI;
        group.add(bench);
      } else if (t.type === 'arch') {                                              // arche blanche couverte de fleurs
        const arch = new THREE.Group();
        const half = U(28);                                                        // aussi large que l'allée
        for (const side of [-half, half]) add(cyl, 0xf5f0e6, side, 1.1, 0, 0.04, 2.2, 0.04, arch);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(half, 0.04, 6, 24, Math.PI), mat(0xf5f0e6));
        ring.position.y = 2.2;
        arch.add(ring);
        for (let i = 0; i <= 20; i++) {
          const a = (i / 20) * Math.PI;
          add(sphere, i % 3 ? LEAF_COLORS[i % 3] : FLOWER_COLORS[i % FLOWER_COLORS.length], Math.cos(a) * half, 2.2 + Math.sin(a) * half, 0, i % 3 ? 0.08 : 0.07, undefined, undefined, arch);
        }
        for (let i = 0; i < 8; i++) {
          const side = i % 2 ? half : -half;
          add(sphere, i % 3 ? 0x5e9a4a : 0xf48fb1, side, 0.4 + i * 0.23, (i % 3 - 1) * 0.04, 0.07, undefined, undefined, arch);
        }
        arch.position.set(U(t.x), 0, U(t.y));
        group.add(arch);
      } else if (t.type === 'pads') {                                              // nénuphars
        for (const p of t.pads) {
          const pad = new THREE.Mesh(new THREE.CircleGeometry(U(p.size), 16, p.rot + 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), mat(0x4c9a4c));
          pad.position.set(U(p.x), 0.02, U(p.y));
          group.add(pad);
          if (p.bloom) add(sphere, 0xf48fb1, U(p.x), 0.06, U(p.y), 0.06, 0.04, 0.06);
        }
      }
    }
  });
}
