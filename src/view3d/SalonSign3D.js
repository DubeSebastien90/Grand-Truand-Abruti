import * as THREE from 'three';

// VUE 3D : l'enseigne « Salon Makeover » (src/entities/SalonSign.js, drawSign) redessinée en 3D.
// En 2D, SalonSign dessine l'enseigne avec des Graphics et des Text de Phaser : il n'y a donc pas
// d'image à reprendre. On redessine la même chose sur un canvas (cadre bleu pâle, fond crème,
// filet rose, lettres roses kenpixel, 2 cœurs qui battent) et on l'accroche au-dessus de la porte.
//
// Ce qu'on reprend de SalonSign.js (si ces valeurs changent là-bas, les changer ici aussi) :
//   taille 320 × 60 px, coins arrondis, couleurs, texte, ombre décalée de 5 px, cœurs à ±(w/2 + 4).

const W = 320, H = 60;          // taille de l'enseigne en 2D (px)
const RES = 2;                  // le canvas est dessiné 2× plus grand, pour un texte net
// Façade 3D : image de 192 px étirée sur les 6 m du mur (32 px/m). Dans SalonSign.js, l'auvent de la
// porte commence à y = 44 px, soit (192 - 44) / 32 ≈ 4,6 m du sol : l'enseigne se pose juste au-dessus.
const BOTTOM = 4.65;            // hauteur du bas de l'enseigne sur la façade (m)
const SCALE = 0.8;              // un peu plus petite qu'en 2D, pour que le haut arrive au bord du toit (≈ 6 m)
const HEARTS = [[-W / 2 - 4, 0], [W / 2 + 4, 400]];   // [décalage x (px), délai (ms)], comme en 2D
const BEAT = 450;               // tween des cœurs : taille 1 → 1,3 en 450 ms, aller-retour, Sine.inOut

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawSign(canvas) {
  const ctx = canvas.getContext('2d');
  const s = RES;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#a9d1e3';                                    // cadre bleu pâle
  roundRect(ctx, 0, 0, W * s, H * s, 30 * s);
  ctx.fill();
  ctx.fillStyle = '#fff6e6';                                    // fond crème
  roundRect(ctx, 6 * s, 6 * s, (W - 12) * s, (H - 12) * s, 24 * s);
  ctx.fill();
  ctx.strokeStyle = '#f4a7b9';                                  // filet rose
  ctx.lineWidth = 2 * s;
  roundRect(ctx, 10 * s, 10 * s, (W - 20) * s, (H - 20) * s, 20 * s);
  ctx.stroke();

  ctx.font = 28 * s + 'px kenpixel';                           // même police que le texte Phaser
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5 * s;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('Salon Makeover', (W / 2) * s, (H / 2) * s);
  ctx.fillStyle = '#e8799a';
  ctx.fillText('Salon Makeover', (W / 2) * s, (H / 2) * s);
}

// Cœur « ♥ » rose bordé de blanc (comme le Text Phaser : monospace 30 px, contour 4 px).
function heartTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 48 * RES;
  const ctx = c.getContext('2d');
  ctx.font = 30 * RES + 'px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4 * RES;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('♥', c.width / 2, c.height / 2);
  ctx.fillStyle = '#f48fb1';
  ctx.fillText('♥', c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// e : l'entité SalonSign ; U : pixels par mètre. Renvoie { group, update(timeSec) }.
export default function makeSalonSign3D(e, U) {
  const canvas = document.createElement('canvas');
  canvas.width = W * RES;
  canvas.height = H * RES;
  drawSign(canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // la police est peut-être encore en chargement : on redessine quand elle est prête
  document.fonts?.load(28 * RES + 'px kenpixel').then(() => { drawSign(canvas); tex.needsUpdate = true; }).catch(() => {});

  const w = W / U, h = H / U;
  const group = new THREE.Group();
  group.position.set((e.x - 32) / U, BOTTOM + h * SCALE / 2, (e.y - 32) / U + 0.03);   // au-dessus de la porte, façade sud
  group.scale.setScalar(SCALE);

  // ombre décalée (comme en 2D) : même forme arrondie que l'enseigne, en noir à 25 %
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = W * RES;
  shadowCanvas.height = H * RES;
  const sctx = shadowCanvas.getContext('2d');
  sctx.fillStyle = '#000000';
  roundRect(sctx, 0, 0, W * RES, H * RES, 30 * RES);
  sctx.fill();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, opacity: 0.25, depthWrite: false }),
  );
  shadow.position.set(5 / U, -5 / U, -0.01);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  group.add(shadow, sign);

  const heartMat = new THREE.MeshBasicMaterial({ map: heartTexture(), transparent: true, depthWrite: false });
  const hearts = HEARTS.map(([dx, delay]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(48 / U, 48 / U), heartMat);
    m.position.set(dx / U, 0, 0.02);
    m.userData.delay = delay;
    group.add(m);
    return m;
  });

  function update(time) {
    for (const m of hearts) {
      // aller-retour de 450 ms, adouci (Sine.inOut) : taille 1 → 1,3 → 1
      const t = Math.max(0, time * 1000 - m.userData.delay) % (2 * BEAT) / BEAT;
      const p = t < 1 ? t : 2 - t;
      m.scale.setScalar(1 + 0.3 * (0.5 - 0.5 * Math.cos(Math.PI * p)));
    }
  }

  return { group, update };
}
