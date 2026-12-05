import Entity from '../Entity.js';

// Affiches de memes sur les murs — easter eggs du Salon Makeover.
// Symboles : 1 = crying guy, 2 = Shrek, 3 = SpongeBob
const MEMES = {
  '1': 'meme_cry',
  '2': 'meme_shrek',
  '3': 'meme_spongebob',
};

class MemeCry extends Entity {
  static sprite = 'meme_cry';
  static symbol = '1';
  constructor(scene, x, y) {
    super(scene, x, y);
    this.setDisplaySize(48, 48).setDepth(15);
    this.body.setImmovable(true);
    this.solid = false;
  }
}

class MemeShrek extends Entity {
  static sprite = 'meme_shrek';
  static symbol = '2';
  constructor(scene, x, y) {
    super(scene, x, y);
    this.setDisplaySize(48, 48).setDepth(15);
    this.body.setImmovable(true);
    this.solid = false;
  }
}

class MemeSpongebob extends Entity {
  static sprite = 'meme_spongebob';
  static symbol = '3';
  constructor(scene, x, y) {
    super(scene, x, y);
    this.setDisplaySize(48, 48).setDepth(15);
    this.body.setImmovable(true);
    this.solid = false;
  }
}

export { MemeCry, MemeShrek, MemeSpongebob };
