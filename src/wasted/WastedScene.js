// =====================================================================================
//  src/wasted/WastedScene.js : l'écran « WASTED » tout croche quand le joueur meurt
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « wasted ») : aucun conflit de merge possible.
//
//  C'est une SCÈNE Phaser à part, lancée par-dessus le jeu et le HUD par src/wasted/index.js.
//  Pourquoi une scène à part ?
//   - elle a sa propre caméra : on peut la faire tourner/zoomer n'importe comment sans
//     toucher à la caméra du jeu (ni à la minimap) ;
//   - elle est dessinée PAR-DESSUS tout le reste, aussi en vue 3D (touche 3) : la vue 3D
//     rend la caméra du jeu transparente, mais pas les autres scènes ;
//   - elle s'anime même si la physique du jeu est en pause (game over).
//
//  Fichiers utilisés (chargés par GameScene.preload, qui charge tout ce qui est dans
//  bibliotheque/ dont le nom apparaît entre guillemets dans le code, ici 'wasted') :
//    bibliotheque/jeu/sprites/wasted.jpg → la photo qui flashe   (clé d'image  'wasted')
//    bibliotheque/jeu/sounds/wasted.mp3  → le son                 (clé de son    'wasted')
//  S'il en manque un, l'écran marche quand même sans lui (avertissement dans la console).
//
//  Les explosions utilisent des images et des sons qui étaient DÉJÀ dans bibliotheque/ (rien d'ajouté) :
//    bibliotheque/effets/smokeyellow0-5, smokeorange0-5 → la boule de feu (boules de fumée cartoon)
//    bibliotheque/effets/smokegrey0-5                   → le champignon de fumée
//    bibliotheque/effets/light_01, fire_01              → le flash et la lueur (noir et blanc, colorés ici)
//    bibliotheque/sons/lowfrequency_explosion_000, explosioncrunch_000 → le BOUM
//  Leurs noms sont écrits en entier plus bas : c'est ce qui dit à GameScene.preload de les charger.
//
//  DÉROULEMENT (temps en ms depuis la mort, voir les constantes plus bas) :
//    0      son + flash blanc + tremblement + voile rouge qui pulse + la caméra se met à tanguer
//    0      la photo arrive en tournoyant (cadre polaroid), stroboscope, puis reste en fond
//    600    les lettres W-A-S-T-E-D tombent une par une, rebondissent, gigotent, arc-en-ciel
//    ~650   la photo finit d'arriver → 2 GROSSES explosions cartoon (presque tout l'écran), décalées
//    2600   « Appuie sur R » qui sautille (remplace le message du HUD, effacé au début)
//  La touche R est gérée par le jeu (GameScene.update) : rien à faire ici.
// =====================================================================================
import * as Phaser from 'phaser';

// ----- Réglages (tout est ici pour jouer avec facilement) -----
const W = 1280, H = 720;                 // taille du jeu (voir main.js)
const WORD = 'WASTED';
const LETTERS_AT = 600;                  // ms : début de la chute des lettres
const LETTER_GAP = 110;                  // ms entre deux lettres
// Les grosses explosions (quand la photo finit d'arriver). Une ligne = une explosion.
//   delay : ms après l'arrivée de la photo ; x, y : centre, en fraction de l'écran (0.5 = milieu)
const EXPLOSIONS = [
  { delay: 0, x: 0.38, y: 0.55 },
  { delay: 450, x: 0.64, y: 0.42 },
];
const EXPLOSION_RADIUS = 0.42;           // rayon de la boule de feu, en fraction de la LARGEUR (0.42 × 1280 ≈ 540 px)
const FIRE_PUFFS = 18;                   // nombre de boules de feu par explosion
const SMOKE_PUFFS = 10;                  // nombre de boules de fumée grise par explosion
const EXPLOSION_VOLUME = 0.8;            // 0 = explosions muettes
// Les noms d'images et de sons (écrits en entier exprès : voir l'en-tête)
const FIRE_CENTER = ['smokeyellow0', 'smokeyellow1', 'smokeyellow2', 'smokeyellow3', 'smokeyellow4', 'smokeyellow5'];
const FIRE_EDGE = ['smokeorange0', 'smokeorange1', 'smokeorange2', 'smokeorange3', 'smokeorange4', 'smokeorange5'];
const SMOKE = ['smokegrey0', 'smokegrey1', 'smokegrey2', 'smokegrey3', 'smokegrey4', 'smokegrey5'];
const FLASH = 'light_01';
const GLOW = 'fire_01';
const BOOM_SOUNDS = ['lowfrequency_explosion_000', 'explosioncrunch_000'];
const PROMPT_AT = 2600;                  // ms : apparition de « Appuie sur R »
const PHOTO_HEIGHT = 0.8;                // hauteur max de la photo, en fraction de l'écran
const PHOTO_STROBES = 6;                 // nombre de clignotements de la photo
const PHOTO_BG_ALPHA = 0.35;             // transparence de la photo une fois en fond
const CAMERA_SWAY = 0.06;                // tangage max de la caméra (radians)
const SOUND_VOLUME = 1;

