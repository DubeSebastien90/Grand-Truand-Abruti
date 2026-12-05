import * as Phaser from 'phaser';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

// Scène Salon Makeover : personnalisation du personnage avec preview 3D.
// Le modèle avatar.fbx est rendu en temps réel dans un canvas Three.js.

// Même méthode que les autres modules (voir src/charles/modeles3d.js) : Vite donne l'URL fiable du fichier.
const AVATAR_URL = Object.values(
  import.meta.glob('../bibliotheque/modeles3d/avatar.fbx', { eager: true, query: '?url', import: 'default' }),
)[0];

const NONE = { name: 'Aucun', hex: null, glyph: '✕' };

// tab : 0 = LOOK, 1 = STYLE, 2 = MAKEUP
const CATEGORIES = [
  {
    label: 'PEAU',    key: 'skin', tab: 0,
    options: [
      { name: 'Claire', hex: 0xFFDBAC },
      { name: 'Moyenne', hex: 0xE0AC69 },
      { name: 'Mate', hex: 0xC68642 },
      { name: 'Foncée', hex: 0x8D5524 },
      { name: 'Ébène', hex: 0x5C3317 },
    ],
  },
  {
    label: 'CHEVEUX', key: 'hair', tab: 0,
    options: [
      { name: 'Noir', hex: 0x090806, sprite: 'black' },
      { name: 'Brun', hex: 0x6A4E42, sprite: 'brown' },
      { name: 'Blond', hex: 0xC9B776, sprite: 'blonde' },
      { name: 'Roux', hex: 0xB55239, sprite: 'brown' },
      { name: 'Blanc', hex: 0xE8E0D8, sprite: 'blonde' },
    ],
  },
  {
    label: 'HAUT',    key: 'shirt', tab: 0,
    options: [
      { name: 'Blanc', hex: 0xF5F5F5, sprite: 'white' },
      { name: 'Noir', hex: 0x222222, sprite: 'white' },
      { name: 'Rouge', hex: 0xCC2200, sprite: 'red' },
      { name: 'Bleu', hex: 0x4169E1, sprite: 'blue' },
      { name: 'Vert', hex: 0x228B22, sprite: 'green' },
      { name: 'Rose', hex: 0xFF69B4, sprite: 'red' },
    ],
  },
  {
    label: 'BAS',     key: 'pants', tab: 0,
    options: [
      { name: 'Jeans', hex: 0x2C3E6B },
      { name: 'Noir', hex: 0x1A1A1A },
      { name: 'Kaki', hex: 0xC3B091 },
      { name: 'Gris', hex: 0x808080 },
      { name: 'Blanc', hex: 0xE8E0D8 },
    ],
  },
  {
    label: 'CHAUSSURES', key: 'shoes', tab: 0,
    options: [
      { name: 'Brun', hex: 0x8B4513 },
      { name: 'Noir', hex: 0x1A1A1A },
      { name: 'Blanc', hex: 0xF0F0F0 },
      { name: 'Rouge', hex: 0xCC2200 },
    ],
  },
  // ── Onglet STYLE : motif du haut + accessoires ──
  {
    label: 'MOTIF DU HAUT', key: 'pattern', tab: 1,
    options: [
      { name: 'Uni', hex: 0x6b5a7a, glyph: '■' },
      { name: 'Rayé', hex: 0x6b5a7a, glyph: '☰' },
      { name: 'Pois', hex: 0x6b5a7a, glyph: '●' },
      { name: 'Carreaux', hex: 0x6b5a7a, glyph: '▦' },
    ],
  },
  {
    label: 'LUNETTES', key: 'glasses', tab: 1,
    options: [NONE, { name: 'Noires', hex: 0x151515 }, { name: 'Roses', hex: 0xff69b4 }, { name: 'Dorées', hex: 0xd4a017 }, { name: 'Bleues', hex: 0x3b82f6 }],
  },
  {
    label: 'CHAPEAU', key: 'hat', tab: 1,
    options: [NONE, { name: 'Noir', hex: 0x1a1a1a }, { name: 'Blanc', hex: 0xf5f5f5 }, { name: 'Rose', hex: 0xff69b4 }, { name: 'Rouge', hex: 0xcc2200 }, { name: 'Jaune', hex: 0xffd23f }],
  },
  {
    label: 'COLLIER', key: 'necklace', tab: 1,
    options: [NONE, { name: 'Or', hex: 0xd4a017 }, { name: 'Argent', hex: 0xc9ccd1 }, { name: 'Perles', hex: 0xf8f4ee }],
  },
  // ── Onglet MAKEUP (peint directement sur la texture du visage) ──
  {
    label: 'LÈVRES', key: 'lips', tab: 2,
    options: [NONE, { name: 'Rouge', hex: 0xc4162a }, { name: 'Rose', hex: 0xe75480 }, { name: 'Nude', hex: 0xc98b7a }, { name: 'Prune', hex: 0x7b1e4f }, { name: 'Corail', hex: 0xff6f61 }],
  },
  {
    label: 'YEUX', key: 'eyes', tab: 2,
    options: [NONE, { name: 'Violet', hex: 0x8e5bd6 }, { name: 'Bleu', hex: 0x4a90e2 }, { name: 'Rose', hex: 0xf48fb1 }, { name: 'Vert', hex: 0x3cb371 }, { name: 'Doré', hex: 0xd4af37 }],
  },
  {
    label: 'JOUES', key: 'blush', tab: 2,
    options: [NONE, { name: 'Rose', hex: 0xff8fb1 }, { name: 'Pêche', hex: 0xffab91 }, { name: 'Corail', hex: 0xff6f61 }],
  },
  {
    label: 'BARBE', key: 'beard', tab: 2,
    options: [{ name: 'Oui', hex: 0x6b5545, glyph: '▓' }, { name: 'Rasé', hex: 0xffdbac, glyph: '✂' }],
  },
];

