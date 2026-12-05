import Entity from '../Entity.js';
import with3D from '../decor/with3D.js';
import CinemaScene from '../CinemaScene.js';

// Enseigne « CINÉMA » : un panneau rouge à l'ancienne, entouré d'ampoules qui clignotent.
// Devant la porte verte, appuyer sur E fait entrer dans la salle de cinéma (src/CinemaScene.js).
// Dans map.js, mettre 'c' sur le trottoir juste sous un bâtiment : l'enseigne s'accroche à sa façade,
// centrée sur la ligne entre la case du 'c' et celle de gauche (comme le 'm' du Salon Makeover).
//
// 2D : dessinée par-dessus le bas du toit (comme l'enseigne du salon).
// 3D : la même image, collée sur la façade sud du bâtiment (voir with3D).

const W = 288, H = 64;          // taille de l'enseigne (px)
const BOTTOM = 3.4;             // hauteur du bas de l'enseigne sur la façade en 3D (m) : au-dessus de la porte
const BLINK = 450;              // ms entre deux clignotements des ampoules
const DOOR_RANGE = 70;          // px : distance à la porte pour pouvoir entrer (E marche jusqu'à 90 px, voir Player.js)

export default class CinemaSign extends Entity {
  static symbol = 'c';

  constructor(scene, x, y) {
    super(scene, x, y);
    this.setVisible(false);      // l'entité elle-même est invisible : on dessine l'enseigne
    this.body.enable = false;    // pas de collision

    const cx = x - 32;                     // centre de l'enseigne
    const cy = y - 32 - H / 2 - 4;         // collée au bas du mur du bâtiment
    const tex = makeTexture(scene);
    scene.add.image(cx + 5, cy + 5, tex.key).setDisplaySize(W, H).setTint(0x000000).setAlpha(0.3).setDepth(2);   // ombre
    scene.add.image(cx, cy, tex.key).setDisplaySize(W, H).setDepth(3);

    // les ampoules s'allument en alternance : on redessine l'image (la 2D et la 3D la partagent)
    let on = 0;
    scene.time.addEvent({
      delay: BLINK, loop: true,
      callback: () => { on = 1 - on; paint(tex, on); this.onBlink?.(); },
    });

    this.add3D(cx, y - 32, tex);
    scene.events.once('shutdown', () => this.hint?.destroy());   // partie recommencée : on enlève le message
  }

  // Devant la porte verte (l'entité est juste devant elle, sur le trottoir) : message « Appuie sur E pour entrer ».
  // Le message est dans le HUD : il reste visible en 2D comme en 3D.
  onUpdate() {
    const hud = this.scene.scene.get('hud');
    if (!this.hint) {
      if (!hud?.sys.isActive()) return;
      this.hint = hud.add.text(640, 540, 'Appuie sur E pour entrer', {
        fontFamily: 'monospace', fontSize: 28, color: '#ffe680', stroke: '#3a0508', strokeThickness: 6,
      }).setOrigin(0.5).setVisible(false);
    }
    const player = this.scene.player;
    this.hint.setVisible(this.scene.started && !player.car && this.distanceTo(player) < DOOR_RANGE);
  }

  onInteract(player) {
    if (player.car) return this.scene.say('Descends de ta voiture d\'abord !');
    this.hint?.setVisible(false);
    const scenes = this.scene.scene;
    if (!scenes.get('cinema')) scenes.add('cinema', CinemaScene);   // la salle est créée à la première visite
    scenes.pause('game');
    scenes.pause('hud');
    scenes.launch('cinema');
  }

  add3D(cx, wallBottom, tex) {
    with3D(this.scene, 'enseigne-cinema', (THREE, world, group, toM) => {
      const map = new THREE.CanvasTexture(tex.getSourceImage());
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      this.onBlink = () => { map.needsUpdate = true; };
      document.fonts?.load('60px kenpixel').then(() => { map.needsUpdate = true; }).catch(() => {});

      const w = toM(W), h = toM(H);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      shadow.position.set(toM(6), -toM(6), -0.01);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }));
      group.add(shadow, sign);
      group.position.set(toM(cx), BOTTOM + h / 2, toM(wallBottom) + 0.03);   // sur la façade sud
    });
  }
}

// ---------- L'image de l'enseigne (dessinée 2× plus grande pour un texte net) ----------
const RES = 2;

function makeTexture(scene) {
  const key = 'cinema_sign';
  const tex = scene.textures.exists(key) ? scene.textures.get(key) : scene.textures.createCanvas(key, W * RES, H * RES);
  paint(tex, 0);
  // la police est peut-être encore en chargement : on redessine quand elle est prête
  document.fonts?.load(30 * RES + 'px kenpixel').then(() => paint(tex, 0)).catch(() => {});
  return tex;
}

function paint(tex, on) {
  const ctx = tex.getContext();
  const s = RES;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#5a0f14';                                    // cadre bordeaux
  ctx.beginPath(); ctx.roundRect(0, 0, W, H, 10); ctx.fill();
  ctx.fillStyle = '#c4161c';                                    // panneau rouge
  ctx.beginPath(); ctx.roundRect(12, 12, W - 24, H - 24, 6); ctx.fill();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;               // filet doré
  ctx.beginPath(); ctx.roundRect(15, 15, W - 30, H - 30, 4); ctx.stroke();

  // ampoules tout autour : une sur deux allumée, et ça alterne
  let i = 0;
  const bulb = (bx, by) => {
    const lit = (i++ + on) % 2 === 0;
    ctx.fillStyle = lit ? '#fff3b0' : '#8a6a2a';
    ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI * 2); ctx.fill();
  };
  for (let bx = 8; bx <= W - 8; bx += 14) { bulb(bx, 6); bulb(bx, H - 6); }
  for (let by = 20; by <= H - 20; by += 12) { bulb(6, by); bulb(W - 6, by); }

  ctx.font = '30px kenpixel';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#3a0508';
  ctx.strokeText('CINÉMA', W / 2, H / 2 + 1);
  ctx.fillStyle = '#ffe680';
  ctx.fillText('CINÉMA', W / 2, H / 2 + 1);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  tex.refresh();
}
