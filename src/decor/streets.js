// Décor des rues : lignes jaunes au milieu des routes, bordures de trottoir, lampadaires,
// et aux intersections des feux de circulation ou des arrêts (voir signals.js). En 2D et dans la vue 3D.
// Appelé par src/entities/CityBuildings.js une fois la carte construite.
//
// Les tuiles de sol gardent leur place : on leur donne seulement une nouvelle image (route + peinture,
// trottoir + bordure). La vue 3D lit ces images toute seule.
// Les lampadaires 3D sont ajoutés directement dans window.view3d.world (rien à changer dans View3D.js).

import with3D from './with3D.js';
import addSignals from './signals.js';

const TILE = 64;
const CURB = '#c9c9c9', CURB_EDGE = '#8f8f8f', YELLOW = '#f2c230';
const DIRS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

export default function dressStreets(scene) {
  // ---------- Grille des sols (route, trottoir, gazon) ----------
  const floors = new Map();
  for (const o of scene.children.list) {
    if (o.depth === -10 && !o.isWall && o.texture) floors.set(tileKey(o.x, o.y), o);
  }
  const typeAt = (tx, ty) => floors.get(tx + ',' + ty)?.texture.key;
  const isRoad = (tx, ty) => /^road/.test(typeAt(tx, ty) ?? '');
  const run = (tx, ty, dx, dy) => {   // longueur de route continue dans un axe, en passant par (tx, ty)
    let n = 1;
    for (let k = 1; isRoad(tx + dx * k, ty + dy * k); k++) n++;
    for (let k = 1; isRoad(tx - dx * k, ty - dy * k); k++) n++;
    return n;
  };
  const isCrossing = (tx, ty) => isRoad(tx, ty) && run(tx, ty, 1, 0) > 3 && run(tx, ty, 0, 1) > 3;

  const lampSpots = [];
  for (const [key, img] of floors) {
    const [tx, ty] = key.split(',').map(Number);
    const type = img.texture.key;

    if (type === 'road') {
      const across = run(tx, ty, 0, 1), along = run(tx, ty, 1, 0);
      let paint = null;
      if (across === 3 && along > 3 && isRoad(tx, ty - 1) && isRoad(tx, ty + 1)) paint = 'line_h';   // milieu d'une route horizontale
      if (along === 3 && across > 3 && isRoad(tx - 1, ty) && isRoad(tx + 1, ty)) paint = 'line_v';   // milieu d'une route verticale
      if (paint) retexture(scene, img, 'road', paint);
    } else if (type === 'sidewalk' || type === 'grass') {
      const sides = Object.keys(DIRS).filter((d) => isRoad(tx + DIRS[d][0], ty + DIRS[d][1])).join('');
      if (!sides) continue;
      retexture(scene, img, type, 'curb_' + sides);
      // un lampadaire tous les 3 trottoirs, sur les bordures droites, loin du Salon Makeover
      if (type === 'sidewalk' && sides.length === 1 && (tx + ty) % 3 === 0 && !nearSalon(scene, img)) {
        const [dx, dy] = DIRS[sides];
        lampSpots.push({ x: img.x + dx * 22, y: img.y + dy * 22, angle: Math.atan2(dy, dx) });
      }
    }
  }
  drawLamps2D(scene, lampSpots);
  addLamps3D(scene, lampSpots);

  // ---------- Intersections (blocs de route croisée) : un coin de trottoir à chacun de leurs 4 coins ----------
  const seen = new Set(), intersections = [];
  for (const key of floors.keys()) {
    const [tx, ty] = key.split(',').map(Number);
    if (seen.has(key) || !isCrossing(tx, ty)) continue;
    let x1 = tx, y1 = ty;
    while (isCrossing(x1 + 1, ty)) x1++;
    while (isCrossing(tx, y1 + 1)) y1++;
    for (let x = tx; x <= x1; x++) for (let y = ty; y <= y1; y++) seen.add(x + ',' + y);
    const corners = [[tx - 1, ty - 1, 1, 1], [x1 + 1, ty - 1, -1, 1], [tx - 1, y1 + 1, 1, -1], [x1 + 1, y1 + 1, -1, -1]]
      .filter(([cx, cy]) => /^sidewalk/.test(typeAt(cx, cy) ?? '') && !nearSalon(scene, floors.get(cx + ',' + cy)))
      .map(([cx, cy, dx, dy], i) => ({
        x: cx * TILE + 32 + dx * 20, y: cy * TILE + 32 + dy * 20,
        axis: i === 0 || i === 3 ? 'h' : 'v',   // coins opposés : même direction de circulation
      }));
    intersections.push({ tx, ty, corners });
  }
  intersections.sort((a, b) => a.ty - b.ty || a.tx - b.tx);
  addSignals(scene, intersections);
}

