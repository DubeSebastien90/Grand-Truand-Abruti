import * as THREE from 'three';
import { IDX, H } from '../gonflable/StickFigure.js';

// VUE 3D : applique les bonhommes gonflables du module src/gonflable/ (2D) au squelette des avatars 3D.
//
// Le module gonflable simule chaque personnage avec 18 points mous, vus DE CÔTÉ :
// x = avant/arrière (selon stick.facing, ±1), y = haut/bas. Chaque segment (hanche→genou, poitrine→main…)
// donne donc une direction dans le plan du corps. Ici, on oriente l'os 3D correspondant dans cette
// direction (on « vise » l'os vers son point d'arrivée). Comme on part toujours de la pose de repos,
// ça marche peu importe comment les os sont orientés dans le fichier.
// La simulation 2D est plate : on ajoute un écart sur le côté (bras et jambes) et un peu de
// tortillement hors du plan pour que ça gigote aussi en 3D.
//
// Lecture seule : on ne modifie RIEN dans le module gonflable.
// Ce qu'on lit (si ça change au merge, adapter ici) :
//   StickFigure.js : IDX (index des 18 points), H (hauteur du bonhomme en px), stick.body.pts, stick.facing, stick.floorY
//   Ragdoll.js     : live (liste des cadavres), ragdoll.body.pts, .facing, .floorY, .alive, .puddleSize, .gfx.alpha
// Squelette attendu : nommage Mixamo (Hips, Spine, Spine1, Spine2, Neck, Head, LeftArm, LeftForeArm…).

export const STICK_TO_M = 1.8 / H;   // 1 px du bonhomme 2D (H = 56 px de haut) → mètres (avatar de 1,8 m ; × PERSON_SCALE dans View3D.js)

// [os à orienter, os enfant (donne l'axe de l'os), point 2D de départ, point 2D d'arrivée, écart sur le côté]
// Côté : + = gauche du personnage. L'ordre compte : parents avant enfants.
const SEGMENTS = [
  ['Hips', 'Spine', IDX.hips, IDX.spine[1], 0],
  ['Spine', 'Spine1', IDX.hips, IDX.spine[0], 0],
  ['Spine1', 'Spine2', IDX.spine[0], IDX.spine[1], 0],
  ['Spine2', 'Neck', IDX.spine[1], IDX.chest, 0],
  ['Neck', 'Head', IDX.chest, IDX.neck, 0],
  ['Head', 'HeadTop_End', IDX.neck, IDX.head, 0],
  ['LeftArm', 'LeftForeArm', IDX.chest, IDX.armL[1], 0.45],
  ['LeftForeArm', 'LeftHand', IDX.armL[1], IDX.armL[3], 0.25],
  ['RightArm', 'RightForeArm', IDX.chest, IDX.armR[1], -0.45],
  ['RightForeArm', 'RightHand', IDX.armR[1], IDX.armR[3], -0.25],
  ['LeftUpLeg', 'LeftLeg', IDX.hips, IDX.kneeL, 0.12],
  ['LeftLeg', 'LeftFoot', IDX.kneeL, IDX.footL, 0.05],
  ['RightUpLeg', 'RightLeg', IDX.hips, IDX.kneeR, -0.12],
  ['RightLeg', 'RightFoot', IDX.kneeR, IDX.footR, -0.05],
];
const TWIST = 0.6;   // tortillement hors du plan (bras surtout), en fraction de l'écart sur le côté
// Fidélité au 2D, par partie du corps : 1 = copie exacte du bonhomme 2D, 0 = reste droit.
// Un tube gonflable qui s'écrase, c'est drôle ; un humain réaliste plié en deux, ça a l'air cassé :
// la colonne suit donc le 2D à moitié. Mettre 1 pour le chaos total.
const FOLLOW = { spine: 0.55, arms: 1, legs: 1 };
const PART = { Hips: 'spine', Spine: 'spine', Spine1: 'spine', Spine2: 'spine', Neck: 'spine', Head: 'spine' };
const UP = new THREE.Vector3(0, 1, 0);

// Premier os de ce nom sous root (le premier rencontré = le vrai os ; les doublons sont des os d'aide).
function findBone(root, name) {
  let found = null;
  root.traverse((o) => { if (!found && o !== root && o.isBone && o.name === name) found = o; });
  return found;
}

// À appeler une fois par avatar (obj = clone du modèle, à l'origine, sans rotation).
// Renvoie null si le squelette n'a pas les bons os.
// size : taille des personnages par rapport à 1,8 m (PERSON_SCALE de View3D.js), pour le fusil.
export function setupGonflable(obj, size = 1) {
  const inner = obj.children[0];   // le modèle chargé : il regarde vers +Z, sa gauche est +X
  obj.updateMatrixWorld(true);
  const list = [];
  for (const [name, childName, a, b, side] of SEGMENTS) {
    const bone = findBone(inner, name);
    const child = bone && findBone(bone, childName);
    if (!bone || !child) return null;
    const axis = bone.worldToLocal(child.getWorldPosition(new THREE.Vector3())).normalize();
    if (!(axis.lengthSq() > 0.5)) return null;
    const part = PART[name] ?? (name.includes('Leg') ? 'legs' : 'arms');
    // le bras droit (et l'avant-bras) visent devant quand le personnage tient un fusil
    const aim = name === 'RightArm' ? GUN_ARM : name === 'RightForeArm' ? GUN_FOREARM : null;
    list.push({ bone, axis, rest: bone.quaternion.clone(), a, b, side, follow: FOLLOW[part], spine: part === 'spine', aim });
  }
  const hipY = list[0].bone.getWorldPosition(new THREE.Vector3()).y - obj.position.y;   // hauteur des hanches au repos
  const hand = findBone(inner, 'RightHand');
  const handScale = hand ? hand.getWorldScale(new THREE.Vector3()).x : 1;   // pour garder le fusil en mètres
  return { inner, list, hipY, hand, handScale, size, gun: null, seed: Math.random() * 100 };
}

