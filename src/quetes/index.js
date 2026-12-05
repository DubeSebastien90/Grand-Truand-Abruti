// =====================================================================================
//  src/quetes/index.js : branchement du module « quetes » (3 quêtes qui se suivent)
// =====================================================================================
//
//  ┌──────────────────────────────── GUIDE DE MERGE ────────────────────────────────┐
//  │ Tout le dossier src/quetes/ est NOUVEAU → aucun conflit possible ici.           │
//  │                                                                                 │
//  │ Fichiers existants modifiés :                                                   │
//  │   - src/main.js : UNE ligne ajoutée, import './quetes/index.js';                │
//  │   - src/drogue/index.js : placeBag est maintenant exporté (mot « export »)      │
//  │ Pour désactiver tout le module : enlever (ou commenter) la ligne de main.js.    │
//  │                                                                                 │
//  │ map.js, Tung.js, Lamine.js, MissionGiver.js, DressShop.js, DressScene.js, Cop.js │
//  │ ne sont PAS modifiés. Le module se branche « de l'extérieur » (monkey-patch) :   │
//  │   GameScene.prototype.create        → démarre la quête à chaque partie          │
//  │   Tung/Lamine/MissionGiver.onInteract → réplique de quête OU réplique normale   │
//  │   Cop.prototype.onDeath             → compte les cops tués (quête 3)            │
//  │   Player.prototype.interact         → UN SEUL dialogue à la fois (voir PATCH 7) │
//  │   DressScene.prototype.create/close → détecte si le look a changé (quête 2)     │
//  │ Quand la quête ne concerne pas un personnage, on appelle SA méthode d'origine : │
//  │ il dit ses répliques habituelles (= « message générique »).                     │
//  │ EXCEPTION : le maire (MissionGiver) n'appelle JAMAIS sa méthode d'origine : son │
//  │ ancienne mission « ramène-moi une voiture de police » est retirée du jeu. Son   │
//  │ code est encore dans MissionGiver.js (fichier commun, non modifié), mais il ne  │
//  │ peut plus démarrer : sa mission avance seulement si son onInteract d'origine est │
//  │ appelé (this.step passe à 1), et on ne l'appelle plus.                          │
//  │                                                                                 │
//  │ Ce que le module suppose du jeu (si un de ces noms change au merge, adapter ICI) :│
//  │   - Tung (src/charles/Tung.js) : se joint à la gang tout seul quand talks > 0   │
//  │     et qu'aucun dialogue n'est ouvert (Tung.onUpdate → recruit()), a .recruited │
//  │   - TalkingNpc : .dialogue, static npcName / faces / accent                     │
//  │   - DialogueBox (src/charles/DialogueBox.js) : new DialogueBox(scène, {name,     │
//  │     faces, accent, lines, onClose}) et .next()                                  │
//  │   - MissionGiver : sprite 'old_man' (sert aussi de portrait au maire)           │
//  │   - DressShop (symbole F) : entrée du salon ; sinon posée par code près du       │
//  │     SalonSign (m) ; DressScene : getCurrentColors() et close()                  │
//  │   - Player : isPlayer, stop(), body.moves ; GameScene : addWanted, say, player   │
//  │   - module drogue : isTripping() (Trip.js), placeBag() et DrugBag (index.js)    │
//  │                                                                                 │
//  │ Fichiers du module :                                                            │
//  │   index.js       ← ce fichier : étapes de la quête + branchements               │
//  │   Dialogues.js   ← TOUS les textes (répliques, objectifs, messages)             │
//  │   QuizScene.js   ← la fenêtre de réponses du quiz du maire                      │
//  │   Guide.js       ← marqueur sur la minimap + objectif en haut à gauche          │
//  └─────────────────────────────────────────────────────────────────────────────────┘
//
//  LES ÉTAPES (q.step) :
//   1  Va voir Tung.        À jeun : « t'es stressé, va prendre quelque chose » (→ le sac).
//                           Gelé (trip actif) : « t'es trop lit, va voir Lamine » → Tung rejoint la gang.
//   2  Va voir Lamine.      « T'es moche, va te faire un makeover. »
//   3  Salon Makeover.      Y entrer et changer au moins une affaire.
//   4  Retourne voir Lamine. « Fire, va voir le maire. »
//   5  Va voir le maire.    Quiz « ma note en ML ? » 3 / 5 / 13. Mauvaise réponse → recommencer.
//   6  Tue 3 cops, puis retourne voir le maire. « GG mec, t'as gagné. »
//   7  Fini.
//  La progression est GARDÉE si on meurt et qu'on recommence (R) : seul le monde redémarre.
// =====================================================================================
import GameScene from '../GameScene.js';
import DressScene from '../DressScene.js';
import Tung from '../charles/Tung.js';
import Lamine from '../charles/Lamine.js';
import DialogueBox from '../charles/DialogueBox.js';
import MissionGiver from '../entities/MissionGiver.js';
import DressShop from '../entities/DressShop.js';
import Cop from '../entities/Cop.js';
import DrugBag from '../drogue/DrugBag.js';
import Player from '../entities/Player.js';
import { placeBag } from '../drogue/index.js';
import { isTripping } from '../drogue/Trip.js';
import QuizScene from './QuizScene.js';
import Guide from './Guide.js';
import * as T from './Dialogues.js';

