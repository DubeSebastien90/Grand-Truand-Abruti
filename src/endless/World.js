import { TILES } from '../map.js';
import CityBuildings, { STYLES } from '../entities/CityBuildings.js';
import Car from '../entities/Car.js';
import Pedestrian from '../entities/Pedestrian.js';
import Cash from '../entities/Cash.js';
import HealthPack from '../entities/HealthPack.js';
import GunPickup from '../entities/GunPickup.js';

// MODE INFINI : la ville est découpée en « morceaux » (chunks) de CHUNK × CHUNK cases.
// Chaque morceau = 3 rangées de route en haut et à gauche, puis un pâté de 8 × 8 cases
// (un tour de trottoir + 6 × 6 au centre : immeuble, parc, lac, place ou stationnement).
// Même rythme que map.js (pâtés de 8, rues de 3). Un morceau revisité redonne le même plan
// (graine fixe pour la partie), avec de nouveaux piétons, voitures et billets aux mêmes places.
// Les cases de la carte de base (map.js) ne sont jamais touchées.

const TILE = 64;
const CHUNK = 11;        // cases par côté d'un morceau
const LOAD = 2;          // on génère les morceaux à 2 morceaux ou moins du joueur…
const UNLOAD = 3;        // …et on efface ceux à plus de 3
const KEEP_NEAR = 1500;  // une entité du morceau effacé reste si elle est à moins de 1500 px du joueur

