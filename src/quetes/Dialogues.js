// =====================================================================================
//  src/quetes/Dialogues.js : TOUS les textes des quêtes (à modifier librement)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « quetes ») : aucun conflit de merge possible.
//
//  Une réplique = un tableau de lignes : chaque ligne est une « bulle » de la boîte de dialogue
//  (E pour passer à la suivante). index.js choisit quelle réplique dire selon l'étape de la quête.
//  Les objectifs (OBJECTIVES) s'affichent en haut à gauche, sous la vie et l'argent.
// =====================================================================================

// ---------------------------------- QUÊTE 1 : TUNG ----------------------------------
export const TUNG_SOBER = [                      // on va le voir à jeun
  'Tung tung tung… Whoa. Wô. Respire.',
  "T'es méga trop stressé, mon chum. Ça se voit d'icitte.",
  "Va prendre quelque chose pour te relaxer. Y a un sac louche qui traîne à l'autre bout de la ville, en bas à droite…",
];
export const TUNG_HIGH = [                       // on va le voir gelé (trip actif) → quête réussie
  'Waaaaaah… t\'es TROP lit, mon chum. 🌈',
  "Va voir Lamine. Vous allez ben vous entendre.",
  "Attends-moi, j'embarque avec toi. TUNG TUNG TUNG SAHUR !",
];

// ---------------------------------- QUÊTE 2 : LAMINE --------------------------------
export const LAMINE_UGLY = [                     // première visite → va au salon
  'Mec…',
  "T'es moooooooche.",
  'Sérieux, va te faire un makeover au Salon Makeover. Le bâtiment rose avec les fleurs, juste en bas.',
];
export const LAMINE_STILL_UGLY = [               // revient sans avoir changé son look
  "T'es encore laid. Le Salon Makeover, c'est juste là. Change quelque chose, n'importe quoi.",
];
export const LAMINE_FIRE = [                     // revient avec un nouveau look → quête réussie
  'FIREEEEE 🔥🔥🔥',
  "Va voir mon pote Antoine Morin, le maire. Il est au centre de la ville. Il aimerait ben ton look.",
];

// ---------------------------------- QUÊTE 3 : LE MAIRE ------------------------------
export const MAYOR_NAME = 'Antoine Morin';   // le maire (nom affiché dans sa boîte de dialogue)
export const MAYOR_BUSY = [                      // avant sa quête : message générique
  "Pas le temps, j'ai un conseil municipal dans cinq minutes.",
  "Reviens quand quelqu'un d'important t'aura envoyé.",
];
export const MAYOR_QUESTION = [                  // juste avant le quiz
  "Ah ! C'est toi, le chum à Lamine. C'est vrai que t'as du style.",
  "Devine la note que j'ai eue en Machine Learning.",
];
export const QUIZ_QUESTION = "La note d'Antoine Morin en Machine Learning ?";
export const QUIZ_ANSWERS = ['3', '5', '13'];    // les choix, dans l'ordre affiché
export const QUIZ_RIGHT = 0;                     // index de la bonne réponse dans QUIZ_ANSWERS (0 = « 3 »)
export const MAYOR_WRONG = [                     // mauvaise réponse → le dialogue se ferme, il faut revenir
  'PANTOUTE. Franchement, tu me déçois.',
  'Va réfléchir pis reviens me voir.',
];
export const MAYOR_RIGHT = [                     // bonne réponse → il faut tuer des cops
  '3. EXACT. Personne devine jamais.',
  'Bon. Va donc falloir que tu tues 3 cops.',
];
export const COPS_TO_KILL = 3;
export const MAYOR_NOT_YET = (left) => [`Il t'en reste ${left}. Envoye, va !`];
export const MAYOR_AFTER = [                     // après la fin des quêtes (remplace son ancienne mission de voiture de police)
  "T'as déjà gagné, mon chum. Va fêter ça.",
  "Pis la prochaine fois, étudie pour ton cours de Machine Learning.",
];
export const MAYOR_WIN = [                       // les 3 cops sont morts → fin de la quête
  'Tu les as eus ?',
  'GG mec, t\'as gagné. 🏆',
];

// ---------------------------------- MESSAGES DU HUD ---------------------------------
export const SAY_TUNG_JOINS = 'Quête 1 réussie ! Tung Tung Tung Sahur rejoint ta gang.';
export const SAY_NEW_LOOK = 'Nouveau look ! Retourne voir Lamine. 💅';
export const SAY_NO_CHANGE = "T'as rien changé… Change au moins une affaire !";
export const SAY_COP_KILLED = (n) => `Cop ${n}/${COPS_TO_KILL} 💀`;
export const SAY_ALL_DONE = 'TOUTES LES QUÊTES SONT FINIES ! 🏆';

// ---------------------------------- OBJECTIFS (en haut à gauche) --------------------
// Une fonction par étape : reçoit l'état de la quête (q) et renvoie le texte à afficher.
export const OBJECTIVES = {
  1: (q) => q.tripping ? '🎯 Va voir Tung Tung Tung Sahur pendant que t\'es gelé 🌈'
    : q.talkedSober ? '🎯 Va prendre « quelque chose » (le sac louche)'
      : '🎯 Va voir Tung Tung Tung Sahur',
  2: () => '🎯 Va voir Lamine',
  3: () => '🎯 Va te faire un makeover au Salon Makeover',
  4: () => '🎯 Retourne voir Lamine',
  5: () => '🎯 Va voir Antoine Morin, le maire, au centre de la ville',
  6: (q) => q.kills < COPS_TO_KILL ? `🎯 Tue ${COPS_TO_KILL} cops (${q.kills}/${COPS_TO_KILL})` : '🎯 Retourne voir Antoine Morin',
  7: () => '🏆 Toutes les quêtes sont finies !',
};