export default class WastedScene extends Phaser.Scene {
  constructor() { super('wasted'); }   // clé de la scène : 'wasted' (utilisée par index.js)

  create() {
    this.t = 0;   // temps écoulé (secondes), pour les animations faites à la main dans update()

    // Efface le message « T'ES MORT / Appuie sur R » du HUD : notre écran affiche le sien (étape 7).
    // say() est la méthode publique du HUD (la même que le jeu utilise) : Hud.js n'est pas modifié.
    this.scene.get('hud')?.say?.('', 1);

    this.playSound();
    this.makeVeil();
    this.makeFlash();
    this.makePhoto();
    this.time.delayedCall(LETTERS_AT, () => this.makeLetters());
    this.time.delayedCall(PROMPT_AT, () => this.makePrompt());

    // Le jeu tremble aussi (caméra du JEU, pas la nôtre). La vue 3D relit ce tremblement : il marche en 3D aussi.
    this.scene.get('game')?.cameras.main.shake(700, 0.02);
    this.cameras.main.shake(500, 0.01);   // et notre scène tremble avec
  }

  // ---------- 1. LE SON ----------
  // Le gestionnaire de son de Phaser est PARTAGÉ par tout le jeu : arrêter cette scène n'arrête PAS
  // le son tout seul. On garde donc l'instance (sound.add au lieu de sound.play) pour l'arrêter
  // nous-mêmes quand la scène s'arrête (touche R → index.js arrête cette scène → 'shutdown').
  playSound() {
    if (!this.cache.audio.exists('wasted')) {
      console.warn('[wasted] son introuvable : mettre bibliotheque/jeu/sounds/wasted.mp3');
      return;
    }
    const music = this.sound.add('wasted', { volume: SOUND_VOLUME });
    music.play();
    this.events.once('shutdown', () => music.destroy());   // destroy() arrête le son et le libère
  }

