import * as Phaser from 'phaser';
import * as THREE from 'three';

// VUE 3D (touche 3) : une deuxième façon de regarder le même monde.
// Le jeu 2D tourne exactement comme avant ; ce module lit les positions à chaque image
// et redessine tout en cubes texturés avec Three.js, dans un canvas placé SOUS celui de Phaser
// (le HUD et la minimap restent donc par-dessus).
// En mode 3D, il traduit aussi les contrôles :
//   - la souris (verrouillée) tourne la tête ; le « curseur » est toujours 3 m devant soi ;
//   - WASD devient relatif au regard (W = avancer là où on regarde).
// Aucun fichier du jeu n'est modifié : tout passe par des événements de Phaser.
//
// CE QUE CE MODULE LIT DANS LE JEU EXISTANT (si un merge change un de ces points, la 3D peut casser) :
//   GameScene.js : scène nommée 'game' ; scene.player, scene.entities, scene.keys (W, A, S, D),
//                  scene.started, scene.dead ; tuiles de décor posées avec setDepth(-10), murs marqués isWall.
//   Player.js    : vise avec activePointer.positionToCamera(...) ; player.car = la voiture conduite ; player.speed.
//   Car.js       : les voitures ont une propriété « driver » (sert à les reconnaître).
//   Bullet.js    : les balles ont une propriété « owner » (sert à les reconnaître).
//   Entity.js    : x, y, rotation, texture, displayWidth/Height, solid, visible, tintTopLeft.
// Fichiers existants modifiés pour la 3D : src/main.js et vite.config.js (lignes marquées [VUE 3D]),
// package.json (dépendance « three »).

const U = 64;               // pixels par mètre (1 tuile = 1 m)
const EYE = 1.6;            // hauteur des yeux
const AIM = 3 * U;          // distance du faux curseur
const SENS = 0.0025;        // sensibilité de la souris
const WALL_H = 3;           // hauteur des bâtiments
const SKY = 0x87b5e0;
const SHADE = [0.8, 0.8, 1, 0.5, 0.65, 0.65];   // faces +x -x +y -y +z -z : éclairage « rétro » sans lumière
const FLAT_WALLS = new Set(['water']);          // murs dessinés à plat (on ne marche pas dessus, mais ce n'est pas un bâtiment)

export default function installView3D(game) {
  if (!game.isBooted) return game.events.once('ready', () => setup(game));
  setup(game);
}

