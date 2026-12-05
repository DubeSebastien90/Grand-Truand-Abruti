// =====================================================================================
//  src/drogue/ChoiceScene.js : la fenêtre « Prendre la drogue ? » (Oui / Non)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « drogue ») : aucun conflit de merge possible.
//
//  Une SCÈNE Phaser à part, lancée par index.js par-dessus le jeu et le HUD pendant que
//  la scène du jeu est en PAUSE (gelée). Elle ne sait rien du jeu : elle affiche la question,
//  attend un choix, se ferme, puis appelle onChoice(true/false). C'est index.js qui décide
//  quoi faire du choix (dégeler le jeu, lancer l'effet…).
//
//  Contrôles :
//    O ou Y ou ← puis Entrée/Espace/E → Oui       N ou → puis Entrée/Espace/E → Non
//    clic sur un bouton → ce choix ;   Échap → Non
//
//  Utilisation (dans index.js) :
//    scene.scene.launch('drogue_choix', { onChoice: (oui) => { … } });
// =====================================================================================
import * as Phaser from 'phaser';

const W = 1280, H = 720;           // taille du jeu (voir main.js)

// Textes (faciles à changer)
const TITLE = 'Un sac louche traîne par terre…';
const QUESTION = 'Prendre la drogue ?';
const YES = 'OUI  (O)';
const NO = 'NON  (N)';

export default class ChoiceScene extends Phaser.Scene {
  constructor() { super('drogue_choix'); }   // clé de la scène (utilisée par index.js)

  // data = { onChoice } : passé par scene.launch('drogue_choix', data)
  create(data) {
    this.onChoice = data?.onChoice;
    this.selected = 0;     // 0 = Oui, 1 = Non (ce que le clavier pointe)
    this.done = false;     // évite de choisir deux fois (double clic, touche + clic…)

    // En vue 3D, la souris est « capturée » (pointer lock) : on la libère pour pouvoir cliquer.
    if (document.pointerLockElement) document.exitPointerLock();

    // Voile sombre derrière la fenêtre : le jeu gelé reste visible dessous.
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55);

    // La fenêtre : tout est dans un Container pour l'animer d'un bloc (elle arrive en rebondissant).
    const panel = this.add.rectangle(0, 0, 640, 330, 0x15121f, 0.96).setStrokeStyle(5, 0xffffff);
    const title = this.add.text(0, -120, TITLE, {
      fontFamily: 'monospace', fontSize: 24, color: '#ffd23f',
    }).setOrigin(0.5);
    const question = this.add.text(0, -60, QUESTION, {
      fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: 56, color: '#ffffff', stroke: '#000000', strokeThickness: 8,
      padding: { x: 10, y: 10 },
    }).setOrigin(0.5);
    // le petit sac (même texture que celui par terre), qui gigote
    const bag = this.add.image(0, 25, 'drug_bag').setScale(1.8);
    this.tweens.add({ targets: bag, angle: { from: -12, to: 12 }, duration: 260, yoyo: true, repeat: -1 });

    this.buttons = [this.makeButton(0, -150, 110, YES, 0x2e9e44), this.makeButton(1, 150, 110, NO, 0xc0392b)];
    this.box = this.add.container(W / 2, H / 2, [panel, title, question, bag, ...this.buttons.map((b) => b.container)])
      .setScale(0.2).setAlpha(0);
    this.tweens.add({ targets: this.box, scale: 1, alpha: 1, duration: 350, ease: 'Back.easeOut' });

    // La question gigote pour mettre de la pression
    this.tweens.add({ targets: question, scale: 1.08, duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Clavier
    this.input.keyboard.on('keydown', (ev) => {
      const k = ev.key.toLowerCase();
      if (k === 'o' || k === 'y') return this.choose(0);
      if (k === 'n' || k === 'escape') return this.choose(1);
      if (k === 'arrowleft' || k === 'a') this.select(0);
      if (k === 'arrowright' || k === 'd') this.select(1);
      if (k === 'enter' || k === ' ' || k === 'e') this.choose(this.selected);
    });
    this.select(0);
  }

  // Un bouton = un Container (fond + texte), cliquable, qui grossit au survol.
  //   index : 0 = Oui, 1 = Non (ce que choose() reçoit au clic)
  makeButton(index, x, y, label, color) {
    const bg = this.add.rectangle(0, 0, 230, 70, color).setStrokeStyle(4, 0xffffff);
    const text = this.add.text(0, 0, label, {
      fontFamily: 'monospace', fontSize: 30, fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 5,
    }).setOrigin(0.5);
    const container = this.add.container(x, y, [bg, text]);
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.select(index))
      .on('pointerdown', () => this.choose(index));
    return { container, bg };
  }

  // Met en évidence le bouton pointé (gros + contour jaune), l'autre redevient normal.
  select(index) {
    this.selected = index;
    this.buttons.forEach((b, i) => {
      b.container.setScale(i === index ? 1.12 : 1);
      b.bg.setStrokeStyle(4, i === index ? 0xffd23f : 0xffffff);
    });
  }

  // Choix final : la fenêtre se referme en tournoyant, puis on prévient index.js.
  choose(index) {
    if (this.done) return;
    this.done = true;
    this.tweens.add({
      targets: this.box, scale: 0, angle: index === 0 ? 360 : -90, alpha: 0, duration: 250, ease: 'Back.easeIn',
      onComplete: () => {
        const onChoice = this.onChoice;
        this.scene.stop();            // ferme cette scène
        onChoice?.(index === 0);      // true = a pris la drogue
      },
    });
  }
}