const COLOR_KEYS = ['skin', 'hair', 'shirt', 'pants', 'shoes'];   // les 5 couleurs historiques (player.customColors)
const TABS = ['LOOK', 'STYLE', 'MAKEUP'];
// Caméra du preview selon l'onglet : corps entier / buste / visage
const CAMERAS = [
  { pos: [0, 1.05, 4.6], look: [0, 0.9, 0] },
  { pos: [0, 1.2, 3.3], look: [0, 1.1, 0] },
  { pos: [0, 1.68, 1.0], look: [0, 1.65, 0] },
];
const hexRGB = (hex) => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];

// Cache le modèle pour pas le recharger à chaque visite (préchargé 2 s après le démarrage du jeu)
let cachedAvatar = null;
let avatarPromise = null;
function loadAvatar() {
  if (!avatarPromise) {
    avatarPromise = new Promise((resolve, reject) => {
      new FBXLoader().load(AVATAR_URL, (fbx) => { cachedAvatar = fbx; resolve(fbx); }, undefined, reject);
    });
    avatarPromise.catch(() => { avatarPromise = null; });   // permet de réessayer à la prochaine visite
  }
  return avatarPromise;
}
setTimeout(() => loadAvatar().catch(() => {}), 2000);

// ─── Mise en page (écran Phaser 1280×720) ───────────────────────────────────
const MIRROR = { cx: 330, cy: 385, w: 420, h: 540 };       // cadre du miroir (preview 3D dedans)
const PANEL  = { x: 620, y: 112, w: 600, h: 548 };         // carte des options à droite
const PINK = 0xff69b4, GOLD = 0xffd23f, PLUM = 0x2a1033;
const FONT = 'kenpixel, monospace';

export default class DressScene extends Phaser.Scene {
  constructor() { super('dress'); }

  create() {
    const game = this.scene.get('game');
    this.player = game.player;

    // Désactiver le mode 3D pendant le salon
    this.was3D = false;
    if (window.view3d?.state?.on) {
      this.was3D = true;
      window.view3d.state.on = false;
      document.querySelector('canvas[style*="z-index:0"]')?.style.setProperty('display', 'none');
      document.querySelector('div[style*="z-index:2"]')?.style.setProperty('display', 'none');
      if (document.pointerLockElement) document.exitPointerLock();
    }

    // Charger les indices depuis les choix existants du joueur
    const saved = this.player.customColors ?? {};
    const look = this.player.customLook ?? {};
    this.selections = {};
    for (const cat of CATEGORIES) {
      let idx = 0;
      if (Number.isInteger(look[cat.key]) && look[cat.key] < cat.options.length) idx = look[cat.key];
      else if (saved[cat.key] != null) idx = cat.options.findIndex((o) => o.hex === saved[cat.key]);
      this.selections[cat.key] = Math.max(0, idx);
    }
    this.tab = 0;
    this.head = null;
    this.activeRow = 0;
    this.rows = [];

    this.drawSalonBackground();
    this.drawMirrorFrame();
    this.drawOptionsPanel();
    this.setup3DPreview();
    this.addSparkles();

    this.keys = this.input.keyboard.addKeys('E,ESC,ENTER,UP,DOWN,LEFT,RIGHT,W,A,S,D,TAB');
    this.showTab(0);

    // Drag sur le miroir = faire tourner le personnage
    this.dragging = false;
    this.input.on('pointerdown', (p) => { if (this.inMirror(p)) this.dragging = true; });
    this.input.on('pointerup', () => { this.dragging = false; });
    this.input.on('pointermove', (p) => {
      if (this.dragging && p.isDown) this.avatarAngle += (p.x - p.prevPosition.x) * 0.012;
    });
  }

  inMirror(p) {
    return Math.abs(p.x - MIRROR.cx) < MIRROR.w / 2 && Math.abs(p.y - MIRROR.cy) < MIRROR.h / 2;
  }

