# Source de la page 3D de Cartesiam Chess

Le TypeScript d'origine est perdu. Cette base vient de la page publiée (état du 30/11), remise en forme.
Les noms restent abrégés par le minifieur et three.js est mélangé au code du jeu (`game.js`).

| Fichier | Contenu |
|---|---|
| `game.js` | code du jeu |
| `style.css` | styles |
| `ai-worker.js` | IA (Web Worker) |
| `ai-loader.js`, `gestures.js` | lancement du worker, gestes tactiles |
| `template.html` | squelette de la page |

On modifie ces fichiers, jamais `../3d/index.html` à la main.

    npm install
    npm run build    # réécrit ../3d/index.html
    npm test         # placement J1 et J2, puis Duo (environ 20 min en rendu logiciel), captures dans shots/

La version 2D a été retirée le 14/12/2026 (`duel/index.html` redirige vers `3d/`).
`../data/bundle.json` reste nécessaire : la page 3D le charge.
