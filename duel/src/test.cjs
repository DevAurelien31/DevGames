// Joue un début de partie amicale et prend des captures.
// usage : node test.cjs [page à tester]   (par défaut ../3d/index.html)
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const page = path.resolve(process.argv[2] || path.join(root, '3d/index.html'));
const shots = path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
const types = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = url === '/3d/index.html' ? page : path.join(root, url);
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(data);
  });
});

(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await browser.newPage({ viewport: { width: +process.env.W || 360, height: +process.env.H || 780 } });
    p.setDefaultTimeout(90000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    // le rendu logiciel est lent : les minuteurs du jeu tournent 10 fois moins vite pendant le test
    await p.addInitScript(() => { const real = Date.now.bind(Date), t0 = real(); Date.now = () => t0 + (real() - t0) / 10; });
    // la page demande le bundle au site publié : on sert la copie locale
    await p.route('**/duel/data/bundle.json', (r) => r.fulfill({ path: path.join(root, 'data/bundle.json') }));
    await p.goto(`http://localhost:${server.address().port}/3d/index.html`);
    await p.fill('#pseudo', 'Test');
    await p.click('[data-a=welcomeok]');
    const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 });
    const check = (ok, what) => { if (!ok) throw new Error('attendu : ' + what); console.log('  ok', what); };
    const state = () => p.evaluate(() => { const g = window.__duel.g; return { screen: g.screen, me: g.me, pass: g.pass, slots: g.slots, stage: g.pl && g.pl.stage, shown: g.pl && g.pl.shown }; });
    // position à l'écran d'une case (col 0-5) de sa propre rangée
    const cellPoint = (col) => p.evaluate((col) => {
      const d = window.__duel, c = d.bv.canvas.getBoundingClientRect(), want = (d.g.me === 0 ? 0 : 42) + col;
      let sx = 0, sy = 0, n = 0;
      for (let y = c.top + 2; y < c.bottom; y += 4)
        for (let x = c.left + 2; x < c.right; x += 4)
          if (d.bv.pickCell({ clientX: x, clientY: y }) === want) { sx += x; sy += y; n++; }
      return n ? [sx / n, sy / n] : null;
    }, col);
