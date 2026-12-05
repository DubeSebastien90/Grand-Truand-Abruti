// =====================================================================================
//  src/charles/perf.js : optimisations du rendu 2D (module « perf »)
// =====================================================================================
//
//  GUIDE DE MERGE : fichier NOUVEAU. Le seul fichier existant modifié est src/main.js,
//  UNE ligne :  import './charles/perf.js';
//  Pour tout désactiver : enlever cette ligne (le jeu marche pareil, juste plus lentement).
//  Comme les modules gonflable et wasted, il se branche de l'extérieur (monkey-patch) :
//    1. Graphics.prototype.fillCircle / strokeCircle → cercles légers
//    2. GameScene.prototype.create                   → démarre le « cuiseur » et le tri hors écran
//
//  POURQUOI : Phaser 4 redessine chaque Graphics à chaque image, pour CHAQUE caméra (la minimap
//  aussi). Il recalcule toute la géométrie et la triangule à nouveau, même si rien n'a bougé.
//  Les décors (bâtiments, jardin, lampadaires, feux…) font des dizaines de milliers de commandes.
//
//  1. CERCLES LÉGERS : Phaser découpe TOUT cercle en 100 points, même un cercle de 2 px.
//     Ici : 8 à 48 côtés selon le rayon (un côté ≈ 3 px), visuellement pareil.
//  2. CUISSON DES DÉCORS FIXES : un Graphics qui ne change plus depuis STABLE_MS est « cuit » une fois
//     dans une image (même position, profondeur, transparence, visibilité). Le Graphics reste en place
//     mais n'est plus dessiné. S'il est modifié (clear, nouveau dessin), on le décuit automatiquement.
//     Le SOL (tuiles à la profondeur -10) est recopié de la même façon dans ~20 grandes images.
//  3. HORS ÉCRAN : les bonhommes gonflables et les cadavres loin de la caméra ne sont pas dessinés
//     par la caméra principale (la minimap les dessine toujours).
//  4. VUE 3D (perf3d.js) : les décors fixes (jardin, lampadaires…) sont fusionnés par matériau.
//
//  RÉSULTAT mesuré (portable, Intel Iris Xe) : rendu 2D de 270 à 9 ms par image (4 → ~55 images/s) ;
//  vue 3D : 1171 → 216 meshes dessinés, ~57 images/s.
//
//  Ce que le module suppose du jeu (si un de ces noms change au merge, adapter ICI) :
//    - GameScene a create() ; le module gonflable range e.gonflable.stick.gfx sur ses entités,
//      et Ragdoll.js exporte live (cadavres : r.gfx, r.puddle, r.body.pts[0] = hanches).
//
//  Débogage (console F12) : window.perf.stats() ; window.perf.unbakeAll() pour comparer.
// =====================================================================================
import * as Phaser from 'phaser';
import GameScene from '../GameScene.js';
import * as RagdollModule from '../gonflable/Ragdoll.js';
import installPerf3D, { stats3D } from './perf3d.js';   // 4. vue 3D : décors fixes fusionnés (voir perf3d.js)

const STABLE_MS = 600;       // un Graphics inchangé depuis ça est considéré comme fixe
const SCAN_MS = 250;         // fréquence de la recherche de Graphics à cuire
const MIN_COMMANDS = 60;     // en dessous, ça ne vaut pas une texture
const MAX_SIDE = 4096;       // taille max d'une texture cuite (px)
const MAX_UNBAKES = 3;       // décuit trop souvent → on le laisse tranquille
const CULL_MARGIN = 96;      // marge autour de l'écran pour les bonhommes (px)
const SPLIT_ABOVE = 1024 * 1024;   // texture cuite plus grande que ça (px²) : découpée en carrés…
const CELL = 256;                  // …de cette taille, et les carrés vides sont jetés

// Le carré (x, y, w, h) de l'image RGBA px (largeur W) contient-il au moins un pixel visible ?
function hasPixels(px, W, x, y, w, h) {
  for (let j = y; j < y + h; j++) {
    for (let i = (j * W + x) * 4 + 3, end = (j * W + x + w) * 4; i < end; i += 4) if (px[i]) return true;
  }
  return false;
}

