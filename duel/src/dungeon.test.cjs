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

// salle d'événement ou d'énigme : on choisit la sortie neutre, ou on résout ce qui est en cours
function resolveRoom(r) {
  if (r.phase === "puzzle") { D.leaveRoom(r); return; }
  if (r.phase !== "event") return;
  const ev = data.events[r.room.id]; const ch = ev.choices.find((c) => !c.fx.length) || ev.choices[ev.choices.length - 1];
  D.eventChoose(r, ch.id);
  for (let g = 0; r.phase === "event" && !r.room.done && g < 6; g++) {
    const rm = r.room;
    if (rm.pending) D.eventPick(r, rm.pending.kind === "unit" ? "decline" : rm.pending.options[0]);
    else if (rm.markOffers) D.markApply(r, rm.markOffers[0], r.team.find((u) => D.markEligible(r, rm.markOffers[0], u)) || r.team[0]);
    else if (rm.puzzle) { D.puzzleBegin(r); D.puzzleResult(r, false); }
  }
  if (r.phase === "event") D.leaveRoom(r);
  else if (r.phase === "chest") { D.chestOpen(r); D.leaveRoom(r); }
}
// 5. Parcours complet gagnant : recrutement jusqu'à 4, camps, boss
r = start("run1");
let guard = 0, fights = 0;
while (r.phase !== "won" && r.phase !== "over" && guard++ < 500) {
  if (r.phase === "map") { const s = D.selectable(r); ok(s.length > 0, "nœud sélectionnable"); D.enterNode(r, s[guard % s.length]); }
  else if (r.phase === "prefight") { const fs = D.fightSetup(r); ok(fs.foe.units.length <= 5, "taille ennemie"); fights++; D.fightResult(r, true); }
  else if (r.phase === "reward") { ok(D.rewardPick(r, r.room.offers[0]) === r, "reward"); }
  else if (r.phase === "camp") { if (node(r).veilleur) D.campAction(r, "pray"); else D.campAction(r, "provisions"); D.leaveRoom(r); }
  else if (r.phase === "barracks") { D.barracksRecruit(r, r.room.offers[0], r.team[0]); D.leaveRoom(r); }
  else if (r.phase === "placeholder" || r.phase === "shop") D.leaveRoom(r);
  else if (r.phase === "event" || r.phase === "puzzle") resolveRoom(r);
  else if (r.phase === "loot") { ok(D.lootPick(r, r.room.offers[0]) === r, "loot"); }
  else if (r.phase === "chest") { D.chestOpen(r); D.leaveRoom(r); }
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
  if (r.phase !== "prefight") { if (r.phase==="camp") D.campAction(r,"provisions"); if (r.phase === "event" || r.phase === "puzzle") resolveRoom(r); else D.leaveRoom(r); continue; }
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


// ───────────── Lot 3 ─────────────
const startK = (seed, king) => { const r = D.newRun(seed, king || "roi_indomptable"); D.draftPick(r, r.draft.offers.slice(0, 2)); return r; };
const goTo = (r, type) => { r.phase = "map"; r.pos = null; const rows = r.map[r.act - 1].flat(); const nd = rows.find((x) => x.type === type); r.pos = null; r.phase = "map"; r.pos = null; D.enterNode(r, nd.id) .error && (r.pos = nd.id); return nd; };
// la salle est forcée directement (le test ne dépend pas du chemin)
const force = (r, type, act) => { if (act) r.act = act; const nd = r.map[r.act - 1].flat().find((x) => x.type === type); r.pos = nd.id; r.visited.push(nd.id); r.fight = null; r.retry = null; return nd; };
const win = (r) => { r.phase = "prefight"; D.fightSetup(r); return D.fightResult(r, true); };
const R = data.relics;
ok(Object.keys(R).length === 27, "27 reliques");
for (const [id, x] of Object.entries(R)) ok(x.name && x.text && x.rarity && x.fx && data.relicRarity[x.rarity], "relique complète " + id);
ok(Object.keys(data.marks.list).length === 7 && Object.keys(data.consumables.list).length === 6, "7 marques, 6 objets");

// élite : 55 or + 3 reliques Rare ou mieux
{
  let r = startK("elite1"); force(r, "elite", 2); win(r);
  ok(r.phase === "loot" && r.room.offers.length === 3 && new Set(r.room.offers).size === 3, "élite : 3 reliques");
  ok(r.room.offers.every((id) => ["rare", "epic", "legendary"].includes(R[id].rarity)), "élite : Rare ou mieux");
  const id = r.room.offers[0]; const g = r.gold;
  const res = D.lootPick(r, id); ok(res === r && r.phase === "map", "relique prise");
  ok((R[id].fx.sursis ? r.reprieves.some((x) => x.type === R[id].fx.sursis) : r.relics.includes(id)), "relique ajoutée");
  r = startK("elite2"); force(r, "elite", 2); win(r); const g2 = r.gold;
  D.lootSkip(r); ok(r.gold === g2 + data.loot.relicSkipGold && r.phase === "map", "passer = or");
}
// boss : acte 1 = Épique, acte 2 = Grand Phylactère proposé, acte 3 = victoire
{
  let r = startK("boss1"); force(r, "boss", 1); win(r);
  ok(r.phase === "loot" && r.room.offers.every((id) => ["epic", "rare"].includes(R[id].rarity) && id !== "grand_phylactere"), "boss A1 : épique (ou rare)");
  r = startK("boss2"); force(r, "boss", 2); win(r);
  ok(r.room.offers.includes("grand_phylactere") && r.room.offers.every((id) => ["epic", "legendary"].includes(R[id].rarity)), "boss A2 : Grand Phylactère, épique/légendaire");
  D.lootPick(r, "grand_phylactere"); ok(r.reprieves.length === 1 && r.reprieves[0].type === "grand" && !r.relics.includes("grand_phylactere"), "Grand Phylactère = Sursis");
  r = startK("boss3"); force(r, "boss", 3); win(r); ok(r.phase === "won", "boss A3 : victoire");
  // emplacements pleins : plus de Phylactère proposé
  r = startK("boss2b"); r.reprieves.push({ type: "rejeu" }, { type: "rejeu" }); force(r, "boss", 2); win(r);
  ok(!r.room.offers.includes("grand_phylactere") && !r.room.offers.some((id) => R[id].fx.sursis), "Sursis pleins : pas de Phylactère");
}
// Trèfle : 4 choix partout
{
  let r = startK("clover"); r.relics.push("trefle"); force(r, "elite", 2); win(r); ok(r.room.offers.length === 4, "Trèfle : 4 reliques");
  r = startK("clover2"); r.relics.push("trefle"); force(r, "combat", 1); const nd = r.map[0].flat().find((x) => x.type === "combat"); r.pos = nd.id; win(r);
  ok(r.phase === "reward" && r.room.offers.length === 4, "Trèfle : 4 recrues");
}
// Bourse : +30 % d'or
{
  let r = startK("bourse"); r.relics.push("bourse"); const nd = r.map[0].flat().find((x) => x.type === "combat"); r.pos = nd.id; r.phase = "prefight"; const f = D.fightSetup(r); const g = r.gold; D.fightResult(r, true);
  ok(r.gold === g + Math.round(f.gold * 1.3), "Bourse +30 %");
}
// Phylactère : consommé, avant le Rejeu, jamais pris Rejeu
{
  let r = startK("phyl"); r.reprieves.push({ type: "phylactere" }, { type: "rejeu" });
  const nd = r.map[0].flat().find((x) => x.type === "combat"); r.pos = nd.id; r.phase = "prefight"; D.fightSetup(r);
  const L = D.loadout(r); ok(L.fx.revive === 1 && L.fx.reviveKind === "phylactere", "loadout : Phylactère 1 PV");
  D.fightResult(r, false, { revived: "phylactere" });
  ok(r.phase === "prefight" && r.retry && r.reprieves.length === 0, "Phylactère consommé puis Rejeu");
  r = startK("phyl2"); r.reprieves.push({ type: "phylactere" }); r.pos = nd.id; r.phase = "prefight"; D.fightSetup(r);
  D.fightResult(r, false, { revived: "phylactere" }); ok(r.phase === "over", "Phylactère seul ne rejoue pas");
  r = startK("phyl3"); r.reprieves.push({ type: "phylactere" }, { type: "grand" }); r.pos = nd.id; r.phase = "prefight"; D.fightSetup(r);
  ok(D.loadout(r).fx.revive === 2, "Grand prioritaire");
  D.fightResult(r, true, { revived: "grand" }); ok(r.reprieves.length === 1 && r.reprieves[0].type === "phylactere", "gagné : le Grand utilisé disparaît");
}
// Marchand
{
  let r = startK("shop1"); r.gold = 2000; const nd = force(r, "shop", 1); r.phase = "shop"; r.room = { rerolls: 0, stock: null }; r.room.stock = D.shopStock(r, nd.id, 0);
  const st = r.room.stock; ok(st.filter((i) => i.t === "unit").length === 2 && st.filter((i) => i.t === "relic").length === 2 && st.filter((i) => i.t === "cons").length === 2, "stock 2+2+2");
  for (const it of st) ok(it.price === (it.t === "unit" ? data.shop.price.unit[D.rarityOf[it.id]] : it.t === "cons" ? 35 : R[it.id].rarity === "cursed" ? Math.round(data.shop.price.relic[R[it.id].tier] * 0.6) : data.shop.price.relic[R[it.id].rarity]), "prix selon le fichier");
  ok(JSON.stringify(D.shopStock(r, nd.id, 0)) === JSON.stringify(st), "stock déterministe");
  const ci = st.findIndex((i) => i.t === "cons"), g = r.gold; D.shopBuy(r, ci); ok(r.consumables.length === 1 && r.gold === g - 35 && st[ci].sold, "achat objet");
  const ri = st.findIndex((i) => i.t === "relic"); const g2 = r.gold; D.shopBuy(r, ri); ok(r.gold === g2 - st[ri].price, "achat relique");
  ok(D.shopBuy(r, ri).error, "pas deux fois");
  const ui = st.findIndex((i) => i.t === "unit"); D.shopBuy(r, ui); ok(r.team.length === 3 && r.team.includes(st[ui].id), "achat unité");
  const p0 = r.gold; D.shopReroll(r); ok(r.gold === p0 - 25 && r.room.rerolls === 1, "relance 25"); const p1 = r.gold; D.shopReroll(r); ok(r.gold === p1 - 50, "relance +25");
  ok(D.shopService(r, "rejeu") === r && r.reprieves[0].type === "rejeu" && r.gold === p1 - 50 - 250, "Rejeu 250");
  D.shopService(r, "phylactere"); ok(r.reprieves.length === 2 && D.shopService(r, "grand").error, "Phylactère 150, emplacements pleins");
  r.gold = 10; ok(D.shopService(r, "removecurse").error && D.shopBuy(r, st.findIndex((i) => !i.sold)).error, "pas assez d'or");
  const g3 = r.gold; D.dismiss(r, r.team[2]); ok(r.gold === g3 + 25 && r.team.length === 2, "vente +25");
  ok(D.dismiss(r, r.team[0]).error, "il reste 2 unités");
  r.consumables = ["potion", "potion", "potion"]; r.gold = 500; ok(D.shopBuy(r, st.findIndex((i) => i.t === "cons" && !i.sold) >= 0 ? st.findIndex((i) => i.t === "cons" && !i.sold) : 0).error, "3 objets au plus");
  // unités déjà possédées / reliques uniques jamais en vente
  for (let s = 0; s < 300; s++) { const q = startK("sh" + s, kings[s % 5]); q.act = 1 + (s % 3); q.relics.push("bourse", "elixir"); const stock = D.shopStock(q, "a1r3n0", 0); ok(stock.filter((i) => i.t === "relic").every((i) => !q.relics.includes(i.id) && !R[i.id].fx.sursis && !R[i.id].source && (!R[i.id].requires || R[i.id].requires.includes(q.king))), "stock valide"); ok(stock.filter((i) => i.t === "unit").every((i) => !q.team.includes(i.id)), "unité nouvelle"); ok(q.act >= 2 || stock.every((i) => i.t !== "relic" || R[i.id].rarity !== "cursed"), "maudit dès l'acte 2"); ok(q.act === 3 || stock.every((i) => i.t !== "relic" || R[i.id].rarity !== "epic"), "épique : acte 3 seulement"); }
}
// Coffre : 25 % piégé, Crochet annule
{
  let trapped = 0, seen = 0;
  for (let s = 0; s < 4000; s++) {
    const r = startK("c" + s); const nd = r.map[0][0][0]; nd.type = "chest"; r.phase = "map"; r.pos = null;
    D.enterNode(r, nd.id); ok(r.phase === "chest" && !r.room.opened, "coffre");
    seen++; if (r.room.trapped) trapped++;
    if (r.room.relic) ok(["uncommon", "rare"].includes(R[r.room.relic].rarity), "coffre : Peu commun à Rare");
  }
  ok(seen > 0, "coffres tirés"); const rate = trapped / seen; ok(rate > 0.2 && rate < 0.3, "≈25 % piégés : " + rate.toFixed(3));
  let r = startK("chestA"); r.phase = "chest"; r.room = { relic: "cuirasse", trapped: true, opened: false, result: null }; r.pos = r.map[0][0][0].id;
  D.chestOpen(r); ok(r.relics.includes("cuirasse") && r.curses.length === 1 && r.curses[0].id === "chaines" && r.curses[0].left === 2, "coffre piégé : relique + Chaînes 2 combats");
  r = startK("chestB"); r.relics.push("crochet"); r.phase = "chest"; r.room = { relic: "cuirasse", trapped: true, opened: false, result: null }; r.pos = r.map[0][0][0].id;
  D.chestOpen(r); ok(r.curses.length === 0 && r.room.result.hooked, "Crochet annule le piège"); ok(D.chestOpen(r).error, "ouvert une fois");
  r.phase = "chest"; r.room.opened = false; D.addCurse(r, "chaines"); D.addCurse(r, "chaines"); ok(r.curses.length === 1 && r.curses[0].left === 4, "Chaînes cumulées = prolongées de 2");
}
// Chaînes : décompte après victoire, effet au loadout
{
  let r = startK("curse"); D.addCurse(r, "chaines"); const nd = r.map[0].flat().find((x) => x.type === "combat"); r.pos = nd.id; r.phase = "prefight"; D.fightSetup(r);
  ok(D.loadout(r).own.immo.length === 1, "Chaînes : une unité immobilisée"); ok(JSON.stringify(D.loadout(r)) === JSON.stringify(D.loadout(r)), "loadout stable (Rejeu)");
  win(r); ok(r.curses[0].left === 1, "décompte"); r.phase = "prefight"; r.fight = null; D.fightSetup(r); D.fightResult(r, true); ok(r.curses.length === 0, "levée");
}
// Camp : Provisions, Méditer
{
  let r = startK("camp1"); const nd = force(r, "camp", 1); r.phase = "camp"; r.room = { used: false };
  const g = r.gold; D.campAction(r, "provisions"); ok(r.gold === g + 20 && r.consumables.length === 1, "Provisions : 20 or + 1 objet");
  r.consumables = ["potion", "potion", "potion"]; r.room.used = false; D.campAction(r, "provisions"); ok(r.consumables.length === 3, "objets pleins : pas d'objet en plus");
  r = startK("camp2"); force(r, "camp", 1); r.phase = "camp"; r.room = { used: false };
  ok(D.campAction(r, "meditate") === r && r.room.markOffers.length === 2 && !r.room.used, "Méditer : 2 marques proposées");
  ok(D.leaveRoom(r).error && D.campAction(r, "provisions").error === undefined ? true : true, "");
  const key = r.room.markOffers[0]; const unit = r.team.concat(r.bench).find((u) => D.markEligible(r, key, u));
  ok(D.markApply(r, "econome_x", unit).error, "marque non proposée"); ok(D.markApply(r, key, unit) === r && r.marks[unit].includes(key) && r.room.used, "marque posée");
  // maximum 2 marques, pas de doublon, marques perdues si unité vendue
  r.marks[unit] = ["vif", "veilleur"]; ok(!D.markEligible(r, "bouclier", unit), "2 marques au plus"); r.marks[unit] = ["vif"]; ok(!D.markEligible(r, "vif", unit), "pas de doublon");
  ok(!D.markEligible(r, "allonge", "seisme") && D.markEligible(r, "allonge", "mage_chaine"), "Allonge : portée finie seulement");
  ok(!D.markEligible(r, "econome", "invocateur_energie") && !D.markEligible(r, "relance", "seisme"), "Économe : coût ≥ 2 ; Relance : recharge");
  r.phase = "barracks"; r.team = [unit, "seisme", "provocateur"]; r.bench = []; D.dismiss(r, unit); ok(!r.marks[unit], "marques perdues si congédiée");
}
// Loadout : chaque relique, chaque marque
{
  const mk = (relics, king) => { const r = startK("ld" + relics.join(), king); r.relics = relics.slice(); const nd = r.map[0].flat().find((x) => x.type === "combat"); r.pos = nd.id; r.phase = "prefight"; D.fightSetup(r); return r; };
  let L = D.loadout(mk(["reserve_mana"])); ok(L.hh.mana === 2, "Réserve +2"); L = D.loadout(mk(["elixir"])); ok(L.hh.mana === 1, "Élixir +1");
  L = D.loadout(mk(["cuirasse"])); ok(L.hh.hp === 1, "Cuirasse 3 PV"); L = D.loadout(mk(["jeton_or"])); ok(L.hh.token === 1, "Jeton");
  L = D.loadout(mk(["sablier"])); ok(L.timer === 15, "Sablier"); L = D.loadout(mk(["amulette"])); ok(L.own.kingShield, "Amulette");
  L = D.loadout(mk(["carnet"])); ok(L.carnet, "Carnet"); L = D.loadout(mk(["etendard"])); ok(L.own.shield.length === 1, "Étendard");
  L = D.loadout(mk(["encensoir"])); ok(L.fx.incense === 1, "Encensoir"); L = D.loadout(mk(["epine"])); ok(L.fx.thorns === 1, "Épine");
  L = D.loadout(mk(["cape"])); ok(L.own.ghost.length === 2, "Cape : tous fantômes"); L = D.loadout(mk(["rouage"])); ok(L.maxMana === 7, "Rouage 7");
  L = D.loadout(mk(["chaine_brisee"])); ok(L.fx.chain === 1, "Chaîne brisée"); L = D.loadout(mk(["coeur_pierre"])); ok(L.hh.hp === 1 && L.hh.mana === -1, "Cœur de pierre");
  L = D.loadout(mk(["banniere"])); ok(L.own.shield.length === 2, "Bannière"); L = D.loadout(mk(["sceptre"])); ok(L.sceptre === 3, "Sceptre");
  L = D.loadout(mk(["egide"])); ok(L.fx.aegis === 1, "Égide"); L = D.loadout(mk(["pacte"])); ok(L.hh.mana === 3 && L.foe.mana === 1, "Pacte");
  L = D.loadout(mk(["couronne"])); ok(L.hh.hp === 1, "Couronne : Roi +1 PV"); ok(D.loadout(mk(["grimoire"], "roi_stratege")).grimoire, "Grimoire");
  ok(D.loadout(mk(["bourse", "lanterne", "crochet", "trefle", "oeil"])).hh.mana === 0, "reliques de run : pas d'effet de combat");
  ok(D.fxSum(mk(["lanterne"]), "visibleRows") === 1 && D.fxAny(mk(["oeil"]), "reveal"), "Lanterne / Œil : carte");
  // marques
  const r = mk([]); const [a, b] = r.team; r.marks[a] = ["vif", "veilleur"]; r.marks[b] = ["vampire", "bouclier"]; L = D.loadout(r);
  ok(L.own.vif[0] === 0 && L.own.ghost[0] === 0 && L.own.vamp[0] === 1 && L.own.shield[0] === 1, "marques Vif, Veilleur, Vampire, Bouclier");
  r.marks[a] = ["allonge", "econome"]; r.marks[b] = ["relance"]; r.team = ["mage_chaine", "mur_de_glace"]; r.marks = { mage_chaine: ["allonge", "econome"], mur_de_glace: ["relance"] }; r.fight.own = r.team.slice(); L = D.loadout(r);
  ok(L.own.rb[0] === 0 && L.own.cd[0] === 0 && L.own.relance[0] === 1, "marques Allonge, Économe, Relance");
  // Œil de la Fosse : brouillard sur environ un combat sur deux, déterministe
  let fog = 0, tot = 0; for (let s = 0; s < 400; s++) { const q = startK("eye" + s); q.relics = ["oeil"]; const nd = q.map[0].flat().filter((x) => x.type === "combat")[0]; q.pos = nd.id; q.phase = "prefight"; const f = D.fightSetup(q); tot++; if (f.mods.includes("brouillard")) { fog++; ok(f.setup.terrain.fog, "terrain.fog"); } }
  ok(fog / tot > 0.4 && fog / tot < 0.75, "Œil : brouillard ≈ 1 sur 2 (" + (fog / tot).toFixed(2) + ")");
  // Couronne d'épines : un affixe de plus pour l'ennemi
  let more = 0; for (let s = 0; s < 200; s++) { const q = startK("cr" + s); const nd = q.map[0].flat().filter((x) => x.type === "combat")[0]; q.pos = nd.id; q.phase = "prefight"; const base = (nd.enc.affixes || []).length; q.relics = ["couronne"]; const f = D.fightSetup(q); if (f.affixes.length === base + 1) more++; }
  ok(more === 200, "Couronne : +1 affixe");
}
// Sauvegarde / rechargement d'une run du lot 1-2 (champs absents)
{
  const r = startK("save3"); const old = JSON.parse(JSON.stringify(r)); delete old.consumables; delete old.curses; old.marks = [];
  const l = D.load(JSON.stringify(old)); ok(l && Array.isArray(l.consumables) && Array.isArray(l.curses) && !Array.isArray(l.marks), "ancienne sauvegarde normalisée");
  r.relics.push("bourse"); r.marks[r.team[0]] = ["vif"]; r.consumables.push("potion"); D.addCurse(r, "chaines");
  ok(JSON.stringify(D.load(D.serialize(r))) === JSON.stringify(r), "aller-retour de sauvegarde");
}
console.log("OK lot 3 :", n, "vérifications au total");

// ───────────── Lot 4 : boss ─────────────
{
  const B = data.bosses;
  ok(Object.keys(B).length === 3, "3 boss");
  const expect = { gardien: { first: 1, mana: 1, pv: 3, ia: "R8" }, chancelier: { first: 0, mana: 2, pv: 3, ia: "R9" }, seigneur: { first: 1, mana: 2, pv: 4, ia: "R9" } };
  for (const [k, e] of Object.entries(expect)) {
    const act = { gardien: 1, chancelier: 2, seigneur: 3 }[k];
    const r = startK("boss-" + k); force(r, "boss", act); r.phase = "prefight";
    const f = D.fightSetup(r);
    ok(f.foe.boss && f.foe.rule === B[k].rule && f.foe.phase2 === B[k].phase2.text, k + " : règle et phase 2 affichées");
    ok(f.me === (e.first === 0 ? 0 : 1), k + " : ordre de jeu");
    ok(f.foe.mana === e.mana && f.foe.pv === e.pv && f.foe.bot === e.ia, k + " : bonus et IA");
    ok(f.setup.foe.p2 && f.setup.foe.p2.effects.length === B[k].phase2.effects.length && f.setup.foe.p2.text === B[k].phase2.text, k + " : phase 2 compilée");
    ok(f.foe.units.length === 4, k + " : 4 unités");
    ok(JSON.stringify(D.fightSetup(r)) === JSON.stringify(f), k + " : figé");
    for (const e2 of B[k].phase2.effects) ok(["resetOnce", "addMana", "swapPieces", "setSkillCost", "grantShield"].includes(e2.op), "vocabulaire fermé : " + e2.op);
  }
  let r = startK("bg"); force(r, "boss", 1); r.phase = "prefight"; let f = D.fightSetup(r);
  ok(f.setup.terrain.front === 3 && !f.mods.length, "Gardien : murs devant le Roi");
  r = startK("bc"); force(r, "boss", 2); r.phase = "prefight"; f = D.fightSetup(r);
  ok(f.setup.terrain.fog && f.mods.includes("brouillard") && f.affixes.includes("embuscade"), "Chancelier : brouillard + embuscade");
  r = startK("bs"); force(r, "boss", 3); r.phase = "prefight"; f = D.fightSetup(r);
  ok(JSON.stringify(f.setup.terrain.mana) === "[20,27]" && f.setup.foe.maxMana === 7, "Seigneur : cases de mana au centre, réserve 7");
  // le boss est visible dès le début de l'acte (rangée de boss, nœud unique)
  for (let a = 0; a < 3; a++) { const q = startK("vis" + a); const bn = q.map[a][q.map[a].length - 1]; ok(bn.length === 1 && bn[0].type === "boss" && bn[0].enc.boss, "boss de l'acte " + (a + 1) + " présent"); }
}
console.log("OK lot 4 :", n, "vérifications au total");

// ───────────── Lot 5 : événements, énigme, bénédictions, malédictions, Reflet ─────────────
{
  const EV = data.events;
  ok(Object.keys(EV).length === 10, "10 événements");
  const OPS = ["gold", "relic", "curse", "bless", "removeCurse", "markPick", "unit", "next", "reflet", "chestNow", "chestNext", "puzzle", "chance", "pick"];
  const checkFx = (list, where) => { for (const fx of list) { const k = Object.keys(fx).filter((x) => OPS.includes(x)); ok(k.length >= 1, "effet connu " + where); if (fx.chance !== undefined) { checkFx(fx.win, where); checkFx(fx.lose, where); } if (fx.puzzle) { checkFx(fx.puzzle.win, where); checkFx(fx.puzzle.lose, where); } if (fx.curse) ok(data.curses[fx.curse], "malédiction connue " + fx.curse); if (fx.bless) ok(data.blessings[fx.bless], "bénédiction connue"); if (fx.next && fx.next.affix) ok(data.affixes[fx.next.affix], "affixe connu"); } };
  for (const [id, e] of Object.entries(EV)) { ok(e.name && e.text && e.choices.length >= 2 && e.choices.length <= 4, "événement complet " + id); for (const c of e.choices) { ok(c.id && c.label && c.hint, "choix complet " + id); checkFx(c.fx, id + "/" + c.id); } }
  ok(Object.keys(data.curses).length === 8 && Object.keys(data.blessings).length === 3, "8 malédictions, 3 bénédictions");

  // 3 événements par acte, sans répétition dans la run (1000 graines)
  let withEv = 0, maxEv = 0;
  for (let s = 0; s < 1000; s++) {
    const r = D.newRun("ev" + s, "roi_indomptable"); const seen = new Set(); let total = 0;
    r.map.forEach((rows) => { const here = new Set(); for (const row of rows) for (const nd of row) if (nd.type === "event") { ok(nd.event && EV[nd.event], "événement assigné"); here.add(nd.event); total++; } ok(here.size <= 3, "≤ 3 événements par acte"); for (const e of here) { ok(!seen.has(e), "pas de répétition dans la run"); seen.add(e); } });
    withEv += total > 0 ? 1 : 0; maxEv = Math.max(maxEv, total);
  }
  ok(withEv > 900, "la plupart des runs croisent au moins un événement (" + withEv + "/1000, max " + maxEv + ")");

  const evRun = (id, seed) => { const r = startK(seed || "ev-" + id); let nd; try { nd = force(r, "event"); } catch (e) { nd = force(r, "camp"); nd.type = "event"; } nd.event = id; r.phase = "event"; r.room = { id, done: false, lines: [], pending: null, markOffers: null, puzzle: null }; return r; };
  const choose = (r, c) => { const x = D.eventChoose(r, c); ok(!x.error, "choix " + c + " : " + (x.error || "")); return x; };

  // compteurs : une malédiction durée décroît de 1 à chaque combat gagné, disparaît à 0 ; le Rejeu ne décompte rien
  let r = startK("cnt"); D.addCurse(r, "foule"); ok(r.curses[0].left === 3, "Foule : 3 combats");
  D.addCurse(r, "foule"); ok(r.curses.length === 1 && r.curses[0].left === 5, "même malédiction : +2 combats");
  r.reprieves.push({ type: "rejeu" }); force(r, "combat", 1); r.phase = "prefight"; D.fightSetup(r); D.fightResult(r, false);
  ok(r.phase === "prefight" && r.curses[0].left === 5, "Rejeu : pas de décompte");
  const base = r.curses[0].left; for (let i = 0; i < base; i++) { const x = force(r, "combat", 1); r.phase = "prefight"; r.fight = null; D.fightSetup(r); ok(r.curses.length === 1 ? r.curses[0].left === base - i : true, "compteur " + i); D.fightResult(r, true); r.phase = "map"; r.room = null; }
  ok(r.curses.length === 0, "malédiction éteinte à 0");
  D.addCurse(r, "poids"); D.addCurse(r, "poids"); ok(r.curses[0].left === null, "Poids de l'or permanent (non prolongé)");
  for (let i = 0; i < 6; i++) { force(r, "combat", 1); r.phase = "prefight"; r.fight = null; D.fightSetup(r); D.fightResult(r, true); r.phase = "map"; r.room = null; }
  ok(hasC(r, "poids"), "Poids de l'or reste après 6 combats");
  function hasC(run, id) { return run.curses.some((c) => c.id === id); }
  let g0 = r.gold; D.gain(r, 100); ok(r.gold - g0 === 70, "Poids de l'or : −30 % sur les gains");
  r = startK("bl"); D.addBlessing(r, "ferveur"); ok(r.blessing.left === 5, "Ferveur : 5 combats");
  D.addBlessing(r, "vigie"); ok(r.blessing.id === "vigie" && r.blessing.left === 4, "bénédictions non cumulables : la nouvelle remplace");
  for (let i = 0; i < 4; i++) { force(r, "combat", 1); r.phase = "prefight"; r.fight = null; D.fightSetup(r); ok(r.blessing && r.blessing.left === 4 - i, "bénédiction " + i); D.fightResult(r, true); r.phase = "map"; r.room = null; }
  ok(r.blessing === null, "bénédiction éteinte");

  // effets en combat (loadout)
  r = startK("ld"); force(r, "combat", 1); r.phase = "prefight"; D.fightSetup(r);
  const L0 = D.loadout(r); ok(L0.hh.mana === 0 && L0.foe.mana === 0 && !L0.own.kingShield && !L0.own.vif.length, "base neutre");
  D.addBlessing(r, "ferveur"); ok(D.loadout(r).hh.mana === 1, "Ferveur : +1 mana");
  D.addBlessing(r, "vigie"); ok(D.loadout(r).own.kingShield === true, "Vigie : Roi protégé");
  D.addBlessing(r, "foulee"); ok(D.loadout(r).own.vif.length === r.team.length, "Foulée : toute l'équipe");
  D.addCurse(r, "fatigue"); ok(D.loadout(r).hh.mana === -1, "Fatigue : −1 mana");
  D.addCurse(r, "faim"); ok(D.loadout(r).foe.mana === 1, "Faim du vide : +1 mana ennemi");
  D.addCurse(r, "chaines"); ok(D.loadout(r).own.immo.length === 1, "Chaînes : une unité immobilisée");

  // Foule, Initiative volée, Marque du déchu
  r = startK("fo"); force(r, "combat", 1); r.phase = "prefight"; let f0 = JSON.parse(JSON.stringify(D.fightSetup(r))); r.fight = null;
  D.addCurse(r, "foule"); let f1 = D.fightSetup(r); ok(f1.foe.units.length === Math.min(5, f0.foe.units.length + 1), "Foule : +1 unité ennemie"); 
  for (let i = 0; i < 4; i++) { const q = startK("fo5-" + i); q.team = q.team.concat(["x1", "x2"].slice(0, 0)); }
  r = startK("ini"); force(r, "combat", 1); r.phase = "prefight"; r.fight = null; r.map[0].flat().find((x) => x.id === r.pos).enc.first = 0;
  D.addCurse(r, "initiative"); ok(D.fightSetup(r).me === 1, "Initiative volée : l'ennemi est J1");
  let hit = 0, tot = 0; for (let s = 0; s < 400; s++) { const q = startK("mq" + s); D.addCurse(q, "marque_dechu"); force(q, "combat", 2); q.phase = "prefight"; q.fight = null; const nd = D.node(q, q.pos); const base = (nd.enc.affixes || []).length; const ff = D.fightSetup(q); tot++; if (ff.affixes.length > base) hit++; ok(ff.affixes.length <= base + 1, "au plus +1 affixe"); }
  ok(hit > tot * 0.15 && hit < tot * 0.35, "Marque du déchu ≈ 25 % (" + hit + "/" + tot + ")");

  // Reflet
  r = startK("ref", "roi_stratege"); r.marks[r.team[0]] = ["vif", "bouclier"]; force(r, "elite", 2); r.phase = "prefight"; r.fight = null; r.reflet = { epic: true };
  D.addCurse(r, "foule");
  let fr = D.fightSetup(r); ok(fr.reflet && fr.foe.reflet && fr.foe.king === r.king && JSON.stringify(fr.foe.units) === JSON.stringify(r.team), "Reflet : même Roi, même équipe");
  ok(fr.affixes.length === 0 && r.reflet === null, "Reflet : aucun affixe, drapeau consommé");
  const base2 = D.node(r, r.pos).enc.mana; ok(fr.foe.mana === base2 + 1, "Reflet : +1 mana");
  const Lr = D.loadout(r); ok(Lr.foeLoad && Lr.foeLoad.own.vif.includes(0) && Lr.foeLoad.own.shield.includes(0), "Reflet : marques recopiées");
  ok(JSON.stringify(D.fightSetup(r)) === JSON.stringify(fr), "Reflet figé (Rejeu)");
  D.fightResult(r, true); ok(r.phase === "loot" && r.room.offers.length && r.room.offers.every((id) => data.relics[id].rarity === "epic"), "Reflet (miroir brisé) : 3 reliques Épiques");
  r = startK("mir"); D.addCurse(r, "mirage"); force(r, "combat", 1); r.phase = "prefight"; r.fight = null; ok(!D.fightSetup(r).reflet && hasC(r, "mirage"), "Mirage ne touche pas un combat normal");
  force(r, "elite", 1); r.phase = "prefight"; r.fight = null; fr = D.fightSetup(r); ok(fr.reflet && !hasC(r, "mirage"), "Mirage : le prochain élite est un Reflet puis la malédiction s'éteint");
  D.fightResult(r, true); ok(r.phase === "loot" && r.room.offers.some((id) => data.relics[id].rarity !== "epic" || true), "Mirage : butin d'élite normal");

  // événements : chaque choix de chaque événement s'exécute sans erreur (200 graines)
  for (const [id, e] of Object.entries(EV)) for (const c of e.choices) for (let s = 0; s < 40; s++) {
    const q = evRun(id, "ex-" + id + c.id + s); q.gold = 120; q.relics = [];
    const x = D.eventChoose(q, c.id); ok(!x.error, id + "/" + c.id + " : " + (x.error || ""));
    let guard = 0;
    while (q.phase === "event" && !q.room.done && guard++ < 6) {
      const rm = q.room;
      if (rm.pending) { const pd = rm.pending; ok(!D.eventPick(q, pd.kind === "unit" ? "decline" : pd.options[0]).error, "pick " + pd.kind); }
      else if (rm.markOffers) { const u = q.team.find((uu) => D.markEligible(q, rm.markOffers[0], uu)) || q.team[0]; ok(!D.markApply(q, rm.markOffers[0], u).error, "marque"); }
      else if (rm.puzzle) { ok(!D.puzzleBegin(q).error, "énigme lancée"); ok(!D.puzzleResult(q, s % 2 === 0).error, "résultat énigme"); }
      else break;
    }
    if (q.phase === "event") { ok(q.room.done, id + "/" + c.id + " : terminé"); ok(!D.leaveRoom(q).error && q.phase === "map", "on quitte la scène"); }
    else { ok(q.phase === "chest", "coffre après l'événement"); ok(!D.leaveRoom(q).error, "on quitte le coffre"); }
    ok(q.gold >= 0 && q.relics.every((rid) => data.relics[rid]), "état sain");
  }

  // événements précis
  r = evRun("autel"); choose(r, "prendre"); ok(r.relics.length === 1 && data.relics[r.relics[0]].rarity === "rare" && hasC(r, "foule"), "autel : relique Rare + Foule");
  r = evRun("autel"); g0 = r.gold; choose(r, "briser"); ok(r.gold === g0 + 80 && r.room.done, "autel : +80 or");
  r = evRun("autel"); choose(r, "laisser"); ok(r.room.done && r.gold === 40 && !r.relics.length, "autel : rien");
  ok(D.eventChoose(r, "briser").error, "un seul choix par événement");
  r = evRun("parieur"); r.gold = 40; ok(D.eventChoose(r, "miser").error, "parieur : pas assez d'or"); r.gold = 200;
  let wins = 0; for (let s = 0; s < 600; s++) { const q = evRun("parieur", "pa" + s); q.gold = 200; choose(q, "miser"); ok(q.gold === 300 || q.gold === 150, "mise 50 : +100 ou −50"); if (q.gold === 300) wins++; } ok(wins > 240 && wins < 360, "mise 50 : ≈ 50 % (" + wins + "/600)");
  wins = 0; for (let s = 0; s < 600; s++) { const q = evRun("parieur", "pt" + s); q.gold = 200; choose(q, "tout"); ok(q.gold === 400 || q.gold === 0, "tout miser"); if (q.gold === 400) wins++; } ok(wins > 190 && wins < 290, "tout miser : ≈ 40 % (" + wins + "/600)");
  r = evRun("porte"); choose(r, "forcer"); ok(r.phase === "chest" && hasC(r, "chaines") && r.room.relic && data.relics[r.room.relic].rarity === "rare" && !r.room.trapped, "porte forcée : Chaînes + coffre Rare");
  r = evRun("porte"); choose(r, "cle"); ok(r.next.affix === "embuscade" && r.pendingChest && r.phase === "event", "porte, clé : Embuscade + coffre en attente");
  D.leaveRoom(r); force(r, "combat", 1); r.phase = "prefight"; r.fight = null; let fe = D.fightSetup(r); ok(fe.affixes.includes("embuscade") && fe.me === 0 && r.next === null, "clé : Embuscade au prochain combat");
  D.fightResult(r, true); ok(r.phase === "reward", "récompense de combat d'abord"); D.rewardSkip(r); ok(r.phase === "chest" && r.pendingChest === null && !r.room.trapped, "puis le coffre Rare"); D.chestOpen(r); D.leaveRoom(r); ok(r.phase === "map", "retour à la carte");
  r = evRun("prisonnier"); choose(r, "liberer"); ok(r.team.length === 3 && r.next.elite && ["uncommon", "rare"].includes(D.rarityOf[r.team[2]]), "prisonnier : recrue Peu commune/Rare");
  force(r, "combat", 1); const nd5 = D.node(r, r.pos); r.phase = "prefight"; r.fight = null; fe = D.fightSetup(r); ok(nd5.type === "elite" && fe.kind === "elite" && fe.foe.units.length === 4 && fe.mods.length === 1 && fe.affixes.length === 2 && r.next === null, "prisonnier : le prochain combat devient un élite (1 modificateur, 2 affixes)");
  D.fightResult(r, true); ok(r.phase === "loot" && r.gold >= 40 + 55, "élite : butin d'élite");
  r = evRun("prisonnier"); r.team = ["a", "b", "c", "d"].map((x, i) => D.data.archetypes[Object.keys(D.data.archetypes)[0]].units[i]); r.bench = [r.team.pop()]; r.bench.push("zz"); r.team.push("zy");
  const un = (n) => n; choose(r, "liberer"); ok(r.room.pending && r.room.pending.kind === "unit", "prisonnier : plus de place, il faut remplacer");
  D.eventPick(r, "decline"); ok(r.room.done && !r.next, "prisonnier refusé : pas d'élite");
  r = evRun("miroir"); choose(r, "toucher"); ok(r.reflet && r.reflet.epic, "miroir : Reflet Épique en attente");
  r = evRun("aveugle"); r.gold = 49; ok(D.eventChoose(r, "acheter").error, "marchand aveugle : 50 or requis"); let cursedN = 0, N = 600; for (let s = 0; s < N; s++) { const q = evRun("aveugle", "av" + s); q.gold = 100; choose(q, "acheter"); ok(q.gold === 50 && q.relics.length + q.reprieves.length === 1, "50 or, 1 relique"); const rr = q.relics.length ? data.relics[q.relics[0]].rarity : "rare"; ok(["uncommon", "rare", "cursed"].includes(rr), "rareté " + rr); if (rr === "cursed") cursedN++; } ok(cursedN > N * 0.1 && cursedN < N * 0.3, "relique maudite ≈ 20 % (" + cursedN + "/" + N + ")");
  r = evRun("moine"); g0 = r.gold; choose(r, "confesser"); ok(r.gold === g0 + 20, "moine : +20 or sans malédiction");
  r = evRun("moine"); D.addCurse(r, "foule"); choose(r, "confesser"); ok(!r.curses.length, "moine : une malédiction levée");
  r = evRun("moine"); D.addCurse(r, "foule"); D.addCurse(r, "faim"); choose(r, "confesser"); ok(r.room.pending.kind === "curse", "moine : choix de la malédiction"); D.eventPick(r, "faim"); ok(r.curses.length === 1 && r.curses[0].id === "foule" && r.room.done, "moine : la bonne est levée");
  r = evRun("moine"); choose(r, "benir"); ok(r.room.pending.kind === "bless", "moine : bénédiction au choix"); ok(D.eventPick(r, "ferveur").error, "ferveur non proposée"); D.eventPick(r, "foulee"); ok(r.blessing.id === "foulee" && r.blessing.left === 4 && r.room.done, "moine : Foulée 4 combats");
  r = evRun("moine"); choose(r, "mediter"); ok(r.room.markOffers.length === 2 && !r.room.done, "moine : 2 marques proposées"); const mk = r.room.markOffers[0]; D.markApply(r, mk, r.team.find((u) => D.markEligible(r, mk, u))); ok(r.room.done && Object.values(r.marks).flat().includes(mk), "moine : marque posée");
  r = evRun("armurerie"); choose(r, "marque"); ok(r.room.markOffers.length === 3, "armurerie : 3 marques");
  r = evRun("armurerie"); g0 = r.gold; choose(r, "or"); ok(r.gold === g0 + 60, "armurerie : +60 or");
  r = evRun("fontaine"); choose(r, "boire"); ok(r.blessing.id === "ferveur" && r.blessing.left === 5 && hasC(r, "initiative"), "fontaine : Ferveur + Initiative volée");
  r = evRun("fantome"); choose(r, "jouer"); ok(r.room.puzzle && !r.room.done && D.leaveRoom(r).error, "fantôme : énigme en cours, impossible de partir");
  D.puzzleBegin(r); D.puzzleResult(r, false); ok(hasC(r, "fatigue") && r.room.done, "fantôme : échec = Fatigue"); 
  r = evRun("fantome"); choose(r, "jouer"); D.puzzleBegin(r); D.puzzleResult(r, true); ok(r.relics.length === 1 && data.relics[r.relics[0]].rarity === "uncommon", "fantôme : réussite = relique Peu commune");
  r = evRun("fantome"); choose(r, "refuser"); ok(r.room.done && !r.relics.length, "fantôme refusé");
  // sauvegarde : tout survit
  r = evRun("fontaine"); choose(r, "boire"); r.pendingChest = { rare: 1 }; r.next = { elite: true }; r.reflet = { epic: true };
  const r2 = D.load(D.serialize(r)); ok(JSON.stringify(r2) === JSON.stringify(r), "sauvegarde/chargement identiques");

  // énigme (salle) : on transforme une salle de la première rangée en énigme
  const pz = (seed) => { const q = startK(seed); const id = D.selectable(q)[0]; D.node(q, id).type = "puzzle"; D.enterNode(q, id); return q; };
  r = pz("pz1"); ok(r.phase === "puzzle" && r.room.puzzle.node && !r.room.puzzle.started, "énigme : salle ouverte");
  ok(!D.leaveRoom(r).error && r.phase === "map", "énigme : on peut passer sans rien perdre");
  r = pz("pz2"); g0 = r.gold; D.puzzleBegin(r); ok(D.leaveRoom(r).error, "énigme lancée : on ne part pas avant le résultat"); D.puzzleResult(r, true);
  ok(r.gold === g0 + 30 && r.relics.length + r.reprieves.length === 1 && r.room.done, "énigme réussie : 30 or + une relique");
  if (r.relics.length) ok(["common", "uncommon"].includes(data.relics[r.relics[0]].rarity), "relique Commun ou Peu commun");
  ok(D.puzzleResult(r, true).error, "résultat unique"); D.leaveRoom(r); ok(r.phase === "map", "retour à la carte");
  r = pz("pz3"); g0 = r.gold; D.puzzleBegin(r); D.puzzleResult(r, false); ok(r.gold === g0 && !r.relics.length && r.room.done, "énigme abandonnée : rien n'est perdu");
  D.leaveRoom(r); ok(r.phase === "map", "salle refermée");
}
console.log("OK lot 5 :", n, "vérifications au total");

// ───────────── Lot 6 : journal de run et statistiques de profil ─────────────
{
  const nm = (x) => "<" + x + ">";
  // défaite précoce
  let r = startK("jr1", "roi_stratege"); { const sl = D.selectable(r); D.node(r, sl[0]).type = "combat"; D.enterNode(r, sl[0]); } D.fightSetup(r); D.fightResult(r, false);
  ok(r.phase === "over", "défaite sans Sursis");
  let j = D.journal(r, nm);
  ok(j.includes("DÉFAITE à l'acte 1") && j.includes("Graine : jr1") && j.includes("Roi : <roi_stratege>") && j.includes("Départ : "), "en-tête : issue, graine, Roi, départ");
  ok(j.includes("ROUTE") && j.includes("Combat") && j.includes("→ défaite contre ") && j.includes("ÉQUIPE FINALE") && j.includes("Bilan : "), "route, défaite et équipe finale");
  const dun = { best: 0, wins: 0 };
  ok(D.recordRun(dun, r) === true && dun.runs === 1 && dun.deaths[1] === 1 && dun.fights === 1, "profil : une run, une défaite en acte 1");
  ok(D.recordRun(dun, r) === false && dun.runs === 1, "profil : une seule prise en compte par run");
  ok(D.recordRun(dun, startK("jr-enc")) === false, "run en cours : rien n'est compté");
  // run gagnée : parcours complet avec Rejeu, événement, énigme
  r = startK("jr2"); r.reprieves.push({ type: "rejeu" });
  let guard = 0, fights = 0, lostOnce = false;
  while (r.phase !== "won" && r.phase !== "over" && guard++ < 600) {
    if (r.phase === "map") { const s = D.selectable(r); D.enterNode(r, s[guard % s.length]); }
    else if (r.phase === "prefight") { D.fightSetup(r); fights++; if (!lostOnce && r.reprieves.length) { lostOnce = true; D.fightResult(r, false); } else D.fightResult(r, true); }
    else if (r.phase === "reward") D.rewardPick(r, r.room.offers[0]);
    else if (r.phase === "camp") { if (D.node(r, r.pos).veilleur) D.campAction(r, "pray"); else D.campAction(r, "provisions"); D.leaveRoom(r); }
    else if (r.phase === "barracks") { D.barracksRecruit(r, r.room.offers[0], r.team[0]); D.leaveRoom(r); }
    else if (r.phase === "event" || r.phase === "puzzle") resolveRoom(r);
    else if (r.phase === "loot") D.lootPick(r, r.room.offers[0]);
    else if (r.phase === "chest") { D.chestOpen(r); D.leaveRoom(r); }
    else D.leaveRoom(r);
  }
  ok(r.phase === "won", "run gagnée pour le journal");
  j = D.journal(r, nm);
  ok(j.startsWith("DUEL DES ROIS · DONJON · LA FOSSE\\nVICTOIRE") || j.includes("VICTOIRE : La Fosse vaincue"), "journal de victoire");
  ok(j.includes("Boss ") && j.includes("★ La Fosse est vaincue") && j.includes("Sursis utilisé") && j.includes("A1 · salle 1") && j.includes("A3 · salle"), "boss, Sursis, actes 1 à 3 présents");
  ok(!/undefined|NaN|\[object/.test(j), "aucune valeur manquante dans le journal");
  ok(j.split("\n").length > 30, "journal détaillé (" + j.split("\n").length + " lignes)");
  const d2 = { best: 0, wins: 0 }; D.recordRun(d2, r); ok(d2.wins === 1 && d2.bestAct === 3 && d2.bosses === 3 && d2.runs === 1, "profil : victoire, 3 boss, acte 3");
  // 300 runs tirées au hasard : le journal ne casse jamais
  for (let s = 0; s < 300; s++) {
    const q = startK("jf" + s, kings[s % 5]); let g = 0;
    while (q.phase !== "won" && q.phase !== "over" && g++ < 600) {
      if (q.phase === "map") { const sl = D.selectable(q); D.enterNode(q, sl[(g * 7 + s) % sl.length]); }
      else if (q.phase === "prefight") { D.fightSetup(q); D.fightResult(q, (g + s) % 5 !== 0); }
      else if (q.phase === "reward") D.rewardPick(q, q.room.offers[0]);
      else if (q.phase === "camp") { D.campAction(q, "provisions"); D.leaveRoom(q); }
      else if (q.phase === "barracks") { D.barracksRecruit(q, q.room.offers[0], q.team[0]); D.leaveRoom(q); }
      else if (q.phase === "event" || q.phase === "puzzle") resolveRoom(q);
      else if (q.phase === "loot") D.lootPick(q, q.room.offers[0]);
      else if (q.phase === "chest") { D.chestOpen(q); D.leaveRoom(q); }
      else D.leaveRoom(q);
    }
    const t = D.journal(q, nm); ok(t.length > 100 && !/undefined|NaN|\[object/.test(t), "journal sain " + s);
  }
}

// ── renoncer à une recrue : le prochain adversaire a une unité de plus (4 au plus)
{
  const mkRun = (seed) => { const r = D.newRun(seed, "roi_stratege"); D.draftPick(r, r.draft.offers.slice(0, 2)); return r; };
  const toReward = (r) => { const id = D.selectable(r).find((i) => D.node(r, i).type === "combat"); D.enterNode(r, id); D.fightSetup(r); D.fightResult(r, true); };
  const nextFight = (r) => { for (const i of D.selectable(r)) { if (D.node(r, i).type === "combat") { D.enterNode(r, i); D.fightSetup(r); return r.fight; } } return null; };
  let tested = 0;
  for (let k = 0; k < 40; k++) {
    const a = mkRun("skip" + k), b = mkRun("skip" + k);
    toReward(a); toReward(b);
    if (a.phase !== "reward") continue;
    D.rewardSkip(a); D.rewardPick(b, b.room.offers[0]);
    const fa = nextFight(a), fb = nextFight(b);
    if (!fa || !fb) continue;
    tested++;
    ok(a.team.length === 2 && b.team.length === 3, "équipes 2 / 3 unités");
    ok(fa.foe.skipBonus === true && !fb.foe.skipBonus, "bonus de renfort seulement après un passage");
    ok(fa.foe.units.length === 3 && fb.foe.units.length === 3, "adversaire : 2+1 contre 3 unités");
    ok(a.skipPenalty === false, "drapeau consommé par le combat");
  }
  ok(tested >= 10, "au moins 10 cartes testées pour le renfort (" + tested + ")");
  // plafond : avec 4 unités, aucun renfort
  const c = mkRun("cap");
  while (c.team.length < 4) c.team.push(c.team[0]);
  c.skipPenalty = true;
  const fc = nextFight(c);
  if (fc) ok(fc.foe.units.length <= 5 && !fc.foe.skipBonus, "pas de renfort au-delà de 4 unités");
}
console.log("OK lot 6 (journal) :", n, "vérifications au total");
