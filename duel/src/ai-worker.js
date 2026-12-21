var J = 8,
  P = 6,
  R = 48,
  K = 30,
  te = 10,
  ne = 2,
  C = 100,
  p = {
    tokenP2: 1,
    j1FirstTurnPenalty: 0,
    p2FirstTurnMoves: 1,
    puriMax: 1,
    puriShield: !1,
    sprintMode: 2,
    sprintCd: 3,
    x: { msgTarget: 1, sautImmo: 0, sautNoAtk: 1, sautOrtho: 1, illuRange1: 1 },
    strategeRegen: 0,
    messagerRange: 1,
    shieldAll: !1,
    sprintNoAttack: !1,
  };
function oe(e) {
  let t = JSON.parse(JSON.stringify(e));
  for (let q of t.pieces) {
    q.vif ??= 0;
    q.rb ??= 0;
    q.cd ??= 0;
    q.vamp ??= !1;
    q.relance ??= !1;
    q.vampTurn ??= -1;
    q.extraOnce ??= 0;
    q.ghostLock ??= !1;
  }
  t.firstMoves ??= [0, 0];
  t.manaCells ??= [];
  t.tide ??= null;
  t.fx ??= { revive: [0, 0], aegis: [0, 0], thorns: [0, 0], incense: [0, 0], chain: [0, 0], used: [0, 0], p2: [null, null], p2seed: [0, 0], p2text: ["", ""], msg: "" };
  return { ...t, occ: Int8Array.from(t.occ), trapAt: Int8Array.from(t.trapAt) };
}
var re = [
  {
    id: "roi_indomptable",
    nom: "Le Roi Bastion",
    categorie: "Roi",
    cout: 0,
    once: !1,
    cooldown: !1,
    passif: !0,
    portee: "Globale",
    cible: "Alliés non-rois",
    effet:
      "Passif : vos unités (hors Roi) ignorent leur première immobilisation.",
  },
  {
    id: "roi_stratege",
    nom: "Le Roi Stratège",
    categorie: "Roi",
    cout: 2,
    once: !0,
    cooldown: !1,
    passif: !1,
    portee: "Globale",
    cible: "Tous les alliés",
    effet:
      "Donne +1 déplacement ce tour à tous vos alliés, Roi compris. 1 usage par partie.",
  },
  {
    id: "roi_economiste",
    nom: "Le Roi Marchand",
    categorie: "Roi",
    cout: 0,
    once: !1,
    cooldown: !1,
    passif: !0,
    portee: "Globale",
    cible: "Équipe",
    effet:
      "Passif : réserve de mana de 7 ; +4 mana un tour sur deux, +3 mana les autres tours.",
  },
  {
    id: "roi_cataclysmique",
    nom: "Le Roi Liche",
    categorie: "Roi",
    cout: 3,
    once: !0,
    cooldown: !1,
    passif: !1,
    portee: "Globale",
    cible: "Tous les ennemis non-rois",
    effet: "Immobilise tous les ennemis (sauf le Roi). 1 usage par partie.",
  },
  {
    id: "roi_diplomate",
    nom: "Le Roi Diplomate",
    categorie: "Roi",
    cout: 3,
    once: !1,
    cooldown: !1,
    passif: !1,
    portee: "Globale",
    cible: "Deux alliés non-rois",
    effet:
      "Échange la place de deux de vos alliés (hors Roi). Une unité qui a déjà attaqué ce tour ne peut pas être échangée.",
  },
  {
    id: "seisme",
    nom: "Le Colosse",
    categorie: "Tank",
    cout: 2,
    once: !1,
    cooldown: !1,
    passif: !1,
    portee: "1 case",
    cible: "Tous les ennemis adjacents",
    effet: "Immobilise tous les ennemis adjacents.",
  },
  {
    id: "chargeur",
    nom: "Le Minotaure",
    categorie: "Tank",
    cout: 3,
    once: !1,
    cooldown: !1,
    passif: !1,
    portee: "1 case",
    cible: "1 ennemi adjacent",
    effet:
      "Fonce sur un ennemi adjacent, le repousse d'une case dans la même direction et prend sa place.",
  },
  {
    id: "provocateur",
    nom: "L'Orque",
    categorie: "Tank",
    cout: 2,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "1 case",
    cible: "Tous les ennemis adjacents",
    effet:
      "Désarme les ennemis adjacents : ce tour, ils ne peuvent attaquer (attaque de base) que lui. Recharge : 1 tour sur 2.",
  },
  {
    id: "aimant",
    nom: "L'Automate",
    categorie: "Tank",
    cout: 3,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "2 cases (carré 5×5)",
    cible: "Tous les ennemis à portée",
    effet:
      "Attire d'une case vers lui tous les ennemis situés à portée 2. Pour un « L », vous choisissez la case d'arrivée parmi les cases libres adjacentes à lui. Recharge : 1 tour sur 2.",
  },
  {
    id: "mur_de_glace",
    nom: "La Boréale",
    categorie: "Mage",
    cout: 2,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "2 cases (carré 5×5)",
    cible: "Case libre",
    effet:
      "Pose un mur sur une case libre du carré 5×5 autour de lui. Le mur bloque le passage et la vue, et disparaît au début de votre 2e tour suivant. Recharge : 1 tour sur 2.",
  },
  {
    id: "trappeur",
    nom: "Le Trappeur",
    categorie: "Mage",
    cout: 2,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "2 cases (carré 5×5)",
    cible: "2 cases libres non adjacentes entre elles",
    effet:
      "Pose 2 pièges sur des cases libres du carré 5×5 autour de lui. Une pièce qui entre sur un piège est immobilisée. Un nouveau lancer retire les anciens pièges. Recharge : 1 tour sur 2.",
  },
  {
    id: "telekinesiste",
    nom: "La Mentaliste",
    categorie: "Mage",
    cout: 3,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "2 cases (ligne de vue)",
    cible: "1 ennemi",
    effet:
      "Déplace un ennemi à portée 2 en ligne de vue sur une case libre adjacente à lui, puis l'immobilise. Recharge : 1 tour sur 2.",
  },
  {
    id: "mage_chaine",
    nom: "Le Geôlier",
    categorie: "Mage",
    cout: 2,
    once: !1,
    cooldown: !1,
    passif: !1,
    portee: "2 cases (ligne de vue)",
    cible: "1 ennemi + 1 rebond",
    effet:
      "Immobilise un premier ennemi à portée 2 en ligne de vue et un second ennemi adjacent au premier.",
  },
  {
    id: "gardien_du_roi",
    nom: "Le Guérisseur",
    categorie: "Support",
    cout: 2,
    once: !0,
    cooldown: !1,
    passif: !1,
    portee: "Globale",
    cible: "Le Roi allié",
    effet: "Rend 1 PV à votre Roi. 1 usage par partie.",
  },
  {
    id: "purificateur",
    nom: "La Prêtresse",
    categorie: "Support",
    cout: 2,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "Globale",
    cible: "1 allié immobilisé",
    effet: "Libère un de vos alliés immobilisés. Recharge : 1 tour sur 2.",
  },
  {
    id: "invocateur_energie",
    nom: "Le Catalyseur",
    categorie: "Support",
    cout: 1,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "Globale",
    cible: "Équipe",
    effet: "Génère 2 de mana. Recharge : 1 tour sur 2.",
  },
  {
    id: "anti_cc",
    nom: "Le Sanctuaire",
    categorie: "Support",
    cout: 2,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "1 case",
    cible: "Lui-même et alliés adjacents",
    effet:
      "Protège lui-même et ses alliés adjacents : ils ne peuvent être ni immobilisés ni déplacés pendant le prochain tour adverse. Recharge : 1 tour sur 2.",
  },
  {
    id: "messager",
    nom: "La Messagère",
    categorie: "Support",
    cout: 2,
    once: !1,
    cooldown: !1,
    passif: !1,
    portee: "Globale",
    cible: "1 allié",
    effet:
      "Donne +1 déplacement ce tour à un allié de votre choix (où qu'il soit).",
  },
  {
    id: "sprinteur",
    nom: "Le Félin",
    categorie: "Assassin",
    cout: 0,
    once: !1,
    cooldown: !1,
    passif: !0,
    portee: "2 cases en ligne droite",
    cible: "Soi-même",
    effet:
      "Passif : avance de 2 cases en ligne droite (hors diagonale, sans traverser de pièce) un tour sur 3, et de 1 case les autres tours.",
  },
  {
    id: "sauteur",
    nom: "La Voltigeuse",
    categorie: "Assassin",
    cout: 3,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "1 case",
    cible: "1 pièce adjacente",
    effet:
      "Saute par-dessus une unité adjacente en ligne droite (hors diagonale) vers la case libre derrière. Pas d'attaque de base ce tour après le saut. Recharge : 1 tour sur 2.",
  },
  {
    id: "insaisissable",
    nom: "Le Furtif",
    categorie: "Assassin",
    cout: 1,
    once: !1,
    cooldown: !0,
    passif: !1,
    portee: "Soi-même",
    cible: "Soi-même",
    effet:
      "Devient impossible à cibler par l'adversaire pendant son prochain tour. Recharge : 1 tour sur 2.",
  },
  {
    id: "illusionniste",
    nom: "L'Arlequine",
    categorie: "Assassin",
    cout: 3,
    once: !1,
    cooldown: !1,
    passif: !1,
    portee: "1 case",
    cible: "1 unité non-roi alliée ou ennemie",
    effet:
      "Échange sa place avec une unité adjacente, hors Roi.",
  },
];
var D = {},
  ie = [],
  ae = [];
