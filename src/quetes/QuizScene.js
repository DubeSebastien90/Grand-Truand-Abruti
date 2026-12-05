// =====================================================================================
//  src/quetes/QuizScene.js : fenêtre de question à choix multiples (le quiz du maire)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « quetes ») : aucun conflit de merge possible.
//
//  Une SCÈNE Phaser à part, lancée par index.js par-dessus le jeu (qui est mis en PAUSE).
//  Elle affiche une question et des boutons de réponse, attend un choix, se ferme,
//  puis appelle onAnswer(index). Elle ne sait rien de la quête : c'est index.js qui juge.
//
//  Contrôles : chiffres 1, 2, 3… (= 1er, 2e, 3e bouton) ; ← → puis Entrée/Espace/E ; clic.
//
//  Utilisation : scene.scene.launch('quetes_quiz', { question, answers: ['3', '5', '13'], onAnswer: (i) => … })
// =====================================================================================
import * as Phaser from 'phaser';

const W = 1280, H = 720;     // taille du jeu (voir main.js)
const BUTTON_W = 170;        // largeur d'un bouton de réponse
const BUTTON_GAP = 40;       // espace entre deux boutons

export default class QuizScene extends Phaser.Scene {
  constructor() { super('quetes_quiz'); }   // clé de la scène (utilisée par index.js)

  // data = { question, answers, onAnswer } : passé par scene.launch(...)
  create(data) {
    this.onAnswer = data.onAnswer;
    this.done = false;      // évite de répondre deux fois (double clic…)
    this.selected = 0;      // le bouton pointé au clavier

    // En vue 3D, la souris est capturée (pointer lock) : on la libère pour pouvoir cliquer.
    if (document.pointerLockElement) document.exitPointerLock();

    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55);   // voile : le jeu gelé reste visible dessous

    const n = data.answers.length;
    const panelW = Math.max(620, n * BUTTON_W + (n + 1) * BUTTON_GAP);
    const panel = this.add.rectangle(0, 0, panelW, 300, 0x15121f, 0.96).setStrokeStyle(5, 0xffffff);
    const title = this.add.text(0, -95, data.question, {
      fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: 40, color: '#ffffff', stroke: '#000000', strokeThickness: 7,
      padding: { x: 10, y: 10 }, align: 'center', wordWrap: { width: panelW - 60 },
    }).setOrigin(0.5);
    const hint = this.add.text(0, 120, 'Chiffres 1, 2, 3… ou clic', {
      fontFamily: 'monospace', fontSize: 18, color: '#ffd23f',
    }).setOrigin(0.5);

    // Les boutons, centrés en ligne
    const totalW = n * BUTTON_W + (n - 1) * BUTTON_GAP;
    this.buttons = data.answers.map((label, i) =>
      this.makeButton(i, -totalW / 2 + BUTTON_W / 2 + i * (BUTTON_W + BUTTON_GAP), 25, label));

    // Tout dans un Container : la fenêtre arrive en rebondissant
    this.box = this.add.container(W / 2, H / 2, [panel, title, hint, ...this.buttons.map((b) => b.container)])
      .setScale(0.2).setAlpha(0);
    this.tweens.add({ targets: this.box, scale: 1, alpha: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: title, angle: { from: -2, to: 2 }, duration: 500, yoyo: true, repeat: -1 });   // la question gigote

    // Clavier
    this.input.keyboard.on('keydown', (ev) => {
      const k = ev.key.toLowerCase();
      const digit = parseInt(k, 10);
      if (digit >= 1 && digit <= n) return this.choose(digit - 1);
      if (k === 'arrowleft' || k === 'a') this.select((this.selected - 1 + n) % n);
      if (k === 'arrowright' || k === 'd') this.select((this.selected + 1) % n);
      if (k === 'enter' || k === ' ' || k === 'e') this.choose(this.selected);
    });
    this.select(0);
  }

  // Un bouton = Container (fond + texte), cliquable, grossit au survol.
  makeButton(index, x, y, label) {
    const bg = this.add.rectangle(0, 0, BUTTON_W, 90, 0x3b82f6).setStrokeStyle(4, 0xffffff);
    const text = this.add.text(0, 0, label, {
      fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: 48, color: '#ffffff', stroke: '#000000', strokeThickness: 6,
      padding: { x: 6, y: 6 },
    }).setOrigin(0.5);
    const container = this.add.container(x, y, [bg, text]);
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.select(index))
      .on('pointerdown', () => this.choose(index));
    return { container, bg };
  }

  // Met en évidence le bouton pointé.
  select(index) {
    this.selected = index;
    this.buttons.forEach((b, i) => {
      b.container.setScale(i === index ? 1.12 : 1);
      b.bg.setStrokeStyle(4, i === index ? 0xffd23f : 0xffffff);
    });
  }

  // Réponse finale : la fenêtre se referme, puis on prévient index.js.
  choose(index) {
    if (this.done) return;
    this.done = true;
    this.tweens.add({
      targets: this.box, scale: 0, alpha: 0, angle: 180, duration: 250, ease: 'Back.easeIn',
      onComplete: () => {
        const onAnswer = this.onAnswer;
        this.scene.stop();
        onAnswer?.(index);
      },
    });
  }
}
