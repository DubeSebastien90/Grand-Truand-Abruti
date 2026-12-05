// =====================================================================================
//  src/gonflable/SoftBody.js : moteur de « corps mou » (physique Verlet maison)
// =====================================================================================
//  FICHIER 100 % NOUVEAU (module « gonflable ») : aucun conflit de merge possible.
//  Ne dépend de RIEN dans le jeu (même pas de Phaser) : réutilisable tel quel en 3D
//  en ajoutant une coordonnée z aux points.
//
//  Principe de Verlet, en 3 lignes :
//   - chaque point retient sa position actuelle (x, y) ET sa position précédente (px, py) ;
//   - sa vitesse est implicite : (x - px) ; on avance donc le point de cette différence ;
//   - des « bâtons » (sticks) rapprochent ou éloignent deux points pour garder leur distance.
//  Des bâtons « mous » (k < 1) ne corrigent qu'une partie de l'erreur : ça donne la nouille.
// =====================================================================================

// Pas de simulation fixe : 60 fois par seconde, peu importe la vitesse de l'écran.
// (Le gestionnaire accumule le temps et appelle step() autant de fois que nécessaire.)
export const STEP = 1 / 60;

export class SoftBody {
  pts = [];      // les points : { x, y, px, py }
  sticks = [];   // les bâtons : { a, b, len, k } (a, b = points ; len = longueur au repos ; k = raideur 0..1)

  // Ajoute un point immobile à (x, y). Renvoie son index dans this.pts.
  add(x, y) {
    this.pts.push({ x, y, px: x, py: y });
    return this.pts.length - 1;
  }

  // Relie deux points (par index) par un bâton. La longueur au repos = leur distance actuelle.
  link(a, b, k) {
    const A = this.pts[a], B = this.pts[b];
    this.sticks.push({ a: A, b: B, len: Math.hypot(B.x - A.x, B.y - A.y), k });
  }

  // Fait avancer chaque point selon sa vitesse implicite.
  // damping < 1 = frottement de l'air (0.97 = perd 3 % de vitesse par pas).
  integrate(damping) {
    for (const p of this.pts) {
      const vx = (p.x - p.px) * damping, vy = (p.y - p.py) * damping;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy;
    }
  }

  // Applique une accélération (px/s²) à un point pendant un pas.
  force(p, ax, ay) {
    p.x += ax * STEP * STEP;
    p.y += ay * STEP * STEP;
  }

  // Donne un coup sec (change la vitesse de vx, vy en px/s) : on recule la position précédente.
  impulse(p, vx, vy) {
    p.px -= vx * STEP;
    p.py -= vy * STEP;
  }

  // Fait respecter les bâtons.
  //   passes     : nombre de répétitions (plus = plus rigide)
  //   maxStretch : étirement maximal permis (1.4 = 140 % de la longueur au repos), appliqué durement
  //   softness   : multiplie toutes les raideurs (Ragdoll s'en sert pour être plus mou une fois mort)
  constrain(passes, maxStretch, softness = 1) {
    for (let i = 0; i < passes; i++) for (const s of this.sticks) pull(s, s.k * softness, s.len);
    for (const s of this.sticks) {
      const d = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
      if (d > s.len * maxStretch) pull(s, 1, s.len * maxStretch);
    }
  }

  // Un sol horizontal à la hauteur y (le bas de l'écran = « en bas », vu de côté).
  //   friction : 0..1, part de la vitesse horizontale gardée en touchant le sol
  //   bounce   : 0..1, part de la vitesse verticale renvoyée vers le haut (rebond)
  floor(y, friction, bounce) {
    for (const p of this.pts) {
      if (p.y <= y) continue;
      const vy = p.y - p.py;
      p.y = y;
      p.py = y + vy * bounce;
      p.px = p.x - (p.x - p.px) * friction;
    }
  }

  // Déplace tout le corps d'un coup, sans lui donner de vitesse (téléportation).
  translate(dx, dy) {
    for (const p of this.pts) { p.x += dx; p.y += dy; p.px += dx; p.py += dy; }
  }
}

// Rapproche/éloigne les deux bouts d'un bâton vers la longueur « len ».
// k = 1 corrige toute l'erreur d'un coup ; k = 0.3 n'en corrige que 30 % (mou).
// Chaque bout fait la moitié du chemin.
function pull(s, k, len) {
  const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
  const d = Math.hypot(dx, dy) || 0.0001;   // évite une division par zéro si les deux points se superposent
  const f = ((d - len) / d) * 0.5 * k;
  s.a.x += dx * f; s.a.y += dy * f;
  s.b.x -= dx * f; s.b.y -= dy * f;
}

// Bruit doux entre -1 et 1 (somme de 3 sinus de fréquences différentes).
// Sert à faire des « rafales » imprévisibles mais continues (pas de sauts brusques).
//   t : temps qui avance ; s : graine (chaque bonhomme / membre a la sienne pour ne pas bouger pareil)
export function noise(t, s) {
  return Math.sin(t * 1.3 + s * 1.7) * 0.5 + Math.sin(t * 2.7 + s * 3.1) * 0.3 + Math.sin(t * 6.1 + s * 0.7) * 0.2;
}
