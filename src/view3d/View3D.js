import * as Phaser from 'phaser';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import SalonSign from '../entities/SalonSign.js';
import makeSalonSign3D from './SalonSign3D.js';
import * as RagdollModule from '../gonflable/Ragdoll.js';   // RagdollModule.live : cadavres du module gonflable
import { setupGonflable, poseFromPoints, holdGun, hipBounce, corpseHipHeight, H as STICK_H } from './Gonflable3D.js';
import { CHARLES_MODEL_URLS, CHARLES_MODEL_ALIASES, prepareCharlesModel } from '../charles/modeles3d.js';   // [CHARLES 3D] 1/3
import { installCharlesSky } from '../charles/ciel3d.js';   // [CHARLES CIEL] 1/2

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
//   SalonSign.js : enseigne redessinée par SalonSign3D.js (même taille, position, couleurs et texte).
//   gonflable/   : e.gonflable.stick (points du bonhomme), e.gonflable.heading (visée molle), Ragdoll.live
//                  (cadavres) → voir Gonflable3D.js. Sans le module, les avatars gardent la marche « maison ».
//   Player.js    : le joueur bouge avec body.setVelocity(...) (enveloppé en 3D pour que W = devant).
// Fichiers existants modifiés pour la 3D : src/main.js, vite.config.js et src/gonflable/Ragdoll.js (lignes marquées [VUE 3D]),
// package.json (dépendance « three »).

// Pixels par mètre. Le jeu 2D dessine un bonhomme d'environ 1 tuile de haut (H = 56 px) : 1 tuile ≈ 1,8 m.
// Avec 1 tuile = 1 m, les voitures (85 px) avaient l'air de jouets à côté des avatars de 1,8 m.
const U = 36;               // 64 px (1 tuile) = 1,78 m ; voiture 85 px = 2,4 m ; marche 220 px/s ≈ 6 m/s
// TAILLES par rapport à la normale (personnage de 1,8 m, voiture de la longueur de son sprite).
// PERSON_SCALE : policiers, piétons, cadavres, fusils… et les yeux du joueur (sinon on serait un géant).
// CAR_SCALE : attention, seul le dessin grandit ; la collision des voitures reste un carré de 60 px (~1,7 m),
// donc une grosse voiture rentre à moitié dans les murs et les piétons avant de les frapper.
const PERSON_SCALE = 0.75;  // 0,75 → 1,35 m
const CAR_SCALE = 1.3;        // 2 → voitures 2× plus grandes
const EYE = 1.6 * PERSON_SCALE;   // hauteur des yeux
const AIM = 3 * U;          // distance du faux curseur
const SENS = 0.0025;        // sensibilité de la souris
const WALL_H = 6;           // hauteur des bâtiments (m)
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
// [CHARLES 3D] 2/3 : piétons = David, Tung en 3D (voir src/charles/modeles3d.js ; ces alias gagnent sur ceux d'en haut)
Object.assign(MODEL_URLS, CHARLES_MODEL_URLS);
Object.assign(MODEL_ALIASES, CHARLES_MODEL_ALIASES);

