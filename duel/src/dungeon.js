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
        marks: {},
        consumables: [],
        curses: [],
        blessing: null,
        next: null,
        reflet: null,
        pendingChest: null,
        standard: null,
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
      assignEvents(run);
      return run;
    }

    // chaque acte tire 3 événements parmi les 10, sans répétition dans la run
    function assignEvents(run) {
      const order = makeRng(hash(run.seed + "|events")).shuffle(Object.keys(data.events));
      const per = data.eventsPerAct;
      run.map.forEach((rows, ai) => {
        const list = order.slice(ai * per, ai * per + per);
        let k = 0;
        for (const row of rows) for (const n of row) if (n.type === "event") n.event = list[k++ % list.length];
      });
    }

    const log = (run, entry) => {
      run.log.push(entry);
      if (run.log.length > 600) run.log.shift();
    };
    const node = (run, id) => {
      const m = /^a(\d+)r(\d+)n(\d+)$/.exec(id || "");
      return m ? (run.map[+m[1] - 1] || [])[+m[2] - 1]?.[+m[3]] || null : null;
    };
    const err = (msg) => ({ error: msg });
    const owned = (run) => run.team.concat(run.bench);

    // ───────────── Lot 3 : reliques, marques, consommables ─────────────
    const RELICS = data.relics,
      MARKS = data.marks.list,
      CONS = data.consumables.list,
      LOOT = data.loot,
      SHOP = data.shop;
    const hasRelic = (run, id) => run.relics.includes(id);
    const fxSum = (run, key) => run.relics.reduce((a, id) => a + (+RELICS[id].fx[key] || 0), 0);
    const fxAny = (run, key) => run.relics.some((id) => RELICS[id].fx[key]);
    const gain = (run, n) => {
      const poids = run.curses && run.curses.some((c) => c.id === "poids") ? 1 + data.goldWeightPct / 100 : 1;
      const g = Math.round(n * (1 + fxSum(run, "goldPct") / 100) * poids);
      run.gold += g;
      run.stats.gold += g;
      return g;
    };
    const choiceCount = (run) => LOOT.choices + fxSum(run, "choices");
    const slotFree = (run) => run.reprieves.length < run.reprieveMax;
    const RAR_ORDER = ["legendary", "epic", "rare", "uncommon", "common"];

    function relicTakable(run, id) {
      const r = RELICS[id];
      if (!r) return false;
      if (r.fx.sursis) return slotFree(run);
      if (run.relics.includes(id)) return false;
      if (r.requires && !r.requires.includes(run.king)) return false;
      return true;
    }
    // tire `count` reliques distinctes ; repli vers les raretés inférieures si une rareté est épuisée
    function drawRelics(rng, run, weights, count, opts) {
      opts = opts || {};
      const out = [];
      const taken = new Set(opts.exclude || []);
      const ok = (id, rar) =>
        RELICS[id].rarity === rar && !taken.has(id) && relicTakable(run, id) && (!RELICS[id].source || (opts.allowSource || []).includes(RELICS[id].source)) && !(opts.noSursis && RELICS[id].fx.sursis);
      const lowest = Math.max(...Object.keys(weights).map((r) => RAR_ORDER.indexOf(r)));
      for (let n = 0; n < count; n++) {
        const w = Object.assign({}, weights);
        let id = null;
        while (!id && Object.keys(w).length) {
          const rar = rng.weighted(w);
          const pool = Object.keys(RELICS).filter((x) => ok(x, rar));
          if (pool.length) id = rng.pick(pool);
          else delete w[rar];
        }
        for (let i = lowest; !id && i < RAR_ORDER.length; i++) {
          const pool = Object.keys(RELICS).filter((x) => ok(x, RAR_ORDER[i]));
          if (pool.length) id = rng.pick(pool);
        }
        if (!id) break;
        taken.add(id);
        out.push(id);
      }
      return out;
    }
    function grantRelic(run, id) {
      const r = RELICS[id];
      if (!r) return err("relique inconnue");
      if (r.fx.sursis) {
        if (!slotFree(run)) return err("vos emplacements de Sursis sont pleins");
        run.reprieves.push({ type: r.fx.sursis });
      } else {
        if (run.relics.includes(id)) return err("relique déjà possédée");
        run.relics.push(id);
      }
      log(run, { t: "relic", id });
      return run;
    }
    function forgetUnit(run, unit) {
      delete run.marks[unit];
      if (run.standard === unit) run.standard = null;
    }
    function addCurse(run, id) {
      const c = run.curses.find((x) => x.id === id);
      if (c) {
        if (c.left != null) c.left += 2; // deux malédictions du même nom ne se cumulent pas : la durée est prolongée
      } else run.curses.push({ id, left: data.curses[id].left });
    }
    // une seule bénédiction à la fois ; la même bénédiction repart à sa durée pleine
    function addBlessing(run, id) {
      run.blessing = { id, left: data.blessings[id].left };
    }
    const hasCurse = (run, id) => run.curses.some((c) => c.id === id);
    const dropCurse = (run, id) => {
      run.curses = run.curses.filter((c) => c.id !== id);
    };
    function drawConsumable(rng, exclude) {
      const keys = Object.keys(CONS).filter((k) => !(exclude || []).includes(k));
      return rng.pick(keys.length ? keys : Object.keys(CONS));
    }
    const markEligible = (run, key, unit) => {
      const m = MARKS[key];
      const mk = run.marks[unit] || [];
      return (!m.units || m.units.includes(unit)) && mk.length < data.marks.max && !mk.includes(key);
    };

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
      log(run, { t: "enter", id, type: n.type, act: run.act, row: n.row });
      run.retry = null;
      run.fight = null;
      if (n.type === "combat" || n.type === "elite" || n.type === "boss") run.phase = "prefight";
      else if (n.type === "camp") {
        run.phase = "camp";
        run.room = { used: false };
      } else if (n.type === "barracks") {
        run.phase = "barracks";
        run.room = { offers: drawUnits(sub(run, "barracks", id), data.barracksWeights, E.recruitOffers + fxSum(run, "choices"), owned(run)), recruited: false };
      } else if (n.type === "shop") {
        run.phase = "shop";
        run.room = { rerolls: 0, stock: shopStock(run, id, 0) };
      } else if (n.type === "chest") {
        const rng = sub(run, "chest", id);
        const relic = drawRelics(rng, run, LOOT.chest, 1)[0] || null;
        run.phase = "chest";
        run.room = { relic, trapped: rng.next() < data.chest.trapChance, opened: false, result: null };
      } else if (n.type === "event") {
        if (!n.event) n.event = Object.keys(data.events)[hash(run.seed + "|ev|" + id) % Object.keys(data.events).length];
        run.phase = "event";
        run.room = { id: n.event, done: false, lines: [], pending: null, markOffers: null, puzzle: null };
      } else if (n.type === "puzzle") {
        run.phase = "puzzle";
        run.room = { puzzle: { node: true, started: false }, done: false, lines: [] };
      } else {
        run.phase = "placeholder";
        run.room = { type: n.type };
      }
      return run;
    }

    function chestRoom(run, weights, trapped, tag) {
      const rng = sub(run, "chest", run.pos, tag || "");
      const relic = drawRelics(rng, run, weights, 1)[0] || null;
      run.phase = "chest";
      run.room = { relic, trapped: !!trapped && rng.next() < data.chest.trapChance, opened: false, result: null };
    }
    function advance(run) {
      const n = node(run, run.pos);
      run.fight = null;
      run.retry = null;
      run.room = null;
      if (run.pendingChest && (n.type === "combat" || n.type === "elite" || n.type === "boss")) {
        const w = run.pendingChest;
        run.pendingChest = null;
        chestRoom(run, w, false, "next");
        return run;
      }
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
      // « le prochain combat devient un élite » (prisonnier libéré) : la salle est remplacée par un élite, une fois pour toutes
      if (run.next && run.next.elite && n.type === "combat") {
        n.type = "elite";
        const df = difficultyFor(run.act, n);
        const e2 = { ia: df.ia, mana: df.mana, pv: df.pv, first: n.enc.first, arch: n.enc.arch, gold: E.eliteGold };
        drawModifiers(run.seed, run.act, n, e2);
        n.enc = e2;
        run.next.elite = false;
      } else if (run.next && run.next.elite && n.type === "elite") run.next.elite = false; // déjà un élite
      const enc = n.enc;
      const units = run.team.length;
      // Reflet : prochain élite = miroir de l'équipe (événement Le miroir brisé ou malédiction Mirage)
      let reflet = null;
      if (n.type === "elite" && (run.reflet || hasCurse(run, "mirage"))) {
        reflet = { epic: !!(run.reflet && run.reflet.epic) };
        run.reflet = null;
        dropCurse(run, "mirage");
      }
      let foe;
      if (n.type === "boss") {
        const b = data.bosses[enc.boss];
        foe = { name: b.name, king: b.king, units: b.units.slice(0, 4), boss: true, rule: b.rule, phase2: b.phase2.text };
      } else {
        const a = data.archetypes[enc.arch];
        let count = units + (n.type === "elite" ? 1 : 0);
        if (hasCurse(run, "foule")) count++;
        let skipBonus = false;
        if (run.skipPenalty && count < E.teamMax) {
          count++;
          skipBonus = true;
        }
        count = Math.min(5, count);
        foe = { name: a.name, king: a.king, units: a.units.slice(0, count), boss: false, skipBonus };
        if (reflet) foe = { name: data.reflet.name, king: run.king, units: run.team.slice(), boss: false, reflet: true };
      }
      run.skipPenalty = false;
      foe.bot = enc.ia;
      foe.mana = enc.mana;
      foe.pv = enc.pv;
      const rng = sub(run, "setup", run.pos);
      const own = run.team.slice();
      let affixes = reflet ? [] : (enc.affixes || []).filter((a) => !(a === "enchaine" && own.length <= data.economy.startUnits));
      const mods = (enc.mods || []).slice();
      let terrain = enc.terrain ? JSON.parse(JSON.stringify(enc.terrain)) : null;
      let first = enc.first,
        fmana = foe.mana,
        fpv = foe.pv;
      if (reflet) fmana += data.reflet.mana;
      const extraRoll = [];
      if (!reflet && !n.enc.boss && fxSum(run, "extraAffix") > 0) extraRoll.push("oeil");
      if (!reflet && n.type === "combat" && hasCurse(run, "marque_dechu") && sub(run, "marque", run.pos).next() < data.curseMarqueChance) extraRoll.push("marque");
      if (!reflet && !n.enc.boss && run.next && run.next.affix) {
        extraRoll.push("next:" + run.next.affix);
        run.next.affix = null;
      }
      for (const why of extraRoll) {
        const pool = Object.keys(data.affixes).filter((a) => !affixes.includes(a));
        const a = why.startsWith("next:") ? why.slice(5) : rng.pick(pool);
        if (affixes.includes(a)) continue;
        affixes = affixes.concat(a);
        if (a === "riche") fmana += 1;
        if (a === "garde") fpv += 1;
        if (a === "sans_pitie") {
          const lvl = +foe.bot.slice(1);
          if (lvl < 9) foe.bot = "R" + (lvl + 1);
          else fmana += 1;
        }
        if (a === "embuscade") first = 0;
      }
      if (run.next && !run.next.elite && !run.next.affix) run.next = null;
      if (n.type !== "boss" && hasCurse(run, "initiative") && !affixes.includes("embuscade")) first = 1;
      if (fxAny(run, "fogHalf") && !mods.includes("brouillard") && sub(run, "oeil", run.pos).next() < 0.5) {
        mods.push("brouillard");
        terrain = Object.assign({ walls: [], traps: [], mana: [], hiddenTraps: false, tide: null }, terrain || {}, { fog: true });
      }
      foe.mana = fmana;
      foe.pv = fpv;
      let bossRule = null;
      if (n.type === "boss") {
        const b = data.bosses[enc.boss];
        first = b.first;
        mods.length = 0;
        mods.push(...(b.mods || []));
        affixes = (b.affixes || []).slice();
        terrain = Object.assign({ walls: [], traps: [], mana: [], fog: false, hiddenTraps: false, tide: null }, JSON.parse(JSON.stringify(b.terrain || {})));
        bossRule = b;
      }
      const setup = { terrain, timer: mods.includes("chrono") ? data.encounters.timerShort : 0, foe: {}, own: {} };
      if (bossRule) {
        setup.foe.p2 = { effects: bossRule.phase2.effects, text: bossRule.phase2.text, seed: hash(run.seed + "|boss|" + enc.boss) };
        if (bossRule.maxMana) setup.foe.maxMana = bossRule.maxMana;
      }
      if (affixes.includes("blinde")) setup.foe.shield = true;
      if (affixes.includes("hatif")) setup.foe.firstMoves = 1;
      if (affixes.includes("fantomatique")) setup.foe.ghost = [rng.int(foe.units.length)];
      if (affixes.includes("enchaine")) setup.own.immo = [rng.int(own.length)];
      run.fight = { nodeId: run.pos, kind: n.type, act: run.act, row: n.row, me: first === 0 ? 0 : 1, foe, own, gold: enc.gold, mods, affixes, setup, reflet };
      log(run, { t: "fight", foe: foe.name, kind: n.type, ia: foe.bot, mana: foe.mana, pv: foe.pv, units: foe.units.length, first: run.fight.me === 0 ? "vous" : "ennemi", mods: mods.slice(), affixes: affixes.slice(), reflet: !!reflet, boss: !!foe.boss });
      return run.fight;
    }

    function bossOffers(run) {
      const rng = sub(run, "loot", run.pos);
      const k = choiceCount(run);
      let out = [];
      if (run.act === 2 && relicTakable(run, "grand_phylactere")) {
        out.push("grand_phylactere");
        out = out.concat(drawRelics(rng, run, LOOT.boss["2"], k - 1, { exclude: out }));
      } else out = drawRelics(rng, run, LOOT.boss[String(run.act)], k);
      return out;
    }
    function fightResult(run, won, info) {
      if (run.phase !== "prefight" || !run.fight) return err("pas de combat en cours");
      const f = run.fight;
      const n = node(run, run.pos);
      run.stats.fights++;
      // un Phylactère déclenché en combat est consommé, que le combat soit gagné ou non
      if (info && info.revived) {
        const i = run.reprieves.findIndex((r) => r.type === info.revived);
        if (i >= 0) {
          run.reprieves.splice(i, 1);
          log(run, { t: "revive", kind: info.revived });
        }
      }
      if (won) {
        run.stats.wins++;
        const g = gain(run, f.gold);
        log(run, { t: "win", node: run.pos, gold: g, retries: run.retry ? run.retry.count : 0 });
        run.fight = null;
        run.retry = null;
        for (const c of run.curses) if (c.left != null) c.left--;
        run.curses = run.curses.filter((c) => c.left == null || c.left > 0);
        if (run.blessing && --run.blessing.left <= 0) run.blessing = null;
        const k = choiceCount(run);
        if (n.type === "combat" && run.team.length < E.teamMax) {
          run.phase = "reward";
          run.room = { offers: drawUnits(sub(run, "reward", run.pos), data.drawWeights[String(run.act)], E.recruitOffers + fxSum(run, "choices"), owned(run)) };
          return run;
        }
        if (n.type === "elite" || (n.type === "boss" && run.act < 3)) {
          const lootW = f.reflet && f.reflet.epic ? { epic: 1 } : LOOT.elite[String(run.act)];
          const offers = n.type === "elite" ? drawRelics(sub(run, "loot", run.pos), run, lootW, k) : bossOffers(run);
          if (offers.length) {
            run.phase = "loot";
            run.room = { offers, source: n.type };
            return run;
          }
        }
        return advance(run);
      }
      run.stats.losses++;
      log(run, { t: "loss", node: run.pos, by: f.foe.name });
      const ri = run.reprieves.findIndex((r) => r.type === "rejeu");
      if (ri >= 0) {
        const used = run.reprieves.splice(ri, 1)[0];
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
        forgetUnit(run, replace);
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
      const g = gain(run, E.skipRecruitGold);
      // renoncer à une recrue pour de l'or : le prochain adversaire aura une unité de plus (4 au plus)
      run.skipPenalty = true;
      log(run, { t: "skip", gold: g });
      return advance(run);
    }
    function lootPick(run, id) {
      if (run.phase !== "loot") return err("pas de butin");
      if (!run.room.offers.includes(id)) return err("relique non proposée");
      const r = grantRelic(run, id);
      if (r.error) return r;
      return advance(run);
    }
    function lootSkip(run) {
      if (run.phase !== "loot") return err("pas de butin");
      const g = gain(run, LOOT.relicSkipGold);
      log(run, { t: "skip", gold: g });
      return advance(run);
    }
    function chestOpen(run) {
      if (run.phase !== "chest") return err("pas de coffre");
      if (run.room.opened) return err("coffre déjà ouvert");
      const rm = run.room;
      rm.opened = true;
      rm.result = { relic: rm.relic, gold: 0, trap: false, hooked: false };
      if (rm.relic) {
        const r = grantRelic(run, rm.relic);
        if (r.error) {
          rm.relic = null;
          rm.result.relic = null;
        }
      }
      if (!rm.result.relic) rm.result.gold = gain(run, 50);
      if (rm.trapped) {
        if (fxAny(run, "noTrap")) rm.result.hooked = true;
        else {
          addCurse(run, data.chest.curse);
          rm.result.trap = true;
        }
      }
      log(run, { t: "chest", relic: rm.result.relic, trap: rm.result.trap });
      return run;
    }

    // ───────────── Marchand ─────────────
    function shopStock(run, nodeId, nth) {
      const rng = sub(run, "shop", nodeId, nth);
      const act = String(run.act);
      const items = [];
      for (const u of drawUnits(rng, data.drawWeights[act], SHOP.units, owned(run))) items.push({ t: "unit", id: u, price: SHOP.price.unit[rarityOf[u]] });
      const taken = new Set();
      const sellable = (id, rar) => RELICS[id].rarity === rar && !RELICS[id].source && !RELICS[id].fx.sursis && !taken.has(id) && relicTakable(run, id);
      for (let i = 0; i < SHOP.relics; i++) {
        let id = null;
        if (run.act >= SHOP.cursedFromAct && rng.next() < SHOP.cursedChance) {
          const pool = Object.keys(RELICS).filter((x) => sellable(x, "cursed"));
          if (pool.length) id = rng.pick(pool);
        }
        if (!id) {
          let rar = rng.weighted(SHOP.relicWeights[act]);
          if (rar === "rare" && run.act === 3 && rng.next() < SHOP.epicChanceAct3) rar = "epic";
          for (let k = RAR_ORDER.indexOf(rar); !id && k < RAR_ORDER.length; k++) {
            const pool = Object.keys(RELICS).filter((x) => sellable(x, RAR_ORDER[k]));
            if (pool.length) id = rng.pick(pool);
          }
        }
        if (!id) continue;
        taken.add(id);
        const r = RELICS[id];
        const price = r.rarity === "cursed" ? Math.round(SHOP.price.relic[r.tier] * (1 - SHOP.price.cursedDiscount)) : SHOP.price.relic[r.rarity];
        items.push({ t: "relic", id, price });
      }
      const cs = [];
      for (let i = 0; i < SHOP.consumables; i++) {
        const id = drawConsumable(rng, cs);
        cs.push(id);
        items.push({ t: "cons", id, price: SHOP.price.consumable });
      }
      return items;
    }
    const rerollPrice = (room) => SHOP.reroll.base + SHOP.reroll.step * room.rerolls;
    function shopBuy(run, index, replace) {
      if (run.phase !== "shop") return err("pas de marchand");
      const it = run.room.stock[index];
      if (!it || it.sold) return err("article indisponible");
      if (run.gold < it.price) return err("pas assez d'or");
      if (it.t === "unit") {
        const r = addUnit(run, it.id, replace);
        if (r.error) return r;
        if (replace) forgetUnit(run, replace);
      } else if (it.t === "relic") {
        const r = grantRelic(run, it.id);
        if (r.error) return r;
      } else {
        if (run.consumables.length >= E.consumableMax) return err("vos " + E.consumableMax + " emplacements d'objets sont pleins");
        run.consumables.push(it.id);
      }
      run.gold -= it.price;
      it.sold = true;
      log(run, { t: "buy", item: it.t, id: it.id, price: it.price });
      return run;
    }
    function shopReroll(run) {
      if (run.phase !== "shop") return err("pas de marchand");
      const price = rerollPrice(run.room);
      if (run.gold < price) return err("pas assez d'or");
      run.gold -= price;
      run.room.rerolls++;
      run.room.stock = shopStock(run, run.pos, run.room.rerolls);
      return run;
    }
    function shopService(run, what, which) {
      if (run.phase !== "shop") return err("pas de marchand");
      if (what === "removecurse") {
        if (!run.curses.length) return err("aucune malédiction à retirer");
        if (which && !hasCurse(run, which)) return err("malédiction introuvable");
        if (run.gold < SHOP.removeCurse) return err("pas assez d'or");
        run.gold -= SHOP.removeCurse;
        if (which) dropCurse(run, which);
        else run.curses.shift();
      } else if (SHOP.sursis[what] !== undefined) {
        if (!slotFree(run)) return err("vos emplacements de Sursis sont pleins");
        if (run.gold < SHOP.sursis[what]) return err("pas assez d'or");
        run.gold -= SHOP.sursis[what];
        run.reprieves.push({ type: what });
      } else return err("service inconnu");
      log(run, { t: "service", what });
      return run;
    }
    function spendConsumable(run, id) {
      const i = run.consumables.indexOf(id);
      if (i < 0) return err("objet introuvable");
      run.consumables.splice(i, 1);
      return run;
    }
    function setStandard(run, unit) {
      if (!hasRelic(run, "etendard")) return err("pas d'Étendard");
      if (!run.team.includes(unit)) return err("unité hors équipe");
      run.standard = unit;
      return run;
    }

    // ───────────── Préparation du combat : effets des reliques, marques, malédictions ─────────────
    function loadout(run) {
      const f = run.fight;
      const own = f ? f.own : run.team;
      const rng = sub(run, "load", run.pos);
      const L = {
        hh: { mana: 0, token: 0, hp: 0 },
        foe: { mana: 0 },
        maxMana: 0,
        timer: 0,
        own: { shield: [], ghost: [], vif: [], rb: [], cd: [], vamp: [], relance: [], immo: [], kingShield: false },
        fx: { revive: 0, reviveKind: "", aegis: 0, thorns: 0, incense: 0, chain: 0 },
        carnet: false,
        sceptre: 0,
        grimoire: false,
        cons: run.consumables.slice(),
      };
      const add = (list, i) => {
        if (i >= 0 && !list.includes(i)) list.push(i);
      };
      for (const id of run.relics) {
        const x = RELICS[id].fx;
        L.hh.mana += x.mana || 0;
        L.hh.token += x.token || 0;
        L.hh.hp += x.kingHp || 0;
        L.foe.mana += x.foeMana || 0;
        L.timer += x.timer || 0;
        if (x.maxMana) L.maxMana = Math.max(L.maxMana, x.maxMana);
        if (x.kingShield) L.own.kingShield = true;
        if (x.carnet) L.carnet = true;
        if (x.teamGhost) own.forEach((_, i) => add(L.own.ghost, i));
        L.fx.incense += x.incense || 0;
        L.fx.thorns += x.thorns || 0;
        L.fx.chain += x.chain || 0;
        L.fx.aegis += x.aegis || 0;
        L.sceptre += x.sceptre || 0;
        if (x.grimoire) L.grimoire = true;
      }
      const banners = fxSum(run, "bannerShields");
      if (banners) for (const i of rng.shuffle(own.map((_, i) => i)).slice(0, banners)) add(L.own.shield, i);
      if (hasRelic(run, "etendard")) add(L.own.shield, Math.max(0, own.indexOf(run.standard && own.includes(run.standard) ? run.standard : own[0])));
      const rv = run.reprieves.find((r) => r.type === "grand") || run.reprieves.find((r) => r.type === "phylactere");
      if (rv) {
        L.fx.reviveKind = rv.type;
        L.fx.revive = rv.type === "grand" ? 2 : 1;
      }
      own.forEach((u, i) => {
        for (const m of run.marks[u] || []) {
          if (m === "vif") add(L.own.vif, i);
          else if (m === "allonge") add(L.own.rb, i);
          else if (m === "econome") add(L.own.cd, i);
          else if (m === "veilleur") add(L.own.ghost, i);
          else if (m === "bouclier") add(L.own.shield, i);
          else if (m === "vampire") add(L.own.vamp, i);
          else if (m === "relance") add(L.own.relance, i);
        }
      });
      for (const c of run.curses) {
        if (c.id === "chaines" && own.length) add(L.own.immo, rng.int(own.length));
        else if (c.id === "faim") L.foe.mana += 1;
        else if (c.id === "fatigue") L.hh.mana -= 1;
      }
      const bl = run.blessing && run.blessing.id;
      if (bl === "ferveur") L.hh.mana += 1;
      else if (bl === "vigie") L.own.kingShield = true;
      else if (bl === "foulee") own.forEach((_, i) => add(L.own.vif, i));
      // Reflet : l'adversaire reçoit les marques de votre équipe (pas vos reliques)
      if (f && f.reflet) {
        const fl = { shield: [], ghost: [], vif: [], rb: [], cd: [], vamp: [], relance: [], immo: [], kingShield: false };
        f.foe.units.forEach((u, i) => {
          for (const m of run.marks[u] || []) {
            const key = { vif: "vif", allonge: "rb", econome: "cd", veilleur: "ghost", bouclier: "shield", vampire: "vamp", relance: "relance" }[m];
            if (key) add(fl[key], i);
          }
        });
        L.foeLoad = { own: fl, maxMana: 0, grimoire: false, fx: { revive: 0, reviveKind: "", aegis: 0, thorns: 0, incense: 0, chain: 0 } };
      }
      return L;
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
      if (run.phase !== "barracks" && run.phase !== "shop") return err("congédier : seulement à la caserne ou chez le marchand");
      let i = run.bench.indexOf(unit);
      if (i >= 0) run.bench.splice(i, 1);
      else {
        i = run.team.indexOf(unit);
        if (i < 0) return err("unité introuvable");
        if (run.team.length <= E.startUnits) return err("il faut garder au moins " + E.startUnits + " unités");
        run.team.splice(i, 1);
      }
      run.gold += E.sellUnitGold;
      forgetUnit(run, unit);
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
        gain(run, E.provisionsGold);
        if (run.consumables.length < E.consumableMax) run.consumables.push(drawConsumable(sub(run, "prov", run.pos)));
      } else if (what === "meditate") {
        if (run.room.markOffers) return err("choisissez une marque");
        const rng = sub(run, "meditate", run.pos);
        const keys = Object.keys(MARKS).filter((k) => owned(run).some((u) => markEligible(run, k, u)));
        if (!keys.length) return err("aucune marque applicable à vos unités");
        run.room.markOffers = rng.shuffle(keys).slice(0, data.marks.offers);
        return run;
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

    // ───────────── Événements et énigme ─────────────
    const relicLine = (id) => ({ k: "relic", text: "Relique : " + RELICS[id].name + " (" + data.relicRarity[RELICS[id].rarity] + ")" });
    const cursedPool = (run) => Object.keys(RELICS).filter((x) => RELICS[x].rarity === "cursed" && !RELICS[x].source && !RELICS[x].fx.sursis && relicTakable(run, x));
    function markKeys(run) {
      return Object.keys(MARKS).filter((k) => owned(run).some((u) => markEligible(run, k, u)));
    }
    function applyNext(run, nx) {
      run.next = run.next || {};
      if (nx.elite) run.next.elite = true;
      if (nx.affix) run.next.affix = nx.affix;
    }
    // le vocabulaire fermé des effets d'événement (partie 5 de la spec)
    function applyFx(run, list, rng, lines, rm) {
      for (const fx of list) {
        if (fx.gold !== undefined) {
          if (fx.gold === "all") {
            const g = run.gold;
            run.gold += g;
            lines.push({ k: "gold", text: "+" + g + " or : votre or est doublé" });
          } else if (fx.gold === "-all") {
            lines.push({ k: "bad", text: "−" + run.gold + " or : vous perdez tout" });
            run.gold = 0;
          } else if (fx.gold > 0) lines.push({ k: "gold", text: "+" + gain(run, fx.gold) + " or" });
          else {
            const l = Math.min(run.gold, -fx.gold);
            run.gold -= l;
            lines.push({ k: "bad", text: "−" + l + " or" });
          }
        } else if (fx.relic) {
          let id = null,
            cursed = false;
          if (fx.cursed && rng.next() < fx.cursed) {
            const pool = cursedPool(run);
            if (pool.length) {
              id = rng.pick(pool);
              cursed = true;
            }
          }
          if (!id) id = drawRelics(rng, run, fx.relic, 1)[0] || null;
          if (id && !grantRelic(run, id).error) {
            const l = relicLine(id);
            if (cursed) l.text += " · maudite";
            lines.push(l);
          } else lines.push({ k: "gold", text: "Plus aucune relique à offrir : +" + gain(run, 40) + " or" });
        } else if (fx.curse) {
          addCurse(run, fx.curse);
          const c = data.curses[fx.curse];
          lines.push({ k: "bad", text: "Malédiction : " + c.name + (c.left ? " (" + c.left + " combats)" : "") });
        } else if (fx.bless) {
          addBlessing(run, fx.bless);
          lines.push({ k: "good", text: "Bénédiction : " + data.blessings[fx.bless].name + " (" + data.blessings[fx.bless].left + " combats)" });
        } else if (fx.removeCurse !== undefined) {
          if (!run.curses.length) lines.push({ k: "gold", text: "Aucune malédiction à retirer : +" + gain(run, fx.removeCurse) + " or" });
          else if (run.curses.length === 1) {
            const id = run.curses[0].id;
            dropCurse(run, id);
            lines.push({ k: "good", text: "Malédiction levée : " + data.curses[id].name });
          } else rm.pending = { kind: "curse", options: run.curses.map((c) => c.id) };
        } else if (fx.markPick) {
          const keys = markKeys(run);
          if (!keys.length) lines.push({ k: "gold", text: "Aucune marque applicable à vos unités : +" + gain(run, 40) + " or" });
          else rm.markOffers = rng.shuffle(keys).slice(0, fx.markPick);
        } else if (fx.unit) {
          const u = drawUnits(rng, fx.unit, 1, owned(run))[0];
          if (!u) lines.push({ k: "gold", text: "Personne ne vous suit : +" + gain(run, 40) + " or" });
          else if (run.team.length < E.teamMax || run.bench.length < E.benchMax) {
            addUnit(run, u);
            lines.push({ k: "good", text: "Recrue : " + u });
            if (fx.next) applyNext(run, fx.next);
            lines.push({ k: "bad", text: "Le prochain combat sera un élite." });
          } else rm.pending = { kind: "unit", unit: u, options: owned(run), next: fx.next || null };
        } else if (fx.next) {
          applyNext(run, fx.next);
          if (fx.next.affix) lines.push({ k: "bad", text: "Le prochain combat reçoit l'affixe " + data.affixes[fx.next.affix].name + "." });
        } else if (fx.reflet) {
          run.reflet = { epic: !!fx.reflet.epic };
          lines.push({ k: "bad", text: "Le prochain élite sera un Reflet de votre équipe, et rapportera une relique Épique." });
        } else if (fx.chestNow) rm.chestNow = fx.chestNow;
        else if (fx.chestNext) {
          run.pendingChest = fx.chestNext;
          lines.push({ k: "good", text: "Un coffre Rare vous attend après le prochain combat." });
        } else if (fx.puzzle) rm.puzzle = { node: false, started: false, win: fx.puzzle.win, lose: fx.puzzle.lose };
        else if (fx.chance !== undefined) {
          const won = rng.next() < fx.chance;
          lines.push({ k: won ? "good" : "bad", text: won ? "La chance sourit." : "La chance tourne." });
          applyFx(run, won ? fx.win : fx.lose, rng, lines, rm);
        } else if (fx.pick) rm.pending = Object.assign({}, fx.pick);
      }
    }
    function eventDone(run, rm) {
      if (run.phase !== "event") return; // un coffre a pris la place de la scène
      if (rm.chestNow) {
        const w = rm.chestNow;
        rm.chestNow = null;
        chestRoom(run, w, false, "event");
        return;
      }
      if (!rm.pending && !rm.markOffers && !rm.puzzle) rm.done = true;
    }
    function eventChoose(run, choiceId) {
      if (run.phase !== "event") return err("pas d'événement ici");
      const rm = run.room;
      if (rm.done || rm.pending || rm.markOffers || rm.puzzle || rm.lines.length) return err("choix déjà fait");
      const ch = data.events[rm.id].choices.find((c) => c.id === choiceId);
      if (!ch) return err("choix inconnu");
      if (ch.req && run.gold < ch.req) return err("pas assez d'or");
      applyFx(run, ch.fx, sub(run, "event", run.pos, choiceId), rm.lines, rm);
      if (!ch.fx.length) rm.lines.push({ k: "info", text: "Vous passez votre chemin." });
      log(run, { t: "event", id: rm.id, choice: choiceId });
      eventDone(run, rm);
      return run;
    }
    // suite d'un choix à deux temps : bénédiction, malédiction à lever, unité à remplacer
    function eventPick(run, value) {
      if (run.phase !== "event" || !run.room.pending) return err("rien à choisir");
      const rm = run.room,
        pd = rm.pending;
      if (pd.kind === "bless") {
        if (!pd.options.includes(value)) return err("choix inconnu");
        addBlessing(run, value);
        rm.lines.push({ k: "good", text: "Bénédiction : " + data.blessings[value].name + " (" + data.blessings[value].left + " combats)" });
      } else if (pd.kind === "curse") {
        if (!pd.options.includes(value)) return err("choix inconnu");
        dropCurse(run, value);
        rm.lines.push({ k: "good", text: "Malédiction levée : " + data.curses[value].name });
      } else if (pd.kind === "unit") {
        if (value === "decline") rm.lines.push({ k: "info", text: "Elle ne peut pas vous suivre : vous n'avez plus de place." });
        else {
          if (!pd.options.includes(value)) return err("unité à remplacer introuvable");
          const r = addUnit(run, pd.unit, value);
          if (r.error) return r;
          forgetUnit(run, value);
          rm.lines.push({ k: "good", text: "Recrue : " + pd.unit });
          if (pd.next) applyNext(run, pd.next);
          rm.lines.push({ k: "bad", text: "Le prochain combat sera un élite." });
        }
      }
      rm.pending = null;
      eventDone(run, rm);
      return run;
    }
    // l'interface lance l'énigme ; elle revient avec le résultat
    function puzzleBegin(run) {
      const rm = run.room;
      if (!(run.phase === "puzzle" || (run.phase === "event" && rm && rm.puzzle))) return err("pas d'énigme ici");
      if (rm.done) return err("énigme déjà terminée");
      rm.puzzle.started = true;
      return run;
    }
    function puzzleResult(run, solved) {
      const rm = run.room;
      if (!(run.phase === "puzzle" || (run.phase === "event" && rm && rm.puzzle))) return err("pas d'énigme ici");
      if (rm.done) return err("énigme déjà terminée");
      const rng = sub(run, "puzzle", run.pos);
      const lines = [];
      if (rm.puzzle.node) {
        if (solved) {
          lines.push({ k: "gold", text: "+" + gain(run, E.puzzleGold) + " or" });
          const id = drawRelics(rng, run, data.puzzle.reward, 1)[0];
          if (id && !grantRelic(run, id).error) lines.push(relicLine(id));
        } else lines.push({ k: "info", text: "Énigme abandonnée. Rien n'est perdu." });
        rm.lines = lines;
        rm.puzzle.solved = !!solved;
        rm.done = true;
      } else {
        const list = solved ? rm.puzzle.win : rm.puzzle.lose;
        rm.lines = [{ k: solved ? "good" : "bad", text: solved ? "Énigme résolue." : "Énigme échouée." }];
        rm.puzzle.solved = !!solved;
        rm.puzzle = null;
        rm.solved = !!solved;
        applyFx(run, list, rng, rm.lines, rm);
        eventDone(run, rm);
      }
      log(run, { t: "puzzle", solved: !!solved });
      return run;
    }

    function markApply(run, key, unit) {
      if ((run.phase !== "camp" && run.phase !== "event") || !run.room.markOffers) return err("pas de méditation en cours");
      if (!run.room.markOffers.includes(key)) return err("marque non proposée");
      if (!owned(run).includes(unit)) return err("unité introuvable");
      if (!markEligible(run, key, unit)) return err("cette unité ne peut pas recevoir cette marque");
      (run.marks[unit] = run.marks[unit] || []).push(key);
      if (run.phase === "event") run.room.done = true;
      else run.room.used = true;
      run.room.markOffers = null;
      log(run, { t: "mark", key, unit });
      return run;
    }
    function leaveRoom(run) {
      if (!["camp", "barracks", "placeholder", "shop", "chest", "event", "puzzle"].includes(run.phase)) return err("rien à quitter");
      if (run.phase === "camp" && run.room.markOffers) return err("choisissez une marque avant de partir");
      if (run.phase === "event" && !run.room.done) return err("faites d'abord votre choix");
      if (run.phase === "puzzle" && run.room.puzzle.started && !run.room.done) return err("terminez ou abandonnez l'énigme");
      return advance(run);
    }


    // ───────────── Journal de run (texte copiable pour les discussions de joueurs) ─────────────
    // `nm(id)` donne le nom affichable d'une unité ou d'un Roi ; sans lui, on écrit les identifiants.
    function journal(run, nm) {
      nm = nm || ((x) => x);
      const L = [];
      const rooms = data.rooms;
      const sc = data.scenarios[run.scenario];
      const outcome = run.phase === "won" ? "VICTOIRE : " + sc.name + " vaincue" : run.phase === "over" ? "DÉFAITE à l'acte " + run.result.act + ", salle " + run.result.row + " face à " + run.result.by : "RUN EN COURS (acte " + run.act + ")";
      L.push("DUEL DES ROIS · DONJON · " + sc.name.toUpperCase());
      L.push(outcome);
      L.push("Graine : " + run.seed + " · Roi : " + nm(run.king));
      const st = run.log.find((l) => l.t === "start");
      if (st) L.push("Départ : " + st.team.map(nm).join(", "));
      L.push("");
      L.push("ROUTE");
      const rel = (id) => data.relics[id].name;
      const mods = (e) => (e.mods.length ? " · " + e.mods.map((m) => data.modifiers[m].name).join(", ") : "") + (e.affixes.length ? " · " + e.affixes.map((a) => data.affixes[a].name).join(", ") : "");
      for (const e of run.log) {
        if (e.t === "enter") L.push("A" + e.act + " · salle " + e.row + " — " + rooms[e.type].label);
        else if (e.t === "fight") L.push("   " + (e.boss ? "Boss " : e.kind === "elite" ? "Élite " : "") + e.foe + " (" + e.units + " unités, IA " + e.ia + (e.mana ? ", +" + e.mana + " mana" : "") + ", Roi " + e.pv + " PV, " + e.first + " en premier" + (e.reflet ? ", Reflet" : "") + ")" + mods(e));
        else if (e.t === "win") L.push("   → victoire, +" + e.gold + " or" + (e.retries ? " (après " + e.retries + " rejeu" + (e.retries > 1 ? "x" : "") + ")" : ""));
        else if (e.t === "loss") L.push("   → défaite" + (e.by ? " contre " + e.by : ""));
        else if (e.t === "reprieve") L.push("   ↺ Sursis utilisé (" + e.kind + ") : le combat est rejoué");
        else if (e.t === "revive") L.push("   ✦ " + (e.kind === "grand" ? "Grand Phylactère" : "Phylactère") + " : le Roi est relevé");
        else if (e.t === "recruit") L.push("   + recrue : " + nm(e.unit));
        else if (e.t === "skip") L.push("   (butin passé, +" + e.gold + " or)");
        else if (e.t === "dismiss") L.push("   − unité congédiée : " + nm(e.unit));
        else if (e.t === "relic") L.push("   ◆ relique : " + rel(e.id));
        else if (e.t === "chest") L.push("   ▣ coffre : " + (e.relic ? rel(e.relic) : "or") + (e.trap ? " (piégé)" : ""));
        else if (e.t === "buy") L.push("   ◈ achat : " + (e.item === "relic" ? rel(e.id) : e.item === "unit" ? nm(e.id) : e.id) + " (" + e.price + " or)");
        else if (e.t === "service") L.push("   ◈ service : " + e.what);
        else if (e.t === "camp") L.push("   ♨ camp : " + e.what);
        else if (e.t === "mark") L.push("   ✧ marque " + data.marks.list[e.key].name + " sur " + nm(e.unit));
        else if (e.t === "event") L.push("   ? " + data.events[e.id].name + " : " + data.events[e.id].choices.find((c) => c.id === e.choice).label);
        else if (e.t === "puzzle") L.push("   ♞ énigme " + (e.solved ? "résolue" : "échouée ou abandonnée"));
        else if (e.t === "won") L.push("★ La Fosse est vaincue");
      }
      L.push("");
      L.push("ÉQUIPE FINALE");
      L.push("Roi " + nm(run.king) + " · " + run.team.map((u) => nm(u) + (run.marks[u] && run.marks[u].length ? " [" + run.marks[u].map((m) => data.marks.list[m].name).join(", ") + "]" : "")).join(", ") + (run.bench.length ? " · banc : " + run.bench.map(nm).join(", ") : ""));
      L.push("Reliques : " + (run.relics.length ? run.relics.map(rel).join(", ") : "aucune") + (run.reprieves.length ? " · Sursis : " + run.reprieves.map((r) => r.type).join(", ") : ""));
      if (run.curses.length || run.blessing) L.push("Effets : " + run.curses.map((c) => data.curses[c.id].name).concat(run.blessing ? [data.blessings[run.blessing.id].name] : []).join(", "));
      const s = run.stats;
      L.push("Bilan : " + run.visited.length + " salles · " + s.wins + " combat" + (s.wins > 1 ? "s" : "") + " gagné" + (s.wins > 1 ? "s" : "") + " · " + s.losses + " perdu" + (s.losses > 1 ? "s" : "") + " · " + s.gold + " or ramassé");
      return L.join("\n");
    }
    // statistiques de profil, mises à jour une seule fois à la fin d'une run
    function recordRun(dun, run) {
      if (run.recorded || (run.phase !== "over" && run.phase !== "won")) return false;
      run.recorded = true;
      dun.runs = (dun.runs || 0) + 1;
      dun.best = Math.max(dun.best || 0, run.visited.length);
      dun.fights = (dun.fights || 0) + run.stats.fights;
      dun.bosses = (dun.bosses || 0) + run.log.filter((l) => l.t === "win" && node(run, l.node).type === "boss").length;
      dun.bestAct = Math.max(dun.bestAct || 0, run.phase === "won" ? 3 : run.act);
      dun.deaths = dun.deaths || { 1: 0, 2: 0, 3: 0 };
      if (run.phase === "over") dun.deaths[run.act]++;
      if (run.phase === "won") dun.wins = (dun.wins || 0) + 1;
      return true;
    }

    // ───────────── Sauvegarde ─────────────
    const serialize = (run) => JSON.stringify(run);
    function load(str) {
      try {
        const r = typeof str === "string" ? JSON.parse(str) : str;
        if (!(r && r.v === VERSION && r.map && r.phase)) return null;
        if (Array.isArray(r.marks)) r.marks = {};
        r.marks = r.marks || {};
        r.consumables = r.consumables || [];
        r.curses = r.curses || [];
        r.relics = r.relics || [];
        if (r.standard === undefined) r.standard = null;
        r.blessing = r.blessing || null;
        r.next = r.next || null;
        r.reflet = r.reflet || null;
        r.pendingChest = r.pendingChest || null;
        return r;
      } catch (e) {
        return null;
      }
    }

    return { journal, recordRun, eventChoose, eventPick, puzzleBegin, puzzleResult, addBlessing, hasCurse, dropCurse, lootPick, lootSkip, chestOpen, shopBuy, shopReroll, shopService, shopStock, rerollPrice, spendConsumable, setStandard, loadout, markApply, markEligible, grantRelic, relicTakable, drawRelics, addCurse, hasRelic, fxSum, fxAny, choiceCount, gain, data, newRun, draftPick, selectable, enterNode, fightSetup, fightResult, rewardPick, rewardSkip, swap, toBench, toTeam, dismiss, barracksRecruit, campAction, leaveRoom, serialize, load, genAct, validateRows, node, rarityOf, makeRng, hash, VERSION };
  }

  return { create, makeRng, hash, VERSION };
});
