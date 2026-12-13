# Prompt : jeu 3D d'alunissage dans le navigateur

## Rôle
Tu es un développeur de jeux web senior, expert en Three.js, en physique de jeu et en game design. Tu livres un jeu complet, jouable, soigné et performant, pas une démo technique.

## Objectif
Crée **ASTRO LANDER**, un jeu d'alunissage en 3D qui tourne dans le navigateur. Le joueur pilote un module d'atterrissage soumis à la gravité et doit se poser en douceur sur des plateformes, en gérant son carburant, son inclinaison et sa vitesse. Le jeu comprend plusieurs niveaux qui changent chacun de décor et ajoutent un nouveau défi. Un système de score de type arcade et un tableau des meilleurs scores avec le nom des joueurs donnent envie de rejouer.

## Contraintes techniques
- **Stack** : HTML + JavaScript (ES modules) + **Three.js** (chargé par import map depuis un CDN). Aucune étape de build : on ouvre `index.html` via un petit serveur local (`npx serve` ou `python3 -m http.server`) et ça marche.
- **Zéro asset externe** : terrain, module, ciel, effets et sons sont tous **générés de façon procédurale** (géométries Three.js, shaders, bruit Simplex/Perlin, Web Audio API).
- **Performance** : 60 FPS sur un portable récent. Physique à **pas de temps fixe** (120 Hz, avec accumulateur), rendu découplé.
- **Architecture modulaire** :
  - `main.js` : boucle et états du jeu
  - `physics.js` : physique du module
  - `lander.js` : modèle 3D et propulseurs
  - `terrain.js` : génération du terrain et collisions
  - `levels.js` : niveaux décrits par des données
  - `hud.js` : interface en vol
  - `score.js` : calcul du score
  - `leaderboard.js` : tableau des meilleurs scores
  - `audio.js` : sons synthétisés
  - `fx.js` : particules et effets
- **Niveaux pilotés par les données** : chaque niveau est un objet de configuration (gravité, terrain, plateformes, dangers, météo, palette, carburant…). Ajouter un niveau ne demande aucun nouveau code moteur, sauf pour une mécanique vraiment nouvelle.

## Mécanique de base (identique dans tous les niveaux)
### Physique
- Gravité propre à chaque niveau (en m/s²), inertie complète et rotation sur 3 axes.
- **Moteur principal** : poussée proportionnelle selon l'axe du module. Il consomme du carburant.
- **Propulseurs d'attitude (RCS)** : tangage et roulis, avec amortissement léger. Ils consomment un peu de carburant.
- Option « assistance de stabilisation », activable dans les réglages pour les débutants, qui réduit le score.
- Traînée atmosphérique et vent dans les niveaux qui ont une atmosphère.

### Atterrissage
Un atterrissage n'est valide que si, **au moment du contact des pieds** :
- la vitesse verticale est inférieure à 2,0 m/s ;
- la vitesse horizontale est inférieure à 1,0 m/s ;
- l'inclinaison est inférieure à 10° ;
- les **4 pieds** reposent sur la plateforme.

Au-delà de ces seuils, c'est le crash : explosion, débris et perte d'une vie. Prévoir aussi une marge de « rebond » : un contact un peu dur abîme le module, ce qui coûte des points, sans le détruire.

### Collisions et terrain
- Collisions précises avec le terrain (heightmap) et les obstacles.
- Chaque pied a son propre point de contact.

### Contrôles
- **Clavier** : `Espace` ou `W` pour la poussée, `flèches` ou `ZQSD`/`WASD` pour l'attitude, `C` pour changer de caméra, `P` pour la pause, `R` pour recommencer le niveau.
- **Manette** : support via la Gamepad API.
- **Tactile** : en bonus si le temps le permet.

### Caméras
- Caméra de poursuite lissée (par défaut).
- Caméra cockpit.
- Caméra orbitale libre.
- Zoom automatique à l'approche du sol.

## HUD (lisible, style instrumentation spatiale)
- Altitude radar et vitesses verticale et horizontale, avec un code couleur vert, orange ou rouge selon les seuils d'atterrissage.
- Jauge de carburant avec une alerte sonore et visuelle sous 20 %.
- Horizon artificiel et indicateur d'inclinaison.
- Flèche ou marqueur 3D vers la plateforme cible, avec la distance.
- Multiplicateur de la plateforme visée.
- Score en cours, combo, vies restantes, chronomètre.
- Minicarte en vue de dessus (optionnelle).

## Système de score (arcade, conçu pour le high score)
Le score d'un atterrissage se calcule ainsi :

```
score = (base + précision + douceur + carburant + temps + bonus_collectes) × multiplicateur_plateforme × combo
```

