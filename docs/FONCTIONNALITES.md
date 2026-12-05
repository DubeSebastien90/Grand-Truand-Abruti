# Grand Truand Abruti : toutes les fonctionnalités

Un jeu de truand vu de haut (Phaser 4), avec une vue 3D optionnelle (Three.js).
Ce document liste tout ce que le jeu fait, et dans quel fichier chaque chose est faite.

---

## 1. Contrôles

| Touche | Action |
|---|---|
| **W A S D** | Marcher (à pied) · accélérer, reculer, tourner (en voiture) |
| **Souris** | Viser |
| **Clic gauche** | Tirer · démarrer la partie (écran titre) |
| **E** | Parler à un personnage, passer à la bulle suivante, monter ou descendre d'une voiture, entrer au Salon Makeover |
| **ESPACE** | Frein à main en voiture (dérapage) |
| **3** | Basculer entre la vue 2D et la vue 3D |
| **R** | Recommencer après la mort |
| **F1** | Afficher les hitbox (débogage) |
| **O / N** | Répondre Oui / Non au sac de drogue |
| **1 / 2 / 3** | Répondre au quiz du maire |

En vue 3D : la souris est capturée (clic pour la capturer) et tourne la tête. W avance là où on regarde.

---

## 2. Le jeu de base

| Fonctionnalité | Détail | Fichier |
|---|---|---|
| **Carte** | 38 × 32 cases de 64 px : routes, trottoirs, gazon, eau, bâtiments. Chaque caractère de la carte place une tuile ou une entité. | `src/map.js` |
| **Joueur** | 100 PV, 30 balles au départ, tir toutes les 0,2 s. | `src/entities/Player.js` |
| **Voitures** | Conduite avec élan et dérapage. Écraser fait des dégâts. Une voiture trop abîmée explose : elle devient noire, avec un son d'explosion et un tremblement. Si on est dedans, on est éjecté et on perd 30 PV. | `src/entities/Car.js` |
| **Voitures de police** | Plus rapides. Les voler donne 2 étoiles. | `src/entities/PoliceCar.js` |
| **Piétons** | Se promènent, s'enfuient quand ça tire, laissent parfois de l'argent en mourant. Les tuer donne 1 étoile. | `src/entities/Pedestrian.js` |
| **Policiers** | Poursuivent et tirent quand on a des étoiles. Peuvent laisser un pistolet en mourant. | `src/entities/Cop.js` |
| **Étoiles de police** | 0 à 5. Une étoile de moins après 15 s sans crime. 2 policiers par étoile apparaissent hors de l'écran. | `src/GameScene.js` |
| **Ramassables** | Argent (+50 $), trousse de soin (+50 PV, max 100), pistolet (+30 balles). | `src/entities/Cash.js`, `HealthPack.js`, `GunPickup.js` |
| **Atelier de peinture** | Y entrer en voiture repeint la voiture et efface les étoiles (100 $). | `src/entities/PaintShop.js` |
| **HUD** | Vie, argent, balles, étoiles, messages, cadre de la minimap. | `src/Hud.js` |
| **Minimap** | Deuxième caméra dézoomée, en haut à droite. | `src/GameScene.js` |
| **Chargement automatique** | Les images, sons et polices de `bibliotheque/` sont chargés si leur nom apparaît dans le code. Toutes les classes de `src/entities/` sont chargées. | `src/GameScene.js` |

---

## 3. Les personnages qui parlent

| Personnage | Où | Ce qu'il fait | Fichier |
|---|---|---|---|
| **Tung Tung Tung Sahur** | Près du départ (en haut à gauche) | Donne la quête 1. Ensuite, il rejoint ta gang : il te suit, embarque avec toi en voiture et frappe les policiers avec son bâton quand t'as des étoiles. Ses victimes ne te donnent pas d'étoile. | `src/charles/Tung.js` |
| **Lamine** | Près du départ, à droite | Donne la quête 2. Sinon, il dit ses répliques habituelles. | `src/charles/Lamine.js` |
| **Antoine Morin, le maire** | Au centre de la ville, dans le jardin | Donne la quête 3. Avant son tour, il dit qu'il n'a pas le temps. Après la fin, il dit sa réplique de fin. Son ancienne mission (« ramène-moi une voiture de police ») est **retirée**. | `src/entities/MissionGiver.js` + `src/quetes/` |

