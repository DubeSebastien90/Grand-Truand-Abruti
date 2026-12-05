// Modèles 3D de Charles pour la vue 3D (touche 3).
// Branché dans src/view3d/View3D.js par 3 petites lignes marquées [CHARLES 3D] (import, fusion, préparation).
//
//   bibliotheque/charles/modeles3d/david.fbx → tous les piétons (pedestrian1, 2, 3), PAS les policiers (eux gardent avatar.fbx)
//   bibliotheque/charles/modeles3d/tung.fbx  → Tung Tung Tung Sahur (sprite « tung_top »), texture intégrée dans le .fbx
//   bibliotheque/charles/modeles3d/antoine.fbx → Antoine Morin (sprite « antoine_top »), le donneur de mission
//   bibliotheque/charles/modeles3d/lamine.fbx  → Lamine (sprite « lamine_top »)
//
// Pour ajouter un modèle : déposer le .fbx/.glb dans bibliotheque/charles/modeles3d/ et le relier à un sprite dans CHARLES_MODEL_ALIASES.

export const CHARLES_MODEL_URLS = Object.fromEntries(
  Object.entries(import.meta.glob('../../bibliotheque/charles/modeles3d/*.{glb,fbx}', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => [path.split('/').pop().replace(/\.(glb|fbx)$/i, ''), url]),
);

// sprite (sans chiffres de fin) → nom du fichier modèle
export const CHARLES_MODEL_ALIASES = {
  pedestrian: 'david',
  tung_top: 'tung',
  antoine_top: 'antoine',   // Antoine Morin, le donneur de mission (src/charles/Antoine.js)
  lamine_top: 'lamine',     // Lamine (src/charles/Lamine.js)
};

// Correction de l'orientation par modèle (radians), ajoutée à MODEL_FACING de View3D.
// Tung et Lamine sont des TalkingNpc : leur sprite regarde vers le BAS (rotation - 90°), pas vers la droite comme les autres.
const FACING_OFFSET = {
  tung: -Math.PI / 2,
  lamine: -Math.PI / 2,
};

// Appelé par View3D juste après le chargement, avant la mise à l'échelle automatique.
// Modèles dont les textures ne sont PAS dans le .fbx (fichiers externes absents du repo) : sans ça, ils sont noirs.
// lamine.fbx pointe vers des .tga sur le disque de celui qui l'a exporté (D:\Downloads\thanos-armor\…).
// On garde alors la couleur de base des matériaux (statue grise). Pour avoir les vraies couleurs :
// réexporter le .fbx avec « Embed Media » (textures intégrées), puis enlever son nom d'ici.
const MISSING_TEXTURES = new Set(['lamine']);

export function prepareCharlesModel(name, inner) {
  inner.rotation.y += FACING_OFFSET[name] ?? 0;
  removeCamerasAndLights(inner);
  if (MISSING_TEXTURES.has(name)) dropTextures(inner);
}

function dropTextures(inner) {
  inner.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) {
      m.map = m.normalMap = m.bumpMap = m.specularMap = null;
      m.needsUpdate = true;
    }
  });
}

// Certains .fbx exportés de Blender (ex. : lamine.fbx) emportent la caméra et les lampes de la scène.
// Une lampe par copie du personnage éclaire toute la ville (tout devient blanc) : on les enlève,
// avec leurs animations (« Camera|CameraAction »…), qui sinon joueraient à la place d'une marche.
function removeCamerasAndLights(inner) {
  const removed = [];
  inner.traverse((o) => { if (o.isCamera || o.isLight) removed.push(o); });
  if (!removed.length) return;
  const names = removed.map((o) => o.name).filter(Boolean);
  removed.forEach((o) => o.removeFromParent());
  // FBXLoader : inner.animations est le même tableau que celui lu par View3D, on le filtre sur place.
  const clips = inner.animations ?? [];
  for (let i = clips.length - 1; i >= 0; i--) {
    const targetsRemoved = clips[i].tracks.every((t) => names.some((n) => t.name.startsWith(n + '.')));
    if (targetsRemoved) clips.splice(i, 1);
  }
}
