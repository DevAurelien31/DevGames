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

// ───────────── Lot 2 : modificateurs, affixes, élites ─────────────
const ENCMANA = data.encounters.manaCells;
const MODS = Object.keys(data.modifiers), AFX = Object.keys(data.affixes);
let nMods = 0, nAfx = 0, nElite = 0, mix = {};
for (let s = 0; s < 1000; s++) {
  const run = D.newRun("lot2-" + s, kings[s % 5]);
  run.map.forEach((rows, ai) => rows.flat().forEach((nd) => {
    if (!nd.enc || nd.enc.boss) return;
    const e = nd.enc, act = ai + 1;
    ok(e.mods.every((m) => MODS.includes(m)) && e.affixes.every((a) => AFX.includes(a)), "ids connus");
    ok(new Set(e.mods).size === e.mods.length && new Set(e.affixes).size === e.affixes.length, "pas de doublon");
    ok(!(e.mods.includes("couloir") && e.mods.includes("maree")), "couloir x marée");
    ok(!(e.mods.includes("murs") && e.mods.includes("couloir")), "murs x couloir");
    if (nd.type === "elite") { nElite++; ok(e.mods.length >= 1 && e.affixes.length === 2, "élite : 1 modificateur et 2 affixes"); }
    else { ok(e.mods.length <= (act === 3 ? 2 : 1), "modificateurs max"); ok(e.affixes.length <= 1, "affixes max normal"); }
    if (act === 1 && nd.row <= 2) ok(e.affixes.length === 0, "aucun affixe acte 1 rangées 1-2");
    if (e.affixes.includes("embuscade")) ok(e.first === 0, "embuscade : l'ennemi joue en second");
    nMods += e.mods.length; nAfx += e.affixes.length;
    e.mods.forEach((m) => (mix[m] = (mix[m] || 0) + 1)); e.affixes.forEach((a) => (mix[a] = (mix[a] || 0) + 1));
    const T = e.terrain;
    if (e.mods.length) ok(T, "terrain présent");
    if (T) {
      const cells = T.walls.concat(T.traps, T.mana);
      ok(cells.every((c) => c >= 12 && c <= 35), "terrain hors des rangées de départ");
      ok(new Set(T.walls.concat(T.traps)).size === T.walls.length + T.traps.length, "murs et pièges distincts");
      ok(T.walls.every((c) => !ENCMANA.includes(c)) && T.traps.every((c) => !ENCMANA.includes(c)), "rien sur les cases de mana");
      for (let r = 2; r <= 5; r++) ok(T.walls.filter((c) => Math.floor(c / 6) === r).length <= 4, "une rangée n'est jamais fermée");
      if (e.mods.includes("murs")) { const w = new Set(T.walls); ok(T.walls.length >= 4 && T.walls.length <= 6 && T.walls.every((c) => w.has(47 - c)), "murs symétriques 4 à 6"); }
      if (e.mods.includes("pieges")) { ok(T.traps.length === 6 && T.hiddenTraps, "6 pièges cachés"); }
      if (e.mods.includes("couloir")) ok(T.walls.length === 8, "couloir : 8 murs de bord");
      if (e.mods.includes("maree")) ok(T.tide && T.tide.every === 3, "marée");
      if (e.mods.includes("mana")) ok(T.mana.length === 2, "2 cases de mana");
      ok(!!T.fog === e.mods.includes("brouillard"), "brouillard");
    }
    ok(e.timer === (e.mods.includes("chrono") ? 30 : 0), "chrono court");
  }));
}
console.log("lot 2 :", nMods, "modificateurs,", nAfx, "affixes,", nElite, "élites", JSON.stringify(mix));
ok(MODS.concat(AFX).every((k) => mix[k] > 0), "chaque modificateur et chaque affixe est tiré au moins une fois");

// compilation du combat : statuts de départ
function findNode(run, pred) { for (const row of run.map.flat()) for (const n of [].concat(row)) if (n && n.enc && !n.enc.boss && pred(n)) return n; return null; }
for (const [aff, check] of [
  ["blinde", (f) => f.setup.foe.shield === true],
  ["hatif", (f) => f.setup.foe.firstMoves === 1],
  ["fantomatique", (f) => f.setup.foe.ghost.length === 1 && f.setup.foe.ghost[0] >= 0 && f.setup.foe.ghost[0] < f.foe.units.length],
  ["enchaine", (f) => f.setup.own.immo.length === 1 && f.setup.own.immo[0] < f.own.length],
]) {
  let found = 0;
  for (let s = 0; s < 400 && !found; s++) {
    const run = D.newRun("fx" + s, "roi_indomptable"); D.draftPick(run, run.draft.offers.slice(0, 2));
    run.team.push("seisme", "aimant"); // équipe de 4
    const nd = findNode(run, (n) => n.enc.affixes.includes(aff) && n.act === 1 && n.type !== "boss");
    if (!nd) continue;
    run.phase = "prefight"; run.pos = nd.id;
    const f = D.fightSetup(run); ok(check(f), "setup " + aff); found++;
    ok(JSON.stringify(D.fightSetup(run)) === JSON.stringify(f), "setup stable");
    if (aff === "enchaine") { const r2 = JSON.parse(JSON.stringify(run)); r2.fight = null; r2.team = r2.team.slice(0, 2); ok(!D.fightSetup(r2).setup.own.immo, "Enchaîné ignoré avec 2 unités"); }
  }
  ok(found === 1, "affixe " + aff + " trouvé");
}
// Rejeu : même terrain, mêmes affixes, mêmes statuts
{
  let run, nd;
  for (let s = 0; s < 400 && !nd; s++) { run = D.newRun("rj" + s, "roi_diplomate"); D.draftPick(run, run.draft.offers.slice(0, 2)); nd = findNode(run, (n) => n.enc.mods.length && n.enc.affixes.length && n.act === 1); }
  run.phase = "prefight"; run.pos = nd.id; run.reprieves.push({ type: "rejeu" });
  const f1 = JSON.stringify(D.fightSetup(run)); D.fightResult(run, false);
  ok(run.phase === "prefight" && JSON.stringify(D.fightSetup(run)) === f1, "Rejeu : mêmes modificateurs, affixes et statuts");
}
console.log("OK lot 2 :", n, "vérifications au total");

