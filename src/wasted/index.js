// =====================================================================================
//  src/wasted/index.js : branchement du module « wasted » (écran de mort tout croche)
// =====================================================================================
//
//  ┌──────────────────────────────── GUIDE DE MERGE ────────────────────────────────┐
//  │ Tout le dossier src/wasted/ est NOUVEAU → aucun conflit possible ici.           │
//  │                                                                                 │
//  │ Fichiers existants modifiés : src/main.js, UNE ligne ajoutée :                  │
//  │     import './wasted/index.js';                                                 │
//  │ Pour désactiver tout le module : enlever (ou commenter) cette ligne.            │
//  │                                                                                 │
//  │ Fichiers ajoutés dans bibliotheque/ (nouveaux, aucun conflit) :                 │
//  │     bibliotheque/jeu/sprites/wasted.jpg   (la photo)                            │
//  │     bibliotheque/jeu/sounds/wasted.mp3    (le son)                              │
//  │ GameScene.preload les charge tout seul (leur nom 'wasted' apparaît dans le code).│
//  │                                                                                 │
//  │ Aucun autre fichier du jeu n'est modifié. Le module se branche « de l'extérieur »│
//  │ en enveloppant UNE méthode existante (monkey-patch) au chargement :             │
//  │     GameScene.prototype.gameOver → lance la scène WASTED par-dessus le jeu      │
//  │ La méthode d'origine est TOUJOURS appelée en premier : le jeu marche comme avant │
//  │ (pause de la physique, message « T'ES MORT », touche R pour recommencer).       │
//  │                                                                                 │
//  │ Ce que le module suppose du jeu (si un de ces noms change au merge, adapter ICI) :│
//  │   - GameScene a une méthode gameOver(), appelée quand le joueur meurt           │
//  │   - la touche R redémarre la scène du jeu (scene.restart → événement 'shutdown')│
//  │   - la scène du jeu s'appelle 'game' (WastedScene fait trembler sa caméra)      │
//  │   - le jeu fait 1280 × 720 (constantes W et H dans WastedScene.js)              │
//  │   - aucune autre scène ne s'appelle 'wasted'                                    │
//  │   - le HUD est une scène 'hud' avec une méthode say(texte, ms) : WastedScene    │
//  │     l'appelle avec '' pour effacer « T'ES MORT » (remplacé par son propre texte)│
//  │                                                                                 │
//  │ Fichiers du module :                                                            │
//  │   index.js        ← ce fichier : branchement                                    │
//  │   WastedScene.js  ← l'animation (son, flash, photo, lettres, pluie, caméra)     │
//  │                                                                                 │
//  │ Compatible avec les autres modules :                                            │
//  │   - gonflable : le joueur meurt → cadavre sans os (gonflable) → gameOver →      │
//  │     WASTED (ce module). Le cadavre continue de flopper derrière l'écran WASTED. │
//  │   - vue 3D : l'écran WASTED est une scène à part, donc visible aussi en 3D.     │
//  └─────────────────────────────────────────────────────────────────────────────────┘
// =====================================================================================
import GameScene from '../GameScene.js';
import WastedScene from './WastedScene.js';

const KEY = 'wasted';   // clé de la scène (doit être la même que dans le constructeur de WastedScene)

// =====================================================================================
//  PATCH : GameScene.gameOver → (jeu normal) puis écran WASTED
// =====================================================================================
const originalGameOver = GameScene.prototype.gameOver;
GameScene.prototype.gameOver = function (...args) {
  const result = originalGameOver.apply(this, args);   // 1) le jeu fait sa mort normale d'abord

  // 2) La scène WASTED est créée la première fois seulement (ensuite elle existe déjà dans le jeu).
  //    Une scène ajoutée après les autres est dessinée PAR-DESSUS (donc au-dessus du HUD).
  if (!this.scene.get(KEY)) this.scene.add(KEY, WastedScene);

  // 3) On la (re)lance. launch() = démarre en parallèle du jeu, sans arrêter le jeu ni le HUD.
  //    Si elle tournait déjà (gameOver appelé deux fois), elle recommence depuis le début.
  this.scene.launch(KEY);

  // 4) Touche R → le jeu redémarre → sa scène émet 'shutdown' → on arrête l'écran WASTED.
  //    once() : l'écouteur s'enlève tout seul, il n'y en a jamais plusieurs.
  this.events.once('shutdown', () => this.scene.stop(KEY));

  return result;
};
