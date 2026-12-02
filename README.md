# Grand Truand Abruti

Persone me veux jouer à mon jeux !!!! Pourtant Claude a tellement mis d'effort dans ce dernier.

Ce que vous avez à faire:

0. Forker ce dépôt et activer GitHub Pages (voir « 1. Mise en place » plus bas).
1. Fix this
2. Make this better
3. Make no mistakes !!!

Soyez créatif tout le monde a accès à un llm mais seulement vous avez accès à votre tête.

## 1. Mise en place (10 minutes)

### a) Préparer son ordinateur (chaque membre)

Installez [Node.js](https://nodejs.org) 22 ou plus, [git](https://git-scm.com) et [VS Code](https://code.visualstudio.com).
Une fois le dépôt cloné et `npm install` fait (voir « d) »), ouvrez le dossier dans VS Code : *File → Open Folder*.
L'autocomplétion (y compris tout Phaser) et le soulignement des erreurs de syntaxe marchent tout seuls, sans extension, grâce à `jsconfig.json`. Les autres erreurs s'affichent en rouge dans le jeu, avec le fichier et la ligne.
Raccourcis : **Ctrl+Espace** pour l'autocomplétion, survoler pour voir la doc, **F12** pour aller à la définition, **Ctrl+Shift+M** pour la liste des erreurs.
Astuce : tapez `this.scene.` dans une entité pour voir tous les outils disponibles.

### b) Forker le dépôt (une seule personne par équipe)

1. Allez sur https://github.com/XavyShmore/Grand-Truand-Abruti et cliquez sur **Fork**, puis **Create fork**.
2. Dans votre fork, ajoutez vos coéquipiers : *Settings → Collaborators → Add people*. Ils doivent accepter l'invitation reçue par courriel.

### c) Activer GitHub Pages (une seule fois, dans le fork)

1. Ouvrez l'onglet **Actions** du fork et cliquez sur **« I understand my workflows, go ahead and enable them »**. GitHub désactive les Actions dans les forks : sans cette étape, rien ne se publie.
2. Allez dans *Settings → Pages*. Sous *Build and deployment → Source*, choisissez **GitHub Actions**.
3. Lancez une première publication : *Actions → Déployer sur GitHub Pages → Run workflow* (ou faites simplement un `git push`).
4. Après 1 à 2 minutes, le jeu est en ligne à `https://<votre-utilisateur>.github.io/Grand-Truand-Abruti/`. L'adresse exacte s'affiche aussi dans *Settings → Pages* et dans le résumé du workflow.
5. Affichez le lien du jeu sur la page du dépôt : sur la page d'accueil du fork, cliquez sur l'engrenage ⚙️ à côté de **About** (colonne de droite), cochez **« Use your GitHub Pages website »**, puis **Save changes**. L'adresse du jeu apparaît alors en haut à droite du dépôt, pour que tout le monde puisse y jouer en un clic.

### d) Travailler en local (chaque membre de l'équipe)

```bash
git clone https://github.com/<votre-utilisateur>/Grand-Truand-Abruti.git
cd Grand-Truand-Abruti
npm install
npm run dev
```

Ouvrez ensuite http://localhost:5173. Chaque fois que vous sauvegardez un fichier, la page se recharge toute seule.
Chaque `git push` sur `main` republie ensuite le jeu en ligne automatiquement.

## 2. Contrôles

| À pied | En voiture | Partout |
|---|---|---|
| **WASD** marcher | **W/S** accélérer / reculer | **F1** voir les hitbox |
| **Souris** viser, **clic** tirer | **A/D** tourner | **R** recommencer (après la mort) |
| **E** parler / monter en voiture | **Espace** frein à main (dérapage), **E** sortir | |

## 3. Comment c'est fait

```
src/
  map.js          ← la carte, en texte. 1 caractère = 1 case.
  entities/       ← TOUT ce qui vit dans le jeu. 1 fichier = 1 chose.  ← vous travaillez surtout ici
  assets/         ← images, sons et polices du jeu, chargés automatiquement
  Entity.js       ← la classe de base de toutes les entités (les hooks)
  GameScene.js    ← construit le monde, collisions, caméra, police
  Hud.js          ← vie, argent, étoiles, messages
bibliotheque/     ← ~1 300 assets en réserve, chargés dès que leur nom apparaît dans le code + catalogue.html
```

