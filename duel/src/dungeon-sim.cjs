const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = '/home/claude/devgames/duel';
const types = { '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(root, u); fs.readFile(f, (e, d) => e ? res.writeHead(404).end() : res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(d)); });
const cfg = JSON.parse(process.argv[2] || '{}');
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: 360, height: 780 } });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/duel/data/bundle.json', (r) => r.fulfill({ path: root + '/data/bundle.json' }));
  await p.goto(`http://localhost:${server.address().port}/3d/index.html`);
  await p.fill('#pseudo', 'Test'); await p.click('[data-a=welcomeok]');
  p.setDefaultTimeout(0);
  const r = await p.evaluate(async (cfg) => {
    const D = window.__duel, A = D.ai;
    A.setScale(cfg.scale ?? 0.02);
    const mk = (id) => A.bots[id]();
    const pool = ['seisme','chargeur','provocateur','aimant','mur_de_glace','trappeur','telekinesiste','mage_chaine','gardien_du_roi','purificateur','invocateur_energie','anti_cc','messager','sauteur','sprinteur'];
    const kings = ['roi_indomptable','roi_stratege','roi_economiste','roi_cataclysmique','roi_diplomate'];
    const out = { games: [], t0: Date.now() };
    const rndSeed = (s) => A.mkRng(s);
    // un combat : côté 0 = botA, côté 1 = botB ; bonus pour le côté 1 (foe)
    async function game(g) {
      const rng = rndSeed(g.seed);
      const pick = (n) => { const a = pool.slice(); const r = []; while (r.length < n) r.push(a.splice(Math.floor(rng.next() * a.length), 1)[0]); return r; };
      let k = [kings[Math.floor(rng.next() * 5)], kings[Math.floor(rng.next() * 5)]];
      let u;
      if (g.same) { const base = pick(g.n0 + (g.extra || 0)); k = [k[0], k[0]]; u = [base.slice(0, g.n0), base.slice(0, g.n0 + (g.extra || 0))]; if (g.extraSide === 0) u.reverse(); }
      else { u = [pick(g.n0), pick(g.n1)]; if (g.mirror) { k = [k[1], k[0]]; u = [u[1], u[0]]; } }
      const bots = [mk(g.b0), mk(g.b1)];
      const pl0 = bots[0].place(k, u, 0, rng);
      const pl1 = bots[1].place(k, u, 1, rng, pl0);
      const s = D.eu(k, u, [pl0, pl1]);
      if (g.bonus) for (const o of [0, 1]) if (g.bonus[o]) A.zb(s, o, { mana: 0, ...g.bonus[o] });
      let t = 0;
      for (; t < 300 && !s.over; t++) {
        const bot = bots[s.current];
        const a = bot.act(s, rng); if (g.trace && t < 12) (out.dbg = out.dbg || []).push(t + ' side' + s.current + ' legal=' + D.legalActions(s).length + ' mana=' + s.mana + ' -> ' + JSON.stringify(a).slice(0, 50));
        D.applyAction(s, a);
        if (g.trace) (out.trace = out.trace || []).push(t + ':' + s.current + ' ' + JSON.stringify(a).slice(0,60) + ' hp=' + s.pieces.filter((q) => q.king).map((q) => q.owner + ':' + q.hp).join(','));
      }
      return { winner: s.over ? (s.winner ?? s.won ?? null) : null, turns: t, over: !!s.over, keys: Object.keys(s).filter((x) => /win|over|res/i.test(x)).map((x) => x + '=' + JSON.stringify(s[x])).join(' ') };
    }
    for (let i = 0; i < cfg.games.length; i++) { const g = cfg.games[i]; const t0 = Date.now(); const r = await game(g); r.ms = Date.now() - t0; r.tag = g.tag; r.i = i; out.games.push(r); if (cfg.first && i === 0) break; }
    out.ms = Date.now() - out.t0; return out;
  }, cfg);
  console.log(JSON.stringify(r));
  console.log('erreurs JS :', errors.length, errors.slice(0, 3));
  await browser.close(); server.close();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