- Une boîte de dialogue en bas de l'écran montre le portrait, avec une bouche qui bouge, et le nom du personnage. Le texte s'écrit lettre par lettre (`src/charles/DialogueBox.js`, `TalkingNpc.js`).
- **Un seul dialogue à la fois** : tant qu'une boîte est ouverte, E la fait avancer, même si un autre personnage est plus proche (`src/quetes/index.js`, PATCH 7).
- Les personnages se plaignent si on leur tire dessus, mais ils sont invincibles.

---

## 4. Les quêtes (dans l'ordre)

La quête 1 est active dès le départ. À chaque étape, l'**objectif** s'affiche en haut à gauche, et la **minimap** montre où aller : une cible jaune qui pulse, ou une flèche sur le bord si c'est hors de vue.
La progression est **gardée** quand on meurt et qu'on recommence (R).

| # | Objectif | Comment le réussir |
|---|---|---|
| **1** | Va voir Tung | À jeun, il te dit que t'es trop stressé et t'envoie prendre le sac louche (la minimap pointe alors le sac). **Gelé**, il te dit que t'es trop lit, t'envoie voir Lamine, puis **rejoint ta gang**. |
| **2** | Va voir Lamine | « T'es moche, va te faire un makeover. » |
| **2b** | Salon Makeover | Entrer et **changer au moins une affaire**. Si on sort sans rien changer, il faut recommencer. |
| **2c** | Retourne voir Lamine | « FIREEEE, va voir le maire. » |
| **3** | Va voir Antoine Morin | Quiz : sa note en Machine Learning, **3**, 5 ou 13. Mauvaise réponse : il faut lui reparler. Bonne réponse : « tue 3 cops », et 1 étoile pour que les cops arrivent. |
| **3b** | Tue 3 cops | Compteur à l'écran. Les cops tués par Tung comptent aussi. La minimap pointe le cop le plus proche. |
| **3c** | Retourne voir Antoine Morin | « GG mec, t'as gagné. 🏆 » |

- Si le trip finit avant d'avoir parlé à Tung, un nouveau sac apparaît.
- Fichiers : `src/quetes/index.js` (étapes), `Dialogues.js` (**tous les textes**), `QuizScene.js` (fenêtre du quiz), `Guide.js` (minimap et objectif).
- Débogage : dans la console (F12), `window.quetes.step = 5` saute à l'étape voulue.

---

## 5. La drogue