function Ie(e) {
  for (let t of Object.keys(D)) delete D[t];
  for (let t of e) D[t.id] = t;
  ((ie.length = 0), (ae.length = 0));
  for (let t of e) (t.categorie === "Roi" ? ie : ae).push(t.id);
}
var Pe = re;
Ie(Pe);
var F = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
  y = (e) => (e / P) | 0,
  A = (e) => e % P,
  fe = (e, t) => e >= 0 && e < J && t >= 0 && t < P,
  k = (e, t) => Math.max(Math.abs(y(e) - y(t)), Math.abs(A(e) - A(t))),
  I = [],
  S = [];
for (let e = 0; e < R; e++) {
  (I.push([]), S.push([]));
  for (let t = 0; t < 8; t++) {
    let o = [];
    for (let n = 1; n <= 2; n++) {
      let r = y(e) + F[t][0] * n,
        i = A(e) + F[t][1] * n;
      if (!fe(r, i)) break;
      o.push(r * P + i);
    }
    if ((I[e].push(o), o.length)) S[e].push(o[0]);
  }
}
// rayons de 3 cases (Allonge, Chaîne d'argent)
var I3 = [];
for (let e = 0; e < R; e++) {
  I3.push([]);
  for (let t = 0; t < 8; t++) {
    let o = [];
    for (let n = 1; n <= 3; n++) {
      let r = y(e) + F[t][0] * n,
        i = A(e) + F[t][1] * n;
      if (!fe(r, i)) break;
      o.push(r * P + i);
    }
    I3[e].push(o);
  }
}
function Le(e) {
  return {
    id: e.id,
    owner: e.owner,
    kind: e.kind,
    king: e.king,
    idx: e.idx,
    hp: e.hp,
    immo: e.immo,
    antiImmo: e.antiImmo,
    indShield: e.indShield,
    antiCC: e.antiCC,
    untargetable: e.untargetable,
    tauntedBy: e.tauntedBy,
    movesLeft: e.movesLeft,
    attacked: e.attacked,
    skillUsed: e.skillUsed,
    usedOnce: e.usedOnce,
    lastSkillTurn: e.lastSkillTurn,
    sprintTurn: e.sprintTurn,
    freeAtk: e.freeAtk,
    ghostLock: e.ghostLock,
    vif: e.vif,
    rb: e.rb,
    cd: e.cd,
    vamp: e.vamp,
    relance: e.relance,
    vampTurn: e.vampTurn,
    extraOnce: e.extraOnce,
  };
}
function Q(e) {
  let t = Array(e.pieces.length);
  for (let r = 0; r < t.length; r++) t[r] = Le(e.pieces[r]);
  let o = Array(e.walls.length);
  for (let r = 0; r < o.length; r++) {
    let i = e.walls[r];
    o[r] = { idx: i.idx, owner: i.owner, expires: i.expires };
  }
  let n = Array(e.traps.length);
  for (let r = 0; r < n.length; r++) {
    let i = e.traps[r];
    n[r] = { idx: i.idx, by: i.by };
  }
  return {
    pieces: t,
    occ: e.occ.slice(),
    trapAt: e.trapAt.slice(),
    walls: o,
    traps: n,
    mana: [e.mana[0], e.mana[1]],
    token: [e.token[0], e.token[1]],
    energy: [e.energy[0], e.energy[1]],
    maxMana: [e.maxMana[0], e.maxMana[1]],
    turnNo: [e.turnNo[0], e.turnNo[1]],
    current: e.current,
    kingId: [e.kingId[0], e.kingId[1]],
    suddenDeath: e.suddenDeath,
    over: e.over,
    winner: e.winner,
    reason: e.reason,
    manaCells: e.manaCells ? e.manaCells.slice() : [],
    firstMoves: e.firstMoves ? [e.firstMoves[0], e.firstMoves[1]] : [0, 0],
    tide: e.tide ? { every: e.tide.every, order: e.tide.order, next: e.tide.next, todo: e.tide.todo.slice() } : null,
    fx: e.fx ? { revive: e.fx.revive.slice(), aegis: e.fx.aegis.slice(), thorns: e.fx.thorns.slice(), incense: e.fx.incense.slice(), chain: e.fx.chain.slice(), used: e.fx.used.slice(), p2: e.fx.p2.slice(), p2seed: e.fx.p2seed.slice(), p2text: e.fx.p2text.slice(), msg: e.fx.msg } : void 0,
  };
}
var M = (e, t) => e.occ[t] === -1,
  h = (e, t) => {
    let o = e.occ[t];
    return o >= 0 && o < C ? e.pieces[o] : null;
  },
  se = (e, t) => M(e, t) && !e.trapAt[t];
