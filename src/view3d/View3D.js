import * as Phaser from 'phaser';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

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

// MODÈLES 3D (.glb ou .fbx) : déposer un fichier dans bibliotheque/modeles3d/, nommé comme le sprite qu'il remplace.
//   cop.glb         → les policiers (sprite « cop »)
//   pedestrian.glb  → tous les piétons (pedestrian1, 2, 3 : les chiffres de fin sont ignorés)
//   pedestrian2.glb → seulement ce piéton-là (le nom exact gagne)
// Ça marche pour n'importe quelle entité (player.glb, car_red.glb…). Sans fichier : on garde le cube.
// Un même fichier peut servir à plusieurs sprites : voir MODEL_ALIASES (chargé une seule fois, cloné pour tous).
// Le modèle est remis à l'échelle tout seul (personnage = 1,8 m de haut, le reste = longueur du sprite),
// posé au sol et centré. Animations : un clip nommé walk/run/marche joue quand ça bouge, idle/repos sinon.
const MODEL_URLS = Object.fromEntries(
  Object.entries(import.meta.glob('../../bibliotheque/modeles3d/*.{glb,fbx}', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => [path.split('/').pop().replace(/\.(glb|fbx)$/i, ''), url]),
);
// sprite (sans chiffres de fin) → fichier modèle à utiliser quand aucun fichier ne porte le nom du sprite
const MODEL_ALIASES = {
  cop: 'avatar',          // bibliotheque/modeles3d/avatar.fbx
  pedestrian: 'avatar',
  player: 'avatar',       // le joueur utilise aussi le modèle avatar (personnalisable au Salon Makeover)
};
// Couleur des vêtements par sprite, pour distinguer les policiers des piétons quand ils partagent un modèle.
// S'applique aux meshes dont le nom contient outfit/shirt/cloth.
const MODEL_OUTFIT_COLORS = {
  cop: 0x3a5bbf,
};
// Modèles sans animation : angle (radians) pour descendre les bras de la T-pose le long du corps.
const ARMS_DOWN = 1.25;
// Direction du « devant » des modèles. La norme glTF regarde vers +Z : Math.PI / 2 le fait regarder là où vise l'entité.
// Si tes personnages marchent de côté ou à reculons, essaie 0, Math.PI ou -Math.PI / 2.
const MODEL_FACING = Math.PI / 2;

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
  // Lumières : seulement pour les modèles .glb (les cubes rétro utilisent des matériaux sans éclairage).
  world.add(new THREE.HemisphereLight(0xffffff, 0x556677, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(0.5, 1, 0.3);
  world.add(sun);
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

  // ---------- Modèles .glb / .fbx : chargés au premier besoin, puis clonés pour chaque entité ----------
  const loaders = { glb: new GLTFLoader(), fbx: new FBXLoader() };
  const models = new Map();   // nom du fichier -> { template, clips } ; null = en chargement ou en erreur

  function modelFor(e, k) {
    const key = e.texture.key;
    const base = key.replace(/\d+$/, '');
    const name = [key, base, MODEL_ALIASES[key], MODEL_ALIASES[base]].find((n) => n && n in MODEL_URLS);
    if (!name) return null;
    if (!models.has(name)) {
      models.set(name, null);
      const url = MODEL_URLS[name];
      const loader = /\.fbx(\?|$)/i.test(url) ? loaders.fbx : loaders.glb;
      loader.load(url, (loaded) => {
        // GLTFLoader donne { scene, animations } ; FBXLoader donne directement l'objet (avec .animations).
        const inner = loaded.scene ?? loaded;
        const animations = loaded.animations ?? [];
        // On emballe le modèle : rotation « devant », mise à l'échelle, pieds au sol et centré.
        inner.rotation.y = MODEL_FACING;
        const template = new THREE.Group().add(inner);
        const size = new THREE.Box3().setFromObject(template).getSize(new THREE.Vector3());
        const scale = k === 'person' ? HEIGHT.person / (size.y || 1) : (e.displayWidth / U) / (size.x || 1);
        template.scale.setScalar(scale);
        const b = new THREE.Box3().setFromObject(template);
        inner.position.set(-(b.min.x + b.max.x) / 2 / scale, -b.min.y / scale, -(b.min.z + b.max.z) / 2 / scale);
        models.set(name, { template, clips: animations });
      }, undefined, (err) => console.warn('Vue 3D : impossible de charger le modèle', name, err));
    }
    return models.get(name);
  }

  function instantiate(model, e) {
    const obj = cloneSkinned(model.template);
    const clip = (re) => model.clips.find((c) => re.test(c.name));
    const walk = clip(/walk|run|marche|course/i) ?? model.clips[0];
    const idle = clip(/idle|repos|stand/i);
    obj.userData = { model, mixer: new THREE.AnimationMixer(obj), walk, idle, playing: null };
    if (!walk) obj.userData.rig = setupRig(obj);   // pas d'animation dans le fichier : marche « maison »
    const color = MODEL_OUTFIT_COLORS[e.texture.key.replace(/\d+$/, '')];
    if (color !== undefined) {
      obj.traverse((o) => {
        if (!o.isMesh || !/outfit|shirt|cloth|chandail|vetement/i.test(o.name)) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
        for (const m of [o.material].flat()) m.color.setHex(color);
      });
    }
    // Salon Makeover : couleurs personnalisées du joueur (peau, cheveux, chandail, pantalons)
    if (e.customColors) applyCustomColors(obj, e.customColors);
    return obj;
  }

  function applyCustomColors(obj, colors) {
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.name.toLowerCase();
      let hex = null;
      if (/hair|cheveu/i.test(n)) hex = colors.hair;
      else if (/body|skin|head|hand|arm|face|peau/i.test(n)) hex = colors.skin;
      else if (/outfit.*top|shirt|top|cloth|chandail|vetement|tshirt/i.test(n)) hex = colors.shirt;
      else if (/outfit.*bottom|pant|bottom|jean|pantalon/i.test(n)) hex = colors.pants;
      else if (/shoe|boot|foot|chaussure|soulier/i.test(n)) hex = colors.shoes;
      if (hex == null) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      for (const m of [o.material].flat()) m.color.setHex(hex);
    });
  }

  // ---------- Marche procédurale (modèles sans animation, squelette au nommage Mixamo) ----------
  // On fait tourner les os autour des axes du CORPS (gauche-droite, avant-arrière), exprimés dans l'espace
  // du parent de chaque os : ça marche peu importe comment les os sont orientés dans le fichier.
  const RIG_BONES = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm'];
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

  function setupRig(obj) {
    const bones = {};
    obj.traverse((o) => { if (o.isBone && RIG_BONES.includes(o.name) && !bones[o.name]) bones[o.name] = o; });   // 1er = le vrai os (les doublons sont des os d'aide)
    if (RIG_BONES.some((n) => !bones[n])) return null;
    const inner = obj.children[0];   // le modèle tel que chargé : il regarde vers +Z, sa gauche est +X
    obj.updateMatrixWorld(true);
    const toInner = inner.getWorldQuaternion(new THREE.Quaternion()).invert();
    const rig = { phase: Math.random() * 6, amount: 0 };
    for (const n of RIG_BONES) {
      const b = bones[n];
      const parentToInner = toInner.clone().multiply(b.parent.getWorldQuaternion(new THREE.Quaternion())).invert();
      rig[n] = {
        bone: b,
        rest: b.quaternion.clone(),
        side: new THREE.Vector3(1, 0, 0).applyQuaternion(parentToInner),    // axe gauche-droite du corps
        depth: new THREE.Vector3(0, 0, 1).applyQuaternion(parentToInner),   // axe avant-arrière du corps
      };
    }
    return rig;
  }

  // Tourne l'os depuis sa pose de repos : d'abord autour de l'axe avant-arrière, puis gauche-droite.
  function pose(r, sideAngle, depthAngle = 0) {
    r.bone.quaternion.copy(r.rest)
      .premultiply(qa.setFromAxisAngle(r.depth, depthAngle))
      .premultiply(qb.setFromAxisAngle(r.side, sideAngle));
  }

  function walkCycle(rig, speed, dt) {
    const target = Phaser.Math.Clamp(speed / 120, 0, 1);                  // 60 px/s = marche, 180 = course
    rig.amount += (target - rig.amount) * Math.min(1, dt * 8);           // démarre et s'arrête en douceur
    rig.phase += dt * (speed / U) * 4.2;                                  // ~1,5 m par pas complet
    const swing = Math.sin(rig.phase) * 0.55 * rig.amount;
    const knee = (s) => Math.max(0, s) * 1.1 * rig.amount;                // le genou plie quand la jambe revient
    pose(rig.LeftUpLeg, -swing);
    pose(rig.RightUpLeg, swing);
    pose(rig.LeftLeg, knee(-Math.cos(rig.phase)));
    pose(rig.RightLeg, knee(Math.cos(rig.phase)));
    // bras baissés le long du corps (fini la T-pose), et balancés à l'opposé des jambes
    pose(rig.LeftArm, swing * 0.8, -ARMS_DOWN);
    pose(rig.RightArm, -swing * 0.8, ARMS_DOWN);
  }

  function animate(mesh, e, dt) {
    const u = mesh.userData;
    if (u.rig) return walkCycle(u.rig, e.body ? e.body.velocity.length() : 0, dt);
    if (!u.walk) return;
    const speed = e.body ? e.body.velocity.length() : 0;
    const want = speed > 5 ? u.walk : (u.idle ?? u.walk);
    if (u.playing !== want) {
      const next = u.mixer.clipAction(want).reset().play();
      if (u.playing) u.mixer.clipAction(u.playing).crossFadeTo(next, 0.2, false);
      u.playing = want;
    }
    // marche plus vite quand on court (piéton qui fuit), figée si pas de clip « repos »
    u.mixer.timeScale = want === u.walk ? (speed > 5 ? Phaser.Math.Clamp(speed / 100, 0.6, 3) : 0) : 1;
    u.mixer.update(dt);
  }

  function syncEntities(scene, time, dt) {
    const seen = new Set();
    for (const e of scene.entities.getChildren()) {
      if (!e.active || !e.texture) continue;
      seen.add(e);
      const k = kind(e);
      const model = modelFor(e, k);
      let mesh = meshes.get(e);
      // Recréer le mesh si le modèle change OU si les couleurs personnalisées changent
      const colorKey = e.customColors ? JSON.stringify(e.customColors) : '';
      if (mesh && ((mesh.userData.model ?? null) !== model || mesh.userData.colorKey !== colorKey)) { world.remove(mesh); mesh = null; }
      if (!mesh) {
        mesh = model ? instantiate(model, e) : new THREE.Mesh();
        mesh.userData.colorKey = colorKey;
        world.add(mesh);
        meshes.set(e, mesh);
      }
      if (model) animate(mesh, e, dt);
      else {
        mesh.geometry = box(e.displayWidth / U, HEIGHT[k], e.displayHeight / U);
        mesh.material = boxMaterials(e.texture.key, e.tintTopLeft ?? 0xffffff);
      }
      const lift = k === 'bullet' ? 1.1 : k === 'item' ? 0.25 + 0.1 * Math.sin(time * 3 + e.x) : 0;
      mesh.position.set(e.x / U, lift, e.y / U);
      mesh.rotation.y = k === 'item' ? time * 1.5 : -e.rotation;
      mesh.visible = e.visible && !(e === scene.player && !scene.player.car && !scene.player.customColors);   // visible si personnalisé au salon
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
    } else if (p.customColors) {
      // Troisième personne quand le joueur est personnalisé (visible)
      camera.position.set(p.x / U - cos * 3, 2.2, p.y / U - sin * 3);
      look.set(p.x / U + cos * 2, 1.2, p.y / U + sin * 2);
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
  // refusé si la page n'a pas le focus (ou si Échap vient d'être pressé) : pas grave, un clic réessaie
  const lockMouse = () => Promise.resolve(game.canvas.requestPointerLock()).catch(() => {});
  game.canvas.addEventListener('mousedown', () => { if (state.on && !locked()) lockMouse(); });

  // window.view3d : accessible dans la console (F12) pour déboguer la vue 3D, comme window.game
  window.view3d = { state, world, camera, models, meshes, THREE };

  function toggle() {
    if (!state.scene?.player) return;
    state.on = !state.on;
    canvas.style.display = overlay.style.display = state.on ? 'block' : 'none';
    if (state.on) {
      state.yaw = state.scene.player.rotation;
      state.pitch = 0;
      lockMouse();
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
    const dt = scene.physics.world.isPaused ? 0 : Math.min(game.loop.delta / 1000, 0.1);   // animations figées en pause
    fit();
    syncEntities(scene, time, dt);
    placeCamera(scene, time);
    renderer.render(world, camera);
  });
}