const GraphicsProto = Phaser.GameObjects.Graphics.prototype;
const baseWillRender = Phaser.GameObjects.GameObject.prototype.willRender;

// -------------------------------------------------------------------------------------
//  1. CERCLES LÉGERS
// -------------------------------------------------------------------------------------
const TAU = Math.PI * 2;
const unitCircles = new Map();   // nombre de côtés -> [cos0, sin0, cos1, sin1, …]
function unitCircle(n) {
  let pts = unitCircles.get(n);
  if (!pts) {
    pts = [];
    for (let i = 0; i < n; i++) pts.push(Math.cos((i / n) * TAU), Math.sin((i / n) * TAU));
    unitCircles.set(n, pts);
  }
  return pts;
}
function circlePath(g, x, y, r) {
  const n = Math.max(8, Math.min(48, Math.ceil((TAU * Math.abs(r)) / 3)));
  const pts = unitCircle(n);
  g.beginPath();
  g.moveTo(x + pts[0] * r, y + pts[1] * r);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(x + pts[i] * r, y + pts[i + 1] * r);
  g.closePath();
}
GraphicsProto.fillCircle = function (x, y, radius) { circlePath(this, x, y, radius); return this.fillPath(); };
GraphicsProto.strokeCircle = function (x, y, radius) { circlePath(this, x, y, radius); return this.strokePath(); };

// Compte les clear() : un Graphics effacé n'est pas (ou plus) fixe.
const originalClear = GraphicsProto.clear;
GraphicsProto.clear = function (...args) {
  this.__perfEdits = (this.__perfEdits ?? 0) + 1;
  return originalClear.apply(this, args);
};

// -------------------------------------------------------------------------------------
//  2. CUISSON : boîte englobante d'un Graphics, lue dans sa liste de commandes
// -------------------------------------------------------------------------------------
// commande Phaser → nombre d'arguments (voir node_modules/phaser/src/gameobjects/graphics/Commands.js).
// TRANSLATE (16), SCALE (17) et ROTATE (18) sont absents exprès : ces Graphics-là ne sont pas cuits.
const ARGS = { 0: 7, 1: 0, 2: 0, 3: 4, 4: 2, 5: 2, 6: 3, 7: 2, 8: 0, 9: 0, 10: 6, 11: 6, 14: 0, 15: 0, 21: 8, 22: 6 };

function boundsOf(cb) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, pad = 1;
  const add = (x, y, r = 0) => {
    if (x - r < minX) minX = x - r;
    if (y - r < minY) minY = y - r;
    if (x + r > maxX) maxX = x + r;
    if (y + r > maxY) maxY = y + r;
  };
  for (let i = 0; i < cb.length;) {
    const c = cb[i], n = ARGS[c];
    if (n === undefined) return null;
    switch (c) {
      case 0: add(cb[i + 1], cb[i + 2], Math.abs(cb[i + 3])); break;                              // ARC
      case 3: add(cb[i + 1], cb[i + 2]); add(cb[i + 1] + cb[i + 3], cb[i + 2] + cb[i + 4]); break; // FILL_RECT
      case 4: case 5: add(cb[i + 1], cb[i + 2]); break;                                           // LINE_TO, MOVE_TO
      case 6: case 22: pad = Math.max(pad, cb[i + 1] / 2 + 1); break;                             // épaisseur de trait
      case 10: case 11: add(cb[i + 1], cb[i + 2]); add(cb[i + 3], cb[i + 4]); add(cb[i + 5], cb[i + 6]); break;
    }
    i += n + 1;
  }
  if (minX > maxX) return null;
  const x = Math.floor(minX - pad - 1), y = Math.floor(minY - pad - 1);
  return { x, y, w: Math.ceil(maxX + pad + 1) - x, h: Math.ceil(maxY + pad + 1) - y };
}

let uid = 0;

class Baker {
  constructor(scene) {
    this.scene = scene;
    this.baked = new Map();   // Graphics -> { parts: [{ img, key, ox, oy }], len, edits }
    this.seen = new Map();    // Graphics -> { len, edits, since, unbakes, never }
    this.nextScan = 0;
    this.start = scene.time.now;
    this.tiles = new TileBaker(scene);
    this.tilesBaked = false;
    this.onPostUpdate = this.update.bind(this);
    scene.events.on('postupdate', this.onPostUpdate);
    scene.events.once('shutdown', () => this.destroy());
  }