  // ── Décor : mur rayé rose/prune, parquet en damier, vignette ──────────────
  drawSalonBackground() {
    const g = this.add.graphics();
    const WALL_H = 470;
    // mur : dégradé vertical prune -> rose
    const bands = 47;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        new Phaser.Display.Color(0x2a, 0x10, 0x33), new Phaser.Display.Color(0x7a, 0x2c, 0x6b), 100, Math.round(t * 100));
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
      g.fillRect(0, i * (WALL_H / bands), 1280, WALL_H / bands + 1);
    }
    // rayures verticales discrètes
    g.fillStyle(0xffffff, 0.035);
    for (let x = 0; x < 1280; x += 64) g.fillRect(x, 0, 32, WALL_H);
    // plinthe + moulure
    g.fillStyle(0xf3d9e6, 1); g.fillRect(0, WALL_H - 14, 1280, 14);
    g.fillStyle(0xd9a6c2, 1); g.fillRect(0, WALL_H, 1280, 4);
    g.fillStyle(0xd9a6c2, 0.5); g.fillRect(0, 70, 1280, 3);
    // sol : damier rose pâle / prune en perspective douce
    const TILE = 64;
    for (let y = WALL_H + 4, row = 0; y < 720; y += TILE / 2, row++) {
      for (let x = -TILE, col = 0; x < 1280 + TILE; x += TILE, col++) {
        g.fillStyle((row + col) % 2 ? 0xf4cfe0 : 0x5a2358, 1);
        g.fillRect(x + (row % 2 ? 0 : 0), y, TILE, TILE / 2);
      }
    }
    // ombre au sol sous le mur
    g.fillStyle(0x000000, 0.18); g.fillRect(0, WALL_H + 4, 1280, 16);
    // vignette
    for (let i = 0; i < 8; i++) {
      g.lineStyle(60, 0x000000, 0.05);
      g.strokeRect(-30 + i * 10, -30 + i * 10, 1340 - i * 20, 780 - i * 20);
    }

    // Titre : enseigne néon
    const title = this.add.text(640, 46, 'SALON MAKEOVER', {
      fontFamily: FONT, fontSize: 40, color: '#ffe6f2',
      stroke: '#ff2f92', strokeThickness: 8,
    }).setOrigin(0.5);
    title.setShadow(0, 0, '#ff2f92', 22, true, true);
    this.tweens.add({ targets: title, alpha: { from: 1, to: 0.82 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.add.text(640, 84, 'choisis ton look  •  glisse sur le miroir pour tourner', {
      fontFamily: FONT, fontSize: 13, color: '#f3d9e6',
    }).setOrigin(0.5).setAlpha(0.85);
  }

  // ── Miroir : cadre doré, reflet, ampoules de loge qui clignotent ──────────
  drawMirrorFrame() {
    const { cx, cy, w, h } = MIRROR;
    const g = this.add.graphics();
    // ombre portée
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(cx - w / 2 + 10, cy - h / 2 + 14, w, h, 28);
    // cadre
    g.fillStyle(0xb8860b, 1); g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 28);
    g.fillStyle(GOLD, 1);     g.fillRoundedRect(cx - w / 2 + 6, cy - h / 2 + 6, w - 12, h - 12, 24);
    g.fillStyle(0xb8860b, 1); g.fillRoundedRect(cx - w / 2 + 18, cy - h / 2 + 18, w - 36, h - 36, 18);
    // verre : dégradé radial simulé par bandes
    const gw = w - 44, gh = h - 44;
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const col = Phaser.Display.Color.Interpolate.ColorWithColor(
        new Phaser.Display.Color(0x4a, 0x1d, 0x5c), new Phaser.Display.Color(0x1a, 0x0b, 0x26), 100, Math.round(t * 100));
      g.fillStyle(Phaser.Display.Color.GetColor(col.r, col.g, col.b), 1);
      const k = i * 7;
      g.fillRoundedRect(cx - gw / 2 + k * 0.5, cy - gh / 2 + k * 0.5, gw - k, gh - k, Math.max(6, 14 - i));
    }
    // reflets diagonaux
    g.fillStyle(0xffffff, 0.07);
    g.fillTriangle(cx - gw / 2 + 20, cy - gh / 2 + 10, cx - gw / 2 + 120, cy - gh / 2 + 10, cx - gw / 2 + 20, cy - gh / 2 + 210);
    g.fillStyle(0xffffff, 0.04);
    g.fillTriangle(cx - gw / 2 + 140, cy - gh / 2 + 10, cx - gw / 2 + 190, cy - gh / 2 + 10, cx - gw / 2 + 20, cy - gh / 2 + 330);
    // piédestal (ellipse lumineuse au sol du miroir)
    g.fillStyle(PINK, 0.18); g.fillEllipse(cx, cy + gh / 2 - 38, 250, 50);
    g.fillStyle(0xffffff, 0.12); g.fillEllipse(cx, cy + gh / 2 - 38, 170, 30);

    // ampoules de loge autour du cadre
    this.bulbs = [];
    const pts = [];
    const inset = 12;
    for (let x = cx - w / 2 + 34; x <= cx + w / 2 - 34; x += 38) {
      pts.push([x, cy - h / 2 + inset], [x, cy + h / 2 - inset]);
    }
    for (let y = cy - h / 2 + 58; y <= cy + h / 2 - 58; y += 38) {
      pts.push([cx - w / 2 + inset, y], [cx + w / 2 - inset, y]);
    }
    pts.forEach(([x, y], i) => {
      const halo = this.add.circle(x, y, 11, 0xfff2b0, 0.25);
      const bulb = this.add.circle(x, y, 5, 0xfffbe0, 1).setStrokeStyle(1, 0xffb300);
      this.tweens.add({
        targets: [halo, bulb], alpha: { from: 1, to: 0.35 }, duration: 700,
        yoyo: true, repeat: -1, delay: (i % 6) * 120, ease: 'Sine.inOut',
      });
      this.bulbs.push(bulb);
    });
  }

  // ── Carte d'options : mini-moi 2D, 5 lignes de pastilles de couleur, bouton ─
  drawOptionsPanel() {
    const { x, y, w, h } = PANEL;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(x + 8, y + 10, w, h, 22);
    g.fillStyle(0x1a0b26, 0.94); g.fillRoundedRect(x, y, w, h, 22);
    g.lineStyle(3, PINK, 1);      g.strokeRoundedRect(x, y, w, h, 22);
    g.lineStyle(1, 0xffffff, 0.12); g.strokeRoundedRect(x + 6, y + 6, w - 12, h - 12, 17);

    // en-tête : "TON LOOK" + mini sprite 2D
    this.add.text(x + 28, y + 36, 'TON LOOK', { fontFamily: FONT, fontSize: 22, color: '#ffd23f', stroke: '#000', strokeThickness: 4 }).setOrigin(0, 0.5);
    this.add.text(x + 28, y + 64, 'flèches ◀ ▶ ▲ ▼ ou clic  •  Tab = onglet', { fontFamily: FONT, fontSize: 12, color: '#b79ac4' }).setOrigin(0, 0.5);
    const card = this.add.graphics();
    card.fillStyle(0xffffff, 0.08); card.fillRoundedRect(x + w - 104, y + 14, 84, 64, 12);
    card.lineStyle(2, PINK, 0.8);   card.strokeRoundedRect(x + w - 104, y + 14, 84, 64, 12);
    this.preview2D = this.add.image(x + w - 62, y + 46, this.spriteName()).setOrigin(0.5);
    this.fitSprite2D();

    // onglets
    this.tabButtons = TABS.map((name, t) => {
      const bx = x + 28 + t * 150, by = y + 96, bw = 138, bh = 28;
      const g2 = this.add.graphics();
      const label = this.add.text(bx + bw / 2, by + bh / 2, name, { fontFamily: FONT, fontSize: 15, color: '#ffffff' }).setOrigin(0.5);
      const zone = this.add.zone(bx + bw / 2, by + bh / 2, bw, bh).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.showTab(t));
      return { g: g2, label, bx, by, bw, bh };
    });

    // lignes (chaque onglet empile les siennes depuis le haut)
    const top = y + 132;
    const rowH = 70;
    const slot = [0, 0, 0];
    CATEGORIES.forEach((cat, i) => this.buildRow(x, top + slot[cat.tab]++ * rowH, w, rowH - 6, cat, i));

    // bouton
    const by = y + h - 34;
    const bw = 340, bh = 46;
    const btnG = this.add.graphics();
    const paint = (hot) => {
      btnG.clear();
      btnG.fillStyle(0x000000, 0.35); btnG.fillRoundedRect(x + w / 2 - bw / 2 + 3, by - bh / 2 + 5, bw, bh, 23);
      btnG.fillStyle(hot ? 0x39ffa6 : 0x00d977, 1); btnG.fillRoundedRect(x + w / 2 - bw / 2, by - bh / 2, bw, bh, 23);
      btnG.lineStyle(2, 0xffffff, hot ? 1 : 0.5); btnG.strokeRoundedRect(x + w / 2 - bw / 2, by - bh / 2, bw, bh, 23);
    };
    paint(false);
    this.add.text(x + w / 2, by, 'SAUVEGARDER & SORTIR', {
      fontFamily: FONT, fontSize: 20, color: '#06331f',
    }).setOrigin(0.5);
    const hit = this.add.zone(x + w / 2, by, bw, bh).setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => paint(true));
    hit.on('pointerout', () => paint(false));
    hit.on('pointerdown', () => this.close());
  }

  buildRow(px, ry, pw, rh, cat, index) {
    const rowX = px + 16, rowW = pw - 32;
    const bg = this.add.graphics();
    const label = this.add.text(rowX + 16, ry + 14, cat.label, { fontFamily: FONT, fontSize: 15, color: '#ffd23f' }).setOrigin(0, 0.5);
    const nameText = this.add.text(rowX + rowW - 16, ry + 14, '', { fontFamily: FONT, fontSize: 15, color: '#ffffff' }).setOrigin(1, 0.5);

    const row = { cat, index, bg, label, nameText, chips: [], rowX, rowW, ry, rh, objs: [bg, label, nameText] };
    const size = 32, gap = 16;
    cat.options.forEach((opt, oi) => {
      const cx = rowX + 16 + size / 2 + oi * (size + gap);
      const cy = ry + 42;
      const ring = this.add.circle(cx, cy, size / 2 + 5, 0xffffff, 0).setStrokeStyle(3, GOLD, 0);
      const chip = this.add.circle(cx, cy, size / 2, opt.hex ?? 0x2b1636).setStrokeStyle(2, 0xffffff, 0.55);
      chip.setInteractive({ useHandCursor: true });
      chip.on('pointerover', () => { if (this.selections[cat.key] !== oi) chip.setScale(1.12); });
      chip.on('pointerout', () => chip.setScale(1));
      chip.on('pointerdown', () => { this.activeRow = index; this.choose(row, oi); });
      const objs = [ring, chip];
      if (opt.glyph) {
        objs.push(this.add.text(cx, cy, opt.glyph, { fontFamily: 'monospace', fontSize: 16, color: opt.hex == null ? '#b79ac4' : '#ffffff' }).setOrigin(0.5));
      }
      row.objs.push(...objs);
      row.chips.push({ chip, ring });
    });
    this.rows.push(row);
    this.refreshRow(row);
  }

  refreshRow(row) {
    const sel = this.selections[row.cat.key];
    row.nameText.setText(row.cat.options[sel].name);
    row.chips.forEach(({ chip, ring }, i) => {
      ring.setStrokeStyle(3, GOLD, i === sel ? 1 : 0);
      chip.setScale(i === sel ? 1.08 : 1);
    });
    // fond de ligne (surligne la ligne active)
    const active = this.activeRow === row.index;
    row.bg.clear();
    row.bg.fillStyle(active ? 0xff69b4 : 0xffffff, active ? 0.14 : 0.04);
    row.bg.fillRoundedRect(row.rowX, row.ry, row.rowW, row.rh, 14);
    if (active) { row.bg.lineStyle(2, PINK, 0.9); row.bg.strokeRoundedRect(row.rowX, row.ry, row.rowW, row.rh, 14); }
  }

  // Les lignes de l'onglet courant, dans l'ordre d'affichage
  tabRows() { return this.rows.filter((r) => r.cat.tab === this.tab); }

  setActiveRow(delta) {
    const list = this.tabRows();
    const cur = Math.max(0, list.findIndex((r) => r.index === this.activeRow));
    this.activeRow = list[(cur + delta + list.length) % list.length].index;
    this.rows.forEach((r) => this.refreshRow(r));
  }

  showTab(t) {
    this.tab = t;
    this.rows.forEach((r) => r.objs.forEach((o) => o.setVisible(r.cat.tab === t)));
    this.activeRow = this.tabRows()[0].index;
    this.rows.forEach((r) => this.refreshRow(r));
    this.tabButtons.forEach((b, i) => {
      b.g.clear();
      b.g.fillStyle(i === t ? GOLD : 0xffffff, i === t ? 1 : 0.08);
      b.g.fillRoundedRect(b.bx, b.by, b.bw, b.bh, 14);
      b.label.setColor(i === t ? '#2a1033' : '#d9c3e6');
    });
    // caméra + orientation du preview : corps entier tourne seul, sinon on se met de face
    this.camTarget = CAMERAS[t];
    this.autoSpin = t === 0;
  }

  choose(row, optionIndex) {
    const n = row.cat.options.length;
    this.selections[row.cat.key] = (optionIndex + n) % n;
    this.rows.forEach((r) => this.refreshRow(r));
    this.preview2D?.setTexture(this.spriteName());
    this.fitSprite2D();
    this.applyColorsToPreview();
    // petit "pop" sur le mini-moi
    this.tweens.add({ targets: this.preview2D, scale: { from: this.sprite2DScale * 1.25, to: this.sprite2DScale }, duration: 180, ease: 'Back.out' });
  }

  // Le sprite 2D peut être grand : on le fait toujours tenir dans la petite carte (70×56 px)
  fitSprite2D() {
    const img = this.preview2D;
    this.sprite2DScale = Math.min(70 / img.width, 56 / img.height);
    img.setScale(this.sprite2DScale);
  }

  // ── Étincelles qui flottent devant le décor ───────────────────────────────
  addSparkles() {
    for (let i = 0; i < 14; i++) {
      const sx = Phaser.Math.Between(20, 1260);
      const sy = Phaser.Math.Between(120, 700);
      const s = this.add.text(sx, sy, i % 3 ? '✦' : '✧', {
        fontFamily: 'monospace', fontSize: Phaser.Math.Between(12, 26), color: i % 2 ? '#ffe6f2' : '#ffd23f',
      }).setOrigin(0.5).setAlpha(0).setDepth(2);
      this.tweens.add({
        targets: s, alpha: { from: 0, to: 0.8 }, y: sy - Phaser.Math.Between(20, 50), angle: 40,
        duration: Phaser.Math.Between(1400, 2600), yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 2000), ease: 'Sine.inOut',
      });
    }
  }

  setup3DPreview() {
    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.style.cssText = 'position:fixed;z-index:10;pointer-events:none;border-radius:18px;';
    this.repositionPreviewCanvas();
    document.body.appendChild(this.previewCanvas);

    this.previewRenderer = new THREE.WebGLRenderer({ canvas: this.previewCanvas, antialias: true, alpha: true });
    this.previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.previewRenderer.setSize(380, 500, false);
    this.previewRenderer.setClearColor(0x000000, 0);

    this.previewScene = new THREE.Scene();
    // lumière douce + contre-jour rose + lumière chaude de face
    this.previewScene.add(new THREE.HemisphereLight(0xffeef8, 0x553355, 2.2));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.0);
    key.position.set(2, 3, 3);
    this.previewScene.add(key);
    const rim = new THREE.DirectionalLight(0xff69b4, 2.2);
    rim.position.set(-3, 2, -2);
    this.previewScene.add(rim);

    this.previewCamera = new THREE.PerspectiveCamera(32, 380 / 500, 0.1, 50);
    this.previewCamera.position.set(0, 1.05, 4.6);
    this.previewCamera.lookAt(0, 0.9, 0);

    // piédestal rond : disque sombre + anneau rose lumineux
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.9, 0.12, 48),
      new THREE.MeshStandardMaterial({ color: 0x2b1636, roughness: 0.4, metalness: 0.3 }),
    );
    base.position.y = -0.06;
    this.previewScene.add(base);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.025, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xff69b4 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    this.previewScene.add(ring);

    this.avatarGroup = null;
    this.avatarAngle = 0;
    this.avatarMixer = null;

    this.loadingText = this.add.text(MIRROR.cx, MIRROR.cy, 'Chargement du mannequin…', {
      fontFamily: FONT, fontSize: 16, color: '#f3d9e6', align: 'center', wordWrap: { width: 340 },
    }).setOrigin(0.5).setDepth(5);
    loadAvatar().then((fbx) => {
      if (!this.previewActive) return;
      this.placeAvatar(fbx);
      this.loadingText?.destroy();
      this.loadingText = null;
    }).catch((err) => {
      console.error('Salon Makeover : impossible d\'afficher le mannequin', err);
      this.loadingText?.setText('Mannequin introuvable\n' + (err?.message ?? err)).setColor('#ff8888');
    });

    this.previewActive = true;
    const animate = () => {
      if (!this.previewActive) return;
      requestAnimationFrame(animate);
      this.stepPreview();
      if (this.avatarGroup) this.avatarGroup.rotation.y = this.avatarAngle;
      if (this.avatarMixer) this.avatarMixer.update(0.016);
      this.repositionPreviewCanvas();
      this.previewRenderer.render(this.previewScene, this.previewCamera);
    };
    animate();
  }

  // Chaque image : rotation du mannequin + déplacement doux de la caméra
  stepPreview() {
    if (!this.dragging) {
      if (this.autoSpin) this.avatarAngle += 0.008;
      else {                                   // de face (le visage regarde la caméra à -90°)
        const front = -Math.PI / 2;
        const diff = Math.atan2(Math.sin(front - this.avatarAngle), Math.cos(front - this.avatarAngle));
        this.avatarAngle += diff * 0.08;
      }
    }
    const t = this.camTarget ?? CAMERAS[0];
    const cam = this.previewCamera;
    cam.position.x += (t.pos[0] - cam.position.x) * 0.08;
    cam.position.y += (t.pos[1] - cam.position.y) * 0.08;
    cam.position.z += (t.pos[2] - cam.position.z) * 0.08;
    this.camLook ??= new THREE.Vector3(...CAMERAS[0].look);
    this.camLook.x += (t.look[0] - this.camLook.x) * 0.08;
    this.camLook.y += (t.look[1] - this.camLook.y) * 0.08;
    this.camLook.z += (t.look[2] - this.camLook.z) * 0.08;
    cam.lookAt(this.camLook);
  }

  repositionPreviewCanvas() {
    const rect = this.game.canvas.getBoundingClientRect();
    const sx = rect.width / 1280;
    const sy = rect.height / 720;
    // zone intérieure du verre du miroir (380×500, centrée sur le cadre)
    const w = 380 * sx, h = 500 * sy;
    Object.assign(this.previewCanvas.style, {
      left: (rect.left + (MIRROR.cx - 190) * sx) + 'px',
      top: (rect.top + (MIRROR.cy - 250) * sy) + 'px',
      width: w + 'px',
      height: h + 'px',
    });
  }

  placeAvatar(fbx) {
    // Cloner le modèle
    const clone = cloneSkinned(fbx);   // SkeletonUtils : fbx.clone() ne rebranche pas le squelette
    clone.traverse((child) => {
      if (child.isMesh) {
        child.material = Array.isArray(child.material)
          ? child.material.map((m) => m.clone())
          : child.material.clone();
      }
    });

    // Wrapper pour centrer et scaler
    this.avatarGroup = new THREE.Group();
    clone.rotation.y = Math.PI / 2;
    this.avatarGroup.add(clone);

    // Auto-scale à 1.8m
    const box = new THREE.Box3().setFromObject(this.avatarGroup);
    const size = box.getSize(new THREE.Vector3());
    const scale = 1.8 / (size.y || 1);
    this.avatarGroup.scale.setScalar(scale);

    // Centrer au sol
    const box2 = new THREE.Box3().setFromObject(this.avatarGroup);
    this.avatarGroup.position.y = -box2.min.y;
    this.avatarGroup.position.x = -(box2.min.x + box2.max.x) / 2;
    this.avatarGroup.position.z = -(box2.min.z + box2.max.z) / 2;

    // Animation idle si disponible
    if (fbx.animations?.length) {
      this.avatarMixer = new THREE.AnimationMixer(clone);
      const idle = fbx.animations.find((c) => /idle|repos|stand/i.test(c.name)) ?? fbx.animations[0];
      if (idle) this.avatarMixer.clipAction(idle).play();
    }

    // Baisser les bras (T-pose → repos) : rotation locale en X des os des bras.
    if (!fbx.animations?.length) {
      clone.traverse((bone) => {
        if (!bone.isBone) return;
        if (/^LeftArm$/i.test(bone.name)) bone.rotation.x += 1.3;
        if (/^RightArm$/i.test(bone.name)) bone.rotation.x += 1.3;
      });
    }

    this.previewScene.add(this.avatarGroup);
    this.applyColorsToPreview();
  }

  // Applique tout le look au mannequin : peau, visage (cheveux + maquillage), vêtements, accessoires.
  applyColorsToPreview() {
    if (!this.avatarGroup) return;
    const colors = this.getCurrentColors();
    this.avatarGroup.traverse((child) => {
      if (!child.isMesh) return;
      const n = child.name.toLowerCase();
      if (n === 'outfit') this.tintOutfit(child, colors);
      else if (n === 'avatarhead') this.paintHead(child, colors);
      else if (n === 'avatarbody') for (const m of [child.material].flat()) m.color.setHex(colors.skin);
    });
    this.updateAccessories();
  }

  sel(key) {
    const cat = CATEGORIES.find((c) => c.key === key);
    return cat.options[this.selections[key]];
  }

  // Le vêtement (« outfit ») est UN seul mesh avec une texture : on le recolore par zone de hauteur
  // (chaussures / pantalon / haut) avec un petit patch de shader, et on y ajoute des motifs (rayures, pois, carreaux).
  tintOutfit(mesh, colors) {
    const mat = [mesh.material].flat()[0];
    if (!mat.userData.tint) {
      mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox;
      const tint = {
        uMinY: { value: bb.min.y }, uMaxY: { value: bb.max.y },
        uShoeT: { value: 0.06 }, uWaistT: { value: 0.56 },
        uShirt: { value: new THREE.Color() }, uPants: { value: new THREE.Color() }, uShoes: { value: new THREE.Color() },
        uSecond: { value: new THREE.Color() }, uPattern: { value: 0 },
      };
      mat.userData.tint = tint;
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, tint);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vOY;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOY = position.y;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            varying float vOY;
            uniform float uMinY, uMaxY, uShoeT, uWaistT, uPattern;
            uniform vec3 uShirt, uPants, uShoes, uSecond;`)
          .replace('#include <map_fragment>', `#include <map_fragment>
            float tH = (vOY - uMinY) / (uMaxY - uMinY);
            float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            vec3 zoneCol = uShirt; float zoneRef = 0.85;
            if (tH < uShoeT) { zoneCol = uShoes; zoneRef = 0.35; }
            else if (tH < uWaistT) { zoneCol = uPants; zoneRef = 0.2; }
            else if (uPattern > 0.5) {
              float m = 0.0;
              if (uPattern < 1.5) m = step(0.5, fract(vMapUv.y * 34.0));
              else if (uPattern < 2.5) m = step(length(fract(vMapUv * 30.0) - 0.5), 0.21);
              else m = max(step(0.55, fract(vMapUv.y * 20.0)), step(0.55, fract(vMapUv.x * 20.0)));
              zoneCol = mix(uShirt, uSecond, m);
            }
            diffuseColor.rgb = clamp(zoneCol * (luma / zoneRef), 0.0, 1.0);`);
      };
      mat.needsUpdate = true;
    }
    const t = mat.userData.tint;
    t.uShirt.value.setHex(colors.shirt).convertSRGBToLinear();
    t.uPants.value.setHex(colors.pants).convertSRGBToLinear();
    t.uShoes.value.setHex(colors.shoes).convertSRGBToLinear();
    // 2e couleur du motif : plus foncée si le haut est clair, plus claire sinon
    const c = new THREE.Color(colors.shirt);
    const light = (c.r * 0.299 + c.g * 0.587 + c.b * 0.114) > 0.6;
    const second = light ? c.clone().multiplyScalar(0.45) : c.clone().lerp(new THREE.Color(1, 1, 1), 0.65);
    t.uSecond.value.copy(second).convertSRGBToLinear();
    t.uPattern.value = this.selections.pattern;
  }

  // Le visage (texture 1024² : visage à plat, cheveux sur les côtés). On repeint une copie sur un canvas :
  // peau × teinte, cheveux recolorés, barbe rasée au besoin, puis maquillage par-dessus.
  paintHead(mesh, colors) {
    const mat = [mesh.material].flat()[0];
    if (!this.head) {
      const im = mat.map?.image;
      if (!im || !(im.width > 0)) {                 // la texture du visage décode encore : on réessaie dans un instant
        this.time.delayedCall(200, () => { if (this.previewActive) this.applyColorsToPreview(); });
        return;
      }
      const cv = document.createElement('canvas');
      cv.width = im.width; cv.height = im.height;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(im, 0, 0);
      const tex = new THREE.CanvasTexture(cv);
      tex.flipY = mat.map.flipY; tex.colorSpace = mat.map.colorSpace;
      tex.wrapS = mat.map.wrapS; tex.wrapT = mat.map.wrapT; tex.anisotropy = 4;
      mat.map = tex;
      mat.needsUpdate = true;
      this.head = { cv, ctx, tex, w: cv.width, h: cv.height, base: ctx.getImageData(0, 0, cv.width, cv.height) };
    }
    const { ctx, tex, w, h, base } = this.head;
    mat.color.setHex(0xffffff);

    const skin = hexRGB(colors.skin), hair = hexRGB(colors.hair);
    const shave = this.selections.beard === 1;
    // couleur de peau « propre » pour effacer la barbe : moyenne de la mâchoire
    let sr = 0, sg = 0, sb = 0, sn = 0;
    for (let yy = 560; yy < 600; yy += 4) {
      for (let xx = 380; xx < 440; xx += 4) {
        const k = (yy * w + xx) * 4; sr += base.data[k]; sg += base.data[k + 1]; sb += base.data[k + 2]; sn++;
      }
    }
    const clean = [sr / sn / 255, sg / sn / 255, sb / sn / 255];

    const out = ctx.createImageData(w, h);
    const d = base.data, o = out.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        const luma = r * 0.299 + g * 0.587 + b * 0.114;

        // barbe / moustache rasées : on remplace par la peau propre, avec bords doux
        if (shave) {
          const mu = ((x - 512) / 80) ** 2 + ((y - 503) / 15) ** 2;     // moustache
          const go = ((x - 508) / 72) ** 2 + ((y - 612) / 58) ** 2;     // bouc
          const e = Math.min(mu, go);
          if (e < 1.6) {
            const a = Math.min(1, (1.6 - e) / 0.6);
            r += (clean[0] - r) * a; g += (clean[1] - g) * a; b += (clean[2] - b) * a;
          }
        }

        // peau = texture × teinte de peau (comme le corps)
        let pr = r * skin[0], pg = g * skin[1], pb = b * skin[2];

        // cheveux (côtés + dessus) et sourcils : pixels sombres recolorés
        const inHair = ((x < 345 || x > 690) && y < 700) || y < 115;
        const inBrow = x > 370 && x < 660 && y > 255 && y < 318;
        let wgt = 0;
        if (inHair) wgt = Math.min(1, Math.max(0, (0.52 - luma) / 0.17));
        else if (inBrow) wgt = 0.75 * Math.min(1, Math.max(0, (0.5 - luma) / 0.2));
        if (wgt > 0) {
          const k = Math.min(1.5, Math.max(0.25, luma / 0.2));
          pr += (Math.min(1, hair[0] * k) - pr) * wgt;
          pg += (Math.min(1, hair[1] * k) - pg) * wgt;
          pb += (Math.min(1, hair[2] * k) - pb) * wgt;
        }
        o[i] = pr * 255; o[i + 1] = pg * 255; o[i + 2] = pb * 255; o[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);

    // ── maquillage ──
    const rgba = (hex, a) => `rgba(${hex >> 16 & 255},${hex >> 8 & 255},${hex & 255},${a})`;
    const soft = (cx, cy, rx, ry, hex, alpha) => {            // tache douce (dégradé radial aplati)
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      grad.addColorStop(0, rgba(hex, alpha)); grad.addColorStop(0.6, rgba(hex, alpha * 0.55)); grad.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    const blush = this.sel('blush').hex;
    if (blush != null) { soft(385, 445, 78, 58, blush, 0.5); soft(640, 445, 78, 58, blush, 0.5); }
    const eyes = this.sel('eyes').hex;
    if (eyes != null) { soft(420, 330, 66, 40, eyes, 0.7); soft(605, 330, 66, 40, eyes, 0.7); }
    const lips = this.sel('lips').hex;
    if (lips != null) {
      ctx.save();
      ctx.filter = 'blur(1.5px)';
      ctx.fillStyle = rgba(lips, 0.88);
      ctx.beginPath(); ctx.ellipse(512, 532, 58, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    tex.needsUpdate = true;
  }

  // Accessoires 3D simples collés à la tête (lunettes, chapeau, collier), construits en mètres
  // puis posés à l'endroit de l'os « Head » du mannequin.
  updateAccessories() {
    if (!this.avatarGroup) return;
    if (this.accessories) { this.avatarGroup.remove(this.accessories); this.accessories = null; }
    const glasses = this.sel('glasses').hex, hat = this.sel('hat').hex, neck = this.sel('necklace');
    if (glasses == null && hat == null && neck.hex == null) return;

    let headBone = null;
    this.avatarGroup.traverse((o) => { if (!headBone && o.isBone && /^Head$/i.test(o.name)) headBone = o; });
    if (!headBone) return;

    const prev = this.avatarGroup.rotation.y;
    this.avatarGroup.rotation.y = 0;                 // on mesure sans rotation
    this.avatarGroup.updateMatrixWorld(true);
    const pos = this.avatarGroup.worldToLocal(headBone.getWorldPosition(new THREE.Vector3()));
    const unit = 1 / this.avatarGroup.scale.x;       // 1 mètre en unités locales du groupe
    this.avatarGroup.rotation.y = prev;

    const acc = new THREE.Group();
    acc.position.copy(pos);
    acc.scale.setScalar(unit);
    acc.rotation.y = Math.PI / 2;                    // l'avant (+Z des accessoires) regarde l'avant du mannequin (+X du groupe)
    const mat = (hex, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    const box = (wd, ht, dp, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(wd, ht, dp), m); b.position.set(x, y, z); acc.add(b); return b; };

    if (glasses != null) {
      const m = mat(glasses, 0.15, 0.2), lens = mat(0x0a0a12, 0.05, 0.6);
      box(0.06, 0.038, 0.008, lens, -0.036, 0.1, 0.115);
      box(0.06, 0.038, 0.008, lens, 0.036, 0.1, 0.115);
      box(0.07, 0.006, 0.01, m, -0.036, 0.121, 0.115); box(0.07, 0.006, 0.01, m, 0.036, 0.121, 0.115);
      box(0.07, 0.006, 0.01, m, -0.036, 0.079, 0.115); box(0.07, 0.006, 0.01, m, 0.036, 0.079, 0.115);
      box(0.006, 0.04, 0.01, m, -0.07, 0.1, 0.115); box(0.006, 0.04, 0.01, m, 0.0, 0.1, 0.115); box(0.006, 0.04, 0.01, m, 0.07, 0.1, 0.115);
      box(0.004, 0.006, 0.115, m, -0.072, 0.108, 0.058); box(0.004, 0.006, 0.115, m, 0.072, 0.108, 0.058);
    }
    if (hat != null) {
      const m = mat(hat, 0.8);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.108, 0.1, 40), m);
      crown.position.set(0, 0.172, 0.015); acc.add(crown);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 48), m);
      brim.position.set(0, 0.125, 0.02); acc.add(brim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.022, 40), mat(0x111111, 0.6));
      band.position.set(0, 0.135, 0.015); acc.add(band);
    }
    if (neck.hex != null) {
      const metal = neck.name === 'Perles' ? mat(neck.hex, 0.25, 0) : mat(neck.hex, 0.25, 0.9);
      const R = 0.083, y = -0.07;
      if (neck.name === 'Perles') {
        const g = new THREE.SphereGeometry(0.0085, 12, 10);
        for (let k = 0; k < 28; k++) {
          const a = (k / 28) * Math.PI * 2;
          const p = new THREE.Mesh(g, metal);
          p.position.set(Math.sin(a) * R, y - 0.012 * Math.max(0, Math.cos(a)), Math.cos(a) * R * 1.08 - 0.004);
          acc.add(p);
        }
      } else {
        const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.0035, 8, 48), metal);
        t.rotation.x = Math.PI / 2; t.position.set(0, y, -0.004); t.scale.set(1, 1.08, 1); acc.add(t);
      }
      const pend = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 12), mat(0xff69b4, 0.2, 0.3));
      pend.position.set(0, y - 0.035, R * 1.08 - 0.004); acc.add(pend);
    }
    this.avatarGroup.add(acc);
    this.accessories = acc;
  }

  getCurrentColors() {
    const colors = {};
    for (const cat of CATEGORIES) if (COLOR_KEYS.includes(cat.key)) colors[cat.key] = cat.options[this.selections[cat.key]].hex;
    return colors;
  }

  spriteName() {
    const hairOpt = CATEGORIES[1].options[this.selections.hair];
    const shirtOpt = CATEGORIES[2].options[this.selections.shirt];
    const hair = hairOpt.sprite ?? 'black';
    const clothes = shirtOpt.sprite ?? 'blue';
    return `character_${hair}_${clothes}`;
  }

  update() {
    const K = Phaser.Input.Keyboard.JustDown;
    const k = this.keys;
    if (K(k.E) || K(k.ESC) || K(k.ENTER)) return this.close();
    if (K(k.TAB)) this.showTab((this.tab + 1) % TABS.length);
    if (K(k.UP) || K(k.W)) this.setActiveRow(-1);
    if (K(k.DOWN) || K(k.S)) this.setActiveRow(1);
    const row = this.rows.find((r) => r.index === this.activeRow);
    if (K(k.LEFT) || K(k.A)) this.choose(row, this.selections[row.cat.key] - 1);
    if (K(k.RIGHT) || K(k.D)) this.choose(row, this.selections[row.cat.key] + 1);
  }

  close() {
    // Arrêter le rendu 3D et supprimer le canvas
    this.previewActive = false;
    if (this.previewCanvas) {
      this.previewCanvas.remove();
      this.previewRenderer.dispose();
    }
    if (this.avatarGroup) {
      this.previewScene.remove(this.avatarGroup);
    }

    // Sauvegarder les couleurs pour le modèle 3D (+ tout le look : maquillage, motif, accessoires)
    this.player.customColors = this.getCurrentColors();
    this.player.customLook = { ...this.selections };

    // Mettre à jour le sprite 2D
    this.player.setTexture(this.spriteName());

    // Réactiver le mode 3D si c'était actif avant
    if (this.was3D && window.view3d) {
      window.view3d.state.on = true;
      document.querySelector('canvas[style*="z-index:0"]')?.style.setProperty('display', 'block');
      document.querySelector('div[style*="z-index:2"]')?.style.setProperty('display', 'block');
    }

    this.scene.stop();
    this.scene.resume('game');
    this.scene.resume('hud');
    this.scene.get('game').say('Looking fresh! 💅', 3000);
  }
}