### Composantes
- **Base** : 1 000 points par atterrissage réussi.
- **Précision** : jusqu'à 500 points selon la distance au centre de la plateforme (cible dessinée au sol).
- **Douceur** : jusqu'à 500 points. Plus la vitesse verticale au contact est faible, plus le bonus est élevé.
- **Carburant** : 2 points par unité de carburant restant.
- **Temps** : un bonus dégressif par rapport au « par » chronométrique du niveau.
- **Multiplicateur de plateforme** : ×1 (large et facile), ×2, ×3 ou ×5 (minuscule et dangereuse). Le joueur choisit son risque.
- **Combo** : chaque atterrissage « PARFAIT » d'affilée (précision > 90 % et vitesse < 0,5 m/s) augmente le multiplicateur de combo (×1,0 → ×1,25 → ×1,5 → ×2,0, au maximum). Un atterrissage normal ne change pas le combo. Un crash le remet à zéro.
- **Collectibles** : des cristaux de carburant ou des balises flottent sur le parcours et rapportent des points et/ou du carburant.

### Pénalités
- Atterrissage dur (module abîmé) : −300 points.
- Assistance de stabilisation activée : ×0,8.

### Notes et progression
- **Note par atterrissage** : S, A, B ou C, affichée avec une animation et un son de récompense.
- **Médailles de niveau** : bronze, argent ou or selon des seuils de score. Elles sont stockées et visibles dans le sélecteur de niveaux.
- **Vies** : 3 modules par partie. Une vie bonus est accordée tous les 25 000 points.

### Mode campagne et mode entraînement
- **Mode campagne** : les niveaux s'enchaînent et le score se cumule. La partie se termine quand le joueur n'a plus de vies ou quand il a fini le dernier niveau.
- **Mode entraînement** : niveau au choix parmi ceux débloqués, sans classement global, mais avec un record personnel par niveau.

## Tableau des meilleurs scores
- À la fin d'une partie, si le score entre dans le **top 10**, un écran façon borne d'arcade demande le nom du joueur (3 à 12 caractères, saisie clavier ou manette).
- Chaque entrée contient : rang, nom, score, niveau atteint, nombre de PARFAITS, date.
- Le tableau est accessible depuis le menu principal. Le score qui vient d'être inscrit est mis en évidence.
- **Persistance** : `localStorage` par défaut, derrière une interface `LeaderboardProvider` (`getTop(n)`, `submit(entry)`). Cette interface permettra de brancher plus tard un backend en ligne (Supabase, Firebase…) sans toucher au reste du code. Prévoir une protection minimale : validation des données et nettoyage du nom saisi.
- Tableau séparé des records par niveau.

## Niveaux
Chaque niveau introduit **un nouveau décor et un nouveau défi**, en gardant la même idée de base : se poser.

| # | Nom | Gravité | Décor | Nouveau défi |
|---|-----|---------|-------|--------------|
| 1 | **Mer de la Tranquillité** (Lune) | 1,62 | Plaine grise, Terre à l'horizon, ciel étoilé | Tutoriel guidé : une seule grande plateforme ×1, beaucoup de carburant, astuces à l'écran |
| 2 | **Champ de cratères** (Lune) | 1,62 | Relief accidenté, ombres dures | **Plusieurs plateformes à multiplicateurs** à choisir (×1 à ×5) ; terrain qui pardonne moins |
| 3 | **Canyon martien** (Mars) | 3,72 | Ciel orangé, falaises rouges | **Vent et rafales** (avec une manche à air visible) et traînée atmosphérique ; plateforme au fond d'un canyon |
| 4 | **Banquise d'Europe** | 1,31 | Glace bleue fissurée, Jupiter immense dans le ciel | **Geysers cryogéniques** périodiques qui projettent le module ; plateforme **glissante** (la vitesse horizontale doit être quasi nulle) |
| 5 | **Astéroïde rebelle** | 0,4 | Rocher sombre, ceinture d'astéroïdes, soleil rasant | **Plateforme mobile** sur un astéroïde en rotation ; débris flottants à éviter ; gravité très faible donc le moindre excès de poussée fait rebondir |
| 6 | **Volcans d'Io** | 1,80 | Soufre jaune, coulées de lave, éclairage rouge | **Éruptions** qui projettent des roches ; **courants thermiques** ascendants ; la lave est mortelle |
| 7 | **Nuit sur Titan** | 1,35 | Brume orange épaisse, lacs de méthane | **Visibilité réduite** : de nuit, le module n'a que son **projecteur** pour éclairer le sol ; traînée forte ; il faut d'abord trouver la plateforme grâce au radar |
| 8 | **Mission de sauvetage** (Lune de Saturne) | 2,5 | Anneaux de Saturne, base abandonnée | **Plusieurs atterrissages successifs** : se poser près de 3 astronautes, puis revenir à la base, avec un seul plein de carburant |
| 9 | **Arrimage orbital** | 0 (+ petits courants) | Station spatiale en rotation, Terre en dessous | **Plateforme en mouvement** sur une station ; il faut entrer dans un hangar étroit ; contrôle très fin de l'attitude |
| 10 | **Tempête finale** (exoplanète) | 6,0 | Planète inconnue, deux soleils, éclairs | **Tout combiné** : gravité forte, vent, pluie de météores, plateforme mobile ×5, carburant limité |