// VOITURES (Kenney Car Kit, CC0) : bibliotheque/modeles3d/voitures/*.glb.
// Sans fichier au nom de son sprite, chaque voiture prend un de ces modèles au hasard, et en change
// quand l'atelier de peinture la repeint (son sprite change). police.glb sert aux voitures de police.
// Pour enlever un modèle du tirage : supprimer son .glb. Pour en ajouter un : le copier dans ce dossier.
const CAR_URLS = Object.fromEntries(
  Object.entries(import.meta.glob('../../bibliotheque/modeles3d/voitures/*.glb', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => ['voitures/' + path.split('/').pop().replace(/\.glb$/i, ''), url]),
);
Object.assign(MODEL_URLS, CAR_URLS);
const POLICE_CAR_MODEL = 'voitures/police';
const CAR_MODELS = Object.keys(CAR_URLS).filter((n) => n !== POLICE_CAR_MODEL);
// Textures externes des modèles (ex. : Textures/colormap.png des voitures Kenney) : retrouvées par nom de fichier,
// sinon elles seraient introuvables une fois le jeu construit (Vite renomme et déplace les fichiers).
const MODEL_TEXTURES = Object.fromEntries(
  Object.entries(import.meta.glob('../../bibliotheque/modeles3d/**/*.{png,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => [path.split('/').pop(), url]),
);
// Personnages plus loin que ça (m) : cachés et pas animés (de toute façon perdus dans le brouillard, qui finit à FOG_FAR).
const FOG_NEAR = 15, FOG_FAR = 45;   // brouillard (m) : commence, puis cache tout
const AVATAR_MAX_DIST = FOG_FAR + 1;
// Petits meshes invisibles en jeu, cachés pour alléger le rendu (dents, cils).
const HIDDEN_MESHES = /teeth|eyelash/i;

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
  installCharlesSky(world);   // [CHARLES CIEL] 2/2 : ciel = bibliotheque/charles/newSky.jpg (voir src/charles/ciel3d.js)
  // Lumières : seulement pour les modèles .glb (les cubes rétro utilisent des matériaux sans éclairage).
  world.add(new THREE.HemisphereLight(0xffffff, 0x556677, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(0.5, 1, 0.3);
  world.add(sun);
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 100);
  let statics = null;                 // sol + murs + décors (reconstruits à chaque partie)
  let decors = [];                    // décors animés ({ update(time) }), ex. : enseigne du salon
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
    // décors dessinés en code en 2D (pas d'image à reprendre) : on les refait en 3D
    decors = [];
    for (const e of scene.entities.getChildren()) {
      if (!(e instanceof SalonSign)) continue;
      const d = makeSalonSign3D(e, U);
      statics.add(d.group);
      decors.push(d);
    }
    world.add(statics);
  }

  // ---------- Entités : une boîte par entité, synchronisée à chaque image ----------
  // Bullet a « owner », Car a « driver » ; le reste : solide = personnage, sinon objet à ramasser.
  const kind = (e) => ('owner' in e ? 'bullet' : 'driver' in e ? 'car' : e.solid ? 'person' : 'item');
  const HEIGHT = { bullet: 0.12, car: 1.1, person: 1.8 * PERSON_SCALE, item: 0.35 };

  // ---------- Modèles .glb / .fbx : chargés au premier besoin, puis clonés pour chaque entité ----------
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => MODEL_TEXTURES[url.split(/[\\/]/).pop().split('?')[0]] ?? url);
  const loaders = { glb: new GLTFLoader(manager), fbx: new FBXLoader(manager) };
  const models = new Map();   // nom du fichier -> { template, clips } ; null = en chargement ou en erreur
  const carChoice = new WeakMap();   // voiture -> { key: son sprite, name: modèle tiré au hasard }

  function modelName(e, k) {
    const key = e.texture.key;
    const base = key.replace(/\d+$/, '');
    const name = [key, base, MODEL_ALIASES[key], MODEL_ALIASES[base]].find((n) => n && n in MODEL_URLS);
    if (name || k !== 'car' || !CAR_MODELS.length) return name;
    let c = carChoice.get(e);
    if (!c || c.key !== key) {   // nouvelle voiture, ou repeinte à l'atelier : nouveau modèle
      const police = key.startsWith('police') && POLICE_CAR_MODEL in MODEL_URLS;
      c = { key, name: police ? POLICE_CAR_MODEL : Phaser.Utils.Array.GetRandom(CAR_MODELS) };
      carChoice.set(e, c);
    }
    return c.name;
  }

  function modelFor(e, k) {
    const name = modelName(e, k);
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
        prepareCharlesModel(name, inner);   // [CHARLES 3D] 3/3
        const template = new THREE.Group().add(inner);
        const size = new THREE.Box3().setFromObject(template).getSize(new THREE.Vector3());
        const scale = k === 'person' ? HEIGHT.person / (size.y || 1) : (e.displayWidth / U) / (size.x || 1) * (k === 'car' ? CAR_SCALE : 1);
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
    obj.userData.gonflable = setupGonflable(obj, PERSON_SCALE);  // squelette Mixamo : peut suivre le bonhomme gonflable (prioritaire)
    obj.traverse((o) => { if (o.isMesh && HIDDEN_MESHES.test(o.name)) o.visible = false; });
    if ('driver' in e) setupCar(obj);
    const color = MODEL_OUTFIT_COLORS[e.texture.key.replace(/\d+$/, '')];
    if (color !== undefined) {
      obj.traverse((o) => {
        if (!o.isMesh || !/outfit|shirt|cloth|chandail|vetement/i.test(o.name)) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
        for (const m of [o.material].flat()) m.color.setHex(color);
      });
    }
    return obj;
  }

  // ---------- Voitures : roues qui tournent, carcasse noircie ----------
  // Ses matériaux sont copiés (pour pouvoir la noircir sans noircir les autres) ; ses roues sont les nœuds
  // nommés wheel… (nommage Kenney). Elles tournent autour de l'axe gauche-droite de la voiture.
  function setupCar(obj) {
    const mats = [];
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      for (const m of [o.material].flat()) mats.push({ m, base: m.color.clone() });
    });
    const wheels = [];
    obj.traverse((o) => { if (/^wheel/i.test(o.name)) wheels.push({ node: o, rest: o.quaternion.clone() }); });
    // rayon des roues en mètres (≈ hauteur de leur centre) : sert à les faire tourner à la bonne vitesse
    const radius = wheels.length ? Math.max(0.05, wheels[0].node.getWorldPosition(new THREE.Vector3()).y) : 0.3;
    Object.assign(obj.userData, { car: { mats, wheels, radius, spin: 0, tint: 0xffffff } });
  }

  const xAxis = new THREE.Vector3(1, 0, 0), qSpin = new THREE.Quaternion(), tintColor = new THREE.Color();
  function animateCar(mesh, e, dt) {
    const c = mesh.userData.car, v = e.body?.velocity;
    const forward = v ? v.x * Math.cos(e.rotation) + v.y * Math.sin(e.rotation) : 0;   // vitesse vers l'avant (px/s)
    c.spin += (forward / U) * dt / c.radius;
    qSpin.setFromAxisAngle(xAxis, c.spin);
    for (const w of c.wheels) w.node.quaternion.copy(w.rest).premultiply(qSpin);
    const tint = e.tintTopLeft ?? 0xffffff;          // carcasse (0x333333 dans Car.onDeath)
    if (tint !== c.tint) {
      c.tint = tint;
      tintColor.setHex(tint);
      for (const { m, base } of c.mats) m.color.copy(base).multiply(tintColor);
    }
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
      if (mesh && (mesh.userData.model ?? null) !== model) { world.remove(mesh); mesh = null; }   // le modèle vient d'arriver
      if (!mesh) {
        mesh = model ? instantiate(model, e) : new THREE.Mesh();
        world.add(mesh);
        meshes.set(e, mesh);
      }
      let lift = k === 'bullet' ? 1.1 : k === 'item' ? 0.25 + 0.1 * Math.sin(time * 3 + e.x) : 0;
      let heading = e.rotation;
      // Module gonflable présent : l'avatar copie le bonhomme 2D (os, rebond des hanches, visée molle).
      const stick = mesh.userData.gonflable && e.gonflable?.stick;
      // personnage perdu dans le brouillard : ni dessiné ni animé (le gros du coût d'un avatar)
      const far = k === 'person' && model
        && Math.hypot(e.x / U - camera.position.x, e.y / U - camera.position.z) > AVATAR_MAX_DIST;
      if (far) {
        mesh.position.set(e.x / U, 0, e.y / U);   // position quand même à jour : s'il meurt là-bas, son cadavre le retrouve
        mesh.visible = false;
        continue;
      }
      if (mesh.userData.car) animateCar(mesh, e, dt);
      if (stick?.body) {
        holdGun(mesh.userData.gonflable, !!stick.gun);   // policiers (et joueur) : fusil en main, comme en 2D
        poseFromPoints(mesh.userData.gonflable, stick.body.pts, stick.facing, time);
        lift = hipBounce(stick) * PERSON_SCALE;
        heading = e.gonflable.heading ?? e.rotation;
      } else if (model) animate(mesh, e, dt);
      else {
        mesh.geometry = box(e.displayWidth / U, HEIGHT[k], e.displayHeight / U);
        mesh.material = boxMaterials(e.texture.key, e.tintTopLeft ?? 0xffffff);
      }
      mesh.position.set(e.x / U, lift, e.y / U);
      mesh.rotation.y = k === 'item' ? time * 1.5 : -heading;
      mesh.visible = e.visible && !(e === scene.player && !scene.player.car);   // pas de cube dans ma propre tête
    }
    // Entités disparues. Un avatar qui vient de mourir est gardé un instant : syncCorpses le donne à son cadavre.
    for (const [e, mesh] of meshes) {
      if (seen.has(e)) continue;
      meshes.delete(e);
      if (mesh.userData.gonflable) orphans.push(mesh);
      else world.remove(mesh);
    }
  }

  // ---------- Cadavres du module gonflable (Ragdoll.js) ----------
  // Un cadavre n'est pas une entité : on lit la liste RagdollModule.live. À sa création, on lui donne l'avatar
  // de l'entité qui vient de mourir au même endroit (même modèle, même couleur), puis on le pose selon ses points.
  const corpses = new Map();   // ragdoll -> { mesh, puddle }
  let orphans = [];            // avatars d'entités mortes à cette image, en attente de leur cadavre
  const puddleGeo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);

  function syncCorpses(time) {
    const live = RagdollModule.live ?? [];
    for (const r of live) {
      if (!r.alive || !r.body || corpses.has(r)) continue;
      const z = r.floorY - STICK_H * 0.42;   // = y de l'entité morte (voir StickFigure.floorY)
      const hip = r.body.pts[0];
      let best = null, bestD = (1.5 * U) ** 2;
      for (const m of orphans) {
        const d = (m.position.x * U - hip.x) ** 2 + (m.position.z * U - z) ** 2;
        if (d < bestD) { best = m; bestD = d; }
      }
      if (!best) { corpses.set(r, null); continue; }   // pas d'avatar (ex. : un cube) : pas de cadavre 3D
      orphans.splice(orphans.indexOf(best), 1);
      best.userData.gonflable.lying = true;   // cadavre : copie exacte du 2D (colonne comprise)
      holdGun(best.userData.gonflable, false);   // il lâche son fusil
      const puddle = new THREE.Mesh(puddleGeo, new THREE.MeshBasicMaterial({ color: 0x7a0000, transparent: true, opacity: 0.85, depthWrite: false }));
      world.add(puddle);
      corpses.set(r, { mesh: best, puddle });
    }
    for (const m of orphans) world.remove(m);   // morts sans cadavre (module gonflable absent, etc.)
    orphans = [];

    for (const [r, c] of corpses) {
      if (!c) { if (!live.includes(r)) corpses.delete(r); continue; }
      if (!r.alive || !live.includes(r)) {     // effacé (fin du fondu, trop de cadavres, nouvelle partie)
        world.remove(c.mesh); world.remove(c.puddle); corpses.delete(r);
        continue;
      }
      const rig = c.mesh.userData.gonflable, hip = r.body.pts[0];
      const z = (r.floorY - STICK_H * 0.42) / U;
      poseFromPoints(rig, r.body.pts, r.facing, time, Math.max(0, 1 - r.age / 2));   // tortille de moins en moins
      c.mesh.rotation.y = r.facing > 0 ? 0 : Math.PI;   // couché dans le plan du dessin 2D
      c.mesh.position.set(hip.x / U, corpseHipHeight(r) * PERSON_SCALE - rig.hipY, z);
      c.mesh.visible = true;
      const fade = r.gfx?.alpha ?? 1;                // fondu de la fin : le cadavre s'enfonce, la flaque pâlit
      c.mesh.position.y -= (1 - fade) * 0.6;
      c.puddle.position.set(hip.x / U, 0.01, z);
      c.puddle.scale.setScalar(Math.max(0.001, r.puddleSize * 0.8 / U));
      c.puddle.material.opacity = 0.85 * fade;
    }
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
  }

  // WASD relatif au regard. Player.onUpdate fait body.setVelocity(D-A, S-W) × vitesse, en directions du monde
  // (W = nord). En 3D, on fait tourner ce vecteur selon le regard : W = devant, D = à droite.
  // On enveloppe setVelocity du corps du joueur (et pas après coup) : la vitesse tournée est celle que
  // le reste du jeu voit, donc l'élan du module gonflable s'applique pareil en 3D.
  // Seul Player.onUpdate appelle setVelocity sur le joueur (stop() aussi, mais (0, 0) tourné reste (0, 0)).
  const patchedBodies = new WeakSet();
  function patchMovement(p) {
    const body = p?.body;
    if (!body || patchedBodies.has(body)) return;
    patchedBodies.add(body);
    const original = body.setVelocity.bind(body);
    body.setVelocity = (x, y = x) => {
      if (!state.on || p.car) return original(x, y);
      const a = state.yaw + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      return original(x * c - y * s, x * s + y * c);
    };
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
  window.view3d = { state, world, camera, models, meshes, THREE, U };   // U : utilisé par src/decor/with3D.js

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
    // isActive() = la scène tourne (pas pendant un redémarrage, où le groupe d'entités est déjà détruit)
    if (!scene?.sys.isActive() || !scene.player || !scene.entities?.children) return;
    if (state.scene !== scene) { bindScene(scene); patchPointer(); }
    patchMovement(scene.player);   // une fois par joueur (nouvelle partie = nouveau joueur)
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
    syncCorpses(time);
    for (const d of decors) d.update(time);
    placeCamera(scene, time);
    renderer.render(world, camera);
  });
}
