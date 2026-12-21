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
    const D = window.__duel; let seed = 99; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const W = new Function('self', document.getElementById('aiw').textContent + '\n;return {oe,Q,X,pe,O,Se}')({});
    const kings = ['roi_indomptable', 'roi_stratege', 'roi_economiste'], all = ['seisme', 'chargeur', 'provocateur', 'aimant', 'sprinteur', 'sauteur', 'purificateur', 'gardien_du_roi'];
    let found = 0, res = { evalRevive: 0, evalAegis: 0, killNoFx: 0, reviveSurvives: 0, aegisSurvives: 0, thornsImmo: 0, bestAvoids: 0, tried: 0 };
    for (let g = 0; g < 400 && found < 40; g++) {
      const pick = () => all.slice().sort(() => rnd() - 0.5).slice(0, 3), u0 = pick(), u1 = pick(), cols = [0, 1, 2, 3, 4, 5], pl = (u) => cols.slice().sort(() => rnd() - 0.5).slice(0, u.length + 1);
      const s = D.eu([kings[Math.floor(rnd() * 3)], kings[Math.floor(rnd() * 3)]], [u0, u1], [pl(u0), pl(u1)]);
      for (let t = 0; t < 80 && !s.over; t++) {
        const a = D.legalActions(s), cur = s.current, foe = 1 - cur;
        const hit = a.find((x) => x.t === 'attack' && x.target === s.kingId[foe]);
        if (hit) {
          found++;
          const base = D.nv(s); base.pieces[base.kingId[foe]].hp = 1;
          const mk = (fx) => { const n = JSON.parse(JSON.stringify(base)); n.fx = Object.assign({ revive: [0, 0], aegis: [0, 0], thorns: [0, 0], incense: [0, 0], chain: [0, 0], used: [0, 0], p2: [null, null], p2seed: [0, 0], p2text: ['', ''], msg: '' }, fx); return W.oe(n); };
          const w0 = mk({}), w1 = mk({ revive: [foe ? 0 : 1, foe ? 1 : 0] }), w2 = mk({ aegis: [foe ? 0 : 1, foe ? 1 : 0] });
          const e0 = W.O(w0, cur), e1 = W.O(w1, cur), e2 = W.O(w2, cur);
          if (e1 < e0 && e2 < e0) { res.evalRevive++; res.evalAegis++; }
          for (const w of [w0, w1, w2]) W.X(w, hit);
          if (w0.over && w0.winner === cur) res.killNoFx++;
          if (!w1.over && w1.pieces[w1.kingId[foe]].hp === 1 && w1.fx.used[foe] === 1) res.reviveSurvives++;
          if (!w2.over && w2.pieces[w2.kingId[foe]].hp === 1 && w2.fx.aegis[foe] === 0) res.aegisSurvives++;
          // l'IA n'envoie plus le coup « gagnant » quand il ne gagne plus : la recherche ne le classe plus à +1e6
          const w3 = mk({ aegis: [foe ? 0 : 1, foe ? 1 : 0] }), top = W.Se(w3, { maxSteps: 3, keep: [6, 6], step: [8, 8], plies: 1 }, 3, 8)[0];
          const w4 = mk({}), top0 = W.Se(w4, { maxSteps: 3, keep: [6, 6], step: [8, 8], plies: 1 }, 3, 8)[0];
          res.tried++; if (top0 && top0.state.over && top0.state.winner === cur && !(top && top.state.over && top.state.winner === cur)) res.bestAvoids++;
          break;
        }
        const nonEnd = a.filter((x) => x.t !== 'end'); D.applyAction(s, nonEnd.length && rnd() < 0.85 ? nonEnd[Math.floor(rnd() * nonEnd.length)] : a.find((y) => y.t === 'end') || a[0]);
      }
    }
    return { found, ...res };
  });
  console.log('COMPORTEMENT', JSON.stringify(r), 'erreurs JS :', errors.length, errors.slice(0, 3));
  await browser.close(); server.close(); process.exit(errors.length || r.found < 20 || r.evalRevive !== r.found || r.killNoFx !== r.found || r.reviveSurvives !== r.found || r.aegisSurvives !== r.found || r.bestAvoids !== r.tried ? 1 : 0);
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
