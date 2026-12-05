import * as THREE from 'three';
import SKY_URL from '../../bibliotheque/charles/newSky.jpg?url';

// Ciel de la vue 3D (touche 3) : la photo bibliotheque/charles/newSky.jpg, collée dans un dôme autour de la caméra.
// Branché dans src/view3d/View3D.js par UNE ligne marquée [CHARLES CIEL].
//
// Le dôme suit la caméra (on ne s'en approche jamais) mais ne tourne pas avec elle : c'est un vrai ciel.
// La photo est répétée SKY_REPEAT fois autour de l'horizon ; le haut de l'image est au zénith.
// Le brouillard et le fond prennent la couleur moyenne de la photo, pour que les bâtiments au loin s'y fondent.

const SKY_RADIUS = 90;               // < far de la caméra (100), sinon le dôme est coupé
const SKY_REPEAT = 2;                // nombre de photos sur le tour de l'horizon (2 ≈ proportions de la photo)
const SKY_DROP = 0.08 * Math.PI;     // le bas de la photo descend un peu sous l'horizon (caché par le brouillard)

export function installCharlesSky(world) {
  const tex = new THREE.TextureLoader().load(SKY_URL, (t) => {
    const color = averageColor(t.image);
    world.background = color;
    if (world.fog) world.fog.color.copy(color);
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(-SKY_REPEAT, 1);   // négatif : vue de l'intérieur de la sphère, la photo serait en miroir

  const geo = new THREE.SphereGeometry(SKY_RADIUS, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2 + SKY_DROP);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -1000;       // dessiné en premier, derrière tout
  sky.frustumCulled = false;
  // Suit la caméra juste avant d'être dessiné (appelé avant le calcul de sa matrice de vue).
  sky.onBeforeRender = (renderer, scene, camera) => {
    sky.position.setFromMatrixPosition(camera.matrixWorld);
    sky.updateMatrixWorld();
  };
  world.add(sky);
  return sky;
}

function averageColor(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, 16, 16);
  const px = ctx.getImageData(0, 0, 16, 16).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
  const n = px.length / 4;
  return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
}