function setup(game) {
  const state = { on: false, yaw: 0, pitch: 0, scene: null, player: null };

  // ---------- Canvas Three.js, collé sous le canvas de Phaser ----------
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;z-index:0;display:none;image-rendering:pixelated';
  document.body.appendChild(canvas);
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;z-index:2;display:none;pointer-events:none;font:14px monospace;color:#fff;text-shadow:0 0 3px #000';
  overlay.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 3px #000"></div>'
    + '<div style="position:absolute;left:12px;bottom:10px">VUE 3D · 3 : retour en 2D · clic : capturer la souris</div>';
  document.body.appendChild(overlay);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const world = new THREE.Scene();
  world.background = new THREE.Color(SKY);
  world.fog = new THREE.Fog(SKY, 10, 30);
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 100);
  let statics = null;                 // sol + murs (reconstruits à chaque partie)
  const meshes = new Map();           // entité Phaser -> mesh Three
  const textures = new Map();         // clé d'image -> texture
  const materials = new Map();        // clé d'image + teinte -> 6 matériaux
  const boxes = new Map();            // dimensions -> géométrie

  // ---------- Textures : on réutilise les images déjà chargées par Phaser ----------
  // Les pixels transparents du sprite sont remplis par sa couleur moyenne, pour faire un vrai cube plein.
  function texture(key) {
    if (textures.has(key)) return textures.get(key);
    const img = state.scene.textures.get(key).getSourceImage();
    const c = document.createElement('canvas');
    c.width = img.width || 1;
    c.height = img.height || 1;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    n = Math.max(n, 1);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = 'rgb(' + [r / n, g / n, b / n].map(Math.round).join(',') + ')';
    ctx.fillRect(0, 0, c.width, c.height);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.set(key, tex);
    return tex;
  }

  function boxMaterials(key, tint = 0xffffff) {
    const id = key + '|' + tint;
    if (!materials.has(id)) {
      const map = texture(key);
      materials.set(id, SHADE.map((s) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(tint).multiplyScalar(s) })));
    }
    return materials.get(id);
  }

  function box(w, h, d) {
    const id = [w, h, d].map((v) => v.toFixed(2)).join('x');
    if (!boxes.has(id)) boxes.set(id, new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
    return boxes.get(id);
  }

  // ---------- Décor : on relit les tuiles posées par GameScene.buildMap ----------
  function buildStatics(scene) {
    if (statics) {
      world.remove(statics);
      statics.traverse((o) => o.isInstancedMesh && o.dispose());
    }
    statics = new THREE.Group();
    const groups = new Map();
    for (const o of scene.children.list) {
      if (o.depth !== -10 || !o.texture) continue;
      const key = o.texture.key;
      const tall = o.isWall && !FLAT_WALLS.has(key);
      const id = (tall ? 'wall:' : 'floor:') + key;
      if (!groups.has(id)) groups.set(id, { key, tall, size: o.displayWidth / U, list: [] });
      groups.get(id).list.push(o);
    }
    const m = new THREE.Matrix4();
    for (const { key, tall, size, list } of groups.values()) {
      const geo = tall
        ? box(size, WALL_H, size)
        : new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
      const mat = tall ? boxMaterials(key) : boxMaterials(key)[2];
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((o, i) => inst.setMatrixAt(i, m.makeTranslation(o.x / U, 0, o.y / U)));
      statics.add(inst);
    }
    world.add(statics);
  }

  // ---------- Entités : une boîte par entité, synchronisée à chaque image ----------
  // Bullet a « owner », Car a « driver » ; le reste : solide = personnage, sinon objet à ramasser.
  const kind = (e) => ('owner' in e ? 'bullet' : 'driver' in e ? 'car' : e.solid ? 'person' : 'item');
  const HEIGHT = { bullet: 0.12, car: 1.1, person: 1.8, item: 0.35 };

  function syncEntities(scene, time) {
    const seen = new Set();
    for (const e of scene.entities.getChildren()) {
      if (!e.active || !e.texture) continue;
      seen.add(e);
      const k = kind(e);
      const geo = box(e.displayWidth / U, HEIGHT[k], e.displayHeight / U);
      const mat = boxMaterials(e.texture.key, e.tintTopLeft ?? 0xffffff);
      let mesh = meshes.get(e);
      if (!mesh) { mesh = new THREE.Mesh(geo, mat); world.add(mesh); meshes.set(e, mesh); }
      mesh.geometry = geo;
      mesh.material = mat;
      const lift = k === 'bullet' ? 1.1 : k === 'item' ? 0.25 + 0.1 * Math.sin(time * 3 + e.x) : 0;
      mesh.position.set(e.x / U, lift, e.y / U);
      mesh.rotation.y = k === 'item' ? time * 1.5 : -e.rotation;
      mesh.visible = e.visible && !(e === scene.player && !scene.player.car);   // pas de cube dans ma propre tête
    }
    for (const [e, mesh] of meshes) if (!seen.has(e)) { world.remove(mesh); meshes.delete(e); }
  }

  // ---------- Caméra ----------
  const look = new THREE.Vector3();
  function placeCamera(scene, time) {
    const p = scene.player;
    if (p.car) state.yaw = p.car.rotation;   // en voiture, on regarde où va la voiture
    const cos = Math.cos(state.yaw), sin = Math.sin(state.yaw);
    if (p.car) {
      camera.position.set(p.car.x / U - cos * 4, 2.4, p.car.y / U - sin * 4);
      look.set(p.car.x / U + cos * 4, 0.8, p.car.y / U + sin * 4);
    } else {
      const eye = scene.dead ? 0.3 : EYE;
      camera.position.set(p.x / U, eye, p.y / U);
      const cp = Math.cos(state.pitch);
      look.set(p.x / U + cos * cp, eye + Math.sin(state.pitch), p.y / U + sin * cp);
    }
    if (scene.cameras.main.shakeEffect?.isRunning) {
      camera.position.x += (Math.random() - 0.5) * 0.08;
      camera.position.y += (Math.random() - 0.5) * 0.08;
    }
    camera.lookAt(look);
    camera.rotation.z += scene.dead ? 0.6 : 0;
  }

  // ---------- Taille : le canvas 3D épouse celui de Phaser (Scale.FIT) ----------
  let lastRect = '';
  function fit() {
    const r = game.canvas.getBoundingClientRect();
    const id = [r.left, r.top, r.width, r.height].join();
    if (id === lastRect) return;
    lastRect = id;
    for (const el of [canvas, overlay]) Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }

  // ---------- Faux contrôles 2D ----------
  function bindScene(scene) {
    state.scene = scene;
    // WASD relatif au regard : on réécrit la vitesse choisie par Player.onUpdate (appliquée à l'image suivante).
    scene.events.on('postupdate', () => {
      const p = scene.player;
      if (!state.on || !scene.started || scene.dead || !p?.active || p.car || !p.body?.enable) return;
      const k = scene.keys;
      const f = k.W.isDown - k.S.isDown, s = k.D.isDown - k.A.isDown;
      const dir = new Phaser.Math.Vector2(
        Math.cos(state.yaw) * f - Math.sin(state.yaw) * s,
        Math.sin(state.yaw) * f + Math.cos(state.yaw) * s,
      ).normalize();
      p.body.setVelocity(dir.x * p.speed, dir.y * p.speed);
    });
  }

  function patchPointer() {
    // Player vise activePointer.positionToCamera(...) : en 3D, ce point est 3 m devant le regard.
    const pointer = game.input.activePointer;
    const original = pointer.positionToCamera.bind(pointer);
    pointer.positionToCamera = (cam, out) => {
      const p = state.scene?.player;
      if (!state.on || !p) return original(cam, out);
      out = out ?? new Phaser.Math.Vector2();
      out.x = p.x + Math.cos(state.yaw) * AIM;
      out.y = p.y + Math.sin(state.yaw) * AIM;
      return out;
    };
  }

  const locked = () => document.pointerLockElement === game.canvas;
  document.addEventListener('mousemove', (ev) => {
    if (!state.on || !locked()) return;
    state.yaw += ev.movementX * SENS;
    state.pitch = Phaser.Math.Clamp(state.pitch - ev.movementY * SENS, -1.2, 1.2);
  });
  game.canvas.addEventListener('mousedown', () => { if (state.on && !locked()) game.canvas.requestPointerLock(); });

  function toggle() {
    if (!state.scene?.player) return;
    state.on = !state.on;
    canvas.style.display = overlay.style.display = state.on ? 'block' : 'none';
    if (state.on) {
      state.yaw = state.scene.player.rotation;
      state.pitch = 0;
      game.canvas.requestPointerLock();
    } else if (locked()) {
      document.exitPointerLock();
    }
  }
  window.addEventListener('keydown', (ev) => {
    if (ev.code !== 'Digit3' && ev.code !== 'Numpad3') return;
    ev.preventDefault();
    toggle();
  });

  // ---------- Boucle : juste après chaque rendu de Phaser ----------
  game.canvas.style.position = 'relative';
  game.canvas.style.zIndex = '1';
  game.events.on('postrender', () => {
    const scene = game.scene.getScene('game');
    if (!scene?.sys.settings.active || !scene.player) return;
    if (state.scene !== scene) { bindScene(scene); patchPointer(); }
    // alpha 0 (et non setVisible) : une caméra invisible n'est plus mise à jour, son shake ne finirait jamais.
    // Une partie recommencée recrée la caméra : on le redit à chaque image.
    scene.cameras.main.setAlpha(state.on ? 0 : 1);
    if (!state.on) return;
    if (state.player !== scene.player) {          // nouvelle partie (R) : nouveau décor
      state.player = scene.player;
      buildStatics(scene);
    }
    const time = scene.time.now / 1000;
    fit();
    syncEntities(scene, time);
    placeCamera(scene, time);
    renderer.render(world, camera);
  });
}
