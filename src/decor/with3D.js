// Ajoute du décor dans la vue 3D (window.view3d, créé par src/view3d/View3D.js) sans modifier View3D.js.
// fn(THREE, world, group) reçoit un groupe vide, nommé `name`, déjà ajouté au monde 3D.
// Une partie recommencée (R) remplace l'ancien groupe du même nom.
export default function with3D(scene, name, fn) {
  const v = window.view3d;
  if (!v) return scene.time.delayedCall(200, () => with3D(scene, name, fn));   // la vue 3D n'est pas encore prête
  const { THREE, world } = v;
  world.remove(world.getObjectByName(name));
  const group = new THREE.Group();
  group.name = name;
  world.add(group);
  fn(THREE, world, group);
}
