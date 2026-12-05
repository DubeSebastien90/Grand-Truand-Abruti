// Modèles 3D de Charles pour la vue 3D (touche 3).
// Branché dans src/view3d/View3D.js par 3 petites lignes marquées [CHARLES 3D] (import, fusion, préparation).
//
//   bibliotheque/charles/modeles3d/david.fbx → tous les piétons (pedestrian1, 2, 3), PAS les policiers (eux gardent avatar.fbx)
//   bibliotheque/charles/modeles3d/tung.fbx  → Tung Tung Tung Sahur (sprite « tung_top »), texture intégrée dans le .fbx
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
};

// Correction de l'orientation par modèle (radians), ajoutée à MODEL_FACING de View3D.
// Tung est un TalkingNpc : son sprite regarde vers le BAS (rotation - 90°), pas vers la droite comme les autres.
const FACING_OFFSET = {
  tung: -Math.PI / 2,
};

// Appelé par View3D juste après le chargement, avant la mise à l'échelle automatique.
export function prepareCharlesModel(name, inner) {
  inner.rotation.y += FACING_OFFSET[name] ?? 0;
}
