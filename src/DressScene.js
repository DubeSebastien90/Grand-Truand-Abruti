import * as Phaser from 'phaser';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

// Scène Salon Makeover : personnalisation du personnage avec preview 3D.
// Le modèle avatar.fbx est rendu en temps réel dans un canvas Three.js.

const AVATAR_URL = new URL('../../bibliotheque/modeles3d/avatar.fbx', import.meta.url).href;

const CATEGORIES = [
  {
    label: 'PEAU',    key: 'skin',
    options: [
      { name: 'Claire', hex: 0xFFDBAC },
      { name: 'Moyenne', hex: 0xE0AC69 },
      { name: 'Mate', hex: 0xC68642 },
      { name: 'Foncée', hex: 0x8D5524 },
      { name: 'Ébène', hex: 0x5C3317 },
    ],
  },
  {
    label: 'CHEVEUX', key: 'hair',
    options: [
      { name: 'Noir', hex: 0x090806, sprite: 'black' },
      { name: 'Brun', hex: 0x6A4E42, sprite: 'brown' },
      { name: 'Blond', hex: 0xC9B776, sprite: 'blonde' },
      { name: 'Roux', hex: 0xB55239, sprite: 'brown' },
      { name: 'Blanc', hex: 0xE8E0D8, sprite: 'blonde' },
    ],
  },
  {
    label: 'HAUT',    key: 'shirt',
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
    label: 'BAS',     key: 'pants',
    options: [
      { name: 'Jeans', hex: 0x2C3E6B },
      { name: 'Noir', hex: 0x1A1A1A },
      { name: 'Kaki', hex: 0xC3B091 },
      { name: 'Gris', hex: 0x808080 },
      { name: 'Blanc', hex: 0xE8E0D8 },
    ],
  },
  {
    label: 'CHAUSSURES', key: 'shoes',
    options: [
      { name: 'Brun', hex: 0x8B4513 },
      { name: 'Noir', hex: 0x1A1A1A },
      { name: 'Blanc', hex: 0xF0F0F0 },
      { name: 'Rouge', hex: 0xCC2200 },
    ],
  },
];