  // ---------- 2. LE VOILE ROUGE QUI PULSE ----------
  // Rectangle 2× plus grand que l'écran : quand la caméra tangue, les coins restent couverts.
  makeVeil() {
    this.veil = this.add.rectangle(W / 2, H / 2, W * 2, H * 2, 0x400000, 0).setDepth(0);
    this.tweens.add({ targets: this.veil, fillAlpha: 0.55, duration: 400 });   // apparaît
    this.tweens.add({                                                           // puis respire
      targets: this.veil, fillAlpha: 0.35, duration: 500, delay: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
  }

  // ---------- 3. LE FLASH BLANC ----------
  makeFlash() {
    const flash = this.add.rectangle(W / 2, H / 2, W * 2, H * 2, 0xffffff, 1).setDepth(100);
    this.tweens.add({ targets: flash, alpha: 0, duration: 350, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
  }

  // ---------- 4. LA PHOTO QUI FLASHE ----------
  // Un « polaroid » : cadre blanc + photo, dans un Container pour tourner ensemble.
  makePhoto() {
    if (!this.textures.exists('wasted')) {
      console.warn('[wasted] image introuvable : mettre bibliotheque/jeu/sprites/wasted.jpg');
      return;
    }
    const img = this.add.image(0, 0, 'wasted');
    const fit = Math.min((H * PHOTO_HEIGHT) / img.height, (W * 0.6) / img.width);   // tient dans l'écran, garde les proportions
    img.setScale(fit);
    const pad = 14;   // épaisseur du cadre blanc (le bas est plus épais, comme un vrai polaroid)
    const frame = this.add.rectangle(0, pad * 1.5, img.displayWidth + pad * 2, img.displayHeight + pad * 5, 0xffffff)
      .setStrokeStyle(4, 0x000000);
    this.photo = this.add.container(W / 2, H / 2, [frame, img]).setDepth(10).setScale(0).setAngle(-720);

    // Arrive en tournoyant (2 tours), avec un rebond à la fin
    this.tweens.add({
      targets: this.photo, scale: 1, angle: Phaser.Math.Between(-12, 12), duration: 650, ease: 'Back.easeOut',
      onComplete: () => {
        this.makeExplosions();   // BOUM : 2 grosses explosions décalées par-dessus la photo
        // Stroboscope : clignote PHOTO_STROBES fois…
        this.tweens.add({
          targets: this.photo, alpha: 0.15, duration: 70, yoyo: true, repeat: PHOTO_STROBES - 1,
          onComplete: () => {
            // …puis recule en fond, devient transparente, et se dandine pour toujours
            this.tweens.add({ targets: this.photo, alpha: PHOTO_BG_ALPHA, scale: 0.85, duration: 400, ease: 'Quad.easeOut' });
            this.tweens.add({ targets: this.photo, angle: '+=10', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          },
        });
      },
    });
  }

  // ---------- 5. LES LETTRES W-A-S-T-E-D ----------
  // Une lettre = un Text séparé, pour que chacune ait sa vie : chute, rebond, rotation, gigue, couleur.
  makeLetters() {
    const style = {
      fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: 150, color: '#ffffff',
      stroke: '#000000', strokeThickness: 14,
      padding: { x: 30, y: 20 },   // marge autour de la lettre : sinon le gros contour noir se fait couper
    };
    const spacing = 125;
    const startX = W / 2 - ((WORD.length - 1) * spacing) / 2;
    this.letters = [...WORD].map((ch, i) => {
      const letter = this.add.text(startX + i * spacing, -200, ch, style).setOrigin(0.5).setDepth(20);
      letter.homeX = startX + i * spacing;    // position de repos (la gigue se fait autour)
      letter.homeY = H / 2 - 20;
      letter.seed = Math.random() * 10;       // chaque lettre gigote différemment
      letter.landed = false;                  // la gigue commence seulement après l'atterrissage
      this.tweens.add({   // chute avec rebond, en tournant
        targets: letter, y: letter.homeY, angle: Phaser.Math.Between(-25, 25),
        duration: 700, delay: i * LETTER_GAP, ease: 'Bounce.easeOut',
        onComplete: () => {
          letter.landed = true;
          this.cameras.main.shake(80, 0.006);   // chaque lettre « frappe » l'écran
          // grossit/rapetisse sans arrêt, chacune à son rythme
          this.tweens.add({
            targets: letter, scale: Phaser.Math.FloatBetween(1.15, 1.35), duration: Phaser.Math.Between(250, 450),
            yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
          });
        },
      });
      return letter;
    });
  }

  // ---------- 6. LES GROSSES EXPLOSIONS (quand la photo finit d'arriver) ----------
  // Lance chaque explosion de la liste EXPLOSIONS à son délai.
  makeExplosions() {
    for (const e of EXPLOSIONS) {
      this.time.delayedCall(e.delay, () => this.bigExplosion(W * e.x, H * e.y));
    }
  }

  // Une explosion cartoon qui couvre presque tout l'écran, faite de 5 couches (de dessous à dessus) :
  //   a. fumée grise : grosses boules qui montent lentement (le champignon), restent après le feu
  //   b. lueur orange : image de feu en mode « ADD » (additionne la lumière), grossit puis s'éteint
  //   c. boule de feu : boules jaunes au centre, orange autour, qui jaillissent du centre vers l'extérieur
  //   d. flash : grosse lumière blanche-jaune au centre, très courte
  //   e. éclair blanc plein écran + tremblement + son
  // Profondeurs : 12 à 16 → par-dessus la photo (10), sous les lettres WASTED (20).
  bigExplosion(cx, cy) {
    const R = W * EXPLOSION_RADIUS;   // rayon de la boule de feu, en pixels

    // a. FUMÉE GRISE (apparaît un peu après le feu, monte et s'efface en ~1,6 s)
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const angle = Math.random() * Math.PI * 2, dist = R * 0.5 * Math.sqrt(Math.random());
      const puff = this.effect(Phaser.Utils.Array.GetRandom(SMOKE), cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist * 0.7, 12);
      if (!puff) break;
      const size = (R * Phaser.Math.FloatBetween(0.5, 0.8)) / puff.width;   // échelle pour faire ~ 0,5 à 0,8 × R
      puff.setScale(size * 0.3).setAlpha(0);
      this.tweens.add({ targets: puff, alpha: 0.9, scale: size, duration: 400, delay: 200 + i * 25, ease: 'Quad.easeOut' });
      this.tweens.add({   // monte, grossit encore, s'efface
        targets: puff, y: puff.y - R * Phaser.Math.FloatBetween(0.3, 0.6), scale: size * 1.3, alpha: 0,
        duration: 1200, delay: 600 + i * 25, ease: 'Sine.easeIn', onComplete: () => puff.destroy(),
      });
    }

    // b. LUEUR ORANGE (fire_01 est en noir et blanc : setTint le colore ; ADD = ça « brille »)
    const glow = this.effect(GLOW, cx, cy, 13);
    if (glow) {
      const size = (R * 2.4) / glow.width;
      glow.setBlendMode(Phaser.BlendModes.ADD).setTint(0xff7a1a).setScale(size * 0.3);
      this.tweens.add({ targets: glow, scale: size, duration: 300, ease: 'Cubic.easeOut' });
      this.tweens.add({ targets: glow, alpha: 0, duration: 700, delay: 350, onComplete: () => glow.destroy() });
    }

    // c. BOULE DE FEU : jaune au centre, orange au bord. Chaque boule part du centre et jaillit vers sa place
    //    (plus elle est loin, plus elle part tard : ça fait une onde de choc), puis rapetisse et s'efface.
    for (let i = 0; i < FIRE_PUFFS; i++) {
      const angle = Math.random() * Math.PI * 2;
      const far = Math.pow(Math.random(), 0.6);                    // 0 = centre, 1 = bord (plus souvent vers le bord)
      const key = Phaser.Utils.Array.GetRandom(far < 0.45 ? FIRE_CENTER : FIRE_EDGE);
      const puff = this.effect(key, cx, cy, 14 + (far < 0.45 ? 1 : 0));   // le jaune passe devant l'orange
      if (!puff) break;
      const size = (R * Phaser.Math.FloatBetween(0.55, 0.85)) / puff.width;
      puff.setScale(size * 0.1).setAngle(Phaser.Math.Between(0, 359));
      this.tweens.add({
        targets: puff, x: cx + Math.cos(angle) * far * R * 0.75, y: cy + Math.sin(angle) * far * R * 0.6,
        scale: size, angle: puff.angle + Phaser.Math.Between(-40, 40),
        duration: 260, delay: far * 120, ease: 'Back.easeOut',
      });
      this.tweens.add({   // le feu s'éteint : rapetisse, monte un peu, s'efface
        targets: puff, scale: size * 0.4, alpha: 0, y: `-=${R * 0.15}`,
        duration: 450, delay: 450 + far * 200, ease: 'Quad.easeIn', onComplete: () => puff.destroy(),
      });
    }

    // d. FLASH au centre (light_01, très court)
    const flash = this.effect(FLASH, cx, cy, 16);
    if (flash) {
      const size = (R * 3) / flash.width;
      flash.setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff1b0).setScale(size * 0.5);
      this.tweens.add({ targets: flash, scale: size, alpha: 0, duration: 350, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    }

    // e. ÉCLAIR BLANC plein écran + tremblements + BOUM
    const white = this.add.rectangle(W / 2, H / 2, W * 2, H * 2, 0xffffff, 0.7).setDepth(17);
    this.tweens.add({ targets: white, alpha: 0, duration: 200, onComplete: () => white.destroy() });
    this.cameras.main.shake(450, 0.03);
    this.scene.get('game')?.cameras.main.shake(450, 0.03);
    if (EXPLOSION_VOLUME > 0) {
      for (const key of BOOM_SOUNDS) {
        if (this.cache.audio.exists(key)) this.sound.play(key, { volume: EXPLOSION_VOLUME });
      }
    }
  }

  // Petit outil : crée une image d'effet à (x, y) à la profondeur donnée.
  // Renvoie null (et avertit une fois) si l'image n'a pas été chargée : l'explosion se fait sans elle.
  effect(key, x, y, depth) {
    if (!this.textures.exists(key)) {
      if (!this.warned?.[key]) console.warn(`[wasted] image d'effet introuvable : ${key}.png (dans bibliotheque/effets/)`);
      (this.warned ??= {})[key] = true;
      return null;
    }
    return this.add.image(x, y, key).setDepth(depth);
  }

  // ---------- 7. « APPUIE SUR R » ----------
  makePrompt() {
    const prompt = this.add.text(W / 2, H - 90, 'Appuie sur R pour recommencer', {
      fontFamily: 'monospace', fontSize: 34, color: '#ffffff', stroke: '#000000', strokeThickness: 7,
    }).setOrigin(0.5).setDepth(30).setScale(0);
    this.tweens.add({ targets: prompt, scale: 1, duration: 400, ease: 'Back.easeOut' });
    this.tweens.add({ targets: prompt, y: '-=12', duration: 350, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------- Animations « à la main », à chaque image ----------
  update(time, delta) {
    this.t += delta / 1000;
    const t = this.t;

    // La caméra de notre scène tangue et respire (comme si on était saoul).
    const cam = this.cameras.main;
    cam.setRotation(Math.sin(t * 1.7) * CAMERA_SWAY + Math.sin(t * 4.3) * CAMERA_SWAY * 0.3);
    cam.setZoom(1 + Math.sin(t * 2.3) * 0.04);

    // Les lettres atterries : gigue de position, rotation qui oscille, couleur arc-en-ciel décalée.
    for (const [i, letter] of (this.letters ?? []).entries()) {
      if (!letter.landed) continue;
      const s = letter.seed;
      letter.x = letter.homeX + Math.sin(t * 9 + s) * 6 + Phaser.Math.Between(-2, 2);
      letter.y = letter.homeY + Math.sin(t * 6 + s * 2) * 14 + Phaser.Math.Between(-2, 2);
      letter.angle = Math.sin(t * 5 + s) * 18;
      // Couleur : la lettre est BLANCHE et on la teinte avec le GPU (setTint). Le contour noir reste noir
      // (noir × couleur = noir). NE PAS utiliser setColor ici : ça redessine la texture du texte à chaque
      // image, et Phaser 4 affiche alors des lettres coupées en morceaux (moitié ancienne, moitié nouvelle).
      const hue = ((t * 200 + i * 50) % 360) / 360;
      letter.setTint(Phaser.Display.Color.HSVToRGB(hue, 0.85, 1).color);
    }
  }
}
