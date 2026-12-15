// Test du mode Duo (Bo3) : passages d'appareil, placement, partie, manche suivante.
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
  fs.readFile(url === '/3d/index.html' ? page : path.join(root, url), (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[path.extname(url)] || 'application/octet-stream' }).end(data);
  });
});
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await browser.newPage({ viewport: { width: 360, height: 780 } });
    p.setDefaultTimeout(60000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => { const real = Date.now.bind(Date), t0 = real(); Date.now = () => t0 + (real() - t0) / 10; });
    await p.route('**/duel/data/bundle.json', (r) => r.fulfill({ path: path.join(root, 'data/bundle.json') }));
    await p.goto(`http://localhost:${server.address().port}/3d/index.html`);
    const click = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('absent ' + s); e.click(); }, sel);
    const has = (sel) => p.evaluate((s) => !!document.querySelector(s), sel);
    const shot = (n) => p.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 });
    const check = (ok, what) => { if (!ok) throw new Error('attendu : ' + what); console.log('  ok', what); };
    const text = (sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
    const ready3d = async () => { await p.waitForFunction(() => !window.__duel.bv.busy() && !window.__duel.bv.loadingUnits?.() && window.__duel.g.pl?.ok !== false, null, { timeout: 180000 }); await p.waitForTimeout(2500); };
    await p.fill('#pseudo', 'Test');
    await p.waitForTimeout(1500);
    await p.click('[data-a=welcomeok]');
    await p.waitForSelector('.mcard[data-a=match]', { timeout: 120000 }).catch(async () => { await shot('debug_home'); throw new Error('accueil absent : ' + (await p.evaluate(() => document.body.innerText.slice(0, 200)))); });
    await click('.mcard[data-a=match]');
    await click('[data-a=duo]');
    await click('[data-a=bo][data-v="3"]');
    await click('[data-a=duostart]');
    check(await has('.overlay.pass.r0'), 'fenêtre bleue J1 au départ');
    await shot('duo_popup_j1');
    await click('[data-a=ready]');
    check(await has('.dturn .rl.r0'), 'badge J1 au choix du Roi');
    await shot('duo_roi_j1');
    await click('[data-a=rndking]');
    await p.waitForTimeout(500);
    check(await has('.overlay.pass.r1'), 'fenêtre orange J2');
    await shot('duo_popup_j2');
    await click('[data-a=ready]');
    check(await has('.dturn .rl.r1'), 'badge J2 au choix du Roi');
    await click('[data-a=rndking]');
    for (let i = 0; i < 40 && !(await has('.play.placing')); i++) {
      if (await has('[data-a=ready]')) await click('[data-a=ready]');
      else if (await has('[data-a=rnddraft]')) await click('[data-a=rnddraft]');
      await p.waitForTimeout(400);
    }
    for (const j of [0, 1]) {
      if (await has('[data-a=ready]')) await click('[data-a=ready]');
      await ready3d();
      check((await p.evaluate(() => window.__duel.g.me)) === j, 'placement de J' + (j + 1));
      await click('[data-a=randplace]');
      await p.waitForTimeout(1500);
      await shot('duo_placement_j' + (j + 1));
      await click('[data-a=placeok]');
    }
    await p.waitForSelector('.plgate [data-a=gateok]', { timeout: 60000 });
    check(true, 'écran « Placement terminé » en duo');
    await shot('duo_transition');
    await p.evaluate(() => document.querySelector('[data-a=gateok]').click());
    check(await has('.overlay.pass.r0'), 'fenêtre J1 avant la partie');
    await click('[data-a=ready]');
    await ready3d();
    await shot('duo_partie_j1');
    check(await has('.play .gbar .sc'), 'score de la série affiché');
    await click('[data-a=end]');
    await p.waitForTimeout(800);
    check(await has('.overlay.pass.r1'), 'fin de tour : fenêtre J2');
    await click('[data-a=ready]');
    check(/\b(5[5-9]|60) s/.test(await text('#hud-left')), 'J2 a son temps complet après « Prêt »');
    // fin de manche forcée : J1 gagne
    await p.evaluate(() => { const d = window.__duel; d.g.s.over = true; d.g.s.winner = 0; d.finish(); d.render(); });
    check(await has('[data-a=analyse]') && await has('[data-a=recap]'), 'boutons Analyse et Tableau en duo');
    await click('[data-a=recap]');
    check(await has('.recapbox') && (await p.locator('[data-a=rvwho]').count()) === 2, 'tableau récapitulatif + choix du joueur');
    await shot('duo_tableau_j1');
    const t1 = await text('.recapbox');
    await click('[data-a=rvwho][data-v="1"]');
    await shot('duo_tableau_j2');
    check(await has('.recapbox'), 'tableau du joueur 2');
    await click('[data-a=analyse]');
    await p.waitForFunction(() => { const r = window.__duel.g.review; return r && r.i > r.total; }, null, { timeout: 120000 });
    check(await has('.seg'), 'analyse de partie en duo');
    await shot('duo_analyse');
    const stats = await p.evaluate(() => localStorage.getItem('duel.stats'));
    check(!stats || !/"acts":\{[^}]/.test(stats), 'les stats du profil ne sont pas alimentées par le duo');
    if (errors.length) throw new Error('erreurs JavaScript : ' + errors.slice(0, 5).join(' | '));
    console.log('OK : aucun échec, aucune erreur JavaScript');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error('ÉCHEC', e.message.slice(0, 400)); process.exit(1); });