const QUIZ_KEY = 'quetes_quiz';   // clé de la scène du quiz (la même que dans QuizScene.js)

// L'état de la quête. Au niveau du module (et pas de la scène) : il survit au redémarrage (R).
const q = {
  step: 1,             // l'étape en cours (voir l'en-tête)
  talkedSober: false,  // quête 1 : a déjà parlé à Tung à jeun (→ l'objectif pointe vers le sac)
  kills: 0,            // quête 3 : cops tués depuis la bonne réponse au quiz
  tripping: false,     // copie de isTripping(), mise à jour à chaque image (pour les objectifs)
};
// window.quetes : accessible dans la console (F12) pour déboguer ou sauter une étape
// (ex. : window.quetes.step = 5), comme window.game et window.view3d.
window.quetes = q;

// Raccourci pour trouver une entité d'une classe dans la scène du jeu.
const findEntity = (scene, C) => scene.entities.getChildren().find((e) => e instanceof C && e.active) ?? null;

// =====================================================================================
//  PATCH 1 : GameScene.create → démarre la quête à chaque partie
// =====================================================================================
const originalCreate = GameScene.prototype.create;
GameScene.prototype.create = function (...args) {
  const result = originalCreate.apply(this, args);   // le jeu se construit normalement d'abord
  const scene = this;

  ensureSalonEntrance(scene);

  // Partie recommencée après la quête 1 : Tung est déjà dans la gang. On lui met talks = 1 :
  // son propre code (Tung.onUpdate) le fait rejoindre la gang tout seul, comme d'habitude.
  if (q.step > 1) { const tung = findEntity(scene, Tung); if (tung) tung.talks = 1; }

  // Le guide (minimap + objectif) et la mise à jour de la quête à chaque image.
  // 'postupdate' : après GameScene.update. Elle ne tourne pas quand le jeu est en pause (dialogues gelés).
  const guide = new Guide(scene);
  const onPostUpdate = (time, delta) => tick(scene, guide, delta / 1000);
  scene.events.on('postupdate', onPostUpdate);
  scene.events.once('shutdown', () => { scene.events.off('postupdate', onPostUpdate); guide.destroy(); });
  return result;
};

// À chaque image : remet le sac si besoin, puis montre l'objectif et la cible sur la minimap.
function tick(scene, guide, dt) {
  q.tripping = isTripping();
  // Quête 1 : si le trip est fini et que le sac a été pris, on en remet un (sinon, impossible de finir).
  if (q.step === 1 && !q.tripping && !findEntity(scene, DrugBag)) placeBag(scene);
  guide.update(dt, target(scene), T.OBJECTIVES[q.step]?.(q));
}

// Où pointer sur la minimap, selon l'étape.
function target(scene) {
  switch (q.step) {
    case 1: {
      // à jeun et déjà passé voir Tung → on pointe le sac ; sinon (ou gelé) → Tung
      const bag = !q.tripping && q.talkedSober ? findEntity(scene, DrugBag) : null;
      return bag ?? findEntity(scene, Tung);
    }
    case 2: case 4: return findEntity(scene, Lamine);
    case 3: return findEntity(scene, DressShop);
    case 5: return findEntity(scene, MissionGiver);
    case 6: return q.kills < T.COPS_TO_KILL ? nearestCop(scene) ?? findEntity(scene, MissionGiver) : findEntity(scene, MissionGiver);
    default: return null;   // fini : plus rien à montrer
  }
}

