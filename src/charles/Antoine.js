import MissionGiver from '../entities/MissionGiver.js';

// Antoine Morin remplace « le vieux » (le donneur de mission au milieu de la carte, symbole M).
// La quête ne change pas : Antoine EST un MissionGiver (même code, mêmes répliques) ; seule l'apparence change.
//   2D : bibliotheque/charles/antoine.jpg, découpée en rond (vue de haut) au premier besoin → texture « antoine_top »
//   3D : bibliotheque/charles/modeles3d/antoine.fbx (relié au sprite dans src/charles/modeles3d.js)
// Aucun fichier existant n'est modifié : src/entities/Antoine.js (chargé automatiquement) renvoie ici.
//
// Note : le module gonflable ne transforme que la classe exacte MissionGiver (voir sa CONFIG),
// donc Antoine garde sa vraie face au lieu d'un bonhomme gonflable.

const PHOTO = 'antoine';                               // bibliotheque/charles/antoine.jpg
const TOP = 'antoine_top';                             // texture générée
const SIZE = 56;                                       // même taille que lamine_top / tung_top
const CROP = { x: 505, y: 330, size: 520 };            // carré autour de sa tête, dans la photo (1536 × 2048)

export default class Antoine extends MissionGiver {
  static sprite = TOP;
  static symbol = 'M';

  constructor(scene, x, y) {
    Antoine.makeTop(scene);   // avant super() : la texture doit exister quand le sprite est créé
    super(scene, x, y);
  }

  // Sa tête vue d'en haut : la photo recadrée dans un rond, avec un contour foncé.
  static makeTop(scene) {
    if (scene.textures.exists(TOP)) return;
    const tex = scene.textures.createCanvas(TOP, SIZE, SIZE);
    const ctx = tex.getContext();
    const r = SIZE / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.clip();
    if (scene.textures.exists(PHOTO)) {
      ctx.drawImage(scene.textures.get(PHOTO).getSourceImage(), CROP.x, CROP.y, CROP.size, CROP.size, 0, 0, SIZE, SIZE);
    } else {
      ctx.fillStyle = '#c89a7a';   // photo introuvable : un rond couleur peau, pour ne pas planter
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1b1b1b';
    ctx.beginPath();
    ctx.arc(r, r, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();
    tex.refresh();
  }
}

// Antoine prend la place du vieux sur la carte : un seul personnage pour le symbole M.
MissionGiver.symbol = null;
