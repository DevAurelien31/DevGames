const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), out = require('node:os').tmpdir() + '/dungeon-guide/';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(root, u); fs.readFile(f, (e, d) => e ? res.writeHead(404).end() : res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(d)); });
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: 360, height: 780 } });
  p.setDefaultTimeout(60000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/duel/data/bundle.json', (r) => r.fulfill({ path: root + '/data/bundle.json' }));
  await p.goto(`http://localhost:${server.address().port}/3d/index.html`);
  await p.fill('#pseudo', 'Test'); await p.click('[data-a=welcomeok]');
  const shot = (n) => p.screenshot({ path: out + n + '.png', fullPage: false, timeout: 120000 });
  const chk = (c, m) => { console.log(c ? '  ok' : '  ÉCHEC', m); if (!c) process.exitCode = 1; };
  const ev = (f, a) => p.evaluate(f, a);
  const text = () => ev(() => document.body.innerText);
  const has = async (t) => (await text()).includes(t);
  // 1re visite : le guide s'ouvre seul
  await ev(() => { const D = window.__duel; D.g.screen = 'dun'; D.render(); });
  chk(await has('Guide du donjon') && await has('Le but'), 'guide ouvert seul à la première visite'); await shot('1_guide');
  for (let i = 1; i < 8; i++) { await p.click('[data-a=dunguidepage]:has-text("Suivant")'); await p.waitForTimeout(80); if (i === 2 || i === 4 || i === 7) await shot('p' + i); }
  const last = await text(); chk(last.includes('Les boss') && last.includes('Gardien'), 'dernière page : boss'); chk(last.includes('J\'ai compris'), 'bouton final');
  await p.click('[data-a=dunguideclose]'); await p.waitForTimeout(200);
  chk(await has('Choisissez votre Roi') && await has('Comment jouer'), 'écran de départ avec bouton guide');
  chk(await ev(() => window.__duel.sv().dun.guide.seen === true), 'guide marqué comme vu');
  await ev(() => { const D = window.__duel; D.render(); });
  chk(!(await has('Le but')), 'ne se rouvre plus seul'); await shot('2_depart');
  // run : conseils
  await ev(() => { const D = window.__duel, run = D.dun.newRun('g1', 'roi_stratege'); D.sv().dun.run = run; D.g.screen = 'dun'; D.render(); });
  chk(await has('Votre équipe de départ') && await has('💡'), 'conseil du draft'); await shot('3_draft');
  await p.click('[data-a=duntipok][data-v=draft]'); await p.waitForTimeout(100);
  chk(!(await has('💡')), 'conseil masqué après « Compris »');
  await ev(() => { const D = window.__duel, r = D.sv().dun.run; D.dun.draftPick(r, r.draft.offers.slice(0, 2)); D.render(); });
  chk(await has('Choisir sa route') && await has('? Guide du donjon'), 'conseil de la carte et bouton guide'); await shot('4_carte');
  await p.click('[data-a=dunguide]'); await p.waitForTimeout(100); chk(await has('Le but'), 'guide ouvert depuis la run');
  await p.click('[data-a=dunguideclose]'); await p.waitForTimeout(100); chk(await has('Choisir sa route'), 'retour à la carte');
  // chaque phase a son conseil
  await ev(() => { window.__duel.sv().dun.guide.tips = {}; });
  const enter = async (type, act, name) => {
    await ev(([type, act]) => {
      const D = window.__duel; let r, nd, ac;
      for (let k = 0; k < 60 && !nd; k++) { r = D.dun.newRun('g-' + type + k, 'roi_stratege'); D.dun.draftPick(r, r.draft.offers.slice(0, 2)); for (ac = 1; ac <= 3 && !nd; ac++) nd = r.map[ac - 1].flat().find((x) => x.type === type && (type === 'boss' || x.row >= 1)); ac--; }
      D.sv().dun.guide.tips = {}; D.sv().dun.run = r; r.act = ac;
      const prev = r.map[ac - 1].flat().find((x) => (x.links || []).includes(nd.id));
      if (prev) { r.pos = prev.id; r.visited.push(prev.id); }
      try { D.dun.enterNode(r, nd.id); } catch (e) { window.__err = String(e.message || e); }
      D.g.dunGuide = null; D.render();
    }, [type, act]);
    const ph = await ev(() => window.__duel.sv().dun.run.phase), tip = await ev(() => document.querySelector('.dtip b')?.innerText || null);
    console.log('  ', type, '→', ph, '→', tip, await ev(() => window.__err || ''));
    chk(!!tip && tip.includes(name), 'conseil « ' + name + ' » pour ' + type);
  };
  await enter('combat', 1, 'Avant le combat'); await shot('5_prefight');
  await enter('elite', 2, 'Un élite');
  await enter('boss', 1, 'Un boss'); await shot('6_boss');
  await enter('shop', 1, 'marchand');
  await enter('camp', 1, 'camp');
  await enter('event', 1, 'événement');
  await enter('chest', 1, 'coffre');
  await enter('puzzle', 2, 'énigme');
  await enter('barracks', 2, 'caserne');
  // victoire -> recrues, élite -> butin, défaite -> conseils de fin
  await ev(() => { const D = window.__duel, r = D.dun.newRun('g-win', 'roi_stratege'); D.dun.draftPick(r, r.draft.offers.slice(0, 2)); D.sv().dun.guide.tips = {}; D.sv().dun.guide.off = false; D.sv().dun.run = r; const sl = D.dun.selectable(r); D.dun.enterNode(r, sl[0]); D.dun.fightSetup(r); D.dun.fightResult(r, true); D.render(); });
  chk(await ev(() => window.__duel.sv().dun.run.phase) === 'reward' && (await text()).includes('Recruter'), 'conseil recrutement'); await shot('7_recrue');
  await p.click('[data-a=duntipsoff]'); await p.waitForTimeout(100); chk(!(await has('💡')), 'masquer les conseils');
  await ev(() => { const D = window.__duel; D.sv().dun.guide.off = false; D.sv().dun.guide.tips = {}; const r = D.sv().dun.run; r.phase = 'loot'; r.room = { source: 'elite', offers: Object.keys(D.dun.data.relics).slice(0, 3) }; D.render(); });
  chk((await text()).includes('Les reliques'), 'conseil reliques');
  await ev(() => { const D = window.__duel, r = D.sv().dun.run; r.phase = 'map'; const sl = D.dun.selectable(r); D.dun.enterNode(r, sl[0]); D.dun.fightSetup(r); D.dun.fightResult(r, false); D.render(); });
  chk(await has('La run s\'arrête ici') && await has('Pour la prochaine run'), 'conseils de fin de run'); await shot('8_fin');
  console.log('erreurs JS :', errors.length, errors.slice(0, 3));
  await browser.close(); server.close();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
