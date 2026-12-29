# Replay

Trois outils dans le navigateur, sans compte ni envoi de video :

- **Tir au foot** : squelette, trainee du pied et du ballon, vitesses, angles, video verticale 1080 x 1920.
- **Radar** : vitesse d'un objet qui traverse l'image, a partir d'une longueur connue.
- **Lucarne** : points selon l'endroit ou le ballon entre dans le but, sur une video filmee de derriere (`lucarne.html`) ou en direct avec la camera (`direct.html`). Solo ou 1v1, total de frappes par personne et nombre d'affilee au choix, 6, 8, 15 cases ou lucarnes seulement.

En ligne : https://valentinhnn.github.io/replay/ (branche `gh-pages` : le contenu de `dist/`).

Sur le PC : double-clic sur `Replay.cmd`. Modifier : `npm run dev`, puis `npm run build`.

## Code

- `src/video.js` : lecture image par image et export (mediabunny).
- `src/suivi-objet.js` : suivi d'un objet ; `src/corps.js` : corps et ballon (MediaPipe) ; `src/tir.js` : mesures et conseils ; `src/rendu.js` : le film.
- `src/mesure-vitesse.js` : vitesses et correction des mouvements du telephone ; `src/radar.js` : la page radar.
- `src/but.js` : suivi du ballon vers le but et zones de points (sans acces a la page) ; `src/lucarne.js` : la page. Changer les points ou les cases : `GRILLES` dans `but.js`.
- Direct : `src/veille.js` (attend le ballon pose, voit la frappe, analyse 2 s d'images), `src/direct-travail.js` (le fait tourner a part), `src/direct.js` (camera, jeu, voix). Partage avec la video : `src/partie.js` (regles, choix des cases), `src/reperes.js` (coins et ballon), `src/scene.js` (dessins). `src/decor.js` : voit si le telephone a bouge (pause, reprise) et retrouve le but pour le recalage.
- La camera exige une adresse en https sur telephone (localhost suffit sur le PC).
- `essais/lucarne/` : `flou.mjs <clip> <graine>` analyse un clip avec des reperes decales, `essai-flou.mjs` compare aux tirs attendus.
- `essais/cases.mjs` et `essais/partie.mjs` : cases et regles. `essais/lucarne/essai-direct.mjs <clip> <graine> [lenteur]` : joue un clip comme une camera. `bouge.sh <serie1|serie2>`, `essai-recaler.mjs <clip>`, `essai-reprise.mjs` : telephone qui bouge, but retrouve, reprise de la partie. `essai-auto.mjs` : recalage automatique. `essais/fausse-camera.js` : essayer `direct.html` sans telephone.
- `essais/` : videos et scripts de test, a copier dans `public/` pour s'en servir avec `npm run dev`.

## Precision verifiee

- Radar, videos de synthese : 80 km/h mesures 81 ; 50 mesures 50 ; 30 avec telephone en mouvement mesures 30 a 31.
- Tir, meme video a 30, 60 et 240 images/s : 37,2, 37,5 et 38,5 km/h. La vitesse vraie n'est pas connue : c'est un test de coherence.

- Lucarne, 8 clips Pexels (2 terrains) et 2 series montees : 39 tirs trouves sur 39, aucun faux, reperes decales de 6 px. Reglages faits sur ces memes clips. Gauche-droite stable a 2 % pres ; hauteur a 5-10 % pres. A la barre, le verdict (dessous, barre, dessus) change selon les reperes : ces tirs sont marques « a verifier ». Aucun clip n'entre en lucarne.

- Direct, memes clips joues en temps reel : 39 tirs sur 39 (3 jeux de reperes), aucun faux. Resultat 0,5 a 1,1 s apres l'arrivee du ballon sur plan fixe, puis la trajectoire est rejouee. Appareil 4 fois plus lent : 0,6 a 1,7 s. Tenu a la main : 2 a 6 s. Telephone qui bouge (12 cas simules) : pause en 1 s, sauf glissement tres leger, suivi sans pause. Jamais essaye sur un vrai telephone.
- Tirs simules dans tout le but (`essais/lucarne/essai-visee.mjs <scene> <hauteur>`, vol physique) : 70 reconnus sur 75 entre 9 et 16 m, ecart median 1 a 3 % en largeur et 1 a 8 % en hauteur ; 12 sur 15 a 20 m, moins precis.

Video d'essai : « Boykickingball-slowmotion-tokyo-20160423 », Wikimedia Commons, CC BY 4.0.

Non inclus dans ce depot : `public/wasm/` (a copier depuis `node_modules/@mediapipe/tasks-vision/wasm`), `public/modeles/` (modeles MediaPipe) et `essais/` (videos). Utilise MediaPipe (Apache 2.0), Mediabunny (MPL 2.0) et les polices Sofia Sans (OFL).