function B(e, t, o) {
  let n = [];
  for (let r = 0; r < 8; r++) {
    let i = (o > 2 ? I3 : I)[t][r];
    for (let a = 0; a < i.length && a < o; a++)
      if ((n.push({ cell: i[a], d: r, dist: a + 1 }), a === 0 && !M(e, i[0])))
        break;
  }
  return n;
}
function U(e) {
  if (e.untargetable || e.antiCC || e.antiImmo || e.immo > 0) return "none";
  if (e.indShield) return "absorb";
  return "apply";
}
function L(e) {
  let t = U(e);
  if (t === "absorb") e.indShield = !1;
  else if (t === "apply") e.immo = 1;
}
function Te(e, t) {
  ((e.trapAt[t] = 0), (e.traps = e.traps.filter((o) => o.idx !== t)));
}
function N(e, t, o) {
  ((e.occ[t.idx] = -1), (t.idx = o), (e.occ[o] = t.id));
}
function T(e, t) {
  if (!e.trapAt[t.idx]) return !1;
  return (Te(e, t.idx), L(t), !0);
}
function V(e, t, o) {
  let n = t.idx,
    r = o.idx;
  ((t.idx = r),
    (o.idx = n),
    (e.occ[n] = o.id),
    (e.occ[r] = t.id),
    T(e, t),
    T(e, o));
}
var w = (e, t) => e.owner !== t.owner,
  E = (e, t) => e.pieces.filter((o) => o.owner === t.owner),
  ce = (e, t) => e.pieces.filter((o) => o.owner !== t.owner),
  de = (e, t, o) => e.mana[t] >= o,
  ue = (e, t, o) => {
    e.mana[t] -= o;
  };
