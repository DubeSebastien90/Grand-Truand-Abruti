// Ajoute du décor dans la vue 3D (window.view3d, créé par src/view3d/View3D.js).
// fn(THREE, world, group, px) reçoit un groupe vide, nommé `name`, déjà ajouté au monde 3D,
// et px(pixels) qui convertit une position ou une taille 2D (en pixels) en mètres 3D.
// Toujours passer par px() : l'échelle de la vue 3D (U, pixels par mètre) peut changer.
// Une partie recommencée (R) remplace l'ancien groupe du même nom.
export default function with3D(scene, name, fn) {
  const v = window.view3d;
  if (!v) return scene.time.delayedCall(200, () => with3D(scene, name, fn));   // la vue 3D n'est pas encore prête
  const { THREE, world } = v;
  const U = v.U ?? 64;   // ancienne View3D sans U : 64 px par mètre
  world.remove(world.getObjectByName(name));
  const group = new THREE.Group();
  group.name = name;
  world.add(group);
  fn(THREE, world, group, (pixels) => pixels / U);
}