  update(time) {
    // cuits : modifiés → décuire ; sinon l'image copie l'état du Graphics
    for (const [g, b] of this.baked) {
      if (!g.active || g.commandBuffer.length !== b.len || (g.__perfEdits ?? 0) !== b.edits) { this.unbake(g); continue; }
      this.sync(g, b);
    }
    if (time < this.nextScan) return;
    this.nextScan = time + SCAN_MS;
    if (this.tilesBaked) this.tiles.check();
    else if (time - this.start >= STABLE_MS) { this.tilesBaked = true; this.tiles.bake(); }
    for (const g of this.scene.children.list) {
      if (g.type !== 'Graphics' || this.baked.has(g)) continue;
      const len = g.commandBuffer.length, edits = g.__perfEdits ?? 0;
      let s = this.seen.get(g);
      if (!s) { this.seen.set(g, { len, edits, since: time, unbakes: 0, never: false }); continue; }
      if (s.never) continue;
      if (s.len !== len || s.edits !== edits) { Object.assign(s, { len, edits, since: time }); continue; }
      if (time - s.since >= STABLE_MS && len >= MIN_COMMANDS && g.visible) this.bake(g, s);
    }
    for (const g of this.seen.keys()) if (!g.active) this.seen.delete(g);
  }

  bake(g, s) {
    const r = boundsOf(g.commandBuffer);
    if (!r || r.w > MAX_SIDE || r.h > MAX_SIDE || r.w < 1 || r.h < 1) { s.never = true; return; }
    const key = '__perf_bake_' + uid++;
    // generateTexture dessine les coordonnées locales du Graphics à partir du coin (0, 0) du canevas :
    // on le place temporairement à (-r.x, -r.y) pour cadrer sa boîte. Mesuré avec Phaser 4.2 :
    // avec scrollFactor 1, pixel = local + position ; avec scrollFactor 0, le décalage compte en double.
    const saved = { x: g.x, y: g.y, sx: g.scrollFactorX, sy: g.scrollFactorY, alpha: g.alpha };
    g.setScrollFactor(1).setPosition(-r.x, -r.y).setAlpha(1);
    try {
      g.generateTexture(key, r.w, r.h);
    } catch (err) {
      console.warn('perf : cuisson impossible', err);
      s.never = true;
      return;
    } finally {
      g.setScrollFactor(saved.sx, saved.sy).setPosition(saved.x, saved.y).setAlpha(saved.alpha);
    }
    const b = { parts: this.split(key, r), len: g.commandBuffer.length, edits: g.__perfEdits ?? 0 };
    for (const p of b.parts) {
      p.img = this.scene.add.image(0, 0, p.key).setOrigin(0, 0);
      this.scene.children.moveAbove(p.img, g);   // même place que le Graphics parmi les objets de même profondeur
    }
    this.baked.set(g, b);
    g.willRender = () => false;                  // le Graphics reste (pour son code), mais n'est plus dessiné
    this.sync(g, b);
  }

