// =====================================================================================
//  src/drogue/Trip.js : l'effet « drogué / étourdi » (shader + démarche croche)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « drogue ») : aucun conflit de merge possible.
//
//  startTrip(game, gameScene, { leave3D }) lance l'effet pendant DURATION secondes :
//
//   1. EN VUE 3D : un vrai SHADER (programme GPU) déforme l'image 3D :
//        tourbillon, vagues, zoom qui respire, aberration chromatique (rouge/bleu décalés),
//        image fantôme, couleurs arc-en-ciel qui tournent, vignette sombre.
//      Comment, sans modifier src/view3d/View3D.js ?
//        - la vue 3D dessine dans SON canvas (sous celui de Phaser) ;
//        - juste après (événement 'postrender' du jeu, donc dans la même image), on copie ce
//          canvas dans une texture d'un 2e canvas WebGL à nous, posé PAR-DESSUS lui, et on la
//          redessine à travers le shader ; le canvas 3D d'origine est caché (visibility).
//        - le HUD et la minimap (canvas de Phaser, au-dessus) restent nets.
//   2. EN VUE 2D (si le joueur appuie sur 3 pour revenir en 2D) : version plus légère en CSS
//      (couleurs qui tournent + flou) sur le canvas de Phaser.
//   3. DÉMARCHE CROCHE (2D et 3D) : la direction du joueur dévie en vagues.
//
//  L'intensité monte (FADE_IN), reste, puis redescend (FADE_OUT). Tout s'arrête et se remet
//  comme avant à la fin, ou tout de suite si la partie redémarre (touche R → 'shutdown').
//  FIN DU TRIP : si leave3D = true (c'est la drogue qui a allumé la vue 3D), on revient
//  en 2D tout seul ; si le joueur était déjà en 3D avant, on l'y laisse. À la fin normale
//  (pas au redémarrage), le HUD affiche END_MESSAGE.
//
//  Ce que ce fichier suppose de la vue 3D (si un merge change ça, adapter ICI) :
//    - window.view3d.state.on = true quand la vue 3D est affichée ;
//    - son canvas est le seul autre <canvas> de la page en position: fixed ;
//    - elle dessine pendant l'événement 'postrender' du jeu, et elle s'y est abonnée AVANT nous
//      (au démarrage), donc on passe après elle ;
//    - la touche 3 (keydown écouté sur window, ev.code 'Digit3') l'allume et l'éteint.
// =====================================================================================
// ----- Réglages -----
const DURATION = 60;      // secondes de trip au total (fondus compris)
const FADE_IN = 3;        // secondes pour monter à fond
const FADE_OUT = 6;       // secondes pour redescendre à la fin
const DRIFT = 0.7;        // déviation max de la marche (radians) : 0 = marche droit
const END_MESSAGE = 'Tu redescends… 😵‍💫';   // affiché par le HUD à la fin normale du trip

let current = null;       // le trip en cours (un seul à la fois)
let shader = null;        // le canvas + programme WebGL (créé une fois, réutilisé)

