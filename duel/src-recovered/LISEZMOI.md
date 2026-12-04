# Source reconstruite de la page 3D (Cartesiam Chess)

Le dossier `src/` d'origine (TypeScript) a été perdu lors d'une réinitialisation de la machine de travail.
Cette version est reconstruite depuis le build publié : `main.pretty.js` est le code JavaScript du jeu (three.js inclus)
remis en forme, avec les identifiants raccourcis par le minifieur.

- `main.pretty.js` : code du jeu, à modifier ici.
- `raw_style.txt` : CSS ; `raw_aiw.txt` : worker de l'IA ; `raw_*.txt` : morceaux de la page HTML.
- `python3 assemble.py main.pretty.js ../3d/index.html` : reconstruit la page 3D.
- `t_play.js` : test automatisé (Playwright) qui joue un début de partie et prend des captures.
- `proj.py` : projection caméra utilisée pour caler les cristaux des tours sur les repères de l'utilisateur.
