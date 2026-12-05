import TalkingNpc from './TalkingNpc.js';

// Lamine, le gars le plus chill de la ville. Pas loin du spawn, à droite.
export default class Lamine extends TalkingNpc {
  static sprite = 'lamine_top';
  static symbol = 'L';
  static npcName = 'Lamine';
  static faces = ['lamine_face_closed', 'lamine_face_open'];
  static accent = 0x8a5cf6;

  static conversations = [
    [
      "Yo ! Moi c'est Lamine. Non, c'est pas une perruque. Oui, tu peux toucher.",
      '...',
      'Non, finalement, touche pas.',
    ],
    [
      "J'ai perdu mes écouteurs dans mes cheveux en 2021. Des fois, la nuit, je les entends encore jouer.",
      "L'an passé, un pigeon a fait son nid là-dedans. Il paye pas de loyer, mais il est tranquille.",
    ],
    [
      "Le gars en bois à côté ? Tung ? C'est mon coloc.",
      'Il fait « tung » toute la nuit. TOUTE. LA. NUIT.',
      "J'ai essayé les bouchons. J'ai essayé la méditation. J'ai essayé de le vendre sur Marketplace.",
    ],
    [
      "Mes lunettes ont même pas de verres. C'est juste pour le style.",
      '...',
      "Attends. C'est pour ça que je fonce dans les murs depuis trois ans ?",
    ],
    [
      "Si tu voles une voiture, prends la verte. Elle va avec mes lunettes.",
      'Pis si la police te poursuit, cache-toi dans mes cheveux. Y a de la place. Demande au pigeon.',
    ],
  ];

  static ouch = [
    'Héé ! Pas dans les cheveux, ça prend trois heures à coiffer !',
    'Mes lunettes ! ...Ah non, correct, y avait pas de verres.',
    'Wo wo wo, on se calme, on est entre chums !',
  ];
}