// Générateur pseudo-aléatoire avec graine (mulberry32) : même graine = mêmes nombres.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(seed, cx, cy) {
  let h = seed ^ Math.imul(cx, 0x27d4eb2d) ^ Math.imul(cy, 0x165667b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

// Choix pondéré : weights = { nom: poids }.
function pick(r, weights) {
  let x = r() * Object.values(weights).reduce((s, w) => s + w, 0);
  for (const [name, w] of Object.entries(weights)) if ((x -= w) < 0) return name;
  return Object.keys(weights)[0];
}

// Plan d'un morceau : grille de caractères (ceux de map.js) + genre du pâté.
export function planChunk(seed, cx, cy) {
  const r = rng(hash(seed, cx, cy));
  const grid = [];
  for (let ly = 0; ly < CHUNK; ly++) {
    grid.push([]);
    for (let lx = 0; lx < CHUNK; lx++) {
      const road = lx < 3 || ly < 3;
      const ring = lx === 3 || lx === CHUNK - 1 || ly === 3 || ly === CHUNK - 1;
      grid[ly].push(road ? '.' : ring ? ',' : '#');
    }
  }
  const kind = pick(r, { tower: 40, twins: 15, park: 20, lake: 7, plaza: 10, parking: 8 });
  const inside = (fn) => { for (let ly = 4; ly < CHUNK - 1; ly++) for (let lx = 4; lx < CHUNK - 1; lx++) grid[ly][lx] = fn(lx, ly); };
  switch (kind) {
    case 'twins': inside((lx) => (lx === 6 || lx === 7 ? ',' : '#')); break;           // deux immeubles minces + ruelle
    case 'park': {
      const pond = r() < 0.5;
      inside((lx, ly) => (pond && lx >= 6 && lx <= 7 && ly >= 6 && ly <= 7 ? '~' : '"'));
      break;
    }
    case 'lake': inside((lx, ly) => (lx === 4 || lx === 9 || ly === 4 || ly === 9 ? '"' : '~')); break;
    case 'plaza': inside(() => ','); break;
    case 'parking': inside(() => '.'); break;
    default: break;                                                                     // tower : 6 × 6 de mur
  }
  return { grid, kind, r };
}

export default class EndlessWorld {
  constructor(scene) {
    this.scene = scene;
    this.seed = (Math.random() * 2 ** 32) >>> 0;   // une nouvelle ville à chaque partie
    this.chunks = new Map();                        // 'cx,cy' -> { cx, cy, objects, entities }
    this.baseW = Math.round(scene.worldW / TILE);   // taille de la carte de base, en cases
    this.baseH = Math.round(scene.worldH / TILE);
  }

  inBase(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.baseW && ty < this.baseH; }

  // À chaque image : charge les morceaux proches, efface les morceaux lointains.
  update() {
    const p = this.scene.player;
    const target = p.car?.active ? p.car : p;
    const pcx = Math.floor(target.x / TILE / CHUNK), pcy = Math.floor(target.y / TILE / CHUNK);
    let changed = false;
    for (let dy = -LOAD; dy <= LOAD; dy++) {
      for (let dx = -LOAD; dx <= LOAD; dx++) {
        const key = (pcx + dx) + ',' + (pcy + dy);
        if (!this.chunks.has(key)) { this.chunks.set(key, this.load(pcx + dx, pcy + dy)); changed = true; }
      }
    }
    for (const [key, c] of this.chunks) {
      if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cy - pcy)) <= UNLOAD) continue;
      this.unload(c, target);
      this.chunks.delete(key);
      changed = true;
    }
    // la vue 3D relit le décor quand son « joueur » change : null = relire au prochain rendu
    if (changed && window.view3d?.state) window.view3d.state.player = null;
  }

  load(cx, cy) {
    const scene = this.scene;
    const chunk = { cx, cy, objects: [], entities: [] };
    const { grid, kind, r } = planChunk(this.seed, cx, cy);
    const free = { '.': [], ',': [], '"': [], parking: [] };   // cases libres où poser des entités
    const walls = [];

    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const tx = cx * CHUNK + lx, ty = cy * CHUNK + ly;
        if (this.inBase(tx, ty)) continue;   // la carte de base reste comme elle est
        const ch = grid[ly][lx], tile = TILES[ch];
        const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
        if (tile.wall) {
          const w = scene.walls.create(x, y, tile.image).setDepth(-10);
          w.isWall = true;
          chunk.objects.push(w);
          if (ch === '#') walls.push(w);
        } else {
          chunk.objects.push(scene.add.image(x, y, tile.image).setDepth(-10));
          const inner = lx >= 4 && lx < CHUNK - 1 && ly >= 4 && ly < CHUNK - 1;
          free[kind === 'parking' && inner ? 'parking' : ch]?.push([x, y]);
        }
      }
    }
    this.dressBuildings(chunk, walls, r);
    this.populate(chunk, kind, free, r);
    return chunk;
  }

  // Immeubles en brique comme ceux de CityBuildings (si ses images de façade existent).
  dressBuildings(chunk, walls, r) {
    const scene = this.scene;
    const byPos = new Map(walls.map((w) => [w.x + ',' + w.y, w]));
    const seen = new Set();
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
      const n = Math.floor(r() * STYLES.length);
      if (!scene.textures.exists('brick' + n + '_window') || !scene.textures.exists('brick' + n + '_door')) continue;
      const doorX = b.left + Math.floor((b.right - b.left) / 128) * 64 + 32;   // même règle que CityBuildings
      for (const w of group) {
        const key = w.y + 32 === b.bottom && w.x === doorX ? 'brick' + n + '_door' : 'brick' + n + '_window';
        w.setTexture(key).setDisplaySize(64, 64);   // la hitbox (statique) garde ses 64 × 64 px
      }
      // drawRoof n'utilise que this.scene.add.graphics : on lui prête une scène qui retient ses dessins
      const holder = { scene: { add: { graphics: (cfg) => { const g = scene.add.graphics(cfg); chunk.objects.push(g); return g; } } } };
      CityBuildings.prototype.drawRoof.call(holder, b, STYLES[n], Math.floor(r() * 4));
    }
  }

  // Piétons sur les trottoirs, voitures sur la route, quelques bonus.
  populate(chunk, kind, free, r) {
    const scene = this.scene;
    const take = (list) => (list.length ? list.splice(Math.floor(r() * list.length), 1)[0] : null);
    const spawn = (Class, list, rotate = false) => {
      const spot = take(list);
      if (!spot) return;
      const e = new Class(scene, spot[0], spot[1]);
      if (rotate) e.rotation = Math.floor(r() * 4) * Math.PI / 2;
      chunk.entities.push(e);
    };
    const walkable = [...free[','], ...free['"']];
    const peds = kind === 'plaza' || kind === 'park' ? 2 + Math.floor(r() * 3) : Math.floor(r() * 3);
    for (let i = 0; i < peds; i++) spawn(Pedestrian, walkable);
    if (r() < 0.55) spawn(Car, free['.'], true);
    if (r() < 0.2) spawn(Car, free['.'], true);
    if (kind === 'parking') for (let i = 3 + Math.floor(r() * 3); i > 0; i--) spawn(Car, free.parking, true);
    if (r() < 0.35) spawn(Cash, walkable);
    if (kind === 'plaza') { spawn(Cash, walkable); spawn(Cash, walkable); }
    if (r() < 0.1) spawn(HealthPack, walkable);
    if (r() < 0.08) spawn(GunPickup, walkable);
  }

  unload(chunk, target) {
    for (const o of chunk.objects) o.destroy();
    for (const e of chunk.entities) {
      // on garde ce qui est près du joueur (un piéton qui a marché jusqu'à lui) et la voiture qu'il conduit
      if (!e.active || e === this.scene.player || e.driver || e.distanceTo(target) < KEEP_NEAR) continue;
      e.destroy();
    }
  }
}
