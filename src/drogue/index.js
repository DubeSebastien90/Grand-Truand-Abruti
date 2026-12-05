// =====================================================================================
//  src/drogue/index.js : branchement du module « drogue » (petite quête du sac louche)
// =====================================================================================
//
//  ┌──────────────────────────────── GUIDE DE MERGE ────────────────────────────────┐
//  │ Tout le dossier src/drogue/ est NOUVEAU → aucun conflit possible ici.           │
//  │                                                                                 │
//  │ Fichiers existants modifiés : src/main.js, UNE ligne ajoutée :                  │
//  │     import './drogue/index.js';                                                 │
//  │ Pour désactiver tout le module : enlever (ou commenter) cette ligne.            │
//  │                                                                                 │
//  │ Rien d'ajouté dans bibliotheque/ : l'image du sac est dessinée par code.        │
//  │ map.js n'est PAS modifié : le sac est placé par code (DRUG_TILE ci-dessous).    │
//  │ View3D.js n'est PAS modifié : on l'allume en simulant la touche 3, et l'effet   │
//  │ s'applique par-dessus son canvas (voir Trip.js).                                │
//  │                                                                                 │
//  │ Le module se branche « de l'extérieur » en enveloppant UNE méthode (monkey-patch):│
//  │     GameScene.prototype.create → pose le sac au début de chaque partie          │
//  │ La méthode d'origine est TOUJOURS appelée en premier.                           │
//  │                                                                                 │
//  │ Ce que le module suppose du jeu (si un de ces noms change au merge, adapter ICI) :│
//  │   - GameScene : create(), this.player, this.scene (pause/resume/launch/add)      │
//  │   - Entity : base des objets du monde, hooks onUpdate/onTouch (voir DrugBag.js) │
//  │   - Player : isPlayer = true                                                    │
//  │   - HUD : scène 'hud' avec say(texte, ms)                                       │
//  │   - Vue 3D : touche 3 (écoutée sur window, ev.code 'Digit3'),                   │
//  │     window.view3d.state.on, son canvas en position: fixed (voir Trip.js)        │
//  │                                                                                 │
//  │ Fichiers du module :                                                            │
//  │   index.js        ← ce fichier : place le sac, gèle le jeu, réagit au choix     │
//  │   DrugBag.js      ← le sac par terre (Entity dessinée par code)                 │
//  │   ChoiceScene.js  ← la fenêtre « Prendre la drogue ? » Oui / Non                │
//  │   Trip.js         ← l'effet : shader en 3D, filtre en 2D, démarche croche       │
//  └─────────────────────────────────────────────────────────────────────────────────┘
//
//  LA QUÊTE, étape par étape :
//   1. Au début de chaque partie, un sac de drogue flotte par terre (case DRUG_TILE).
//   2. Le joueur marche dessus → le jeu GÈLE (scène du jeu en pause) → fenêtre Oui / Non.
//   3a. NON → le jeu reprend, message du HUD ; le sac reste là (il se réarme quand on s'éloigne).
//   3b. OUI → le sac disparaît, le jeu reprend, on passe AUTOMATIQUEMENT en vue 3D
//       (la touche 3 marche toujours pour revenir en 2D et retourner en 3D), et l'effet
//       « drogué » démarre pour 60 s (réglable dans Trip.js). À la fin, retour en 2D
//       tout seul (si c'est la drogue qui avait allumé la 3D) + message « Tu redescends… ».
// =====================================================================================
import GameScene from '../GameScene.js';
import DrugBag from './DrugBag.js';
import ChoiceScene from './ChoiceScene.js';
import { startTrip } from './Trip.js';

const TILE = 64;                       // taille d'une case (voir GameScene.js)
const DRUG_TILE = { x: 34, y: 28 };    // case du sac (colonne, ligne de map.js, en partant de 0) : coin en bas à droite, à l'autre bout de la map (Tung et le départ sont en haut à gauche)
const CHOICE_KEY = 'drogue_choix';     // clé de la scène de choix (la même que dans ChoiceScene.js)

// =====================================================================================
//  PATCH : GameScene.create → (partie normale) puis on pose le sac
// =====================================================================================
const originalCreate = GameScene.prototype.create;
GameScene.prototype.create = function (...args) {
  const result = originalCreate.apply(this, args);   // la map, le joueur, etc. d'abord
  placeBag(this);
  return result;
};

// Pose le sac sur DRUG_TILE. Si cette case est devenue un mur (map changée au merge),
// on le pose à 3 cases à droite du joueur à la place.
// Exporté : le module « quetes » s'en sert pour remettre un sac si le trip finit avant la quête 1.
export function placeBag(scene) {
  let x = DRUG_TILE.x * TILE + TILE / 2, y = DRUG_TILE.y * TILE + TILE / 2;
  const blocked = scene.physics.overlapRect(x - 8, y - 8, 16, 16, false, true).length > 0;   // un mur ?
  if (blocked) { x = scene.player.x + TILE * 3; y = scene.player.y; }
  const bag = new DrugBag(scene, x, y);
  bag.onPickup = (b) => askPlayer(scene, b);
}

// Le joueur a marché sur le sac : on gèle le jeu et on pose la question.
function askPlayer(scene, bag) {
  scene.scene.pause();   // gèle la scène du jeu (plus d'update ni de physique) ; elle reste affichée

  // La scène de choix est créée la première fois seulement, puis réutilisée.
  if (!scene.scene.get(CHOICE_KEY)) scene.scene.add(CHOICE_KEY, ChoiceScene);
  scene.scene.launch(CHOICE_KEY, { onChoice: (yes) => onChoice(scene, bag, yes) });
  scene.scene.bringToTop(CHOICE_KEY);   // par-dessus tout (HUD, écran WASTED…)
}

// Le joueur a répondu.
function onChoice(scene, bag, yes) {
  scene.scene.resume();   // le jeu reprend
  const hud = scene.scene.get('hud');

  if (!yes) {
    hud?.say?.('Bon choix. Le Père Noël est fier de toi. 🎅', 3000);
    return;   // le sac reste là (DrugBag se réarme quand le joueur s'éloigne)
  }

  bag.destroy();
  hud?.say?.("M-m-m-mm-m-m-m-m-MPP", 4000);

  // Vue 3D automatique : on simule la touche 3, SEULEMENT si elle n'est pas déjà allumée
  // (sinon on l'éteindrait). La touche 3 du clavier continue de marcher normalement ensuite.
  const turned3DOn = !window.view3d?.state?.on;
  if (turned3DOn) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));

  // leave3D : à la fin du trip, revenir en 2D seulement si c'est NOUS qui avons allumé la 3D.
  startTrip(scene.game, scene, { leave3D: turned3DOn });
}