  // Grande texture presque vide (ex. : lampadaires partout dans la ville) : découpée en carrés de CELL px,
  // et seuls les carrés non vides sont gardés. Moins de mémoire, et moins de pixels transparents à dessiner.
  split(key, r) {
    if (r.w * r.h <= SPLIT_ABOVE) return [{ key, ox: r.x, oy: r.y }];
    const src = this.scene.textures.get(key).getSourceImage();
    const px = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, r.w, r.h).data;
    const parts = [];
    for (let cy = 0; cy < r.h; cy += CELL) {
      for (let cx = 0; cx < r.w; cx += CELL) {
        const cw = Math.min(CELL, r.w - cx), ch = Math.min(CELL, r.h - cy);
        if (!hasPixels(px, r.w, cx, cy, cw, ch)) continue;
        const k = key + '_' + cx + '_' + cy;
        const c = this.scene.textures.createCanvas(k, cw, ch);
        c.getContext().drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch);
        c.refresh();
        parts.push({ key: k, ox: r.x + cx, oy: r.y + cy });
      }
    }
    this.scene.textures.remove(key);
    return parts;
  }

  // l'image (ou ses morceaux) copie l'état du Graphics
  sync(g, b) {
    for (const p of b.parts) {
      p.img.setVisible(g.visible).setAlpha(g.alpha).setDepth(g.depth)
        .setPosition(g.x + p.ox, g.y + p.oy).setScrollFactor(g.scrollFactorX, g.scrollFactorY);
      p.img.cameraFilter = g.cameraFilter;
    }
  }

  unbake(g) {
    const b = this.baked.get(g);
    if (!b) return;
    this.baked.delete(g);
    delete g.willRender;                     // retour au willRender normal
    this.free(b);
    const s = this.seen.get(g);
    if (s) {
      Object.assign(s, { len: g.commandBuffer.length, edits: g.__perfEdits ?? 0, since: this.scene.time.now });
      if (++s.unbakes >= MAX_UNBAKES) s.never = true;
    }
  }

  unbakeAll() {
    for (const g of [...this.baked.keys()]) this.unbake(g);
    for (const s of this.seen.values()) s.never = true;   // et on n'en cuit plus (pour comparer)
    for (const t of this.tiles.state.keys()) delete t.willRender;
    for (const c of this.tiles.chunks.values()) c.img?.destroy();
    this.tiles.destroy();
    this.tilesBaked = true;                                 // (le sol non plus)
  }

  free(b) {
    for (const p of b.parts) {
      if (p.img?.active) p.img.destroy();
      if (this.scene.textures.exists(p.key)) this.scene.textures.remove(p.key);
    }
  }

  destroy() {
    this.scene.events.off('postupdate', this.onPostUpdate);
    for (const b of this.baked.values()) this.free(b);
    this.baked.clear();
    this.tiles.destroy();
    this.seen.clear();
  }
}

// -------------------------------------------------------------------------------------
//  2 bis. LE SOL : les ~1200 tuiles (profondeur -10) recopiées dans quelques grandes images de TILE_CHUNK px.
//  La minimap voit toute la ville : elle dessinait chaque tuile à chaque image, même en 3D.
//  Les tuiles restent en place (murs, physique, et la vue 3D qui les relit), elles ne sont juste plus dessinées.
//  Une tuile qui change (setTexture, déplacée, cachée, détruite) → son carré est redessiné.
// -------------------------------------------------------------------------------------
const TILE_CHUNK = 512;
const TILE_DEPTH = -10.001;   // pas -10 : la vue 3D prend tout ce qui est à -10 pour une tuile du décor

const isPlainTile = (o) => o.depth === -10 && o.texture && o.frame && (o.type === 'Image' || o.type === 'Sprite')
  && o.rotation === 0 && !o.flipX && !o.flipY && o.alpha === 1 && o.scrollFactorX === 1 && o.scrollFactorY === 1
  && (o.tintTopLeft ?? 0xffffff) === 0xffffff && o.blendMode === 0;
const tileState = (o) => [o.active, o.visible, o.texture?.key, o.frame?.name, o.x, o.y, o.displayWidth, o.displayHeight].join('|');