function tileKey(x, y) { return Math.floor(x / TILE) + ',' + Math.floor(y / TILE); }

function nearSalon(scene, img) {
  return scene.walls.getChildren().some((w) => w.texture.key.startsWith('salon')
    && Math.abs(w.x - img.x) <= TILE * 1.5 && Math.abs(w.y - img.y) <= TILE * 1.5);
}

// ---------- Nouvelle image de sol = image d'origine + peinture ----------
function retexture(scene, img, base, paint) {
  const key = base + '_' + paint;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, TILE, TILE);
    const ctx = tex.getContext();
    ctx.drawImage(scene.textures.get(base).getSourceImage(), 0, 0, TILE, TILE);
    PAINT[paint.startsWith('curb_') ? 'curb' : paint](ctx, paint.slice(5));
    tex.refresh();
  }
  const w = img.displayWidth, h = img.displayHeight;
  img.setTexture(key).setDisplaySize(w, h);
}

const fill = (ctx, color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

export const drawCurb = (ctx, sides) => PAINT.curb(ctx, sides);   // aussi utilisé par garden.js

const PAINT = {
  line_h: (ctx) => { fill(ctx, YELLOW, 0, 27, 64, 3); fill(ctx, YELLOW, 0, 34, 64, 3); },   // double ligne jaune
  line_v: (ctx) => { fill(ctx, YELLOW, 27, 0, 3, 64); fill(ctx, YELLOW, 34, 0, 3, 64); },
  curb: (ctx, sides) => {                                                                   // bordure côté route
    for (const d of sides) {
      if (d === 'n') { fill(ctx, CURB, 0, 0, 64, 7); fill(ctx, CURB_EDGE, 0, 0, 64, 2); }
      if (d === 's') { fill(ctx, CURB, 0, 57, 64, 7); fill(ctx, CURB_EDGE, 0, 62, 64, 2); }
      if (d === 'w') { fill(ctx, CURB, 0, 0, 7, 64); fill(ctx, CURB_EDGE, 0, 0, 2, 64); }
      if (d === 'e') { fill(ctx, CURB, 57, 0, 7, 64); fill(ctx, CURB_EDGE, 62, 0, 2, 64); }
    }
  },
};

// ---------- Lampadaires vus du dessus ----------
function drawLamps2D(scene, spots) {
  const glow = scene.add.graphics().setDepth(-8);   // halo de lumière au sol
  const lamps = scene.add.graphics().setDepth(15);  // au-dessus des piétons, sous les voitures
  for (const { x, y, angle } of spots) {
    const hx = x + Math.cos(angle) * 18, hy = y + Math.sin(angle) * 18;   // la tête penche au-dessus de la route
    glow.fillStyle(0xfff3b0, 0.12).fillCircle(hx, hy, 34);
    glow.fillStyle(0xfff3b0, 0.12).fillCircle(hx, hy, 20);
    lamps.lineStyle(3, 0x2f3b36).lineBetween(x, y, hx, hy);              // bras
    lamps.fillStyle(0x2f3b36).fillCircle(x, y, 5);                        // poteau
    lamps.fillStyle(0x2f3b36).fillEllipse(hx, hy, 14, 14);                // tête
    lamps.fillStyle(0xfff3b0).fillCircle(hx, hy, 4);
  }
}

// ---------- Lampadaires dans la vue 3D ----------
function addLamps3D(scene, spots) {
  with3D(scene, 'lampadaires', (THREE, world, group) => {
    const metal = new THREE.MeshLambertMaterial({ color: 0x2f3b36 });
    const light = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
    const pole = new THREE.CylinderGeometry(0.05, 0.07, 3.4, 8).translate(0, 1.7, 0);
    const base = new THREE.CylinderGeometry(0.12, 0.14, 0.3, 8).translate(0, 0.15, 0);
    const arm = new THREE.BoxGeometry(0.75, 0.05, 0.05).translate(0.37, 3.35, 0);
    const head = new THREE.CylinderGeometry(0.08, 0.2, 0.15, 10).translate(0.72, 3.3, 0);
    const bulb = new THREE.SphereGeometry(0.09, 10, 6).translate(0.72, 3.2, 0);
    for (const { x, y, angle } of spots) {
      const lamp = new THREE.Group();
      lamp.add(new THREE.Mesh(pole, metal), new THREE.Mesh(base, metal), new THREE.Mesh(arm, metal),
        new THREE.Mesh(head, metal), new THREE.Mesh(bulb, light));
      lamp.position.set(x / TILE, 0, y / TILE);
      lamp.rotation.y = -angle;   // le bras pointe vers la route
      group.add(lamp);
    }
  });
}