// ===================================== DÉMARRER =====================================
//   options.leave3D : true = revenir en 2D à la fin (mettre true si c'est le trip qui a allumé la 3D)
export function startTrip(game, gameScene, options = {}) {
  stopTrip();                                   // un trip à la fois : on repart à zéro
  shader ??= createShader();
  const trip = { t: 0, leave3D: !!options.leave3D };
  current = trip;

  // Chaque image, après le rendu de Phaser ET de la vue 3D : on applique l'effet.
  trip.onRender = () => {
    trip.t += Math.min(game.loop.delta / 1000, 0.1);
    const k = intensity(trip.t);
    if (trip.t >= DURATION) return stopTrip({ natural: true });   // fin normale du trip
    const on3D = !!window.view3d?.state?.on;
    const src = find3DCanvas(game);
    if (on3D && src) {
      game.canvas.style.filter = '';            // HUD net en 3D
      shader.draw(src, trip.t, k);
    } else {
      shader.hide(src);
      // 2D : couleurs qui tournent, saturées, un peu floues (ça touche aussi le HUD : c'est le prix du CSS)
      game.canvas.style.filter = `hue-rotate(${(trip.t * 90) % 360}deg) saturate(${1 + k * 1.5}) blur(${k * 1.2}px)`;
    }
  };
  game.events.on('postrender', trip.onRender);

  // Démarche croche : après que le jeu (et la vue 3D) ont choisi la vitesse du joueur, on la fait dévier.
  // ('postupdate' = après GameScene.update ; la vitesse modifiée sert à l'image suivante.)
  trip.onPostUpdate = () => {
    const p = gameScene.player, k = intensity(trip.t);
    if (!p?.body?.enable || gameScene.dead) return;
    const angle = (Math.sin(trip.t * 1.3) * 0.7 + Math.sin(trip.t * 3.1) * 0.3) * DRIFT * k;
    p.body.velocity.rotate(angle);
  };
  gameScene.events.on('postupdate', trip.onPostUpdate);

  // La partie redémarre (R) → fin du trip immédiate.
  trip.scene = gameScene;
  trip.onShutdown = () => stopTrip();
  gameScene.events.once('shutdown', trip.onShutdown);
  trip.game = game;
}

// ===================================== ARRÊTER ======================================
// Enlève tous les écouteurs et remet les canvas comme avant. Sans danger si rien ne tourne.
//   natural : true = le trip est allé jusqu'au bout (→ message du HUD) ; false = partie redémarrée
export function stopTrip({ natural = false } = {}) {
  const trip = current;
  if (!trip) return;
  current = null;
  trip.game.events.off('postrender', trip.onRender);
  trip.scene.events.off('postupdate', trip.onPostUpdate);
  trip.scene.events.off('shutdown', trip.onShutdown);
  trip.game.canvas.style.filter = '';
  shader?.hide(find3DCanvas(trip.game));
  // Retour en 2D (touche 3 simulée), seulement si c'est le trip qui avait allumé la 3D et qu'elle l'est encore.
  if (trip.leave3D && window.view3d?.state?.on) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));
  if (natural) trip.game.scene.getScene('hud')?.say?.(END_MESSAGE, 3000);
}

export const isTripping = () => !!current;

// Intensité de 0 à 1 selon le temps écoulé : monte, plateau, redescend.
function intensity(t) {
  if (t < FADE_IN) return t / FADE_IN;
  if (t > DURATION - FADE_OUT) return Math.max(0, (DURATION - t) / FADE_OUT);
  return 1;
}

// Le canvas de la vue 3D = l'autre canvas en position fixe (pas celui de Phaser, pas le nôtre).
function find3DCanvas(game) {
  return [...document.querySelectorAll('canvas')]
    .find((c) => c !== game.canvas && c !== shader?.canvas && c.style.position === 'fixed') ?? null;
}

