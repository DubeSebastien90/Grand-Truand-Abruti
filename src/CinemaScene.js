import * as Phaser from 'phaser';

// Salle de cinéma : on y entre par la porte verte du bâtiment « CINÉMA » (src/entities/CinemaSign.js).
// Rideaux rouges, grand écran, rangées de sièges vues de derrière, et le film qui joue.
// E ou Échap : on ressort (le jeu reprend là où il était, en 2D ou en 3D).
//
// Le film : bibliotheque/cinema/film.mp4 (pour changer de film, remplacer ce fichier).

const FILM_URL = new URL('../bibliotheque/cinema/film.mp4', import.meta.url).href;

// L'écran (px, dans un jeu de 1280 × 720)
const SCREEN = { x: 640, y: 295, w: 800, h: 450 };

export default class CinemaScene extends Phaser.Scene {
  constructor() { super('cinema'); }

  create() {
    this.hide3D();
    this.drawRoom();
    this.playFilm();
    this.drawSeats();

    this.add.text(640, 700, 'E ou Échap : sortir', {
      fontFamily: 'monospace', fontSize: 18, color: '#ffe680', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5, 1).setDepth(10);

    this.keys = this.input.keyboard.addKeys('E,ESC');
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  update() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.E) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) this.leave();
  }

  // ---------- La salle ----------
  drawRoom() {
    const g = this.add.graphics();
    g.fillStyle(0x1a0508).fillRect(0, 0, 1280, 720);                      // murs sombres
    g.fillStyle(0x2a0a10);                                                 // panneaux muraux
    for (let x = 0; x < 1280; x += 80) g.fillRect(x + 4, 0, 72, 560);
    g.fillStyle(0x120305).fillRect(0, 540, 1280, 180);                     // plancher

    const { x, y, w, h } = SCREEN;
    g.fillStyle(0x000000).fillRect(x - w / 2 - 14, y - h / 2 - 14, w + 28, h + 28);   // cadre noir de l'écran
    g.fillStyle(0x0b0b0b).fillRect(x - w / 2, y - h / 2, w, h);

    // rideaux de chaque côté, avec des plis
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? 0 : x + w / 2 + 14, x1 = side < 0 ? x - w / 2 - 14 : 1280;
      for (let fx = x0; fx < x1; fx += 18) {
        g.fillStyle((fx / 18) % 2 < 1 ? 0xa3121b : 0x7c0c14).fillRect(fx, 0, 18, 560);
        g.fillStyle(0xc81f2a, 0.5).fillRect(fx + 3, 0, 3, 560);            // reflet sur le pli
      }
      g.fillStyle(0xffd23f).fillCircle(side < 0 ? x1 - 10 : x0 + 10, 330, 7);   // embrasse dorée
    }
    // lambrequin (bande de rideau en haut)
    g.fillStyle(0x7c0c14).fillRect(0, 0, 1280, 36);
    for (let fx = 0; fx < 1280; fx += 40) g.fillStyle(0xa3121b).fillCircle(fx + 20, 36, 20);
    g.fillStyle(0xffd23f).fillRect(0, 34, 1280, 3);

    // petites lumières d'allée au sol
    for (let lx = 60; lx < 1280; lx += 120) g.fillStyle(0xffb347, 0.8).fillCircle(lx, 556, 3);
  }

  // Rangées de sièges vus de derrière, avec quelques spectateurs.
  drawSeats() {
    const g = this.add.graphics().setDepth(5);
    const rows = [{ y: 560, w: 70, h: 70, color: 0x5c0a12 }, { y: 625, w: 86, h: 90, color: 0x6e0d16 }];
    rows.forEach(({ y, w, h, color }, r) => {
      for (let i = 0, sx = r ? -20 : 15; sx < 1280; i++, sx += w + 8) {
        if ((i + r * 3) % 5 === 1) {                                      // un spectateur (tête + épaules)
          g.fillStyle(0x0d0d0d).fillCircle(sx + w / 2, y - h * 0.15, w * 0.26);
          g.fillStyle(0x0d0d0d).fillRoundedRect(sx + w * 0.15, y - h * 0.02, w * 0.7, h * 0.3, 10);
        }
        g.fillStyle(color).fillRoundedRect(sx, y, w, h, 12);              // dossier
        g.fillStyle(0x000000, 0.25).fillRoundedRect(sx + 6, y + 6, w - 12, h - 12, 8);
      }
    });
  }

  // ---------- Le film ----------
  playFilm() {
    const { x, y, w, h } = SCREEN;
    const glow = this.add.rectangle(x, y, w + 60, h + 60, 0x6fa8ff, 0.08);   // lueur de l'écran sur la salle
    const video = this.add.video(x, y);
    video.loadURL(FILM_URL);
    // l'image garde ses proportions et tient dans l'écran (film vertical ou horizontal)
    const fit = () => {
      const vw = video.video?.videoWidth, vh = video.video?.videoHeight;
      if (!vw || !vh) return;
      const s = Math.min(w / vw, h / vh);
      video.setDisplaySize(vw * s, vh * s);
    };
    video.on(Phaser.GameObjects.Events.VIDEO_CREATED, fit);
    video.on(Phaser.GameObjects.Events.VIDEO_METADATA, fit);
    video.on(Phaser.GameObjects.Events.VIDEO_LOCKED, () => {               // le navigateur bloque le son : on joue sans
      video.setMute(true);
      video.play(true);
    });
    video.play(true);                                                      // true = en boucle
    this.video = video;
    this.tweens.add({ targets: glow, alpha: 0.14, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  // ---------- Entrer / sortir ----------
  // La vue 3D (src/view3d/View3D.js) ajoute à la page un canvas (z-index 0) et un texte + viseur (z-index 2).
  // On les cache pendant le film, puis on les remet en sortant.
  view3DElements() {
    return [...document.body.children].filter((el) => el.style.position === 'fixed' && ['0', '2'].includes(el.style.zIndex));
  }

  hide3D() {   // la salle s'affiche en 2D, par-dessus tout
    this.was3D = !!window.view3d?.state?.on;
    if (!this.was3D) return;
    window.view3d.state.on = false;
    this.view3DElements().forEach((el) => el.style.setProperty('display', 'none'));
    if (document.pointerLockElement) document.exitPointerLock();
  }

  leave() {
    this.video?.stop();
    if (this.was3D && window.view3d) {
      window.view3d.state.on = true;
      this.view3DElements().forEach((el) => el.style.setProperty('display', 'block'));
    }
    this.scene.stop();
    this.scene.resume('game');
    this.scene.resume('hud');
    this.scene.get('game').say('Bon film ! 🍿', 2500);
  }
}
