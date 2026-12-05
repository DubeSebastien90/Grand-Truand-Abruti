// Boîte de dialogue classique de PNJ : portrait à gauche, nom, texte qui s'écrit lettre par lettre.
// Dessinée dans la scène 'hud' (au-dessus du jeu, ignorée par la minimap).
//
//   const box = new DialogueBox(gameScene, {
//     name: 'Tung',
//     faces: ['face_closed', 'face_open'],   // bouche fermée, bouche ouverte (alternent pendant qu'il parle)
//     lines: ['Bonjour !', 'Au revoir !'],
//     onClose: () => {},
//   });
//   box.next();   // E : finit la ligne en cours, puis passe à la suivante, puis ferme
//   box.close();

const PANEL = { x: 40, y: 500, w: 1200, h: 200 };
const PORTRAIT = 168;
const CHAR_MS = 28;      // vitesse d'écriture
const MOUTH_MS = 110;    // vitesse de la bouche

export default class DialogueBox {
  constructor(gameScene, { name, faces, lines, onClose, accent = 0xf0a030 }) {
    const accentCss = '#' + accent.toString(16).padStart(6, '0');
    this.game = gameScene;
    this.hud = gameScene.scene.get('hud');
    this.faces = faces;
    this.lines = lines;
    this.onClose = onClose;
    this.index = -1;
    this.closed = false;

    const hud = this.hud;
    const { x, y, w, h } = PANEL;
    const px = x + 16 + PORTRAIT / 2, py = y + h / 2;
    const textX = x + 16 + PORTRAIT + 28;

    const nameText = hud.add.text(textX + 6, y, name, {
      fontFamily: 'monospace', fontSize: 24, fontStyle: 'bold', color: '#15121f',
    }).setOrigin(0, 0.5);

    // dans l'ordre d'affichage (du fond vers le devant)
    this.objects = [
      hud.add.rectangle(x + w / 2, y + h / 2, w, h, 0x15121f, 0.94).setStrokeStyle(4, 0xffffff),
      hud.add.rectangle(px, py, PORTRAIT + 8, PORTRAIT + 8, 0x2a2238).setStrokeStyle(4, accent),
      (this.face = hud.add.image(px, py, faces[0]).setDisplaySize(PORTRAIT, PORTRAIT)),
      hud.add.rectangle(textX - 8, y, nameText.width + 28, 40, accent).setOrigin(0, 0.5).setStrokeStyle(3, 0xffffff),
      nameText,
      (this.text = hud.add.text(textX, y + 34, '', {
        fontFamily: 'monospace', fontSize: 26, color: '#ffffff', lineSpacing: 8,
        wordWrap: { width: x + w - textX - 40 },
      })),
      (this.hint = hud.add.text(x + w - 20, y + h - 14, '▼ E', {
        fontFamily: 'monospace', fontSize: 20, color: accentCss,
      }).setOrigin(1, 1).setVisible(false)),
    ];
    this.objects.forEach((o, i) => o.setDepth(1000 + i));

    this.hintTween = hud.tweens.add({ targets: this.hint, alpha: 0.2, duration: 400, yoyo: true, repeat: -1 });
    this.mouthTimer = hud.time.addEvent({ delay: MOUTH_MS, loop: true, callback: () => this.flapMouth() });

    // la scène de jeu redémarre (mort + R) : on ferme proprement
    this.onShutdown = () => this.close();
    gameScene.events.once('shutdown', this.onShutdown);

    this.game.sound.play('open_001', { volume: 0.4 });
    this.next();
  }

  get typing() { return this.shown < this.full.length; }

  // E : termine la ligne en cours, sinon passe à la suivante, sinon ferme.
  next() {
    if (this.closed) return;
    if (this.index >= 0 && this.typing) {
      this.shown = this.full.length;
      this.text.setText(this.full);
      return this.lineDone();
    }
    this.index++;
    if (this.index >= this.lines.length) return this.close();

    this.full = this.lines[this.index];
    this.shown = 0;
    this.text.setText('');
    this.hint.setVisible(false);
    this.typeTimer?.remove();
    this.typeTimer = this.hud.time.addEvent({ delay: CHAR_MS, loop: true, callback: () => this.typeChar() });
  }

  typeChar() {
    this.shown++;
    this.text.setText(this.full.slice(0, this.shown));
    const ch = this.full[this.shown - 1];
    if (this.shown % 3 === 0 && /\S/.test(ch)) {
      this.game.sound.play('tick_001', { volume: 0.25, detune: Math.random() * 400 - 200 });
    }
    if (!this.typing) this.lineDone();
  }

  lineDone() {
    this.typeTimer?.remove();
    this.typeTimer = null;
    this.face.setTexture(this.faces[0]);
    this.hint.setVisible(true);
  }

  // bouche qui alterne seulement pendant que le texte s'écrit (et pas sur les « ... »)
  flapMouth() {
    if (!this.typeTimer) return;
    const ch = this.full[this.shown - 1] ?? ' ';
    const open = this.face.texture.key === this.faces[1];
    this.face.setTexture(open || ch === '.' ? this.faces[0] : this.faces[1]);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.typeTimer?.remove();
    this.mouthTimer.remove();
    this.hintTween.remove();
    this.objects.forEach((o) => o.destroy());
    this.game.events.off('shutdown', this.onShutdown);
    if (this.game.sys.isActive()) this.game.sound.play('close_001', { volume: 0.4 });
    this.onClose?.();
  }
}
