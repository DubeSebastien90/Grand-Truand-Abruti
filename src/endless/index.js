// =====================================================================================
//  src/endless/index.js : module « mode infini » (une ville aléatoire sans fin autour de la carte)
// =====================================================================================
//
//  ┌──────────────────────────────── GUIDE DE MERGE ────────────────────────────────┐
//  │ Tout le dossier src/endless/ est NOUVEAU → aucun conflit possible ici.          │
//  │                                                                                 │
//  │ Fichiers existants modifiés :                                                   │
//  │   src/main.js : UNE ligne ajoutée : import './endless/index.js';                │
//  │   src/GameScene.js : l'apparition des policiers utilise les bords du monde      │
//  │     physique (this.physics.world.bounds) au lieu de 0..worldW / 0..worldH.      │
//  │     Même résultat en mode normal ; en mode infini, ils apparaissent partout.    │
//  │   src/entities/CityBuildings.js : « export » devant const STYLES.               │
//  │ Pour désactiver tout le module : enlever la ligne dans src/main.js.             │
//  │                                                                                 │
//  │ Comment jouer : sur l'écran « Cliquez pour jouer », touche I = mode infini      │
//  │ ON / OFF (la partie se recharge). Ou ouvrir le jeu avec ?infini dans l'URL.     │
//  │ Le choix est gardé quand on recommence avec R.                                  │
//  │                                                                                 │
//  │ Le module se branche « de l'extérieur » en enveloppant des méthodes de          │
//  │ GameScene (monkey-patch) ; la méthode d'origine est toujours appelée d'abord :  │
//  │   buildMap    → en mode infini : enlève le mur d'enceinte, monde physique géant │
//  │   create      → caméra sans bords, premières cases générées                     │
//  │   update      → génère les cases autour du joueur, efface celles trop loin      │
//  │   startScreen → ajoute la ligne « [I] Mode infini » et la touche I              │
//  │                                                                                 │
//  │ Ce que le module suppose du jeu (si un de ces noms change au merge, adapter ICI) :│
//  │   - GameScene : buildMap, create, update, startScreen, this.walls (staticGroup),│
//  │     this.entities, this.player (.car), this.started, this.dead, worldW/worldH   │
//  │   - les tuiles du sol sont à depth -10 (la vue 3D les relit) ; murs : isWall    │
//  │   - map.js exporte TILES ; cases de 64 px                                       │
//  │   - CityBuildings exporte STYLES et a drawRoof(b, style, i) ; ses images        │
//  │     'brick<n>_window' / 'brick<n>_door' (sinon : murs 'building' tout simples)  │
//  │   - window.view3d.state.player : le remettre à null force la vue 3D à relire    │
//  │     le décor (voir src/view3d/View3D.js, buildStatics)                          │
//  │                                                                                 │
//  │ Fichiers du module :                                                            │
//  │   index.js  ← ce fichier : branchement                                          │
//  │   World.js  ← la génération (plan des cases, chargement, déchargement)          │
//  └─────────────────────────────────────────────────────────────────────────────────┘
// =====================================================================================
import GameScene from '../GameScene.js';
import EndlessWorld from './World.js';

const HUGE = 1e7;   // bords du monde physique en mode infini (px) : en pratique, aucun bord

let enabled = typeof location !== 'undefined' && new URLSearchParams(location.search).has('infini');

// ---------- buildMap : la carte normale, puis on ouvre le mur d'enceinte ----------
const originalBuildMap = GameScene.prototype.buildMap;
GameScene.prototype.buildMap = function (...args) {
  const result = originalBuildMap.apply(this, args);
  this.endless = null;
  if (!enabled) return result;
  const W = this.worldW, H = this.worldH;
  for (const w of [...this.walls.getChildren()]) {
    const border = w.x === 32 || w.y === 32 || w.x === W - 32 || w.y === H - 32;
    if (!border || w.texture.key !== 'building') continue;
    this.add.image(w.x, w.y, 'road').setDepth(-10);   // le mur devient une route qui mène plus loin
    w.destroy();
  }
  this.physics.world.setBounds(-HUGE, -HUGE, 2 * HUGE, 2 * HUGE);
  return result;
};

// ---------- create : caméra libre + premières cases (après la décoration de la ville) ----------
const originalCreate = GameScene.prototype.create;
GameScene.prototype.create = function (...args) {
  const result = originalCreate.apply(this, args);
  if (!enabled) return result;
  this.cameras.main.removeBounds();
  this.endless = new EndlessWorld(this);
  // l'événement 'create' est émis après create() : CityBuildings a alors fabriqué ses images de façade
  this.events.once('create', () => this.endless.update());
  return result;
};

// ---------- update : on suit le joueur ----------
const originalUpdate = GameScene.prototype.update;
GameScene.prototype.update = function (...args) {
  const result = originalUpdate.apply(this, args);
  if (this.endless && this.started && !this.dead && this.player?.active) this.endless.update();
  return result;
};

// ---------- startScreen : la ligne « [I] Mode infini » ----------
const originalStartScreen = GameScene.prototype.startScreen;
GameScene.prototype.startScreen = function (...args) {
  const result = originalStartScreen.apply(this, args);
  const text = this.add.text(640, 520, `[I] Mode infini : ${enabled ? 'ON' : 'OFF'}`, {
    fontFamily: 'monospace', fontSize: 26, color: enabled ? '#7dff8a' : '#ffffff', stroke: '#000', strokeThickness: 6,
  }).setOrigin(0.5).setScrollFactor(0).setDepth(100);
  const toggle = () => {
    if (this.started) return;      // seulement sur l'écran de départ
    enabled = !enabled;
    this.scene.restart();          // la carte se reconstruit avec (ou sans) le monde infini
  };
  this.input.keyboard.on('keydown-I', toggle);
  this.events.once('shutdown', () => this.input.keyboard?.off('keydown-I', toggle));   // jamais deux écouteurs
  this.input.once('pointerdown', () => {
    text.destroy();
    if (enabled) this.say('MODE INFINI : la ville continue au-delà des bords !', 4000);
  });
  return result;
};