const layoutOf = () => p.evaluate(() => [...document.querySelectorAll('.play .gbar, .play .roster, .boardwrap, .play .infoc, .play .row.wrap')].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top) + ':' + Math.round(r.height); }).join(' '));
    const drag = async (from, to) => {
      await p.mouse.move(from[0], from[1]); await p.mouse.down();
      await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
      await p.mouse.move(to[0], to[1], { steps: 4 }); await p.mouse.up();
      await p.waitForTimeout(500);
    };
    const center = async (sel) => { const r = await p.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const ready = async () => { await p.waitForSelector('#bvhost canvas', { timeout: 60000 }); await p.waitForFunction(() => !window.__duel.bv.busy() && !window.__duel.bv.loadingUnits?.() && window.__duel.g.pl?.ok !== false, null, { timeout: 180000 }); await p.waitForTimeout(2500); };
    const draft = async () => {
      await p.click('[data-a=rndking]');
      for (let i = 0; i < 80 && !(await p.locator('.play.placing').count()); i++) {
        await p.click('[data-a=rnddraft]', { timeout: 800 }).catch(() => {});
        await p.waitForTimeout(1200);
      }
    };
    for (const side of (process.env.SIDES || '1,0').split(',').map(Number)) {
      console.log('camp J' + (side + 1));
      await p.reload();
      await p.waitForTimeout(800);
      await p.click('.mcard[data-a=match]');
      await p.click('[data-a=mode][data-v=f]');
      await p.click(`[data-a=fside][data-v="${side}"]`);
      await p.click('[data-a=start]');
      await draft();
      if (side === 1) {
        await p.click('[data-a=plchip][data-v="1"]', { force: true });
        if ((await state()).stage === 'foe') {
          check(await p.locator('[data-a=plok]').count(), 'fenêtre « pas votre tour » avant le tour de J2');
          await shot('J2_attente');
          await p.click('[data-a=plok]');
        }
        await p.waitForFunction(() => window.__duel.g.pl.stage === 'mine', null, { timeout: 60000 });
      }
      await ready();
      await shot('J' + (side + 1) + '_vide');
      await p.evaluate(() => document.querySelector('.roster.me .cinfo').click());
      await p.waitForTimeout(500);
      check(await p.evaluate(() => !!document.querySelector('[data-pop]')), 'bouton « i » : fiche ouverte au placement');
      await p.evaluate(() => document.querySelector('[data-pop]').click());
      await p.waitForTimeout(300);
      check(!(await p.evaluate(() => window.__duel.g.pl.stage !== 'mine')), 'toujours à son tour de placer après la fiche');
      const placeLayout = await layoutOf(); console.log('  mise en page placement', placeLayout);
      await drag(await center('[data-a=plchip][data-v="0"]'), await cellPoint(2));
      check((await state()).slots[2] === 0, 'glisser une carte vers le plateau');
      await drag(await cellPoint(2), await cellPoint(4));
      check((await state()).slots[4] === 0 && (await state()).slots[2] === null, 'glisser une unité sur le plateau');
      await p.click('[data-a=plchip][data-v="1"]');
      const c1 = await cellPoint(1);
      await p.mouse.click(c1[0], c1[1]); await p.waitForTimeout(600);
      check((await state()).slots[1] === 1, 'toucher une carte puis une case');
      await drag(await cellPoint(1), await center('.roster.me'));
      check((await state()).slots[1] === null, 'retirer une unité en la glissant sur ses cartes');
      for (const [i, col] of [[1, 0], [2, 1], [3, 2], [4, 3]]) await drag(await center(`[data-a=plchip][data-v="${i}"]`), await cellPoint(col));
      await shot('J' + (side + 1) + '_place');
      // valider puis, aussitôt, essayer de bouger (le rendu logiciel est trop lent pour deux clics séparés)
      const after = await p.evaluate((side) => {
        document.querySelector('[data-a=placeok]').click();
        if (side !== 0) return null;
        document.querySelector('[data-a=plchip][data-v="1"]').click();
        return { popup: !!document.querySelector('[data-a=plok]'), stage: window.__duel.g.pl.stage };
      }, side);
      if (side === 0) {
        check(after.popup && after.stage === 'foe', 'fenêtre « déjà validé » pendant le tour de J2');
        await shot('J1_deja_valide');
        await p.evaluate(() => document.querySelector('[data-a=plok]')?.click());
      }
      await p.waitForSelector('.plgate [data-a=gateok]', { timeout: 90000 });
      check(!(await p.evaluate(() => window.__duel.g.pl.go)), 'écran « Placement terminé » entre le placement et la partie');
      await shot('J' + (side + 1) + '_transition');
      await p.evaluate(() => document.querySelector('[data-a=gateok]').click());
      await p.waitForFunction(() => window.__duel.g.screen === 'play', null, { timeout: 90000 });
      await ready();
      await shot('J' + (side + 1) + '_partie');
      check(true, 'la partie démarre');
      await p.evaluate(() => document.querySelector('.roster.me [data-a=rost]').click());
      await p.waitForTimeout(500);
      check(!(await p.evaluate(() => !!document.querySelector('[data-pop]'))), 'toucher une carte n\'ouvre plus de fenêtre');
      await p.evaluate(() => document.querySelector('.roster.me .cinfo').click());
      await p.waitForTimeout(500);
      check(await p.evaluate(() => !!document.querySelector('[data-pop]')), 'bouton « i » : fiche ouverte en partie');
      await p.evaluate(() => document.querySelector('[data-pop]').click());
      { const gl = await layoutOf(); console.log('  mise en page partie    ', gl); check(gl === placeLayout, 'placement et partie : mêmes positions et hauteurs'); }
      if (process.env.TIPS) console.log('  TIPS', JSON.stringify(await p.evaluate(() => { const w = document.querySelector('#bvhost').getBoundingClientRect(); return { wrap: [w.left, w.top, w.width, w.height], tips: window.__duel.bv.towerTips() }; })));
      {
        const rects = () => p.evaluate(() => [...document.querySelectorAll('.play .roster, .boardwrap')].map((e) => Math.round(e.getBoundingClientRect().top) + ':' + Math.round(e.getBoundingClientRect().height)).join(' '));
        const before = await rects();
        for (const id of await p.evaluate(() => [...document.querySelectorAll('.roster.me [data-a=rost]')].map((e) => e.dataset.v))) {
          await p.evaluate((id) => document.querySelector('.roster.me [data-a=rost][data-v="' + id + '"]').click(), id);
          await p.waitForTimeout(500);
          await p.evaluate(() => document.querySelector('.overlay[data-pop]')?.click());
          await p.waitForTimeout(300);
          const now = await rects();
          check(now === before, 'cartes et plateau immobiles après avoir touché une unité (' + id + ')');
        }
      }
      if (process.env.CELLS) {
        const ids = await p.evaluate(() => { const g = window.__duel.g; return g.s.pieces.filter((x) => x.owner === g.me).map((x) => x.id + ':' + x.kind); });
        console.log('  pièces', ids.join(' '));
        for (const pick of (process.env.CELLS || '').split(',')) {
          const kind = pick.split('+')[0], mode = pick.split('+')[1];
          const pid = await p.evaluate((kind) => { const g = window.__duel.g; return (g.s.pieces.find((x) => x.owner === g.me && x.kind === kind) || g.s.pieces.find((x) => x.owner === g.me && x.id % 5 === 1)).id; }, kind);
          await p.evaluate((pid) => document.querySelector('[data-a=rost][data-v="' + pid + '"]').click(), pid);
          await p.waitForTimeout(1200);
          await p.evaluate(() => document.querySelector('.overlay')?.click());
          await p.waitForTimeout(800);
          if (mode) { await p.evaluate((m) => document.querySelector('[data-a=' + m + ']')?.click(), mode); await p.waitForTimeout(1500); }
          console.log('  consigne :', await p.evaluate(() => document.querySelector('.skhint')?.textContent));
          await shot('cases_' + kind + (mode ? '_' + mode : ''));
        }
      }
    }
    if (errors.length) throw new Error('erreurs JavaScript : ' + errors.slice(0, 5).join(' | '));
    console.log('OK : aucun échec, aucune erreur JavaScript');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error('ÉCHEC', e.message.slice(0, 400));
  process.exit(1);
});