// ---------- Le fusil (comme en 2D : StickFigure dessine un pistolet dans la main droite, pointé vers la visée) ----------
// Espace du modèle : +X gauche, +Y haut, +Z avant. Le bras droit est du côté -X.
const GUN_ARM = new THREE.Vector3(0.2, -0.3, 1).normalize();      // bras : devant, un peu vers le centre et vers le bas
const GUN_FOREARM = new THREE.Vector3(0.3, 0.05, 1).normalize();  // avant-bras : à l'horizontale, vers le centre
const GUN_WOBBLE = 0.2;                                           // part du gigotage 2D gardée dans le bras qui vise
const GUN_GRIP = new THREE.Vector3(0, -0.02, 0.07);              // poignée par rapport au poignet (m, espace du modèle)
const gunMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.6 });
const gunParts = [   // [largeur, hauteur, longueur, x, y, z] en mètres ; origine = la main, canon vers +Z
  [0.035, 0.04, 0.2, 0, 0.035, 0.05],     // glissière + canon
  [0.03, 0.1, 0.045, 0, -0.02, -0.02],    // poignée
  [0.012, 0.012, 0.03, 0, 0.06, 0.13],    // guidon
].map(([w, h, l, x, y, z]) => new THREE.BoxGeometry(w, h, l).translate(x, y, z));

function makeGun() {
  const gun = new THREE.Group();
  for (const g of gunParts) gun.add(new THREE.Mesh(g, gunMaterial));
  return gun;
}

// Montre ou cache le fusil dans la main droite (créé au premier besoin).
export function holdGun(rig, show) {
  if (!rig.hand) return;
  if (show && !rig.gun) rig.hand.add(rig.gun = makeGun());
  if (rig.gun) rig.gun.visible = show;
}

const ID = new THREE.Quaternion();
const target = new THREE.Vector3(), cur = new THREE.Vector3();
const qd = new THREE.Quaternion(), restInner = new THREE.Quaternion(), tmp = new THREE.Quaternion();

// Oriente les os selon les points 2D. pts : les 18 points ; facing : ±1 ; time : secondes.
// Les cadavres (rig.lying = true) copient le 2D exactement : ils doivent pouvoir être couchés.
export function poseFromPoints(rig, pts, facing, time, twist = 1) {
  // orientation de chaque os dans l'espace du modèle chargé, calculée au besoin (et mise à jour en cours de route)
  const memo = new Map();
  const innerQ = (o) => {
    if (o === rig.inner || !o) return ID;
    let q = memo.get(o);
    if (!q) { q = innerQ(o.parent).clone().multiply(o.quaternion); memo.set(o, q); }
    return q;
  };
  for (const s of rig.list) {
    const A = pts[s.a], B = pts[s.b];
    const fwd = (B.x - A.x) * facing, up = -(B.y - A.y);   // 2D vue de côté → avant / haut
    const len = Math.hypot(fwd, up);
    if (len < 0.5) continue;
    const wob = 1 + Math.sin(time * 5.3 + rig.seed + s.a * 1.7) * TWIST * twist;
    target.set(s.side * wob * len, up, fwd).normalize();  // espace du modèle : +X gauche, +Y haut, +Z avant
    if (s.spine && s.follow < 1 && !rig.lying) target.lerp(UP, 1 - s.follow).normalize();   // colonne : à mi-chemin vers « debout »
    if (s.aim && rig.gun?.visible) target.lerp(s.aim, 1 - GUN_WOBBLE).normalize();      // fusil : le bras vise devant
    const parentQ = innerQ(s.bone.parent);
    restInner.copy(parentQ).multiply(s.rest);
    cur.copy(s.axis).applyQuaternion(restInner);
    qd.setFromUnitVectors(cur, target);
    const newInner = qd.clone().multiply(restInner);
    s.bone.quaternion.copy(tmp.copy(parentQ).invert().multiply(newInner));
    memo.set(s.bone, newInner);
  }
  // Le fusil pointe toujours droit devant le modèle (= la visée molle du module), peu importe l'angle du poignet :
  // on annule la rotation de la main, puis on place la poignée un peu au-delà du poignet.
  if (rig.gun?.visible) {
    const toHand = innerQ(rig.hand).clone().invert();
    rig.gun.quaternion.copy(toHand);
    rig.gun.scale.setScalar(rig.size / rig.handScale);
    rig.gun.position.copy(GUN_GRIP).applyQuaternion(toHand).multiplyScalar(rig.size / rig.handScale);
  }
}

// Rebond des hanches (m) d'un bonhomme vivant : de combien ses hanches 2D sont au-dessus de leur hauteur de repos.
export function hipBounce(stick) {
  return (stick.floorY - H * 0.4 - stick.body.pts[IDX.hips].y) * STICK_TO_M;
}

// Hauteur (m) des hanches d'un cadavre au-dessus du sol.
export function corpseHipHeight(ragdoll) {
  return (ragdoll.floorY - ragdoll.body.pts[IDX.hips].y) * STICK_TO_M;
}

export { IDX, H };