| Fonctionnalité | Détail |
|---|---|
| **Le sac louche** | Un sac flotte par terre à l'autre bout de la carte (coin en bas à droite). Il est dessiné par code. |
| **Le choix** | Marcher dessus **gèle le jeu** et ouvre la fenêtre « Prendre la drogue ? » Oui / Non. Avec Non, le sac reste là et se réarme quand on s'éloigne. |
| **L'effet (60 s)** | Le jeu **passe tout seul en vue 3D**, et un **shader** déforme l'image : tourbillon, vagues, zoom qui respire, couleurs décalées, image fantôme, arc-en-ciel, vision en tunnel. Le HUD reste net. |
| **En 2D pendant le trip** | La touche 3 marche encore. En 2D, l'effet est plus léger : couleurs qui tournent et flou. |
| **Démarche croche** | La direction du joueur dévie en vagues, en 2D comme en 3D. |
| **Fin** | Retour automatique en 2D (si c'est la drogue qui avait allumé la 3D) et message « Tu redescends… ». |

Fichiers : `src/drogue/index.js`, `DrugBag.js`, `ChoiceScene.js`, `Trip.js` (shader et durée).

---

## 6. Les bonhommes gonflables

- Le joueur, les policiers, les piétons et le maire sont dessinés en **bonhommes allumettes gonflables**, comme ceux devant les garages. Leur image d'origine reste invisible, pour garder la hitbox.
- **Corps mou simulé** (18 points) : un « souffleur » les pousse vers le haut avec des rafales. Ils s'écrasent, se relèvent, et leurs bras partent dans tous les sens.
- **Démarche tout croche** : élan (ils glissent et dépassent), trébuchements au hasard, visée molle. Les balles restent précises.
- **Touché** : tout le corps revole.
- **Mort** : un **cadavre sans os** reprend le corps avec son élan. Il se fait pousser loin du tueur, a un dernier spasme, s'écrase en nouille, gigote et saigne. Il s'efface après 20 s (max 25 cadavres).
- Couleurs : joueur jaune avec un fusil, policiers bleus avec casquette et fusil, piétons de couleurs au hasard, maire gris avec chapeau.
- Fichiers : `src/gonflable/` (`index.js`, `SoftBody.js`, `StickFigure.js`, `Ragdoll.js`). En 3D : `src/view3d/Gonflable3D.js` applique les bonhommes au squelette des avatars 3D.

---

## 7. L'écran WASTED (mort du joueur)

1. Le son `wasted.mp3`, un flash blanc, des tremblements et un voile rouge qui pulse.
2. La photo `wasted.jpg` arrive en tournoyant dans un cadre polaroid et clignote.
3. **Deux grosses explosions cartoon** couvrent presque tout l'écran, avec flash, boule de feu, lueur, champignon de fumée et BOUM.
4. Les lettres **W-A-S-T-E-D** tombent une par une, rebondissent, gigotent et changent de couleur en arc-en-ciel.
5. Tout l'écran tangue, puis « Appuie sur R pour recommencer » s'affiche.

- Le son s'arrête quand on recommence. L'écran WASTED est visible aussi en vue 3D.
- Fichiers : `src/wasted/` (`index.js`, `WastedScene.js`), `bibliotheque/jeu/sprites/wasted.jpg`, `bibliotheque/jeu/sounds/wasted.mp3`.

---

## 8. La vue 3D (touche 3)

- Le même monde redessiné en 3D, en vue à la première personne. La caméra se place derrière la voiture quand on conduit.
- Bâtiments en cubes texturés, ciel en photo (`src/charles/ciel3d.js`), brouillard.
- Modèles 3D pour les personnages : avatar pour les policiers, modèles de Charles pour les piétons et pour Tung (`src/charles/modeles3d.js`).
- Façades d'immeubles, salon, lampadaires, pots de fleurs, feux de circulation et jardin, aussi en 3D.
- Fichiers : `src/view3d/View3D.js`, `Gonflable3D.js`, `SalonSign3D.js`. Débogage : `window.view3d`.

---

## 9. Le Salon Makeover

- Un cottage crème au toit rose, avec volets bleus, pots de fleurs et enseigne « Salon Makeover » avec des cœurs qui battent (`src/entities/SalonSign.js`).
- **Entrer** (E devant la porte) ouvre l'écran de personnalisation : peau, cheveux, haut, bas, chaussures, avec un aperçu 3D (`src/DressScene.js`).
- L'image 2D du joueur change selon les cheveux et le haut choisis.
- L'entrée (`src/entities/DressShop.js`, symbole « F ») n'est pas dans `map.js` en ce moment : le module des quêtes la pose par code devant la porte, seulement si elle manque.
- Des affiches de memes servent d'easter eggs (`src/entities/MemePoster.js`, symboles 1, 2, 3).

---

## 10. Le décor de la ville

| Décor | Détail | Fichier |
|---|---|---|
| **Immeubles** | Chaque bâtiment devient un immeuble de brique avec son style (brique, fenêtres, corniche, balcons, porte) et un toit plat (gravier, climatiseurs). | `src/entities/CityBuildings.js` (symbole « h ») |
| **Rues** | Lignes jaunes, bordures de trottoir, lampadaires. | `src/decor/streets.js` |
| **Intersections** | Feux de circulation qui changent de couleur tout seuls, ou panneaux d'arrêt. Décor seulement : personne ne s'arrête. | `src/decor/signals.js` |
| **Jardin central** | Jardin « cottage anglais » : gazon fleuri, allées en dalles, plates-bandes, pommiers en fleurs, arches, bancs, nénuphars. | `src/decor/garden.js` |

---

## 11. Structure des modules

Chaque module ajouté se branche « de l'extérieur » (il enveloppe des méthodes existantes au chargement) et s'active par **une ligne** dans `src/main.js`. Enlever la ligne désactive le module. Chaque `index.js` commence par un **guide de merge** en encadré.

| Module | Ligne dans `src/main.js` |
|---|---|
| Bonhommes gonflables | `import './gonflable/index.js';` |
| Drogue | `import './drogue/index.js';` |
| Écran WASTED | `import './wasted/index.js';` |
| Quêtes | `import './quetes/index.js';` (importe aussi le module drogue, dont il a besoin) |
| Vue 3D | `installView3D(window.game);` |
| Salon Makeover | `DressScene` dans la liste `scene: [...]` |

### Outils de débogage (console du navigateur, F12)

| Objet | Contenu |
|---|---|
| `window.game` | Le jeu Phaser (scènes, textures, sons…) |
| `window.view3d` | La vue 3D (`state.on`, monde, caméra…) |
| `window.quetes` | L'état des quêtes (`step`, `kills`, `talkedSober`…) |