// ===================================== LE SHADER =====================================
// Un 2e canvas WebGL, posé exactement sur le canvas 3D, qui redessine l'image 3D déformée.
function createShader() {
  const canvas = document.createElement('canvas');
  // z-index 0 comme le canvas 3D, mais ajouté APRÈS lui dans la page → par-dessus lui, sous Phaser (z-index 1).
  // pointer-events: none → les clics passent à travers (vers Phaser, comme avant).
  canvas.style.cssText = 'position:fixed;z-index:0;display:none;pointer-events:none';
  document.body.appendChild(canvas);
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });

  // Programme du vertex : un seul grand triangle qui couvre l'écran ; uv = position dans l'image (0..1).
  const VERT = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }`;

  // Programme du pixel : pour chaque pixel, on va lire l'image 3D À CÔTÉ de là où on devrait (déformation),
  // puis on triture la couleur. u_k = intensité (0 = image normale, 1 = à fond), u_t = temps en secondes.
  const FRAG = `
    precision mediump float;
    uniform sampler2D u_tex;
    uniform float u_t;
    uniform float u_k;
    varying vec2 v_uv;

    // Fait tourner la teinte d'une couleur de l'angle a (rotation autour de l'axe gris).
    vec3 hueShift(vec3 c, float a) {
      const vec3 g = vec3(0.57735);
      float ca = cos(a);
      return c * ca + cross(g, c) * sin(a) + g * dot(g, c) * (1.0 - ca);
    }

    void main() {
      vec2 c = v_uv - 0.5;                 // coordonnées centrées sur le milieu de l'écran
      float r = length(c);                 // distance au centre

      // 1. tourbillon : le centre tourne plus que les bords, d'avant en arrière
      float swirl = u_k * 0.45 * sin(u_t * 0.7) * (1.0 - r);
      c = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * c;
      // 2. zoom qui respire
      c *= 1.0 - u_k * 0.07 * sin(u_t * 1.3);
      vec2 uv = c + 0.5;
      // 3. vagues (comme regarder à travers de l'eau)
      uv.x += u_k * 0.014 * sin(uv.y * 25.0 + u_t * 3.0);
      uv.y += u_k * 0.014 * sin(uv.x * 20.0 + u_t * 2.3);

      // 4. aberration chromatique : rouge et bleu lus un peu décalés, dans une direction qui tourne
      vec2 off = u_k * 0.014 * vec2(cos(u_t * 1.7), sin(u_t * 1.1));
      vec3 col = vec3(texture2D(u_tex, uv + off).r, texture2D(u_tex, uv).g, texture2D(u_tex, uv - off).b);

      // 5. image fantôme : une copie un peu zoomée qui flotte, mélangée par-dessus
      vec2 guv = (uv - 0.5) * 0.9 + 0.5 + vec2(sin(u_t), cos(u_t * 0.8)) * 0.015;
      col = mix(col, texture2D(u_tex, guv).rgb, 0.35 * u_k);

      // 6. couleurs : teinte qui tourne + pulsation arc-en-ciel
      col = mix(col, hueShift(col, u_t * 0.8), 0.8 * u_k);
      vec3 rainbow = 0.12 * vec3(sin(u_t * 2.0), sin(u_t * 2.0 + 2.1), sin(u_t * 2.0 + 4.2));
      col = mix(col, col * 1.25 + rainbow, 0.5 * u_k);

      // 7. vignette : les bords s'assombrissent (vision en tunnel)
      col *= mix(1.0, smoothstep(0.85, 0.25, r), 0.6 * u_k);

      gl_FragColor = vec4(col, 1.0);
    }`;

  const compile = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('[drogue] shader :', gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  gl.useProgram(program);

  // Le grand triangle (3 coins) qui déborde de l'écran : plus simple qu'un rectangle de 2 triangles.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  // La texture qui recevra l'image 3D. CLAMP_TO_EDGE : obligatoire pour une image de taille quelconque,
  // et ça répète le bord quand la déformation lit en dehors de l'image (pas de trou noir).
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);   // les canvas ont y vers le bas, WebGL vers le haut

  const uT = gl.getUniformLocation(program, 'u_t');
  const uK = gl.getUniformLocation(program, 'u_k');

  return {
    canvas,
    // Copie le canvas 3D dans la texture et le redessine déformé. Cache le canvas 3D d'origine.
    draw(src, t, k) {
      // même place et même taille à l'écran que le canvas 3D (il suit lui-même le canvas de Phaser)
      for (const prop of ['left', 'top', 'width', 'height']) canvas.style[prop] = src.style[prop];
      if (canvas.width !== src.width || canvas.height !== src.height) {
        canvas.width = src.width;
        canvas.height = src.height;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      // Lire un canvas WebGL marche ici parce qu'on est dans la même image que son rendu
      // (après, le navigateur peut vider son contenu).
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.uniform1f(uT, t);
      gl.uniform1f(uK, k);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.style.display = 'block';
      src.style.visibility = 'hidden';   // visibility (et pas display) : la vue 3D gère déjà display elle-même
    },
    // Cache notre canvas et réaffiche le canvas 3D d'origine.
    hide(src) {
      canvas.style.display = 'none';
      if (src) src.style.visibility = '';
    },
  };
}
