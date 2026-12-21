# Donjon La Fosse — calibrage v1 (lot 6)

Mesures faites par IA contre IA avec le simulateur `duel/src/dungeon-sim.cjs`. Ce sont des **ordres de grandeur**, pas des taux de victoire de vrais joueurs.

## Méthode et limites
- Combats complets joués dans le vrai moteur du jeu (page + bots du jeu), équipes identiques des deux côtés, côtés échangés pour annuler l'avantage du premier joueur.
- Temps de réflexion des bots réduit (facteur 0,03 à 0,05, soit 0,3 à 0,5 s au lieu de 10 s pour le niveau le plus fort). Les deux camps ont le même budget, donc la comparaison reste valable, mais la force absolue des bots est plus faible qu'en jeu.
- 40 à 60 parties par mesure : marge d'erreur d'environ ±12 à ±15 points. Aucune conclusion fine.
- Deux processeurs seulement : le simulateur est lent (environ 5 à 7 s par combat).

## Résultats
| Mesure | Résultat | Lecture |
|---|---|---|
| Challenger (R9) contre Grand Maître (R8), 40 parties | R9 gagne 42,5 % (±15) | R9 n'est **pas** plus fort que R8 : même temps de réflexion à 10 % près. L'écart de 85 Elo de la table n'est pas confirmé. |
| +1 mana de départ, mêmes équipes, niveau R7, 60 parties | 46,7 % (±13), soit environ 0 Elo | Mesuré **sans valeur visible** ; la table `Hb` compte +100 Elo. |
| Roi à +1 PV | 55,8 % (±13), soit environ +40 Elo | La table compte +150 Elo. |
| +1 unité | 62,5 % (±12), soit environ +90 Elo | Le seul bonus ennemi clairement fort. |

## Projection du taux de victoire (équivalents Elo)
Calcul sur une run type de 14 combats (acte 1 : 3 normaux, 1 élite, boss ; acte 2 : idem ; acte 3 : 2 normaux, 1 élite, boss), avec la table de difficulté actuelle.

Avec les **valeurs de la table** (mana +100, PV +150 Elo, R9 = 950) : un joueur d'Elo équivalent 1000 gagne environ 64 % des normaux, 25 % des élites, 19 % des boss, et finit la Fosse dans moins de 0,01 % des runs, même avec un Sursis avant chaque boss. Presque impossible.

Avec les **bonus mesurés** (mana 0, PV +40, unité +90) et R9 = R8 :

| Joueur (Elo équivalent) | Normaux | Élites | Boss | Run sans filet | Avec 1 Sursis avant chaque boss |
|---|---|---|---|---|---|
| 800 | 56 % | 29 % | 33 % | 0,00 % | 0,01 % |
| 900 | 68 % | 41 % | 47 % | 0,03 % | 0,46 % |
| 1000 | 78 % | 55 % | 61 % | 0,49 % | 4,7 % |
| 1100 | 86 % | 69 % | 74 % | 3,7 % | 18 % |

Le lien entre l'Elo des bots et la force d'un joueur humain n'est pas mesuré.

## Décision
La table de difficulté n'est **pas modifiée** : la difficulté demandée (quasi impossible, une minorité réussit en beaucoup d'essais) est dans la fourchette de la table actuelle. Il reste à mesurer avec de vrais joueurs.

## À refaire plus tard
- Mesurer avec un budget de temps réel (nuit entière) pour réduire la marge d'erreur.
- Donner à R9 une vraie différence avec R8 (plus de profondeur, pas seulement le temps) si les boss doivent être nettement plus durs.
- Premier combat par paire de départ : non mesuré (trop de paires pour l'échantillon possible).
- L'IA ne voit pas les objets du joueur (Sceptre, Potion, Chaîne d'argent, Sceau).

## Utiliser le simulateur
```
cd duel/src && npm run build
NODE_PATH=$(npm root -g) python3 dungeon_sim_exp.py ab 20 0.05 R9 R8   # niveau A contre B
NODE_PATH=$(npm root -g) python3 dungeon-sim-bonus.py hp1 30 0.03 R7   # bonus mana1, mana2, hp1, hp2, unit1
```
