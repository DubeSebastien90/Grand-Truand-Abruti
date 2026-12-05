import * as THREE from 'three';

// VUE 3D : l'enseigne « Salon Makeover » (src/entities/SalonSign.js) redessinée en 3D.
// En 2D, SalonSign est une entité invisible qui dessine l'enseigne avec des Graphics et un Text
// de Phaser : il n'y a donc pas d'image à reprendre. On redessine la même chose sur un canvas
// (cadre doré, dégradé 4 couleurs, texte kenpixel, 4 étoiles qui scintillent) et on l'accroche
// sur la façade du bâtiment, à la même position que la 2D.
//
// Ce qu'on reprend de SalonSign.js (si ces valeurs changent là-bas, les changer ici aussi) :
//   taille 320 × 64 px, centre x - 32, bas collé au bas du mur (y - 32), couleurs, texte, étoiles.

const W = 320, H = 64;          // taille de l'enseigne en 2D (px)
const RES = 2;                  // le canvas est dessiné 2× plus grand, pour un texte net
const BOTTOM = 1.7;             // hauteur du bas de l'enseigne sur la façade (m)
const STAR_DELAYS = [0, 400, 800, 1200];   // comme les tweens de SalonSign.js (700 ms aller, yoyo)

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawSign(canvas) {
  const ctx = canvas.getContext('2d');
  const s = RES;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffd23f';                                    // cadre doré
  roundRect(ctx, 0, 0, W * s, H * s, 14 * s);

  // dégradé à 4 coins (Phaser fillGradientStyle) : haut rose → orange, bas violet → bleu
  const x0 = 6 * s, y0 = 6 * s, w = (W - 12) * s, h = (H - 12) * s;
  const top = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  top.addColorStop(0, '#ff4fa3'); top.addColorStop(1, '#ffb347');
  ctx.fillStyle = top;
  ctx.fillRect(x0, y0, w, h);
  const bottom = document.createElement('canvas');
  bottom.width = w; bottom.height = h;
  const b = bottom.getContext('2d');
  const bot = b.createLinearGradient(0, 0, w, 0);
  bot.addColorStop(0, '#9b5cff'); bot.addColorStop(1, '#3fd0ff');
  b.fillStyle = bot;
  b.fillRect(0, 0, w, h);
  const fade = b.createLinearGradient(0, 0, 0, h);              // le bas apparaît progressivement
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  b.globalCompositeOperation = 'destination-in';
  b.fillStyle = fade;
  b.fillRect(0, 0, w, h);
  ctx.drawImage(bottom, x0, y0);

  ctx.font = 30 * s + 'px kenpixel';                           // même police que le texte Phaser
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6 * s;
  ctx.strokeStyle = '#7a1f5c';
  ctx.strokeText('SALON MAKEOVER', (W / 2) * s, (H / 2) * s);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('SALON MAKEOVER', (W / 2) * s, (H / 2) * s);
}

// Étoile à 4 branches (comme scene.add.star(x, y, 4, 3, 11, 0xfff6a0)).
function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff6a0';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 3 / 11 * 30 : 30, a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.fill();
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
  document.fonts?.load(30 * RES + 'px kenpixel').then(() => { drawSign(canvas); tex.needsUpdate = true; }).catch(() => {});

  const w = W / U, h = H / U;
  const group = new THREE.Group();
  group.position.set((e.x - 32) / U, BOTTOM + h / 2, (e.y - 32) / U + 0.03);   // sur la façade sud du bâtiment

  const shadow = new THREE.Mesh(                                                  // ombre décalée (comme en 2D)
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.position.set(6 / U, -6 / U, -0.01);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  group.add(shadow, sign);

  const starMat = new THREE.MeshBasicMaterial({ map: starTexture(), transparent: true, depthWrite: false });
  const stars = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(22 / U, 22 / U), starMat.clone());
    m.position.set(sx * w / 2, sy * h / 2, 0.02);
    m.userData.delay = STAR_DELAYS[i];
    group.add(m);
    return m;
  });

  function update(time) {
    for (const s of stars) {
      // aller-retour de 700 ms : taille 1 → 0,3, opacité 1 → 0,4, rotation 0 → 90°
      const t = Math.max(0, time * 1000 - s.userData.delay) % 1400 / 700;
      const p = t < 1 ? t : 2 - t;
      s.scale.setScalar(1 - 0.7 * p);
      s.material.opacity = 1 - 0.6 * p;
      s.rotation.z = -p * Math.PI / 2;
    }
  }

  return { group, update };
}
