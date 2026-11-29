# Activer le jeu en ligne (Firebase, offre gratuite Spark)

1. console.firebase.google.com → Ajouter un projet (sans Google Analytics).
2. Build → **Authentication** → Commencer → onglet « Sign-in method » → activer **Anonyme**.
3. Build → **Realtime Database** → Créer une base (région Europe) → mode verrouillé.
4. Onglet **Règles** → coller le contenu de `online/database.rules.json` → Publier.
5. Paramètres du projet (roue dentée) → Général → « Vos applications » → Web (</>) → noter `apiKey`.
   L'URL de la base (`https://<projet>-default-rtdb.europe-west1.firebasedatabase.app`) est affichée dans Realtime Database.
6. Remplir `fbconfig.json` (à côté de `index.html` dans `duel/` et `duel/3d/`) :
   `{"apiKey":"…","databaseURL":"https://….firebasedatabase.app"}`
7. Authentication → Settings → Domaines autorisés : ajouter `devaurelien31.github.io`.
8. (Recommandé) Google Cloud → Identifiants → restreindre la clé API aux référents `https://devaurelien31.github.io/*`.

Limites de l'offre gratuite : 100 connexions simultanées, 1 Go stocké, 10 Go/mois. Un coup = quelques octets.
Test local sans Firebase : `bun run scripts/fakefb.ts` (port 9099) puis un `fbconfig.json` pointant dessus (apiKey/databaseURL/identityURL/tokenURL = http://localhost:9099).

Fonctionnement : les deux navigateurs rejouent la même partie (moteur déterministe), seuls les coups transitent ; le Roi est choisi par engagement (hash) puis révélation ; l'Elo en ligne est calculé par chaque client (pas de serveur de confiance : suffisant entre amis, contournable par un tricheur motivé).
