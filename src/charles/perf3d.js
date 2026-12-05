// =====================================================================================
//  src/charles/perf3d.js : optimisation de la vue 3D (chargé par src/charles/perf.js)
// =====================================================================================
//
//  FUSION DES DÉCORS FIXES : les décors 3D ajoutés avec src/decor/with3D.js (jardin, lampadaires, pots
//  du salon, feux et arrêts) font plus de 1000 petits meshes, donc plus de 1000 appels de dessin par image.
//  Dans chacun de ces groupes, les meshes qui partagent un matériau sont fusionnés en UN seul mesh
//  (même apparence ; les matériaux restent les mêmes objets, donc les feux qui changent de couleur
//  en modifiant leur matériau marchent encore).
//
//  Seuls les groupes de MERGE_GROUPS sont touchés : un nouveau décor qui BOUGE ses meshes ne doit pas y être.
//  Aucun fichier existant n'est modifié : on lit window.view3d.world (créé par src/view3d/View3D.js).
// =====================================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// noms des groupes créés par with3D(scene, nom, …) dont les meshes ne bougent jamais
const MERGE_GROUPS = ['jardin', 'lampadaires', 'pots-salon', 'feux-et-arrets'];
const CHECK_MS = 500;   // un groupe peut arriver en retard (with3D attend que la vue 3D soit prête)

// Les attributs doivent être les mêmes pour fusionner (ex. : pas de mélange avec / sans uv).
const signature = (geo) => Object.keys(geo.attributes).sort().join(',') + (geo.index ? '|i' : '|n');

function mergeGroup(group) {
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();
  const buckets = new Map();   // matériau + signature -> [{ mesh, geo }]
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || Array.isArray(o.material)) return;
    if (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) return;
    const id = o.material.uuid + '#' + signature(o.geometry) + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    if (!buckets.has(id)) buckets.set(id, []);
    buckets.get(id).push(o);
  });
  let before = 0, after = 0;
  for (const meshes of buckets.values()) {
    before += meshes.length;
    if (meshes.length < 2) { after += meshes.length; continue; }
    const geos = meshes.map((m) => m.geometry.clone().applyMatrix4(toGroup.clone().multiply(m.matrixWorld)));
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) { after += meshes.length; continue; }   // incompatibles : on laisse tel quel
    const m0 = meshes[0];
    const mesh = new THREE.Mesh(merged, m0.material);
    mesh.castShadow = m0.castShadow;
    mesh.receiveShadow = m0.receiveShadow;
    mesh.renderOrder = m0.renderOrder;
    group.add(mesh);
    for (const m of meshes) m.removeFromParent();
    after++;
  }
  // groupes vides laissés par les meshes déplacés (ex. : un Group par lampadaire)
  const empty = [];
  group.traverse((o) => { if (o !== group && !o.isMesh && o.children.length === 0) empty.push(o); });
  empty.forEach((o) => o.removeFromParent());
  group.userData.perfMerged = { before, after };
}

// À chaque partie : surveille l'arrivée des groupes de décor, et les fusionne une fois.
export default function installPerf3D(scene) {
  const check = () => {
    const world = window.view3d?.world;
    if (!world) return;
    for (const child of world.children) {
      if (!MERGE_GROUPS.includes(child.name) || child.userData.perfMerged) continue;
      try { mergeGroup(child); } catch (err) { console.warn('perf3d : fusion impossible', child.name, err); child.userData.perfMerged = { error: true }; }
    }
  };
  const timer = scene.time.addEvent({ delay: CHECK_MS, loop: true, callback: check });
  scene.events.once('shutdown', () => timer.remove());
}

export function stats3D() {
  const world = window.view3d?.world;
  return Object.fromEntries((world?.children ?? []).filter((c) => c.userData.perfMerged).map((c) => [c.name, c.userData.perfMerged]));
}