function nearestCop(scene) {
  const p = scene.player;
  let best = null, bestD = Infinity;
  for (const e of scene.entities.getChildren()) {
    if (!(e instanceof Cop) || !e.active) continue;
    const d = p.distanceTo(e);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

// L'entrée du salon (DressShop, symbole F) n'est pas dans map.js en ce moment : on la pose par code,
// devant la porte de l'enseigne (SalonSign, symbole m, dont la porte est 32 px à sa gauche).
// Si quelqu'un ajoute un F dans la map plus tard, on ne fait rien (il y en a déjà une).
function ensureSalonEntrance(scene) {
  if (findEntity(scene, DressShop)) return;
  const sign = scene.entities.getChildren().find((e) => e.constructor.symbol === 'm');
  if (sign) new DressShop(scene, sign.x - 32, sign.y);
}

// =====================================================================================
//  DIALOGUES : ouvre une boîte de dialogue comme le fait TalkingNpc (joueur figé pendant la jasette)
// =====================================================================================
//   npc   : l'entité qui parle (on range la boîte dans npc.dialogue, comme TalkingNpc)
//   who   : { name, faces, accent } (portrait et couleur de la boîte)
//   lines : les bulles (voir Dialogues.js)
//   then  : appelé quand la boîte se ferme
function talk(npc, who, lines, then) {
  const scene = npc.scene, player = scene.player;
  player.stop();
  player.body.moves = false;   // le joueur reste figé pendant la jasette
  npc.dialogue = new DialogueBox(scene, {
    ...who,
    lines,
    onClose: () => {
      npc.dialogue = null;
      if (player.active) player.body.moves = true;
      then?.();
    },
  });
}

// Portrait et nom d'un TalkingNpc (Tung, Lamine) : on lit ses static.
const asNpc = (npc) => ({ name: npc.constructor.npcName, faces: npc.constructor.faces, accent: npc.constructor.accent });
// Le maire n'est pas un TalkingNpc : on utilise son image vue de haut comme portrait.
const MAYOR = { name: T.MAYOR_NAME, faces: ['old_man', 'old_man'], accent: 0xd4af37 };

// =====================================================================================
//  PATCH 2 : TUNG (quête 1)
// =====================================================================================
const tungTalk = Tung.prototype.onInteract;   // celle de TalkingNpc (hérité) : ses répliques habituelles
Tung.prototype.onInteract = function (player) {
  if (this.dialogue) return this.dialogue.next();        // E pendant un dialogue : bulle suivante
  if (q.step !== 1) return tungTalk.call(this, player);  // quête 1 finie : il jase normalement

  if (!isTripping()) {                                   // à jeun → va prendre quelque chose
    q.talkedSober = true;
    return talk(this, asNpc(this), T.TUNG_SOBER);
  }
  // gelé → quête réussie. À la fermeture : talks = 1 → son code le fait rejoindre la gang (recruit()).
  talk(this, asNpc(this), T.TUNG_HIGH, () => {
    this.talks = 1;
    q.step = 2;
    this.scene.say(T.SAY_TUNG_JOINS, 4000);
  });
};

// Tant que la quête 1 n'est pas finie, Tung ne doit PAS rejoindre la gang tout seul.
// Son code le fait dès que talks > 0 ; nos dialogues ne touchent pas à talks, donc c'est déjà le cas.
// (Sécurité : si autre chose augmente talks avant la fin de la quête 1, on le remet à 0.)
const tungUpdate = Tung.prototype.onUpdate;
Tung.prototype.onUpdate = function (dt) {
  if (q.step === 1 && !this.recruited && this.talks > 0) this.talks = 0;
  return tungUpdate.call(this, dt);
};

// =====================================================================================
//  PATCH 3 : LAMINE (quête 2)
// =====================================================================================
const lamineTalk = Lamine.prototype.onInteract;
Lamine.prototype.onInteract = function (player) {
  if (this.dialogue) return this.dialogue.next();
  if (q.step === 2) return talk(this, asNpc(this), T.LAMINE_UGLY, () => { q.step = 3; });
  if (q.step === 3) return talk(this, asNpc(this), T.LAMINE_STILL_UGLY);
  if (q.step === 4) return talk(this, asNpc(this), T.LAMINE_FIRE, () => { q.step = 5; });
  return lamineTalk.call(this, player);                  // pas son tour : répliques habituelles
};

// =====================================================================================
//  PATCH 4 : LE SALON (quête 2) : a-t-il changé quelque chose ?
//  On retient le look à l'ouverture du salon ; à la fermeture, on compare.
// =====================================================================================
const dressCreate = DressScene.prototype.create;
DressScene.prototype.create = function (...args) {
  const result = dressCreate.apply(this, args);
  this.questLookBefore = JSON.stringify(this.getCurrentColors());   // le look en entrant
  return result;
};
const dressClose = DressScene.prototype.close;
DressScene.prototype.close = function (...args) {
  const changed = JSON.stringify(this.getCurrentColors()) !== this.questLookBefore;   // AVANT close (qui arrête la scène)
  const result = dressClose.apply(this, args);
  if (q.step === 3) {
    const game = this.scene.get('game');
    if (changed) { q.step = 4; game.say(T.SAY_NEW_LOOK, 4000); } else game.say(T.SAY_NO_CHANGE, 3000);
  }
  return result;
};

// =====================================================================================
//  PATCH 5 : LE MAIRE (quête 3)
// =====================================================================================
// On remplace complètement son onInteract (on ne garde PAS l'original : c'était la mission de la
// voiture de police, retirée du jeu). Son onUpdate d'origine attend this.step === 1, qui n'arrive plus.
MissionGiver.prototype.onInteract = function () {
  if (this.dialogue) return this.dialogue.next();
  if (q.step < 5) return talk(this, MAYOR, T.MAYOR_BUSY);   // trop tôt : message générique
  if (q.step === 5) return talk(this, MAYOR, T.MAYOR_QUESTION, () => askQuiz(this));
  if (q.step === 6) {
    if (q.kills < T.COPS_TO_KILL) return talk(this, MAYOR, T.MAYOR_NOT_YET(T.COPS_TO_KILL - q.kills));
    return talk(this, MAYOR, T.MAYOR_WIN, () => { q.step = 7; this.scene.say(T.SAY_ALL_DONE, 6000); });
  }
  return talk(this, MAYOR, T.MAYOR_AFTER);   // tout fini : réplique de fin (plus de mission de voiture de police)
};

// Le quiz : le jeu gèle, la fenêtre de réponses s'ouvre, puis la réplique selon la réponse.
function askQuiz(mayor) {
  const scene = mayor.scene;
  scene.scene.pause();   // gèle la scène du jeu
  if (!scene.scene.get(QUIZ_KEY)) scene.scene.add(QUIZ_KEY, QuizScene);
  scene.scene.launch(QUIZ_KEY, {
    question: T.QUIZ_QUESTION,
    answers: T.QUIZ_ANSWERS,
    onAnswer: (i) => {
      scene.scene.resume();
      if (i !== T.QUIZ_RIGHT) return talk(mayor, MAYOR, T.MAYOR_WRONG);   // mauvaise réponse : on reste à l'étape 5
      talk(mayor, MAYOR, T.MAYOR_RIGHT, () => {
        q.step = 6;
        q.kills = 0;
        scene.addWanted(1);   // 1 étoile : les cops arrivent (sinon il n'y en a presque pas)
      });
    },
  });
  scene.scene.bringToTop(QUIZ_KEY);
}

// =====================================================================================
//  PATCH 6 : COPS TUÉS (quête 3) : par le joueur (à pied ou en char) ou par Tung (sa gang)
// =====================================================================================
const copDeath = Cop.prototype.onDeath;
Cop.prototype.onDeath = function (from) {
  const byGang = from?.isPlayer || from instanceof Tung;
  if (q.step === 6 && byGang && q.kills < T.COPS_TO_KILL && !this.questCounted) {
    this.questCounted = true;   // un même cop ne compte qu'une fois
    q.kills++;
    this.scene.say(T.SAY_COP_KILLED(q.kills), 2000);
  }
  return copDeath.call(this, from);
};

// =====================================================================================
//  PATCH 7 : UN SEUL DIALOGUE À LA FOIS
//  Le bug : à chaque E, Player.interact() parle au perso le PLUS PROCHE. Entre deux persos,
//  le 2e E pouvait donc ouvrir un 2e dialogue par-dessus le premier.
//  Le correctif : si un dialogue est déjà ouvert (n'importe quel perso : Tung, Lamine, le maire…),
//  E fait seulement avancer CE dialogue-là. Sinon, Player.interact() d'origine (le plus proche).
//  Ça marche pour tous les persos qui rangent leur boîte dans .dialogue (TalkingNpc et nos quêtes).
// =====================================================================================
const playerInteract = Player.prototype.interact;
Player.prototype.interact = function (...args) {
  const open = this.scene.entities.getChildren().find((e) => e.active && e.dialogue && !e.dialogue.closed);
  if (open && !this.car) return open.dialogue.next();   // un dialogue est ouvert : on le continue, point
  return playerInteract.apply(this, args);
};
