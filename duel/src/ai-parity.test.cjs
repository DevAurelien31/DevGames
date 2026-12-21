const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = '/home/claude/devgames/duel';
const types = { '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(root, u); fs.readFile(f, (e, d) => e ? res.writeHead(404).end() : res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(d)); });
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: 360, height: 780 } });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/duel/data/bundle.json', (r) => r.fulfill({ path: root + '/data/bundle.json' }));
  await p.goto(`http://localhost:${server.address().port}/3d/index.html`);
  await p.fill('#pseudo', 'Test'); await p.click('[data-a=welcomeok]');
  const r = await p.evaluate(() => {
    const D = window.__duel; let seed = 777; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const src = document.getElementById('aiw').textContent;
    const W = new Function('self', src + '\n;return {oe,Q,X,pe,he,O,_e,Be,Fe,skCost,effHp}')({});
    const kings = ['roi_indomptable', 'roi_stratege', 'roi_economiste', 'roi_cataclysmique', 'roi_diplomate'];
    const all = ['seisme', 'chargeur', 'provocateur', 'aimant', 'mur_de_glace', 'trappeur', 'telekinesiste', 'mage_chaine', 'gardien_du_roi', 'purificateur', 'invocateur_energie', 'anti_cc', 'messager', 'sprinteur', 'sauteur', 'insaisissable', 'illusionniste'];
    const ops = [[{ op: 'resetOnce' }, { op: 'addMana', n: 2 }], [{ op: 'swapPieces', n: 2 }, { op: 'setSkillCost', n: 0 }], [{ op: 'grantShield' }, { op: 'addMana', n: 3 }]];
    const canon = (s) => JSON.stringify({ pieces: s.pieces.map((q) => Object.fromEntries(Object.keys(q).sort().map((k) => [k, q[k]]))), occ: Array.from(s.occ), trapAt: Array.from(s.trapAt), walls: s.walls, traps: s.traps, mana: s.mana, token: s.token, energy: s.energy, maxMana: s.maxMana, turnNo: s.turnNo, current: s.current, over: s.over, winner: s.winner, reason: s.reason, fx: s.fx, firstMoves: s.firstMoves });
    const fields = Object.keys(W.oe(D.nv(D.eu(['roi_indomptable', 'roi_stratege'], [['seisme','chargeur'], ['seisme','chargeur']], [[0, 1, 2], [0, 1, 2]]))).pieces[0]);
    let games = 0, steps = 0, diffs = [], skillCmp = 0, illegal = 0, kinds = {};
    for (let g = 0; g < 150; g++) {
      const pick = () => { const a = all.slice().sort(() => rnd() - 0.5); return a.slice(0, 2 + Math.floor(rnd() * 3)); };
      const u0 = pick(), u1 = pick(), cols = [0, 1, 2, 3, 4, 5];
      const pl = (u) => cols.slice().sort(() => rnd() - 0.5).slice(0, u.length + 1);
      const s = D.eu([kings[Math.floor(rnd() * 5)], kings[Math.floor(rnd() * 5)]], [u0, u1], [pl(u0), pl(u1)]);
      const ld = () => ({ own: { shield: [], ghost: [], vif: [], rb: [], cd: [], vamp: [], relance: [], immo: [], kingShield: rnd() < 0.3 }, maxMana: rnd() < 0.3 ? 7 : 0, grimoire: rnd() < 0.5, fx: { revive: Math.floor(rnd() * 3), aegis: rnd() < 0.3 ? 1 : 0, thorns: rnd() < 0.4 ? 1 : 0, incense: rnd() < 0.4 ? 1 : 0, chain: rnd() < 0.4 ? 1 : 0 } });
      for (const o of [0, 1]) { const l = ld(); const nU = (o ? u1 : u0).length; for (const k of ['shield', 'ghost', 'vif', 'rb', 'cd', 'vamp', 'relance', 'immo']) if (rnd() < 0.6) l.own[k].push(Math.floor(rnd() * nU)); D.dunLoad(s, l, o); if (rnd() < 0.5) { s.fx.p2[o] = ops[Math.floor(rnd() * 3)]; s.fx.p2seed[o] = Math.floor(rnd() * 1e9); s.fx.p2text[o] = 'phase 2 ' + o; } }
      for (const q of s.pieces) if (q.cd === -1 || q.cd === 0) { /* marque Économe possible */ }
      let w = W.oe(D.nv(s)); games++;
      for (let t = 0; t < 500 && !s.over; t++) {
        const a = D.legalActions(s); if (!a.length) break;
        // 1) les compétences légales sont les mêmes (portée, coût, relance, usage unique)
        const gs = a.filter((x) => x.t === 'skill').map((x) => JSON.stringify(x)).sort();
        const out = []; for (const q of w.pieces) if (q.owner === w.current && q.idx >= 0) W._e(w, q, out);
        const ws = out.map((x) => JSON.stringify(x)).sort(); skillCmp++;
        if (gs.some((x) => !ws.includes(x)) && diffs.length < 6) diffs.push({ kind: 'skills', g, t, game: gs.length, worker: ws.length, only: gs.filter((x) => !ws.includes(x)).slice(0, 2).concat(ws.filter((x) => !gs.includes(x)).slice(0, 2)), info: ws.filter((x) => !gs.includes(x)).slice(0,1).map((x) => { const q = w.pieces[JSON.parse(x).piece]; return { kind: q.kind, immo: q.immo, rb: q.rb, cd: q.cd, relance: q.relance, mana: w.mana[q.owner], skillUsed: q.skillUsed, once: q.usedOnce, last: q.lastSkillTurn, turn: w.turnNo[q.owner], king: q.king }; }) });
        // 2) tout ce que l'IA propose est légal dans le jeu
        const ga = new Set(a.map((x) => JSON.stringify(x)));
        for (const x of W.pe(w)) if (!ga.has(JSON.stringify(x))) { illegal++; if (diffs.length < 6) diffs.push({ kind: 'illegal', g, t, x }); }
        // 3) la même action donne le même état
        const nonEnd = a.filter((x) => x.t !== 'end'); const x = nonEnd.length && rnd() < 0.85 ? nonEnd[Math.floor(rnd() * nonEnd.length)] : a.find((y) => y.t === 'end') || a[0];
        kinds[x.t] = (kinds[x.t] || 0) + 1;
        D.applyAction(s, x); W.X(w, x); steps++;
        const cg = canon(Object.assign({}, W.oe(D.nv(s)))), cw = canon(w);
        if (cg !== cw) { if (diffs.length < 6) { const A = JSON.parse(cg), B = JSON.parse(cw); const k = Object.keys(A).filter((z) => JSON.stringify(A[z]) !== JSON.stringify(B[z])); diffs.push({ kind: 'state', g, t, act: x, keys: k, a: k.map((z) => JSON.stringify(A[z]).slice(0, 160)), b: k.map((z) => JSON.stringify(B[z]).slice(0, 160)) }); } break; }
        if (x.t === 'end') w = W.oe(D.nv(s));
      }
    }
    return { games, steps, skillCmp, illegal, diffs, kinds };
  });
  console.log(JSON.stringify(r, null, 1).slice(0, 3500), 'erreurs JS :', errors.length, errors.slice(0, 3));
  await browser.close(); server.close(); process.exit(errors.length || r.diffs.length || r.illegal ? 1 : 0);
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
