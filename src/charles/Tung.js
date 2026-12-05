import TalkingNpc from './TalkingNpc.js';

// Tung, la bûche qui parle, au spawn.
export default class Tung extends TalkingNpc {
  static sprite = 'tung_top';
  static symbol = 'T';
  static npcName = 'Tung Tung Tung Sahur';
  static faces = ['tung_face_closed', 'tung_face_open'];
  static accent = 0xf0a030;

  static conversations = [
    [
      'Tung tung tung tung tung tung tung tung tung... SAHUR !',
      "Ah, 'scuse. C'est un tic. Chu une bûche de Noël qui a pris vie, pis personne m'a jamais dit d'arrêter.",
      "Tu veux faire du trouble en ville ? Moi aussi. Mais j'ai pas de jambes, ça fait que j'attends icitte depuis 2019.",
    ],
    [
      'Le savais-tu ? Je suis 100 % bois franc. Les termites me suivent sur Instagram.',
      "Si la police te court après, dis-leur que t'es une planche. Ça marche à tout coup.",
      '...',
      'Ça a jamais marché.',
    ],
    [
      'TUNG.',
      '...',
      "Désolé. Il me restait un « tung » de la dernière fois, fallait qu'il sorte.",
    ],
    [
      "J'ai essayé de voler un char une fois. Le volant était trop loin. J'ai pas de bras longs. J'ai pas de bras, en fait.",
      'Va donc voler une voiture pour moi. Pis klaxonne trois fois en passant : tung, tung, tung.',
    ],
  ];

  static ouch = [
    'Ayoye ! Chu en bois, pas en béton !',
    'Arrête ! Tu vas me transformer en cure-dents !',
    "TUNG ! (ça, c'était un tung fâché)",
  ];
}
