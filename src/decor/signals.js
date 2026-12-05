import with3D from './with3D.js';

// Feux de circulation et panneaux d'arrêt aux coins des intersections (en 2D et dans la vue 3D).
// Appelé par streets.js avec la liste des intersections et de leurs coins de trottoir.
// Une intersection sur trois a des feux, une sur trois des arrêts, la dernière rien.
// Les feux changent de couleur tout seuls : vert, jaune, rouge ; les deux directions sont décalées.
// Décor seulement : ils ne bloquent personne et les voitures ne s'y arrêtent pas.

const TILE = 64;
const GREEN = 4000, YELLOW = 1500, RED = GREEN + YELLOW;   // durées en ms (rouge = le temps que l'autre direction passe)
const CYCLE = GREEN + YELLOW + RED;
const COLORS = [0xff3b30, 0xffcc00, 0x34c759];             // rouge, jaune, vert (de haut en bas)

// 0 = rouge, 1 = jaune, 2 = vert, pour une direction ('h' ou 'v') au temps `now`
function lightState(axis, now) {
  const t = (now + (axis === 'v' ? GREEN + YELLOW : 0)) % CYCLE;
  return t < GREEN ? 2 : t < GREEN + YELLOW ? 1 : 0;
}

export default function addSignals(scene, intersections) {
  const lights = [], stops = [];
  intersections.forEach((it, i) => {
    if (i % 3 === 0) lights.push(...it.corners);
    if (i % 3 === 1) stops.push(...it.corners);
  });

  // ---------- 2D ----------
  const g = scene.add.graphics().setDepth(15);
  const bulbs2D = [];
  for (const { x, y, axis } of lights) {
    g.fillStyle(0x2b2b2b).fillCircle(x, y, 4);                                       // poteau
    const horiz = axis === 'h';
    g.fillStyle(0x1f1f1f).fillRoundedRect(x - (horiz ? 15 : 6), y - (horiz ? 6 : 15), horiz ? 30 : 12, horiz ? 12 : 30, 3);
    for (let k = 0; k < 3; k++) {
      const o = (k - 1) * 9;
      bulbs2D.push({ axis, k, dot: scene.add.circle(x + (horiz ? o : 0), y + (horiz ? 0 : o), 3.5, COLORS[k]).setDepth(16) });
    }
  }
  for (const { x, y } of stops) {
    g.fillStyle(0x2b2b2b).fillCircle(x, y, 3);
    g.fillStyle(0xffffff).fillPoints(octagon(x, y, 11), true);
    g.fillStyle(0xd62828).fillPoints(octagon(x, y, 9.5), true);
    scene.add.text(x, y, 'STOP', { fontFamily: 'monospace', fontSize: 7, color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(16);
  }

  // ---------- 3D ----------
  const bulbs3D = [];
  with3D(scene, 'feux-et-arrets', (THREE, world, group) => {
    const metal = new THREE.MeshLambertMaterial({ color: 0x2b2b2b });
    const pole = new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8).translate(0, 1.3, 0);

    // Feu : boîtier noir, 3 ampoules de chaque côté (face aux deux sens de circulation)
    const box = new THREE.BoxGeometry(0.3, 0.9, 0.3).translate(0, 2.9, 0);
    const bulb = new THREE.SphereGeometry(0.09, 10, 6);
    for (const { x, y, axis } of lights) {
      const feu = new THREE.Group();
      feu.add(new THREE.Mesh(pole, metal), new THREE.Mesh(box, metal));
      for (let k = 0; k < 3; k++) {
        const mat = new THREE.MeshBasicMaterial({ color: COLORS[k] });
        for (const side of [-1, 1]) {
          const m = new THREE.Mesh(bulb, mat);
          m.position.set(0, 3.17 - k * 0.27, side * 0.16);
          feu.add(m);
        }
        bulbs3D.push({ axis, k, mat });
      }
      feu.position.set(x / TILE, 0, y / TILE);
      feu.rotation.y = axis === 'h' ? Math.PI / 2 : 0;   // les ampoules regardent les voitures
      group.add(feu);
    }

    // Arrêt : poteau + octogone rouge « STOP » des deux côtés
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const path = (r) => { ctx.beginPath(); octagon(64, 64, r).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); };
    ctx.fillStyle = '#ffffff'; path(62); ctx.fill();
    ctx.fillStyle = '#d62828'; path(55); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('STOP', 64, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5 });
    const plate = new THREE.PlaneGeometry(0.5, 0.5);
    const stopPole = new THREE.CylinderGeometry(0.04, 0.04, 1.7, 8).translate(0, 0.85, 0);   // plus bas que les feux
    for (const { x, y, axis } of stops) {
      const stop = new THREE.Group();
      stop.add(new THREE.Mesh(stopPole, metal));
      for (const side of [0, Math.PI]) {
        const face = new THREE.Mesh(plate, signMat);
        face.position.set(0, 1.75, side ? -0.02 : 0.02);
        face.rotation.y = side;
        stop.add(face);
      }
      stop.position.set(x / TILE, 0, y / TILE);
      stop.rotation.y = axis === 'h' ? Math.PI / 2 : 0;
      group.add(stop);
    }
  });

  // ---------- Les feux changent de couleur ----------
  const tick = () => {
    const now = scene.time.now;
    for (const b of bulbs2D) b.dot.setFillStyle(COLORS[b.k], lightState(b.axis, now) === b.k ? 1 : 0.18);
    for (const b of bulbs3D) b.mat.color.setHex(lightState(b.axis, now) === b.k ? COLORS[b.k] : 0x2a2a2a);
  };
  tick();
  scene.events.on('update', tick);
  scene.events.once('shutdown', () => scene.events.off('update', tick));
}

function octagon(x, y, r) {
  return Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  });
}