Un fichier dans `src/entities/` est **chargé automatiquement**, il n'y a rien à enregistrer nulle part.
Son `static symbol` est le caractère qui le place dans `map.js`.

## 4. Ajouter une chose en 3 étapes

Exemple : un hot-dog qui redonne de la vie.

1. Copier `src/entities/HealthPack.js` en `src/entities/Hotdog.js`.
2. Dans le fichier, changer le nom de la classe, l'image et le symbole :
   ```js
   export default class Hotdog extends Entity {
     static sprite = 'hotdog';   // src/assets/sprites/hotdog.png
     static symbol = 'h';
     onTouch(other) {
       if (!other.isPlayer) return;
       other.hp = Math.min(100, other.hp + 10);
       this.scene.say('Miam !');
       this.destroy();
     }
   }
   ```
3. Mettre des `h` dans `src/map.js`. C'est tout !

### Les hooks (les méthodes à remplir)

| Hook | Appelé quand… |
|---|---|
| `onUpdate(dt)` | à chaque image (`dt` = secondes depuis la dernière image) |
| `onTouch(other)` | quelque chose me touche. `other.isWall` vaut true si c'est un mur, `other.isPlayer` si c'est le joueur |
| `onInteract(player)` | le joueur appuie sur **E** à côté de moi |
| `onHit(damage, from)` | je reçois des dégâts (par défaut : je perds des `hp`) |
| `onDeath(from)` | mes `hp` tombent à 0 (par défaut : je disparais) |

### Les réglages (`static`)

| Réglage | Rôle |
|---|---|
| `sprite` | nom de l'image sans `.png`. Un tableau `['a', 'b']` = une image au hasard |
| `symbol` | caractère dans `map.js` |
| `hp` | points de vie (`Infinity` = invincible) |
| `speed` | vitesse en pixels par seconde |
| `solid` | `true` = bloque et se fait bloquer (personnages, voitures). `false` = on passe à travers (objets à ramasser, zones) |

### Les outils utiles

```js
// Dans une entité :
this.distanceTo(autre)          this.angleTo(autre)
this.moveToward(autre)          this.moveAngle(angle, vitesse)      this.stop()
this.destroy()                  this.setTint(0xff0000)              this.setScale(2)

// Le monde (this.scene) :
this.scene.player               // le joueur (.hp, .money, .ammo, .car)
this.scene.say('Bonjour !')     // message en bas de l'écran
this.scene.addWanted(1)         // +1 étoile de police (négatif pour en enlever)
this.scene.sound.play('coin')   // jouer src/assets/sounds/coin.ogg
this.scene.time.delayedCall(2000, () => { /* dans 2 secondes */ })
new Cash(this.scene, this.x, this.y)   // faire apparaître une entité (importer sa classe)
```

## 5. Recettes rapides

- **Nouvelle image ou nouveau son (vos propres fichiers) :** déposez le fichier dans `src/assets/sprites/` ou `src/assets/sounds/`. Son nom devient sa clé (`chien.png` → `'chien'`). **Noms en minuscules, sans espaces ni accents.** Pour la bibliothèque, il n'y a rien à copier (voir section 6).
- **Nouveau véhicule :** copiez `PoliceCar.js` (il hérite de `Car`) et changez `sprite`, `symbol` et `speed`. Pour la conduite, jouez avec `accel`, `turnRate` et `grip` dans `Car.js`.
- **Nouvel ennemi :** copiez `Cop.js` (il poursuit et tire) ou `Pedestrian.js` (il se promène et fuit).
- **Nouvelle mission :** copiez `MissionGiver.js`. Une mission, c'est un `this.step` qu'on fait avancer.
- **Nouvelle arme :** dans `Player.js`, changez le délai entre les tirs (`200`), tirez plusieurs `Bullet` en éventail ou changez `bullet.damage`.
- **Nouveau terrain :** ajoutez une ligne dans `TILES` en haut de `map.js` (par exemple `'=': { image: 'lava', wall: false }`).
- **Agrandir la carte :** ajoutez des lignes et des colonnes à `map.js`. Toutes les lignes doivent avoir la même longueur.
- **Police plus ou moins méchante :** à la fin de `GameScene.update()` et dans `Cop.js`.