// Cache le modèle pour pas le recharger à chaque visite
let cachedAvatar = null;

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
    this.selections = {};
    for (const cat of CATEGORIES) {
      const savedHex = saved[cat.key];
      const idx = savedHex != null ? cat.options.findIndex((o) => o.hex === savedHex) : 0;
      this.selections[cat.key] = Math.max(0, idx);
    }

    // Fond
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 1);
    if (this.textures.exists('salon_interior')) {
      this.add.image(640, 360, 'salon_interior').setDisplaySize(1280, 720).setAlpha(0.3);
    }

    // Panneau gauche : preview 3D
    this.add.rectangle(300, 310, 380, 480, 0x1a1a2e, 0.92).setStrokeStyle(3, 0xff69b4);

    // Panneau droit : options
    this.add.rectangle(820, 360, 500, 600, 0x1a1a2e, 0.92).setStrokeStyle(3, 0xff69b4);

    // Titre
    this.add.text(640, 50, '✨ SALON MAKEOVER ✨', {
      fontFamily: 'monospace', fontSize: 32, color: '#ff69b4',
      stroke: '#000000', strokeThickness: 6,
    }).setOrigin(0.5);

    // Setup le rendu 3D du preview
    this.setup3DPreview();

    // Lignes de sélection
    const startY = 140;
    const gap = 56;
    for (let i = 0; i < CATEGORIES.length; i++) {
      this.buildRow(820, startY + i * gap, CATEGORIES[i]);
    }

    // Bouton de sortie
    const btn = this.add.text(820, startY + CATEGORIES.length * gap + 30, '[ SAUVEGARDER & SORTIR ]', {
      fontFamily: 'monospace', fontSize: 20, color: '#00ff88',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setColor('#ffffff'));
    btn.on('pointerout', () => btn.setColor('#00ff88'));
    btn.on('pointerdown', () => this.close());

    // Petit sprite 2D en bas du preview
    this.add.text(300, 560, 'Sprite 2D:', {
      fontFamily: 'monospace', fontSize: 12, color: '#888',
    }).setOrigin(0.5);
    this.preview2D = this.add.image(300, 590, this.spriteName()).setScale(2.5).setOrigin(0.5);

    this.keys = this.input.keyboard.addKeys('E,ESC');
  }

  setup3DPreview() {
    // Canvas Three.js positionné par-dessus le panneau gauche
    const phaserCanvas = this.game.canvas;
    const rect = phaserCanvas.getBoundingClientRect();
    const scaleX = rect.width / 1280;
    const scaleY = rect.height / 720;

    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.style.cssText = `position:fixed;z-index:10;pointer-events:none;border-radius:8px;`;
    this.repositionPreviewCanvas();
    document.body.appendChild(this.previewCanvas);

    this.previewRenderer = new THREE.WebGLRenderer({ canvas: this.previewCanvas, antialias: true, alpha: true });
    this.previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.previewRenderer.setSize(340, 440);
    this.previewRenderer.setClearColor(0x000000, 0);

    this.previewScene = new THREE.Scene();
    this.previewScene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 2.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(2, 3, 2);
    this.previewScene.add(sun);

    this.previewCamera = new THREE.PerspectiveCamera(35, 340 / 440, 0.1, 50);
    this.previewCamera.position.set(0, 1.0, 3.5);
    this.previewCamera.lookAt(0, 0.85, 0);

    // Petit sol circulaire
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.2, 32),
      new THREE.MeshStandardMaterial({ color: 0x333344 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.previewScene.add(floor);

    this.avatarGroup = null;
    this.avatarAngle = 0;
    this.avatarMixer = null;

    // Charger l'avatar
    if (cachedAvatar) {
      this.placeAvatar(cachedAvatar);
    } else {
      new FBXLoader().load(AVATAR_URL, (fbx) => {
        cachedAvatar = fbx;
        this.placeAvatar(fbx);
      });
    }

    // Boucle de rendu
    this.previewActive = true;
    const animate = () => {
      if (!this.previewActive) return;
      requestAnimationFrame(animate);
      this.avatarAngle += 0.008;
      if (this.avatarGroup) {
        this.avatarGroup.rotation.y = this.avatarAngle;
      }
      if (this.avatarMixer) this.avatarMixer.update(0.016);
      this.repositionPreviewCanvas();
      this.previewRenderer.render(this.previewScene, this.previewCamera);
    };
    animate();
  }

  repositionPreviewCanvas() {
    const rect = this.game.canvas.getBoundingClientRect();
    const scaleX = rect.width / 1280;
    const scaleY = rect.height / 720;
    // Panneau gauche centré à x=300, y=310, taille 380x480
    const left = rect.left + (300 - 190) * scaleX;
    const top = rect.top + (310 - 240) * scaleY;
    const w = 380 * scaleX;
    const h = 480 * scaleY;
    Object.assign(this.previewCanvas.style, {
      left: (left + 20 * scaleX) + 'px',
      top: (top + 2 * scaleY) + 'px',
      width: (w - 40 * scaleX) + 'px',
      height: (h - 4 * scaleY) + 'px',
    });
  }

  placeAvatar(fbx) {
    // Cloner le modèle
    const clone = fbx.clone();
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

    // Baisser les bras (T-pose → repos) si pas d'animation
    if (!fbx.animations?.length) {
      clone.traverse((bone) => {
        if (!bone.isBone) return;
        if (/LeftArm/i.test(bone.name)) bone.rotation.z = -1.25;
        if (/RightArm/i.test(bone.name)) bone.rotation.z = 1.25;
      });
    }

    this.previewScene.add(this.avatarGroup);
    this.applyColorsToPreview();
  }

  applyColorsToPreview() {
    if (!this.avatarGroup) return;
    const colors = this.getCurrentColors();
    this.avatarGroup.traverse((child) => {
      if (!child.isMesh) return;
      const n = child.name.toLowerCase();
      let hex = null;
      if (/hair|cheveu/i.test(n)) hex = colors.hair;
      else if (/body|skin|head|hand|arm|face|peau/i.test(n)) hex = colors.skin;
      else if (/outfit.*top|shirt|top|cloth|chandail|vetement|tshirt/i.test(n)) hex = colors.shirt;
      else if (/outfit.*bottom|pant|bottom|jean|pantalon/i.test(n)) hex = colors.pants;
      else if (/shoe|boot|foot|chaussure|soulier/i.test(n)) hex = colors.shoes;
      if (hex == null) return;
      for (const m of [child.material].flat()) m.color.setHex(hex);
    });
  }

  getCurrentColors() {
    const colors = {};
    for (const cat of CATEGORIES) {
      colors[cat.key] = cat.options[this.selections[cat.key]].hex;
    }
    return colors;
  }

  buildRow(cx, cy, cat) {
    const style = { fontFamily: 'monospace', fontSize: 18, color: '#ffffff', stroke: '#000000', strokeThickness: 3 };
    const opt = () => cat.options[this.selections[cat.key]];

    this.add.text(cx - 210, cy, cat.label + ' :', { ...style, color: '#ffd23f' }).setOrigin(0, 0.5);

    const swatch = this.add.rectangle(cx + 20, cy, 28, 28, opt().hex).setStrokeStyle(2, 0xffffff);
    const valueText = this.add.text(cx + 45, cy, opt().name, style).setOrigin(0, 0.5);

    const refresh = () => {
      valueText.setText(opt().name);
      swatch.setFillStyle(opt().hex);
      this.preview2D?.setTexture(this.spriteName());
      this.applyColorsToPreview();
    };

    const left = this.add.text(cx - 20, cy, '◀', { ...style, fontSize: 22, color: '#aaa' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const right = this.add.text(cx + 170, cy, '▶', { ...style, fontSize: 22, color: '#aaa' }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    left.on('pointerdown', () => { this.selections[cat.key] = (this.selections[cat.key] - 1 + cat.options.length) % cat.options.length; refresh(); });
    right.on('pointerdown', () => { this.selections[cat.key] = (this.selections[cat.key] + 1) % cat.options.length; refresh(); });
    left.on('pointerover', () => left.setColor('#ffd23f'));
    left.on('pointerout', () => left.setColor('#aaa'));
    right.on('pointerover', () => right.setColor('#ffd23f'));
    right.on('pointerout', () => right.setColor('#aaa'));
  }

  spriteName() {
    const hairOpt = CATEGORIES[1].options[this.selections.hair];
    const shirtOpt = CATEGORIES[2].options[this.selections.shirt];
    const hair = hairOpt.sprite ?? 'black';
    const clothes = shirtOpt.sprite ?? 'blue';
    return `character_${hair}_${clothes}`;
  }

  update() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.E) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.close();
    }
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

    // Sauvegarder les couleurs pour le modèle 3D
    this.player.customColors = this.getCurrentColors();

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