Pour chaque niveau :
- palette et éclairage propres (lumière principale, ambiance, brouillard, skybox procédurale avec étoiles, planètes et nébuleuses) ;
- carte de titre animée au lancement ;
- court briefing (une phrase sur le nouveau défi) ;
- seuils de médailles ;
- « par » chronométrique.

La difficulté doit monter progressivement. Chaque niveau doit être **faisable** avec le carburant prévu : vérifie-le en le jouant toi-même.

## Sensations de jeu (« juice »)
- **Particules du moteur** : flamme, fumée et poussière soulevée près du sol (dépendant de l'altitude). Petits jets visibles pour le RCS.
- **Tremblements de caméra** légers sous forte poussée et forts lors d'un crash. **Ralenti** de 0,5 s au moment du contact.
- **Explosion** : débris physiques, flash lumineux, onde de choc.
- **Atterrissage réussi** : poussière qui retombe, feux de la plateforme qui passent au vert, note qui apparaît, compteur de score qui défile.
- **Audio synthétisé avec Web Audio** :
  - grondement du moteur modulé par la poussée ;
  - souffle du RCS ;
  - alarmes (carburant bas, vitesse excessive) ;
  - jingle de réussite ;
  - explosion ;
  - nappe d'ambiance propre à chaque niveau.
  - Réglages de volume et touche `M` pour couper le son.
- **Direction artistique** : low-poly stylisé avec un éclairage soigné et du post-traitement léger (bloom sur les flammes et la lave, vignette). Cohérence visuelle forte.

## Écrans et flux
1. **Menu principal** : Jouer (campagne), Entraînement (sélection des niveaux avec médailles et verrous), Meilleurs scores, Réglages, Comment jouer. Un module flotte en arrière-plan.
2. **En jeu** : HUD.
3. **Pause** : reprendre, recommencer, réglages, quitter.
4. **Fin de niveau** : détail animé de chaque composante du score, note, médaille, bouton « niveau suivant ».
5. **Game over / victoire** : score final, saisie du nom si le joueur entre dans le top 10, puis tableau des scores.
6. **Réglages** : volume, sensibilité, inversion des axes, assistance de stabilisation, qualité graphique (basse, moyenne, haute).

## Méthode de travail attendue
1. **D'abord la boucle de base** : un module, un terrain plat, la gravité, la poussée, l'atterrissage et le crash, un HUD minimal. Elle doit être jouable et amusante avant tout le reste. Règle le « feel » : un module trop nerveux ou trop mou ruine le jeu.
2. Ensuite le score, puis le tableau des scores, puis les niveaux 1 à 3.
3. Puis les niveaux 4 à 10, l'audio, les effets et les menus.
4. Pour finir, un passage d'équilibrage et de polish.

## Livrables
- Le code complet et fonctionnel, organisé en modules.
- Un `README.md` :
  - comment lancer le jeu ;
  - les contrôles ;
  - les règles de score ;
  - comment ajouter un niveau ;
  - comment brancher un backend de classement.
- Des **critères d'acceptation** que tu vérifies toi-même avant de rendre le travail :
  - [ ] Le jeu se lance sans erreur dans la console sous Chrome, Firefox et Safari.
  - [ ] Les 10 niveaux sont jouables, terminables, et chacun apporte un défi distinct.
  - [ ] Atterrissage, atterrissage dur et crash sont bien détectés selon les seuils.
  - [ ] Le score, le combo, les multiplicateurs et les médailles sont calculés correctement.
  - [ ] Le top 10 persiste après un rechargement de la page. La saisie du nom fonctionne au clavier et à la manette.
  - [ ] Le jeu tient 60 FPS en qualité moyenne.
  - [ ] Aucun asset externe en dehors de Three.js (et de ses addons) chargé par CDN.

Si tu dois faire des arbitrages, privilégie dans cet ordre : **le plaisir de pilotage → la clarté de l'information → la variété des niveaux → la beauté visuelle**.
