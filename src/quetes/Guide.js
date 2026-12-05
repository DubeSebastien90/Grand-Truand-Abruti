// =====================================================================================
//  src/quetes/Guide.js : où aller ? (marqueur sur la minimap + objectif en haut à gauche)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « quetes ») : aucun conflit de merge possible.
//
//  MARQUEUR SUR LA MINIMAP
//    La minimap est une 2e caméra de la scène du jeu, dézoomée (GameScene.create).
//    Le marqueur est un Graphics dans le MONDE du jeu, que la caméra principale IGNORE :
//    seule la minimap le voit. Il est redessiné à chaque image :
//      - cible visible dans la minimap → une cible jaune qui pulse, posée dessus ;
//      - cible hors de la minimap      → une flèche jaune collée au bord, qui pointe vers elle.
//    La minimap est dézoomée (zoom 0.1) : 1 pixel de minimap = 10 pixels du monde, d'où le « s »
//    qui grossit tout pour que ça paraisse de la bonne taille dans la minimap.
//
//  OBJECTIF EN HAUT À GAUCHE
//    Un texte ajouté dans la scène 'hud' (sous « Vie / $ / Balles »), créé par nous :
//    Hud.js n'est pas modifié.
//
//  Ce que ce fichier suppose du jeu (si un merge change ça, adapter ICI) :
//    - la minimap = la caméra de la scène du jeu qui n'est pas la principale et qui a un zoom < 1
//    - la scène du HUD s'appelle 'hud', et sa 1re ligne de texte est en haut à gauche (y ≈ 16)
// =====================================================================================

const COLOR = 0xffd23f;          // jaune
const OUTLINE = 0x000000;
const OBJECTIVE_Y = 52;          // position du texte d'objectif dans le HUD (sous la 1re ligne)

export default class Guide {
  constructor(gameScene) {
    this.scene = gameScene;
    // Le marqueur : très haut (depth) pour passer par-dessus tout dans la minimap.
    this.gfx = gameScene.add.graphics().setDepth(10000);
    gameScene.cameras.main.ignore(this.gfx);   // la caméra principale ne le voit pas : minimap seulement
    this.t = 0;
  }

  // La caméra de la minimap (voir l'en-tête).
  get minimap() {
    const cams = this.scene.cameras;
    return cams.cameras.find((c) => c !== cams.main && c.zoom < 1) ?? null;
  }

  // À chaque image : target = { x, y } (ou null = rien à montrer), text = l'objectif.
  update(dt, target, text) {
    this.t += dt;
    this.drawMarker(target);
    this.setObjective(text);
  }

  drawMarker(target) {
    const g = this.gfx, mini = this.minimap;
    g.clear();
    if (!target || !mini) return;
    const s = 1 / mini.zoom;                      // taille d'un pixel de minimap, dans le monde
    const view = mini.worldView;                  // le rectangle du monde que la minimap montre
    const margin = 14 * s;
    const x = Math.min(Math.max(target.x, view.x + margin), view.right - margin);
    const y = Math.min(Math.max(target.y, view.y + margin), view.bottom - margin);
    const inside = x === target.x && y === target.y;
    const pulse = 1 + 0.25 * Math.sin(this.t * 6);

    if (inside) {
      // Cible : anneau jaune qui pulse + point rouge au centre
      g.lineStyle(4 * s, OUTLINE, 1).strokeCircle(x, y, 9 * s * pulse);
      g.lineStyle(2.5 * s, COLOR, 1).strokeCircle(x, y, 9 * s * pulse);
      g.fillStyle(0xff3b3b, 1).fillCircle(x, y, 3.5 * s);
    } else {
      // Flèche au bord, qui pointe vers la cible (depuis le centre de la minimap)
      const a = Math.atan2(target.y - view.centerY, target.x - view.centerX);
      const len = 11 * s * pulse, wide = 7 * s;
      const tip = { x: x + Math.cos(a) * len * 0.6, y: y + Math.sin(a) * len * 0.6 };
      const back = { x: x - Math.cos(a) * len * 0.4, y: y - Math.sin(a) * len * 0.4 };
      const l = { x: back.x + Math.cos(a + Math.PI / 2) * wide, y: back.y + Math.sin(a + Math.PI / 2) * wide };
      const r = { x: back.x + Math.cos(a - Math.PI / 2) * wide, y: back.y + Math.sin(a - Math.PI / 2) * wide };
      g.fillStyle(COLOR, 1).fillTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y);
      g.lineStyle(2 * s, OUTLINE, 1).strokeTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y);
    }
  }

  // Le texte d'objectif dans le HUD (créé la première fois, puis seulement mis à jour).
  setObjective(text) {
    const hud = this.scene.scene.get('hud');
    if (!hud?.sys?.displayList) return;
    if (!Guide.objective?.active || Guide.objective.scene !== hud) {
      Guide.objective = hud.add.text(16, OBJECTIVE_Y, '', {
        fontFamily: 'monospace', fontSize: 20, color: '#ffd23f', stroke: '#000000', strokeThickness: 5,
      });
    }
    if (Guide.objective.text !== (text ?? '')) Guide.objective.setText(text ?? '');   // setText seulement si ça change
  }

  destroy() { this.gfx.destroy(); }
}

Guide.objective = null;   // le texte du HUD (partagé : le HUD ne redémarre pas avec la partie)
