/* Moteur du donjon (Lot 1) : pur, sans DOM, sérialisable. UMD : global DunEngine ou module Node.
   Tout l'état d'une run tient dans un objet JSON (run) ; chaque fonction le modifie et le renvoie,
   ou renvoie { error } sans rien changer. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DunEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = 2;

  // ───────────── Aléatoire déterministe ─────────────
  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function makeRng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next,
      int: (n) => Math.floor(next() * n),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      shuffle(arr) {
        const r = arr.slice();
        for (let i = r.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [r[i], r[j]] = [r[j], r[i]];
        }
        return r;
      },
      weighted(obj) {
        const keys = Object.keys(obj);
        let tot = 0;
        for (const k of keys) tot += obj[k];
        let x = next() * tot;
        for (const k of keys) {
          x -= obj[k];
          if (x < 0) return k;
        }
        return keys[keys.length - 1];
      },
    };
  }
  const sub = (run, ...parts) => makeRng(hash(run.seed + "|" + parts.join("|")));

  function create(data) {
    const E = data.economy;
    const rarityOf = {};
    for (const [r, list] of Object.entries(data.rarity)) for (const u of list) rarityOf[u] = r;

    // ───────────── Tirage d'unités ─────────────
    function drawUnits(rng, weights, count, exclude, noRare) {
      const out = [];
      const taken = new Set(exclude);
      for (let n = 0; n < count; n++) {
        const w = Object.assign({}, weights);
        if (noRare) delete w.rare;
        let unit = null;
        for (let tries = 0; tries < 20 && !unit; tries++) {
          const rar = rng.weighted(w);
          const pool = data.rarity[rar].filter((u) => !taken.has(u));
          if (pool.length) unit = rng.pick(pool);
        }
        if (!unit) {
          const all = [].concat(...Object.entries(data.rarity).filter(([r]) => !(noRare && r === "rare")).map(([, l]) => l)).filter((u) => !taken.has(u));
          if (!all.length) break;
          unit = rng.pick(all);
        }
        taken.add(unit);
        out.push(unit);
      }
      return out;
    }

    // ───────────── Génération d'une carte d'acte ─────────────
    function assignLinks(rng, a, b) {
      if (b === 1) return Array.from({ length: a }, () => [0]);
      for (let attempt = 0; attempt < 400; attempt++) {
        const lo = [],
          hi = [];
        let ok = true;
        for (let i = 0; i < a && ok; i++) {
          lo[i] = i === 0 ? 0 : rng.next() < 0.5 ? hi[i - 1] : hi[i - 1] + 1;
          if (lo[i] > b - 1) {
            ok = false;
            break;
          }
          hi[i] = lo[i] + 1 <= b - 1 && rng.next() < 0.45 ? lo[i] + 1 : lo[i];
        }
        if (!ok || hi[a - 1] !== b - 1) continue;
        return lo.map((l, i) => (hi[i] > l ? [l, hi[i]] : [l]));
      }
      // repli déterministe (ne devrait jamais servir)
      return Array.from({ length: a }, (_, i) => {
        const l = Math.min(b - 1, Math.floor((i * b) / a));
        const h = Math.min(b - 1, Math.floor(((i + 1) * b - 1) / a));
        return h > l ? [l, h] : [l];
      });
    }

    function nodeId(act, row, col) {
      return "a" + act + "r" + row + "n" + col;
    }

    function genRows(rng, act) {
      const R = data.map.rows;
      const sizes = [];
      for (let r = 1; r <= R - 1; r++) sizes[r] = rng.next() < data.map.threeNodeChance ? 3 : 2;
      sizes[R] = 1;
      const rows = [];
      for (let r = 1; r <= R; r++) {
        rows[r] = [];
        for (let c = 0; c < sizes[r]; c++) rows[r].push({ id: nodeId(act, r, c), act, row: r, col: c, type: "combat", links: [] });
      }
      for (let r = 1; r < R; r++) {
        const links = assignLinks(rng, sizes[r], sizes[r + 1]);
        rows[r].forEach((n, i) => (n.links = links[i].map((c) => nodeId(act, r + 1, c))));
      }
      return rows;
    }

    function assignTypes(rng, rows, act) {
      const R = data.map.rows;
      const parentsOf = (n) => {
        const out = [];
        if (n.row > 1) for (const q of rows[n.row - 1]) if (q.links.includes(n.id)) out.push(q);
        return out;
      };
      for (let r = 1; r <= R; r++) {
        if (r === R) {
          rows[r][0].type = "boss";
          continue;
        }
        if (r === data.map.campRow) {
          rows[r].forEach((n) => ((n.type = "camp"), (n.veilleur = true)));
          continue;
        }
        if (r === 1 || (r === 2 && act === 1)) continue; // combats normaux
        let elites = 0;
        for (const n of rows[r]) {
          let type = "combat";
          for (let tries = 0; tries < 30; tries++) {
            const t = rng.weighted(data.map.weights);
            if (t === "elite" && (r <= 2 || elites >= 1)) continue;
            if ((t === "shop" || t === "chest") && parentsOf(n).some((q) => q.type === t)) continue;
            type = t;
            break;
          }
          if (type === "elite") elites++;
          n.type = type;
        }
      }
    }

    function hasType(rows, from, to, type) {
      for (let r = from; r <= to; r++) if (rows[r].some((n) => n.type === type)) return true;
      return false;
    }

    function repair(rng, rows, act) {
      const free = (r) => rows[r].filter((n) => n.type === "combat" || n.type === "event");
      const place = (type, from, to) => {
        const cands = [];
        for (let r = from; r <= to; r++) for (const n of free(r)) cands.push(n);
        if (!cands.length) return;
        const n = rng.pick(cands);
        n.type = type;
      };
      if (!hasType(rows, 3, 5, "shop")) place("shop", 3, 5);
      if (act >= 2 && !hasType(rows, 3, 5, "elite")) {
        // au plus un élite par ligne
        const cands = [];
        for (let r = 3; r <= 5; r++) if (!rows[r].some((n) => n.type === "elite")) rows[r].forEach((n) => (n.type === "combat" || n.type === "event") && cands.push(n));
        if (cands.length) rng.pick(cands).type = "elite";
      }
      if (act === 1 && !hasType(rows, 2, 5, "barracks") && !hasType(rows, 2, 5, "camp")) place(rng.next() < 0.5 ? "camp" : "barracks", 3, 5);
    }

    function validateRows(rows, act) {
      const pb = [];
      const R = data.map.rows;
      const find = (id) => {
        const m = /^a\d+r(\d+)n(\d+)$/.exec(id);
        return m ? rows[+m[1]][+m[2]] : null;
      };
      for (let r = 1; r <= R; r++) {
        if (!rows[r] || rows[r].length < (r === R ? 1 : 2) || rows[r].length > (r === R ? 1 : 3)) pb.push("taille ligne " + r);
        let maxPrev = -1;
        rows[r].forEach((n) => {
          if (r < R) {
            if (n.links.length < 1 || n.links.length > 2) pb.push("liens " + n.id);
            const cols = n.links.map((id) => find(id)?.col ?? -1);
            if (cols.some((c) => c < 0)) pb.push("lien cassé " + n.id);
            if (Math.min(...cols) < maxPrev) pb.push("croisement " + n.id);
            maxPrev = Math.max(maxPrev, ...cols);
          }
          if (r > 1 && !rows[r - 1].some((q) => q.links.includes(n.id))) pb.push("orphelin " + n.id);
        });
        if (r === 1 && rows[r].some((n) => n.type !== "combat")) pb.push("ligne 1 non combat");
        if (r === 2 && act === 1 && rows[r].some((n) => n.type !== "combat")) pb.push("ligne 2 acte 1 non combat");
        if (r === data.map.campRow && rows[r].some((n) => n.type !== "camp")) pb.push("ligne camp");
        if (r === R && rows[r][0].type !== "boss") pb.push("boss");
        const el = rows[r].filter((n) => n.type === "elite").length;
        if (el > 1) pb.push("2 élites ligne " + r);
        if (el && r <= 2) pb.push("élite trop tôt");
        if (el && r >= data.map.campRow) pb.push("élite ligne " + r);
        if (r < R) for (const n of rows[r]) for (const id of n.links) {
          const q = find(id);
          if (q && (n.type === "shop" || n.type === "chest") && q.type === n.type) pb.push("doublon " + n.type + " " + n.id);
        }
      }
      if (!hasType(rows, 3, 5, "shop")) pb.push("pas de marchand");
      if (act >= 2 && !hasType(rows, 3, 5, "elite")) pb.push("pas d'élite");
      if (act === 1 && !hasType(rows, 2, 5, "barracks") && !hasType(rows, 2, 5, "camp")) pb.push("pas de caserne/camp");
      // un chemin sans élite jusqu'au camp
      let reach = new Set(rows[1].filter((n) => n.type !== "elite").map((n) => n.id));
      for (let r = 1; r < data.map.campRow; r++) {
        const nx = new Set();
        for (const n of rows[r]) if (reach.has(n.id)) for (const id of n.links) {
          const q = find(id);
          if (q && q.type !== "elite") nx.add(id);
        }
        reach = nx;
      }
      if (!reach.size) pb.push("pas de chemin sans élite");
      return pb;
    }

    function difficultyFor(act, node) {
      const d = data.difficulty[String(act)];
      const t = node.type === "boss" ? d.boss : node.type === "elite" ? d.elite : d.rows[String(node.row)];
      return { ia: t[0], mana: t[1], pv: t[2] };
    }

    const ENC = data.encounters;
    const rowOf = (i) => Math.floor(i / 6);
    // terrain concret d'un modificateur ; tout est tiré à la génération (donc identique au Rejeu)
    function buildTerrain(rng, mods) {
      const t = { walls: [], traps: [], mana: [], fog: false, hiddenTraps: false, tide: null };
      const taken = new Set(ENC.manaCells);
      const free = (i) => !taken.has(i);
      const take = (i) => (taken.add(i), i);
      if (mods.includes("mana")) t.mana = ENC.manaCells.slice();
      if (mods.includes("brouillard")) t.fog = true;
      if (mods.includes("couloir")) for (let r = 2; r <= 5; r++) for (const c of [0, 5]) t.walls.push(take(r * 6 + c));
      if (mods.includes("maree")) t.tide = { every: ENC.tide.every, order: ENC.tide.order };
      if (mods.includes("murs")) {
        const base = 2 + rng.int(2);
        const cells = rng.shuffle([12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23].filter(free));
        let n = 0;
        for (const c of cells) {
          if (n >= base) break;
          const m = 47 - c;
          if (!free(m)) continue;
          if (t.walls.filter((w) => rowOf(w) === rowOf(c)).length >= 3) continue;
          t.walls.push(take(c), take(m));
          n++;
        }
      }
      if (mods.includes("pieges")) {
        t.hiddenTraps = true;
        const cells = rng.shuffle([12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23].filter(free));
        let n = 0;
        for (const c of cells) {
          if (n >= 3) break;
          const m = 47 - c;
          if (!free(m)) continue;
          t.traps.push(take(c), take(m));
          n++;
        }
      }
      return t;
    }
    function drawModifiers(seed, act, n, enc) {
      const rng = makeRng(hash(seed + "|mods|" + n.id));
      const elite = n.type === "elite";
      const early = act === 1 && n.row <= 2;
      const mods = [];
      const compatible = (m) => !mods.includes(m) && !ENC.incompatible.some(([a, b]) => (a === m && mods.includes(b)) || (b === m && mods.includes(a)));
      const pickMod = () => {
        const pool = Object.keys(data.modifiers).filter(compatible);
        return pool.length ? rng.pick(pool) : null;
      };
      if (elite || rng.next() < ENC.modifierChance) {
        const m = pickMod();
        if (m) mods.push(m);
      }
      if (act === 3 && rng.next() < ENC.act3SecondModifierChance) {
        const m = pickMod();
        if (m) mods.push(m);
      }
      const affixes = [];
      const wanted = elite ? ENC.eliteAffixes : !early && rng.next() < ENC.affixChance ? 1 : 0;
      while (affixes.length < wanted) {
        const pool = Object.keys(data.affixes).filter((a) => !affixes.includes(a));
        affixes.push(rng.pick(pool));
      }
      enc.mods = mods;
      enc.affixes = affixes;
      enc.terrain = mods.length ? buildTerrain(rng, mods) : null;
      enc.timer = mods.includes("chrono") ? ENC.timerShort : 0;
      // effets des affixes sur les chiffres de l'ennemi (visibles sur la fiche)
      if (affixes.includes("riche")) enc.mana += 1;
      if (affixes.includes("garde")) enc.pv += 1;
      if (affixes.includes("sans_pitie")) {
        const lvl = +enc.ia.slice(1);
        if (lvl < 9) enc.ia = "R" + (lvl + 1);
        else enc.mana += 1;
      }
      if (affixes.includes("embuscade")) enc.first = 0;
    }

    function addEncounters(rng, rows, act, scenario, playerKing, seed) {
      const bossKey = scenario.acts[act - 1].boss;
      const R = data.map.rows;
      for (let r = 1; r <= R; r++) {
        for (const n of rows[r]) {
          if (n.type !== "combat" && n.type !== "elite" && n.type !== "boss") continue;
          const df = difficultyFor(act, n);
          const enc = { ia: df.ia, mana: df.mana, pv: df.pv, first: rng.next() < 0.5 ? 0 : 1 };
          if (n.type === "boss") {
            enc.boss = bossKey;
            enc.gold = data.economy.bossGold[act - 1];
          } else {
            const used = new Set();
            if (r > 1) for (const q of rows[r - 1]) if (q.links.includes(n.id) && q.enc && q.enc.arch) used.add(q.enc.arch);
            let keys = Object.keys(data.archetypes).filter((k) => !used.has(k));
            if (data.avoidMirrorKing) keys = keys.filter((k) => data.archetypes[k].king !== playerKing);
            if (!keys.length) keys = Object.keys(data.archetypes);
            enc.arch = rng.pick(keys);
            enc.gold = n.type === "elite" ? E.eliteGold : E.combatGold[0] + rng.int(E.combatGold[1] - E.combatGold[0] + 1);
            drawModifiers(seed, act, n, enc);
          }
          n.enc = enc;
        }
      }
    }

    function genAct(seed, act, scenarioKey, playerKing) {
      const scenario = data.scenarios[scenarioKey];
      for (let attempt = 0; attempt < 300; attempt++) {
        const rng = makeRng(hash(seed + "|map|" + act + "|" + attempt));
        const rows = genRows(rng, act);
        assignTypes(rng, rows, act);
        repair(rng, rows, act);
        if (validateRows(rows, act).length) continue;
        addEncounters(rng, rows, act, scenario, playerKing, seed);
        return rows.slice(1);
      }
      throw new Error("génération de carte impossible (acte " + act + ")");
    }

    // ───────────── Run ─────────────
    function newRun(seed, king, scenarioKey) {
      scenarioKey = scenarioKey || "fosse";
      const run = {
        v: VERSION,
        seed: String(seed),
        scenario: scenarioKey,
        king,
        phase: "draft",
        act: 1,
        pos: null,
        visited: [],
        team: [],
        bench: [],
        gold: E.startGold,
        reprieves: [],
        reprieveMax: E.reprieveMax,
        prayed: {},
        relics: [],
        marks: [],
        draft: null,
        room: null,
        fight: null,
        retry: null,
        stats: { fights: 0, wins: 0, losses: 0, gold: 0 },
        result: null,
        log: [],
        map: [1, 2, 3].map((a) => genAct(String(seed), a, scenarioKey, king)),
      };
      run.draft = { offers: drawUnits(sub(run, "draft"), data.drawWeights["1"], E.draftOffers, [], true) };
      return run;
    }

    const log = (run, entry) => {
      run.log.push(entry);
      if (run.log.length > 120) run.log.shift();
    };
    const node = (run, id) => {
      const m = /^a(\d+)r(\d+)n(\d+)$/.exec(id || "");
      return m ? (run.map[+m[1] - 1] || [])[+m[2] - 1]?.[+m[3]] || null : null;
    };
    const err = (msg) => ({ error: msg });
    const owned = (run) => run.team.concat(run.bench);

    function draftPick(run, units) {
      if (run.phase !== "draft") return err("pas en phase de draft");
      if (!Array.isArray(units) || units.length !== E.startUnits || new Set(units).size !== units.length) return err("choisissez exactement " + E.startUnits + " unités");
      if (!units.every((u) => run.draft.offers.includes(u))) return err("unité non proposée");
      run.team = units.slice();
      run.draft = null;
      run.phase = "map";
      log(run, { t: "start", team: run.team.slice() });
      return run;
    }

    function selectable(run) {
      if (run.phase !== "map") return [];
      if (!run.pos) return run.map[run.act - 1][0].map((n) => n.id);
      return node(run, run.pos).links.slice();
    }

    function enterNode(run, id) {
      if (!selectable(run).includes(id)) return err("salle inaccessible");
      const n = node(run, id);
      run.pos = id;
      run.visited.push(id);
      run.retry = null;
      run.fight = null;
      if (n.type === "combat" || n.type === "elite" || n.type === "boss") run.phase = "prefight";
      else if (n.type === "camp") {
        run.phase = "camp";
        run.room = { used: false };
      } else if (n.type === "barracks") {
        run.phase = "barracks";
        run.room = { offers: drawUnits(sub(run, "barracks", id), data.barracksWeights, E.recruitOffers, owned(run)), recruited: false };
      } else {
        run.phase = "placeholder";
        run.room = { type: n.type };
      }
      return run;
    }

    function advance(run) {
      const n = node(run, run.pos);
      run.fight = null;
      run.retry = null;
      run.room = null;
      if (n.type === "boss") {
        if (run.act >= 3) {
          run.phase = "won";
          run.result = { won: true };
          log(run, { t: "won" });
        } else {
          run.act++;
          run.pos = null;
          run.phase = "map";
        }
      } else run.phase = "map";
      return run;
    }

    // ───────────── Combat ─────────────
    function fightSetup(run) {
      if (run.phase !== "prefight") return err("pas de combat ici");
      if (run.fight && run.fight.nodeId === run.pos) return run.fight;
      const n = node(run, run.pos);
      const enc = n.enc;
      const units = run.team.length;
      let foe;
      if (n.type === "boss") {
        const b = data.bosses[enc.boss];
        foe = { name: b.name, king: b.king, units: b.units.slice(0, 4), boss: true };
      } else {
        const a = data.archetypes[enc.arch];
        const count = Math.min(5, units + (n.type === "elite" ? 1 : 0));
        foe = { name: a.name, king: a.king, units: a.units.slice(0, count), boss: false };
      }
      foe.bot = enc.ia;
      foe.mana = enc.mana;
      foe.pv = enc.pv;
      const rng = sub(run, "setup", run.pos);
      const own = run.team.slice();
      const affixes = (enc.affixes || []).filter((a) => !(a === "enchaine" && own.length <= data.economy.startUnits));
      const setup = { terrain: enc.terrain || null, timer: enc.timer || 0, foe: {}, own: {} };
      if (affixes.includes("blinde")) setup.foe.shield = true;
      if (affixes.includes("hatif")) setup.foe.firstMoves = 1;
      if (affixes.includes("fantomatique")) setup.foe.ghost = [rng.int(foe.units.length)];
      if (affixes.includes("enchaine")) setup.own.immo = [rng.int(own.length)];
      run.fight = { nodeId: run.pos, kind: n.type, act: run.act, row: n.row, me: enc.first === 0 ? 0 : 1, foe, own, gold: enc.gold, mods: (enc.mods || []).slice(), affixes, setup };
      return run.fight;
    }

    function fightResult(run, won) {
      if (run.phase !== "prefight" || !run.fight) return err("pas de combat en cours");
      const f = run.fight;
      const n = node(run, run.pos);
      run.stats.fights++;
      if (won) {
        run.stats.wins++;
        run.gold += f.gold;
        run.stats.gold += f.gold;
        log(run, { t: "win", node: run.pos, gold: f.gold, retries: run.retry ? run.retry.count : 0 });
        run.fight = null;
        run.retry = null;
        if (n.type === "combat" && run.team.length < E.teamMax) {
          run.phase = "reward";
          run.room = { offers: drawUnits(sub(run, "reward", run.pos), data.drawWeights[String(run.act)], E.recruitOffers, owned(run)) };
          return run;
        }
        return advance(run);
      }
      run.stats.losses++;
      log(run, { t: "loss", node: run.pos });
      if (run.reprieves.length) {
        const used = run.reprieves.shift();
        run.retry = { nodeId: run.pos, count: (run.retry ? run.retry.count : 0) + 1 };
        log(run, { t: "reprieve", kind: used.type });
        return run; // même combat, rejoué à l'identique
      }
      run.phase = "over";
      run.result = { won: false, act: run.act, row: n.row, node: run.pos, by: run.fight.foe.name };
      run.fight = null;
      return run;
    }

    // ───────────── Recrutement, équipe, salles ─────────────
    function addUnit(run, unit, replace) {
      if (owned(run).includes(unit)) return err("déjà dans votre équipe");
      if (run.team.length < E.teamMax) run.team.push(unit);
      else if (run.bench.length < E.benchMax) run.bench.push(unit);
      else {
        if (!replace) return err("plus de place : choisissez une unité à remplacer");
        let i = run.team.indexOf(replace);
        if (i >= 0) run.team[i] = unit;
        else if ((i = run.bench.indexOf(replace)) >= 0) run.bench[i] = unit;
        else return err("unité à remplacer introuvable");
      }
      return run;
    }

    function rewardPick(run, unit, replace) {
      if (run.phase !== "reward") return err("pas de récompense");
      if (!run.room.offers.includes(unit)) return err("unité non proposée");
      const r = addUnit(run, unit, replace);
      if (r.error) return r;
      log(run, { t: "recruit", unit });
      return advance(run);
    }
    function rewardSkip(run) {
      if (run.phase !== "reward") return err("pas de récompense");
      run.gold += E.skipRecruitGold;
      run.stats.gold += E.skipRecruitGold;
      log(run, { t: "skip", gold: E.skipRecruitGold });
      return advance(run);
    }

    const canReshuffle = (run) => run.phase === "camp" || run.phase === "barracks";
    function swap(run, a, b) {
      if (!canReshuffle(run)) return err("remaniement impossible ici");
      const i = run.team.indexOf(a),
        j = run.bench.indexOf(b);
      if (i < 0 || j < 0) return err("unités introuvables");
      run.team[i] = b;
      run.bench[j] = a;
      return run;
    }
    function toBench(run, unit) {
      if (!canReshuffle(run)) return err("remaniement impossible ici");
      const i = run.team.indexOf(unit);
      if (i < 0) return err("unité introuvable");
      if (run.team.length <= E.startUnits) return err("il faut garder au moins " + E.startUnits + " unités");
      if (run.bench.length >= E.benchMax) return err("banc plein");
      run.team.splice(i, 1);
      run.bench.push(unit);
      return run;
    }
    function toTeam(run, unit) {
      if (!canReshuffle(run)) return err("remaniement impossible ici");
      const i = run.bench.indexOf(unit);
      if (i < 0) return err("unité introuvable");
      if (run.team.length >= E.teamMax) return err("équipe pleine");
      run.bench.splice(i, 1);
      run.team.push(unit);
      return run;
    }
    function dismiss(run, unit) {
      if (run.phase !== "barracks") return err("congédier : seulement à la caserne");
      let i = run.bench.indexOf(unit);
      if (i >= 0) run.bench.splice(i, 1);
      else {
        i = run.team.indexOf(unit);
        if (i < 0) return err("unité introuvable");
        if (run.team.length <= E.startUnits) return err("il faut garder au moins " + E.startUnits + " unités");
        run.team.splice(i, 1);
      }
      run.gold += E.sellUnitGold;
      log(run, { t: "dismiss", unit });
      return run;
    }
    function barracksRecruit(run, unit, replace) {
      if (run.phase !== "barracks") return err("pas de caserne");
      if (run.room.recruited) return err("déjà recruté ici");
      if (!run.room.offers.includes(unit)) return err("unité non proposée");
      const r = addUnit(run, unit, replace);
      if (r.error) return r;
      run.room.recruited = true;
      log(run, { t: "recruit", unit });
      return run;
    }
    function campAction(run, what) {
      if (run.phase !== "camp") return err("pas de camp");
      if (run.room.used) return err("une seule action par camp");
      const n = node(run, run.pos);
      if (what === "provisions") {
        run.gold += E.provisionsGold;
        run.stats.gold += E.provisionsGold;
      } else if (what === "pray") {
        if (!n.veilleur) return err("la Prière n'est possible qu'au Camp du Veilleur");
        if (run.prayed[run.act]) return err("Prière déjà faite dans cet acte");
        if (run.reprieves.length >= run.reprieveMax) return err("vous portez déjà " + run.reprieveMax + " Sursis");
        run.reprieves.push({ type: "rejeu" });
        run.prayed[run.act] = true;
      } else return err("action indisponible");
      run.room.used = true;
      log(run, { t: "camp", what });
      return run;
    }
    function leaveRoom(run) {
      if (run.phase !== "camp" && run.phase !== "barracks" && run.phase !== "placeholder") return err("rien à quitter");
      return advance(run);
    }

    // ───────────── Sauvegarde ─────────────
    const serialize = (run) => JSON.stringify(run);
    function load(str) {
      try {
        const r = typeof str === "string" ? JSON.parse(str) : str;
        return r && r.v === VERSION && r.map && r.phase ? r : null;
      } catch (e) {
        return null;
      }
    }

    return { data, newRun, draftPick, selectable, enterNode, fightSetup, fightResult, rewardPick, rewardSkip, swap, toBench, toTeam, dismiss, barracksRecruit, campAction, leaveRoom, serialize, load, genAct, validateRows, node, rarityOf, makeRng, hash, VERSION };
  }

  return { create, makeRng, hash, VERSION };
});