## 6. La bibliothèque d'assets

Le dossier `bibliotheque/` contient environ 1 300 fichiers Kenney (CC0) : personnages (zombies, robots, soldats…), voitures, motos, tanks, armes, tuiles, objets, effets (fumée, feu, explosions), 170 sons et 11 polices. Il n'y a **rien à copier** : un fichier est chargé automatiquement dès que son nom (sans extension) apparaît entre guillemets quelque part dans le code de `src/`. Seuls les fichiers utilisés sont téléchargés par le joueur.

1. Ouvrez `bibliotheque/catalogue.html` : double-cliquez sur le fichier, ou allez sur http://localhost:5173/bibliotheque/catalogue.html pendant que `npm run dev` tourne.
2. Cherchez (par exemple `zombie`, `tank`, `smoke`), puis cliquez sur l'élément : le nom entre guillemets est copié, par exemple `'tankred'`.
3. Collez ce nom dans le code : `static sprite = 'tankred'`, `this.scene.sound.play('laserlarge_000')`, `fontFamily: 'kenpixel'`, ou `image: 'lava'` dans `TILES`. C'est tout.

Limite : le nom doit être écrit en entier. Un nom construit (`` `tank${couleur}` ``) n'est pas détecté : écrivez alors les noms dans un tableau, `['tankred', 'tankblue']`.

Astuces :
- Les images du dossier `effets/` sont blanches, il suffit de les colorer avec `setTint(0xff6600)`.
- Toutes les images de la bibliothèque regardent déjà vers la droite, comme le veut le jeu.

## 7. Règles et évaluation

- Toutes les heures, l'équipe merge son code **à la main, sans agent IA**. Entre deux merges, chacun travaille de son côté, et les agents sont permis.
- L'évaluation porte aussi sur la **qualité** et le **volume** du code.

Pour des merges sans douleur :
- Une branche par personne.
- Une nouvelle chose = un nouveau fichier dans `src/entities/`.
- Évitez de modifier à plusieurs en même temps `GameScene.js`, `Entity.js` et surtout `map.js` (le point chaud) : partagez-vous les zones de la carte, ou désignez une seule personne pour la carte.
- Petits commits, souvent.

## 8. Dépannage

| Problème | Solution |
|---|---|
| Un message rouge en haut de l'écran | C'est l'erreur JavaScript : lisez-la, elle indique le fichier et souvent la ligne. |
| Écran noir sans message | Ouvrez la console avec **F12**. L'objet `game` y est accessible pour inspecter le jeu. |
| Ça marche en local mais pas en ligne | Vérifiez la **casse** des noms de fichiers : GitHub Pages fait la différence entre `Chien.png` et `chien.png`. |
| Pas de son | Le navigateur bloque le son jusqu'au premier clic, d'où l'écran « Cliquez pour jouer ». |
| Une collision ne marche pas | **F1** affiche les hitbox. Vérifiez `solid` et que `onTouch` reçoit bien ce que vous pensez (ajoutez un `console.log(other)`). |
| Le jeu n'est pas en ligne / aucun workflow dans *Actions* | Les Actions ne sont pas activées dans le fork (voir 1c), ou *Settings → Pages → Source* n'est pas sur **GitHub Actions**. |
| La page en ligne n'a pas changé | Attendez la fin du déploiement (onglet *Actions*), puis faites **Ctrl+Shift+R**. |
| Les voitures traversent un peu les murs | Normal : la physique Arcade ne fait pas tourner les hitbox. La voiture a une hitbox carrée de 60 px (voir `Car.js`). |

---

Graphismes et sons : [Kenney](https://kenney.nl), licence CC0 (voir `src/assets/LICENSE.txt`). Moteur : [Phaser 4](https://phaser.io).