function Me(e, t) {
  let f = e.fx,
    o = t.owner;
  if (f && f.aegis[o] > 0) return void (f.aegis[o] = 0);
  if (((t.hp -= 1), f && f.thorns[o] > 0))
    for (let a of S[t.idx]) {
      let r = h(e, a);
      if (r && r.owner !== o) L(r);
    }
  if (f && f.p2[o] && t.hp > 0) runPhase2(e, o);
  if (f && !e.suddenDeath && t.hp <= 0 && f.revive[o] > 0 && !f.used[o]) return ((t.hp = f.revive[o]), (f.used[o] = f.revive[o]));
  if (e.suddenDeath || t.hp <= 0)
    ((e.over = !0),
      (e.winner = 1 - t.owner),
      (e.reason = e.suddenDeath ? "mort subite" : "roi vaincu"));
}
// phase 2 d'un boss : une seule fois, quand son Roi perd son premier PV (copie exacte du jeu)
function runPhase2(e, o) {
  let f = e.fx,
    list = f.p2[o],
    k = e.pieces[e.kingId[o]],
    a = (f.p2seed[o] ^ ((e.turnNo[0] * 131 + e.turnNo[1] * 7) | 0)) >>> 0,
    rnd = () => ((a = (a + 1831565813) | 0), (a = Math.imul(a ^ (a >>> 15), a | 1)), (a ^= a + Math.imul(a ^ (a >>> 7), a | 61)), ((a ^ (a >>> 14)) >>> 0) / 4294967296);
  f.p2[o] = null;
  for (let x of list) {
    if (x.op === "resetOnce") k.usedOnce = !1;
    else if (x.op === "addMana") e.mana[o] = Math.max(e.mana[o], Math.min(e.maxMana[o], e.mana[o] + x.n));
    else if (x.op === "setSkillCost") k.cd = x.n === 0 ? -99 : x.n - D[k.kind].cout;
    else if (x.op === "grantShield") for (let q of e.pieces) q.owner === o && !q.king && (q.indShield = !0);
    else if (x.op === "swapPieces") {
      let c = e.pieces.filter((q) => q.owner === 1 - o && !q.king && q.idx >= 0);
      for (let i = c.length - 1; i > 0; i--) {
        let j = Math.floor(rnd() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
      }
      if (c.length >= 2) V(e, c[0], c[1]);
    }
  }
  f.msg = f.p2text[o];
}
// coût réel d'une compétence (marque Économe, Encensoir, Grimoire)
function skCost(e, t) {
  if (t.cd <= -9) return 0;
  let n = D[t.kind].cout;
  if (n > 0) {
    if (t.cd) n = Math.max(1, n + t.cd);
    if (e.fx && e.fx.incense[t.owner] > 0) n = Math.max(1, n - 1);
  }
  return n;
}
var v = [{}],
  _ = (e) => e.immo !== 2,
  le = (e, t) =>
    p.messagerRange <= 1
      ? S[t.idx].map((o) => h(e, o)).filter((o) => !!o && !w(t, o) && _(o))
      : e.pieces.filter(
          (o) =>
            o.id !== t.id &&
            o.owner === t.owner &&
            k(o.idx, t.idx) <= p.messagerRange &&
            _(o),
        );
function Re(e, t) {
  let o = [],
    n = y(t.idx),
    r = A(t.idx);
  for (let i of e.pieces) {
    if (
      i.owner === t.owner ||
      i.untargetable ||
      i.antiCC ||
      k(i.idx, t.idx) !== 2
    )
      continue;
    let a = y(i.idx) - n,
      c = A(i.idx) - r,
      u = [],
      d = Math.sign(a),
      m = Math.sign(c),
      s = Math.abs(a) === 2 ? [d] : a === 0 ? [0] : [0, d],
      l = Math.abs(c) === 2 ? [m] : c === 0 ? [0] : [0, m];
    for (let f of s)
      for (let g of l) {
        if (!f && !g) continue;
        let x = (n + f) * P + r + g;
        if (M(e, x)) u.push(x);
      }
    if (u.length) o.push({ e: i, opts: u });
  }
  return o;
}
var me = {
  seisme: {
    gen: (e, t) =>
      S[t.idx].some((o) => {
        let n = h(e, o);
        return n && w(t, n) && U(n) !== "none";
      })
        ? v
        : [],
    exec: (e, t) => {
      for (let o of S[t.idx]) {
        let n = h(e, o);
        if (n && w(t, n)) L(n);
      }
    },
  },
  chargeur: {
    gen(e, t) {
      let o = [];
      for (let n of B(e, t.idx, p.x.chargR2 ? 2 : 1)) {
        let r = h(e, n.cell);
        if (!r || !w(t, r) || r.untargetable || r.antiCC) continue;
        let i = y(r.idx) + F[n.d][0],
          a = A(r.idx) + F[n.d][1];
        if (!fe(i, a) || !M(e, i * P + a)) continue;
        o.push({ target: r.id });
      }
      return o;
    },
    exec(e, t, o) {
      let n = e.pieces[o.target],
        r = Math.sign(y(n.idx) - y(t.idx)),
        i = Math.sign(A(n.idx) - A(t.idx));
      if (k(t.idx, n.idx) === 2) {
        if ((N(e, t, (y(t.idx) + r) * P + A(t.idx) + i), T(e, t))) return;
      }
      let a = n.idx;
      if (
        (N(e, n, (y(n.idx) + r) * P + A(n.idx) + i),
        T(e, n),
        N(e, t, a),
        T(e, t),
        p.x.chargNoAtk)
      )
        t.attacked = !0;
    },
  },
  provocateur: {
    gen: (e, t) =>
      S[t.idx].some((o) => {
        let n = h(e, o);
        return n && w(t, n) && !n.untargetable && n.tauntedBy !== t.id;
      })
        ? v
        : [],
    exec: (e, t) => {
      for (let o of S[t.idx]) {
        let n = h(e, o);
        if (n && w(t, n) && !n.untargetable) n.tauntedBy = t.id;
      }
    },
  },
  aimant: {
    gen(e, t) {
      let o = Re(e, t);
      if (!o.length) return [];
      let n = [{ t: [], c: [] }];
      for (let { e: a, opts: c } of o) {
        let u = [];
        for (let d of n) {
          u.push(d);
          for (let m of c)
            if (!d.c.includes(m)) u.push({ t: [...d.t, a.id], c: [...d.c, m] });
        }
        n = u.length > 40 ? u.slice(-40) : u;
      }
      let r = Math.max(...n.map((a) => a.t.length));
      return n
        .filter((a) => a.t.length === r && r > 0)
        .map((a) => ({ targets: a.t, cells: a.c }));
    },
    exec(e, t, o) {
      for (let n = 0; n < o.targets.length; n++) {
        let r = e.pieces[o.targets[n]];
        if (!M(e, o.cells[n])) continue;
        (N(e, r, o.cells[n]), T(e, r));
      }
    },
  },
  mur_de_glace: {
    gen(e, t) {
      let o = [];
      for (let n = 0; n < R; n++)
        if (n !== t.idx && k(n, t.idx) <= 2 + t.rb && se(e, n)) o.push({ cell: n });
      return o;
    },
    exec(e, t, o) {
      (e.walls.push({
        idx: o.cell,
        owner: t.owner,
        expires: e.turnNo[t.owner] + 2,
      }),
        (e.occ[o.cell] = C));
    },
  },
  trappeur: {
    gen(e, t) {
      let o = [];
      for (let r = 0; r < R; r++)
        if (r !== t.idx && k(r, t.idx) <= 2 && se(e, r)) o.push(r);
      let n = [];
      for (let r = 0; r < o.length; r++)
        for (let i = r + 1; i < o.length; i++)
          if (k(o[r], o[i]) >= 2) n.push({ cells: [o[r], o[i]] });
      return n;
    },
    exec(e, t, o) {
      for (let n of e.traps.filter((r) => r.by === t.id)) e.trapAt[n.idx] = 0;
      e.traps = e.traps.filter((n) => n.by !== t.id);
      for (let n of o.cells)
        (e.traps.push({ idx: n, by: t.id }), (e.trapAt[n] = 1));
    },
  },
  telekinesiste: {
    gen(e, t) {
      let o = [];
      for (let n of B(e, t.idx, (p.x.tkRange1 ? 1 : 2) + t.rb)) {
        let r = h(e, n.cell);
        if (!r || !w(t, r) || r.untargetable || r.antiCC) continue;
        for (let i of S[r.idx]) if (M(e, i)) o.push({ target: r.id, to: i });
      }
      return o;
    },
    exec(e, t, o) {
      let n = e.pieces[o.target];
      if (
        (N(e, n, o.to),
        T(e, n),
        !p.x.tkImmoAdj ||
          S[n.idx].some((r) => {
            let i = h(e, r);
            return !!i && i.owner === t.owner;
          }))
      )
        L(n);
    },
  },
  mage_chaine: {
    gen(e, t) {
      let o = [];
      for (let n of B(e, t.idx, 2 + t.rb)) {
        let r = h(e, n.cell);
        if (!r || !w(t, r) || r.untargetable) continue;
        let i = S[r.idx]
            .map((c) => h(e, c))
            .filter((c) => !!c && w(t, c) && c.id !== r.id && !c.untargetable),
          a = U(r) !== "none";
        if (i.length === 0) {
          if (a) o.push({ target: r.id });
        } else
          for (let c of i)
            if (a || U(c) !== "none") o.push({ target: r.id, bounce: c.id });
      }
      return o;
    },
    exec(e, t, o) {
      if ((L(e.pieces[o.target]), o.bounce !== void 0)) L(e.pieces[o.bounce]);
    },
  },
  gardien_du_roi: {
    gen: (e, t) => (e.pieces[e.kingId[t.owner]].hp < ne ? v : []),
    exec: (e, t) => {
      e.pieces[e.kingId[t.owner]].hp += 1;
    },
  },
  purificateur: {
    gen(e, t) {
      let o = E(e, t)
          .filter(
            (r) =>
              r.immo > 0 &&
              !(p.x.puriNoSelf && (r.id === t.id || k(r.idx, t.idx) > 3)),
          )
          .map((r) => r.id),
        n = o.map((r) => ({ targets: [r] }));
      if (p.puriMax >= 2)
        for (let r = 0; r < o.length; r++)
          for (let i = r + 1; i < o.length; i++)
            n.push({ targets: [o[r], o[i]] });
      return n;
    },
    exec(e, t, o) {
      for (let n of o.targets) {
        let r = e.pieces[n];
        if (((r.immo = 0), p.puriShield)) r.antiImmo = !0;
      }
    },
  },
  invocateur_energie: {
    gen: () => v,
    exec: (e, t) => {
      e.mana[t.owner] += 2;
    },
  },
  anti_cc: {
    gen(e, t) {
      return [
        t,
        ...S[t.idx].map((n) => h(e, n)).filter((n) => !!n && !w(t, n)),
      ].some((n) => !n.antiCC)
        ? v
        : [];
    },
    exec(e, t) {
      for (let o of [
        t,
        ...S[t.idx].map((n) => h(e, n)).filter((n) => !!n && !w(t, n)),
      ])
        o.antiCC = !0;
    },
  },
  messager: {
    gen(e, t) {
      if (p.x.msgTarget) {
        let o = p.x.msgRange || 99;
        return E(e, t)
          .filter((n) => n.id !== t.id && k(n.idx, t.idx) <= o && _(n))
          .map((n) => ({ ally: n.id }));
      }
      if (p.x.msgRelay)
        return E(e, t)
          .filter(
            (o) =>
              o.id !== t.id &&
              k(o.idx, t.idx) <= 3 &&
              o.immo !== 2 &&
              t.immo !== 2 &&
              !o.king,
          )
          .map((o) => ({ ally: o.id }));
      if (p.x.msgAlert)
        return S[t.idx].map((o) => h(e, o)).some((o) => !!o && !w(t, o))
          ? v
          : [];
      return le(e, t).length ? v : [];
    },
    exec(e, t, o) {
      if (p.x.msgTarget) {
        let n = e.pieces[o.ally];
        if (((n.movesLeft += 1), p.x.msgFree)) n.freeAtk = !0;
        return;
      }
      if (p.x.msgRelay) {
        let n = e.pieces[o.ally];
        if ((V(e, t, n), _(n))) n.movesLeft += 1;
        return;
      }
      if (p.x.msgAlert) {
        for (let n of S[t.idx]) {
          let r = h(e, n);
          if (r && !w(t, r)) ((r.antiCC = !0), (r.freeAtk = !0));
        }
        return;
      }
      for (let n of le(e, t)) {
        if (!p.x.msgAura) n.movesLeft += 1;
        n.freeAtk = !0;
      }
    },
  },
  sauteur: {
    gen(e, t) {
      if (t.immo === 2) return [];
      let o = [];
      for (let n = 0; n < (p.x.sautOrtho ? 4 : 8); n++) {
        let r = I[t.idx][n][0];
        if (r === void 0) continue;
        let i = h(e, r);
        if (!i || (i.untargetable && w(t, i))) continue;
        let a = I[r][n][0];
        if (a !== void 0 && M(e, a)) o.push({ target: i.id });
      }
      return o;
    },
    exec(e, t, o) {
      let n = e.pieces[o.target];
      for (let r = 0; r < 8; r++)
        if (I[t.idx][r][0] === n.idx) {
          N(e, t, I[n.idx][r][0]);
          break;
        }
      if (p.x.sautNoAtk) t.attacked = !0;
      if (!T(e, t) && p.x.sautImmo) L(t);
    },
  },
  insaisissable: {
    gen: () => v,
    exec: (e, t) => {
      t.untargetable = !0;
    },
  },
  illusionniste: {
    gen(e, t) {
      if (t.immo === 2) return [];
      let o = [];
      for (let n of B(e, t.idx, (p.x.illuRange1 ? 1 : 2) + t.rb)) {
        let r = h(e, n.cell);
        if (!r || r.king || (r.untargetable && w(t, r))) continue;
        if (w(t, r) && r.antiCC) continue;
        o.push({ target: r.id });
      }
      return o;
    },
    exec(e, t, o) {
      if ((V(e, t, e.pieces[o.target]), p.x.illuNoAtk)) t.attacked = !0;
      if (p.x.illuImmo) L(t);
    },
  },
  roi_stratege: {
    gen: (e, t) => (E(e, t).some((o) => _(o)) ? v : []),
    exec: (e, t) => {
      for (let o of E(e, t))
        if (_(o)) {
          if (((o.movesLeft += p.x.strat2 ? 2 : 1), p.x.stratFree))
            o.freeAtk = !0;
        }
    },
  },
  roi_cataclysmique: {
    gen: (e, t) => (ce(e, t).some((o) => !o.king && U(o) !== "none") ? v : []),
    exec: (e, t) => {
      for (let o of ce(e, t)) if (!o.king) L(o);
    },
  },
  roi_diplomate: {
    gen(e, t) {
      let o = E(e, t)
          .filter((r) => !r.king && !r.attacked)
          .map((r) => r.id),
        n = [];
      for (let r = 0; r < o.length; r++)
        for (let i = r + 1; i < o.length; i++)
          n.push({ targets: [o[r], o[i]] });
      return n;
    },
    exec: (e, t, o) => V(e, e.pieces[o.targets[0]], e.pieces[o.targets[1]]),
  },
};
function Ce(e, t, o) {
  if (t.movesLeft <= 0 || t.immo === 2) return;
  let r =
    t.kind === "sprinteur" &&
    (p.sprintMode === 0 ||
      t.sprintTurn < 0 ||
      e.turnNo[t.owner] - t.sprintTurn >= p.sprintCd);
  for (let i = 0; i < 4; i++) {
    let a = I[t.idx][i];
    if (!a.length || !M(e, a[0])) continue;
    let c = r && a.length === 2 && M(e, a[1]) && !e.trapAt[a[0]];
    if (!(c && p.sprintMode === 2))
      o.push({ t: "move", piece: t.id, to: a[0] });
    if (c) o.push({ t: "move", piece: t.id, to: a[1] });
  }
}
function Ne(e, t, o) {
  if (t.attacked || !(t.freeAtk || de(e, t.owner, 1))) return;
  for (let n of S[t.idx]) {
    let r = h(e, n);
    if (!r || !w(t, r)) continue;
    if (t.tauntedBy >= 0 && r.id !== t.tauntedBy) continue;
    if (r.king || U(r) !== "none")
      o.push({ t: "attack", piece: t.id, target: r.id });
  }
}
function _e(e, t, o) {
  let n = D[t.kind];
  if (n.passif || t.skillUsed || (n.once && t.usedOnce)) return;
  if (
    n.cooldown &&
    !t.relance &&
    t.lastSkillTurn >= 0 &&
    e.turnNo[t.owner] - t.lastSkillTurn < 2
  )
    return;
  if (!de(e, t.owner, skCost(e, t))) return;
  for (let r of me[t.kind].gen(e, t)) o.push({ t: "skill", piece: t.id, ...r });
}
function pe(e) {
  if (e.over) return [];
  let t = e.current,
    o = [];
  for (let u of e.pieces) {
    if (u.owner !== t) continue;
    (Ce(e, u, o), Ne(e, u, o), _e(e, u, o));
  }
  if (e.token[t] > 0) o.push({ t: "token" });
  let n = new Map(),
    r = [];
  for (let u of o) {
    if (
      u.t !== "skill" ||
      u.target === void 0 ||
      e.pieces[u.piece].tauntedBy < 0
    ) {
      r.push(u);
      continue;
    }
    let d = u.t + u.piece;
    (n.get(d) ?? n.set(d, []).get(d)).push(u);
  }
  for (let u of n.values()) {
    let d = e.pieces[u[0].piece].tauntedBy,
      m = u.filter((s) => s.target === d);
    r.push(...(m.length ? m : u));
  }
  let i = Y(e, t),
    a = [],
    c = !1;
  for (let u of r) {
    if (!De(e, u)) {
      a.push(u);
      continue;
    }
    let d = Ee(e, t, u);
    if (i && !d) continue;
    if (!i && d) c = !0;
    a.push(u);
  }
  if (i || !c) a.push({ t: "end" });
  return a;
}
var G = J / 2,
  Oe = new Set([
    "chargeur",
    "aimant",
    "mur_de_glace",
    "telekinesiste",
    "sauteur",
    "illusionniste",
  ]),
  De = (e, t) =>
    t.t === "move" ||
    (t.t === "skill" &&
      (Oe.has(e.pieces[t.piece].kind) ||
        (!!p.x.msgRelay && e.pieces[t.piece].kind === "messager")));
function Ee(e, t, o) {
  if (o.t === "move") {
    let r = e.pieces[o.piece],
      i = r.idx;
    ((e.occ[i] = -1), (e.occ[o.to] = r.id));
    let a = Y(e, t, r.id === e.kingId[t] ? o.to : void 0);
    return ((e.occ[o.to] = -1), (e.occ[i] = r.id), a);
  }
  let n = Q(e);
  return (X(n, o), Y(n, t));
}
var Ue = 1,
  z = new Uint32Array(R),
  je = 0,
  H = new Int32Array(R * 2);
function Y(e, t, o, n = Ue) {
  if (e.kingId[t] < 0) return !0;
  let r = o ?? e.pieces[e.kingId[t]].idx,
    { occ: i, pieces: a } = e,
    c = 0,
    u = S[r];
  for (let l = 0; l < u.length; l++) {
    let f = i[u[l]];
    if (f >= 0 && f < C && a[f].owner !== t) c++;
  }
  if (c >= n) return !0;
  if (n === 1) {
    let l = ++je,
      f = 0;
    for (let g = 0; g < u.length; g++) {
      let x = u[g];
      if (i[x] === -1) ((z[x] = l), (H[f++] = x));
    }
    while (f > 0) {
      let g = H[--f];
      if (t === 0 ? y(g) >= G : y(g) < G) return !0;
      for (let x = 0; x < 4; x++) {
        let b = I[g][x][0];
        if (b === void 0 || z[b] === l) continue;
        let j = i[b];
        if (j === C || (j >= 0 && a[j].owner === t)) continue;
        ((z[b] = l), (H[f++] = b));
      }
    }
    return !1;
  }
  let d = (l) => {
      let f = i[l];
      return f === C || (f >= 0 && a[f].owner === t);
    },
    m = new Uint8Array(R),
    s = [];
  for (let l = 0; l < R; l++)
    if ((t === 0 ? y(l) >= G : y(l) < G) && !d(l)) ((m[l] = 1), s.push(l));
  while (s.length) {
    let l = s.pop();
    for (let f = 0; f < 4; f++) {
      let g = I[l][f][0];
      if (g === void 0 || m[g] || d(g)) continue;
      ((m[g] = 1), s.push(g));
    }
  }
  c = 0;
  for (let l of u) {
    let f = i[l];
    if (f >= 0 && f < C) {
      if (a[f].owner !== t) c++;
    } else if (f === -1 && m[l]) c++;
  }
  return c >= n;
}
function X(e, t) {
  if (e.over) throw Error("partie terminée");
  let o = e.current;
  switch (t.t) {
    case "move": {
      let n = e.pieces[t.piece];
      if (n.kind === "sprinteur" && k(n.idx, t.to) === 2) {
        if (((n.sprintTurn = e.turnNo[n.owner]), p.sprintNoAttack))
          n.attacked = !0;
      }
      (N(e, n, t.to), (n.movesLeft -= 1), T(e, n));
      break;
    }
    case "attack": {
      let n = e.pieces[t.piece],
        r = e.pieces[t.target];
      if (!n.freeAtk) ue(e, o, 1);
      if (n.ghostLock) ((n.ghostLock = !1), (n.untargetable = !1));
      if (((n.attacked = !0), r.king)) Me(e, r);
      else L(r);
      if (r.king && n.vamp && n.vampTurn !== e.turnNo[o]) ((n.vampTurn = e.turnNo[o]), (e.mana[o] += 1));
      break;
    }
    case "skill": {
      let n = e.pieces[t.piece],
        r = D[n.kind];
      let cdOn = r.cooldown && n.lastSkillTurn >= 0 && e.turnNo[o] - n.lastSkillTurn < 2,
        cost = skCost(e, n);
      if (e.fx && e.fx.incense[o] > 0) e.fx.incense[o] = 0;
      if (cdOn) n.relance = !1;
      if ((ue(e, o, cost), (n.skillUsed = !0), r.once)) {
        if (n.extraOnce > 0) n.extraOnce -= 1;
        else n.usedOnce = !0;
      }
      if (r.cooldown) n.lastSkillTurn = e.turnNo[o];
      if (n.ghostLock) ((n.ghostLock = !1), (n.untargetable = !1));
      me[n.kind].exec(e, n, t);
      break;
    }
    case "token":
      ((e.token[o] -= 1), (e.mana[o] += 1));
      break;
    case "end":
      Fe(e);
      break;
  }
}
function qe(e, t) {
  if (e.pieces[e.kingId[t]].kind === "roi_economiste")
    return e.turnNo[t] % 2 === 1 ? 4 : 3;
  if (e.pieces[e.kingId[t]].kind === "roi_stratege") return 3 + p.strategeRegen;
  return 3;
}
function Be(e, t) {
  ((e.current = t), (e.turnNo[t] += 1));
  let o = e.turnNo[t];
  e.walls = e.walls.filter((n) => {
    if (n.owner === t && o >= n.expires) return ((e.occ[n.idx] = -1), !1);
    return !0;
  });
  for (let n of e.pieces) {
    if (n.owner !== t) continue;
    if (
      ((n.antiImmo = !1), (n.antiCC = !1), (n.untargetable = !!n.ghostLock), n.immo === 1)
    )
      n.immo = 2;
    ((n.movesLeft = (t === 1 && o === 1 ? p.p2FirstTurnMoves : 1) + (o === 1 && e.firstMoves ? e.firstMoves[t] : 0) + (o === 1 ? n.vif : 0)),
      (n.attacked = !1),
      (n.skillUsed = !1),
      (n.freeAtk = !1));
  }
  if (p.x.msgAura)
    for (let n of e.pieces) {
      if (n.owner !== t || n.kind !== "messager") continue;
      for (let r of S[n.idx]) {
        let i = h(e, r);
        if (i && i.owner === t && _(i)) i.movesLeft += 1;
      }
    }
  if (e.tide && t === 0) {
    let n = e.tide;
    if (o % n.every === 0 && n.next < n.order.length) {
      for (let r of n.order[n.next]) for (let i = 2; i <= 5; i++) n.todo.push(i * P + r);
      n.next++;
    }
    n.todo = n.todo.filter((r) => (e.occ[r] === -1 && !e.trapAt[r] ? (e.walls.push({ idx: r, owner: -1, expires: 1e9 }), (e.occ[r] = C), !1) : !0));
  }
  if (((e.mana[t] += Ge(e, t)), t === 0 && o === 1))
    e.mana[t] = Math.max(0, e.mana[t] - p.j1FirstTurnPenalty);
  if (e.energy[t] > 0) ((e.mana[t] += 1), (e.energy[t] -= 1));
}
var Ge = (e, t) => (e.kingId[t] >= 0 ? qe(e, t) : 3) + dunCells(e, t);
function dunCells(e, t) {
  let n = 0;
  if (e.manaCells)
    for (let r of e.manaCells) {
      let i = e.occ[r];
      if (i >= 0 && i < C && e.pieces[i].owner === t) n++;
    }
  return n;
}
function Fe(e) {
  let t = e.current;
  if (e.fx && e.fx.chain[1 - t] > 0) {
    let n = e.pieces.find((i) => i.owner === 1 - t && i.immo === 1);
    if (n) ((n.immo = 0), (e.fx.chain[1 - t] = 0));
  }
  for (let o of e.pieces) {
    if (o.owner !== t) continue;
    if (o.immo === 2) ((o.immo = 0), (o.antiImmo = !0));
    o.tauntedBy = -1;
  }
  if (
    ((e.mana[t] = Math.min(e.mana[t], e.maxMana[t])),
    t === 1 && !e.suddenDeath && e.turnNo[1] >= K)
  ) {
    let o = e.pieces[e.kingId[0]].hp,
      n = e.pieces[e.kingId[1]].hp;
    if (o !== n) {
      ((e.over = !0),
        (e.winner = o > n ? 0 : 1),
        (e.reason = "limite de tours"));
      return;
    }
    e.suddenDeath = !0;
  } else if (t === 1 && e.suddenDeath && e.turnNo[1] >= K + te) {
    ((e.over = !0), (e.winner = 2), (e.reason = "nul (mort subite)"));
    return;
  }
  Be(e, 1 - t);
}
var ge = 1e6,
  W = { terr: 0, immoW: 1 },
  q = { attack: 1, danger: 1.1, guard: 0, corner: 0 };
var be = (e, t) =>
  e.current === t
    ? e.mana[t] + e.token[t]
    : Math.min(e.mana[t], e.maxMana[t]) + 3 + e.token[t];
// PV du Roi + ce qui le relève ou absorbe un coup (Phylactère, Égide) : l'IA voit ce que les reliques changent
function effHp(e, k) {
  let f = e.fx,
    o = k.owner,
    v = k.hp;
  if (f) {
    if (f.revive[o] > 0 && !f.used[o]) v += f.revive[o];
    if (f.aegis[o] > 0) v += 1;
  }
  return v;
}
function O(e, t, o = q) {
  if (e.over) return e.winner === t ? ge : e.winner === 2 ? 0 : -ge;
  let n = 1 - t,
    r = e.pieces[e.kingId[t]],
    i = e.pieces[e.kingId[n]],
    a = e.pieces,
    c = 500 * (effHp(e, r) - effHp(e, i)),
    u = 0,
    d = 0,
    m = (s, l) => {
      for (let f of a)
        if (f.owner !== s.owner && !f.king && k(f.idx, s.idx) <= l) return !0;
      return !1;
    };
  for (let s of a) {
    let l = s.owner === t,
      f = k(s.idx, (l ? i : r).idx),
      g = s.immo > 0,
      x = s.tauntedBy >= 0,
      b = 0;
    if (f === 1)
      if (x) b = 10;
      else if (((b = 80), l)) d++;
      else u++;
    else if (!g && f === 2) {
      if (((b = 25), !x))
        if (l) d++;
        else u++;
    } else if (!g && f === 3) b = 8;
    else if (!g) b = Math.max(0, 6 - (f - 3));
    if (((c += l ? b * o.attack : -b * o.danger), s.king)) continue;
    if (W.terr) {
      let j = s.owner === 0 ? Math.floor(s.idx / 6) : 7 - Math.floor(s.idx / 6);
      c += (l ? 1 : -1) * W.terr * j;
    }
    if (l) {
      if (s.immo > 0) c -= W.immoW * (k(s.idx, i.idx) <= 3 ? 14 : 4);
      if ((s.antiCC || s.untargetable || s.antiImmo) && m(s, 3)) c += 5;
      if (s.indShield) c += 4;
      if (s.movesLeft > 1 && s.immo !== 2 && f > 1) c += 6 * (s.movesLeft - 1);
    } else {
      if (s.immo > 0) c += W.immoW * (k(s.idx, r.idx) <= 3 ? 14 : 4);
      if ((s.antiCC || s.untargetable || s.antiImmo) && m(s, 3)) c -= 5;
      if (s.indShield) c -= 4;
    }
  }
  for (let s of e.traps) {
    if (s.by < 0) continue;
    let l = a[s.by].owner,
      f = !1;
    for (let x of a)
      if (x.owner !== l && k(x.idx, s.idx) <= 2) {
        f = !0;
        break;
      }
    let g = f ? 8 : 3;
    c += l === t ? g : -g;
  }
  for (let s of e.walls) {
    let l = (s.owner === t ? r : i).idx,
      f = 4 + (k(s.idx, l) <= 2 ? 6 : 0);
    c += s.owner === t ? f : -f;
  }
  if (o.guard) {
    let s = 0;
    for (let b of a) if (b.owner === t && !b.king && k(b.idx, r.idx) <= 1) s++;
    c += o.guard * Math.min(s, 3);
    let l = Math.floor(r.idx / 6),
      f = r.idx % 6,
      g = l === 0 || l === 7 || f === 0 || f === 5,
      x = (l === 0 || l === 7) && (f === 0 || f === 5);
    c += o.corner * (x ? 1 : g ? 0.5 : 0);
  }
  if (
    ((c += 2.5 * (e.mana[t] + e.token[t] + e.energy[t])),
    Math.min(u, be(e, n)) >= effHp(e, r))
  )
    c -= 300;
  if (Math.min(d, be(e, t)) >= effHp(e, i)) c += 250;
  return c;
}
var ke = Error("timeout"),
  ee = 1 / 0,
  we = 0;
function We() {
  if ((++we & 15) === 0 && Date.now() > ee) throw ke;
}
var $e = Number(globalThis.process?.env?.AISCALE ?? 1) || 1,
  xe = { plies: 0, ms: 0 };
function he(e) {
  let t = -2128831035,
    o = 19088743,
    n = (r) => {
      ((t = Math.imul(t ^ r, 16777619)),
        (o = Math.imul(o + r + 2654435769, 2246822507) ^ (o >>> 13)));
    };
  for (let r of e.pieces)
    (n(r.idx),
      n(r.hp),
      n(r.immo),
      n(r.tauntedBy + 1),
      n(r.movesLeft),
      n(r.lastSkillTurn + 1),
      n(r.sprintTurn + 1),
      n(
        (r.antiImmo ? 1 : 0) |
          (r.indShield ? 2 : 0) |
          (r.antiCC ? 4 : 0) |
          (r.untargetable ? 8 : 0) |
          (r.attacked ? 16 : 0) |
          (r.skillUsed ? 32 : 0) |
          (r.usedOnce ? 64 : 0),
      ));
  (n(e.mana[0]),
    n(e.mana[1]),
    n(e.token[0]),
    n(e.token[1]),
    n(e.energy[0]),
    n(e.energy[1]),
    n(e.current));
  for (let r of e.walls) (n(r.idx + 1000), n(r.expires));
  for (let r of e.pieces) n(r.vif | (r.rb << 2) | ((r.cd + 100) << 4) | ((r.vamp ? 1 : 0) << 12) | ((r.relance ? 1 : 0) << 13) | (r.extraOnce << 14) | ((r.vampTurn + 1) << 16));
  if (e.fx) for (let r of [0, 1]) n(e.fx.revive[r] * 1 + e.fx.aegis[r] * 5 + e.fx.thorns[r] * 11 + e.fx.incense[r] * 17 + e.fx.chain[r] * 23 + e.fx.used[r] * 31 + (e.fx.p2[r] ? 97 : 0) + r * 1000 + 3000);
  for (let r of e.traps) n(r.idx + 2000);
  return t + ":" + o;
}
function Se(e, t, o, n) {
  let r = e.current,
    i = t.style ?? q,
    a = [{ state: e, acts: [], v: 0 }],
    c = [],
    u = new Set();
  for (let d = 0; d < t.maxSteps && a.length; d++) {
    let m = [],
      s = new Set();
    for (let l of a)
      for (let f of pe(l.state)) {
        let g = Q(l.state);
        X(g, f);
        let x = l.acts.concat(f);
        if (f.t === "end" || g.over || g.current !== r) {
          let b = he(g);
          if (u.has(b)) continue;
          (u.add(b), c.push({ state: g, acts: x, v: O(g, r, i) }));
        } else {
          let b = he(g);
          if (s.has(b)) continue;
          (s.add(b), m.push({ state: g, acts: x, v: O(g, r, i) }));
        }
      }
    (m.sort((l, f) => f.v - l.v), (a = m.slice(0, n)));
  }
  return (c.sort((d, m) => m.v - d.v), c.slice(0, o));
}
function ye(e, t, o, n, r, i, a) {
  let c = i.style ?? q;
  if (e.over || t <= 0) return O(e, o, c);
  We();
  let u = e.current === o,
    d = Se(e, i, i.keep[a] ?? 4, i.step[a] ?? 4);
  if (!d.length) return O(e, o, c);
  let m = u ? -1 / 0 : 1 / 0;
  for (let s of d) {
    let l =
      t === 1 || s.state.over
        ? O(s.state, o, c)
        : ye(s.state, t - 1, o, n, r, i, a + 1);
    if (u) {
      if (l > m) m = l;
      if (m > n) n = m;
    } else {
      if (l < m) m = l;
      if (m < r) r = m;
    }
    if (n >= r) break;
  }
  return m;
}
function ve(e, t, o) {
  if (!t.timeMs) return Z(e, t, o);
  let n = Date.now(),
    r = t.timeMs * $e;
  ((ee = n + r), (we = 0));
  let i = null,
    a = 0,
    c = t.maxPlies ?? t.plies + 3;
  for (let u = t.plies; u <= c; u++) {
    try {
      ((i = Z(e, { ...t, plies: u }, o, i ? JSON.stringify(i) : void 0)),
        (a = u));
    } catch (d) {
      if (d !== ke) throw d;
      break;
    }
    if (Date.now() - n > r * 0.45) break;
  }
  return (
    (ee = 1 / 0),
    (xe.plies = a),
    (xe.ms = Date.now() - n),
    i ?? Z(e, { ...t, plies: 1 }, o)
  );
}
function Z(e, t, o, n) {
  let r = e.current,
    i = t.style ?? q,
    a = Se(e, t, t.keep[0] ?? 8, t.step[0] ?? 8);
  if (n)
    a.sort(
      (m, s) =>
        (JSON.stringify(s.acts) === n ? 1 : 0) -
        (JSON.stringify(m.acts) === n ? 1 : 0),
    );
  let c = null,
    u = -1 / 0,
    d = -1 / 0;
  for (let m of a) {
    let s;
    if (m.state.over || t.plies <= 1) s = O(m.state, r, i);
    else s = ye(m.state, t.plies - 1, r, d, 1 / 0, t, 1);
    if (s > d) d = s;
    if (((s += t.noise * (o() - 0.5)), s > u)) ((u = s), (c = m));
  }
  return c ? c.acts : [{ t: "end" }];
}
self.onmessage = (e) => {
  let { id: t, state: o, cfg: n } = e.data;
  try {
    self.postMessage({ id: t, acts: ve(oe(o), n, Math.random) });
  } catch (r) {
    self.postMessage({ id: t, error: String(r) });
  }
};
