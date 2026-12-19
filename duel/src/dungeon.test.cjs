const assert = require("assert");
const data = require("../data/dungeon.json");
const D = require("./dungeon.js").create(data);
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };

// 1. Cartes : 1000 graines × 3 actes respectent les garanties
const kings = ["roi_indomptable","roi_stratege","roi_economiste","roi_cataclysmique","roi_diplomate"];
const types = {};
for (let s = 0; s < 1000; s++) {
  const run = D.newRun("seed" + s, kings[s % 5]);
  ok(run.map.length === 3, "3 actes");
  run.map.forEach((rows, ai) => {
    const withIdx = [null, ...rows];
    const pb = D.validateRows(withIdx, ai + 1);
    ok(pb.length === 0, "seed" + s + " acte " + (ai + 1) + " : " + pb.join(","));
    rows.flat().forEach((nd) => { types[nd.type] = (types[nd.type] || 0) + 1; if (nd.type==="combat"||nd.type==="elite"||nd.type==="boss") ok(nd.enc && nd.enc.ia, "enc"); });
  });
  ok(run.draft.offers.length === 4 && new Set(run.draft.offers).size === 4, "draft 4 distincts");
  ok(run.draft.offers.every((u) => D.rarityOf[u] !== "rare"), "pas de rare au draft");
}
console.log("types", types);

// 2. Déterminisme
ok(JSON.stringify(D.newRun("x", "roi_diplomate")) === JSON.stringify(D.newRun("x", "roi_diplomate")), "déterministe");

// 3. Défaite sans Sursis = fin de run
function start(seed) { const r = D.newRun(seed, "roi_indomptable"); D.draftPick(r, r.draft.offers.slice(0, 2)); return r; }
let r = start("loss");
ok(r.phase === "map" && r.team.length === 2 && r.gold === 40 && r.reprieves.length === 0, "départ");
let first = D.selectable(r); ok(first.length >= 2, "choix départ");
D.enterNode(r, first[0]); ok(r.phase === "prefight", "prefight");
let f = D.fightSetup(r); ok(f.foe.units.length === 2, "ennemi = 2 unités");
D.fightResult(r, false); ok(r.phase === "over" && r.result.won === false, "défaite = fin");

// 4. Rejeu : même combat à l'identique
r = start("rejeu"); r.reprieves.push({ type: "rejeu" });
D.enterNode(r, D.selectable(r)[0]);
const f1 = JSON.stringify(D.fightSetup(r));
D.fightResult(r, false);
ok(r.phase === "prefight" && r.reprieves.length === 0 && r.retry.count === 1, "rejeu consommé");
ok(JSON.stringify(D.fightSetup(r)) === f1, "même combat");
D.fightResult(r, false); ok(r.phase === "over", "2e défaite = fin");

// 5. Parcours complet gagnant : recrutement jusqu'à 4, camps, boss
r = start("run1");
let guard = 0, fights = 0;
while (r.phase !== "won" && r.phase !== "over" && guard++ < 500) {
  if (r.phase === "map") { const s = D.selectable(r); ok(s.length > 0, "nœud sélectionnable"); D.enterNode(r, s[guard % s.length]); }
  else if (r.phase === "prefight") { const fs = D.fightSetup(r); ok(fs.foe.units.length <= 5, "taille ennemie"); fights++; D.fightResult(r, true); }
  else if (r.phase === "reward") { ok(D.rewardPick(r, r.room.offers[0]) === r, "reward"); }
  else if (r.phase === "camp") { if (node(r).veilleur) D.campAction(r, "pray"); else D.campAction(r, "provisions"); D.leaveRoom(r); }
  else if (r.phase === "barracks") { D.barracksRecruit(r, r.room.offers[0], r.team[0]); D.leaveRoom(r); }
  else if (r.phase === "placeholder") D.leaveRoom(r);
  ok(r.team.length <= 4 && r.bench.length <= 2 && r.reprieves.length <= 2, "limites");
  ok(new Set(r.team.concat(r.bench)).size === r.team.length + r.bench.length, "pas de doublon");
}
function node(r) { return D.node(r, r.pos); }
ok(r.phase === "won", "run gagnée en " + fights + " combats, phase " + r.phase);
ok(r.team.length === 4, "équipe de 4");
console.log("combats", fights, "or", r.gold, "sursis", r.reprieves.length);

// 6. Taille d'équipe : combats 1-2 à 2 unités puis 3 puis 4
r = start("size"); const sizes = [];
while (sizes.length < 4) {
  const sel = D.selectable(r);
  const cm = sel.find((id) => D.node(r, id).type === "combat") || sel[0];
  D.enterNode(r, cm);
  if (r.phase !== "prefight") { if (r.phase==="camp") D.campAction(r,"provisions"); D.leaveRoom(r); continue; }
  const fs = D.fightSetup(r); sizes.push([r.team.length, fs.foe.units.length]);
  D.fightResult(r, true);
  if (r.phase === "reward") D.rewardPick(r, r.room.offers[0]);
}
console.log("tailles (joueur, ennemi)", JSON.stringify(sizes));
ok(sizes[0][0] === 2 && sizes[1][0] === 3 && sizes[2][0] === 4, "montée en équipe 2→3→4");

// 7. Sauvegarde / reprise identique
r = start("save"); D.enterNode(r, D.selectable(r)[0]); D.fightSetup(r);
const copy = D.load(D.serialize(r));
ok(JSON.stringify(copy) === JSON.stringify(r), "sauvegarde identique");
D.fightResult(r, true); D.fightResult(copy, true);
ok(JSON.stringify(copy) === JSON.stringify(r), "reprise identique");
ok(D.load('{"v":1}') === null && D.load("zzz") === null, "ancienne version rejetée");

// 8. Règles d'équipe
r = start("team");
D.enterNode(r, D.selectable(r)[0]); D.fightSetup(r); D.fightResult(r, true);
ok(r.phase === "reward", "reward < 4 unités");
ok(D.swap(r, r.team[0], "x").error, "pas de remaniement hors camp");
const g0 = r.gold; D.rewardSkip(r); ok(r.gold === g0 + 20, "skip = 20 or");
console.log("OK", n, "vérifications");