class TileBaker {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();   // 'cx,cy' -> { key, img, tiles: [tuile], dirty }
    this.state = new Map();    // tuile -> tileState au moment de la cuisson
  }

  bake() {
    const tiles = this.scene.children.list.filter(isPlainTile);
    for (const t of tiles) {
      const x0 = t.x - t.displayWidth * t.originX, y0 = t.y - t.displayHeight * t.originY;
      for (let cy = Math.floor(y0 / TILE_CHUNK); cy * TILE_CHUNK < y0 + t.displayHeight; cy++) {
        for (let cx = Math.floor(x0 / TILE_CHUNK); cx * TILE_CHUNK < x0 + t.displayWidth; cx++) {
          const id = cx + ',' + cy;
          if (!this.chunks.has(id)) this.chunks.set(id, { cx, cy, tiles: [], dirty: true });
          this.chunks.get(id).tiles.push(t);
        }
      }
      this.state.set(t, tileState(t));
      t.willRender = () => false;
    }
    for (const c of this.chunks.values()) this.draw(c);
  }

  draw(c) {
    const key = '__perf_sol_' + uid++;
    const tex = this.scene.textures.createCanvas(key, TILE_CHUNK, TILE_CHUNK);
    const ctx = tex.getContext();
    const ox = c.cx * TILE_CHUNK, oy = c.cy * TILE_CHUNK;
    for (const t of c.tiles) {   // dans l'ordre de la liste d'affichage, comme Phaser
      if (!t.active || !t.visible) continue;
      const f = t.frame;
      ctx.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight,
        t.x - t.displayWidth * t.originX - ox, t.y - t.displayHeight * t.originY - oy, t.displayWidth, t.displayHeight);
    }
    tex.refresh();
    if (c.img) { c.img.setTexture(key); this.scene.textures.remove(c.key); }
    else c.img = this.scene.add.image(ox, oy, key).setOrigin(0, 0).setDepth(TILE_DEPTH);
    c.key = key;
    c.dirty = false;
  }

  // Appelé à chaque recherche (SCAN_MS) : une tuile a changé ? on redessine ses carrés.
  check() {
    let changed = false;
    for (const [t, s] of this.state) {
      const now = tileState(t);
      if (now === s) continue;
      this.state.set(t, now);
      changed = true;
      for (const c of this.chunks.values()) if (c.tiles.includes(t)) c.dirty = true;
    }
    if (changed) for (const c of this.chunks.values()) if (c.dirty) this.draw(c);
  }

  destroy() {
    for (const c of this.chunks.values()) if (c.key && this.scene.textures.exists(c.key)) this.scene.textures.remove(c.key);
    this.chunks.clear();
    this.state.clear();
  }
}

// -------------------------------------------------------------------------------------
//  3. HORS ÉCRAN : bonhommes gonflables et cadavres
// -------------------------------------------------------------------------------------
// Le Graphics se demande « suis-je près de la vue de cette caméra ? » avant d'être dessiné.
function cullable(g) {
  if (g.__perfCull) return g.__perfCull;
  const c = { x: 0, y: 0 };
  g.__perfCull = c;
  g.willRender = function (camera) {
    if (!baseWillRender.call(this, camera)) return false;
    const v = camera.worldView;
    return c.x > v.x - CULL_MARGIN && c.x < v.right + CULL_MARGIN && c.y > v.y - CULL_MARGIN && c.y < v.bottom + CULL_MARGIN;
  };
  return c;
}

function cullOffscreen(scene) {
  for (const e of scene.entities.getChildren()) {
    const gfx = e.gonflable?.stick?.gfx;
    if (!gfx?.active) continue;
    const c = cullable(gfx);
    c.x = e.x; c.y = e.y;
  }
  for (const r of RagdollModule.live ?? []) {
    const hip = r.body?.pts?.[0];
    if (!r.alive || !hip) continue;
    for (const g of [r.gfx, r.puddle]) {
      if (!g?.active) continue;
      const c = cullable(g);
      c.x = hip.x; c.y = hip.y;
    }
  }
}

// -------------------------------------------------------------------------------------
//  Branchement : à chaque partie (GameScene.create)
// -------------------------------------------------------------------------------------
let current = null;
const originalCreate = GameScene.prototype.create;
GameScene.prototype.create = function (...args) {
  const result = originalCreate.apply(this, args);
  current = new Baker(this);
  installPerf3D(this);
  const cull = () => cullOffscreen(this);
  this.events.on('postupdate', cull);
  this.events.once('shutdown', () => this.events.off('postupdate', cull));
  return result;
};

window.perf = {
  stats() {
    const b = current?.baked;
    let pixels = 0, images = 0;
    for (const v of b?.values() ?? []) for (const p of v.parts) { pixels += p.img.width * p.img.height; images++; }
    const sol = current?.tiles.chunks.size ?? 0;
    return { cuits: b?.size ?? 0, images, megapixels: +(pixels / 1e6).toFixed(2), carresDeSol: sol, fusion3D: stats3D() };
  },
  unbakeAll: () => current?.unbakeAll(),
};
