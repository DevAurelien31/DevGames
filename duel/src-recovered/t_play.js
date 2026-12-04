// Parcourt un match amical jusqu'au plateau et prend des captures (usage : node t_play.js <sortie> [largeur] [hauteur])
const { chromium } = require('playwright');
const out = process.argv[2] || '/home/claude/cc/shot'; const W = +process.argv[3] || 360, H = +process.argv[4] || 780;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  p.setDefaultTimeout(20000);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8123/3d/index.html'); await p.waitForTimeout(1500);
  await p.fill('#pseudo', 'Zed'); await p.click('[data-a=welcomeok]'); await p.waitForTimeout(600);
  await p.click('.mcard[data-a=match]'); await p.click('[data-a=mode][data-v=f]'); await p.click('[data-a=start]'); await p.waitForTimeout(600);
  await p.click('[data-a=rndking]'); await p.waitForTimeout(800);
  for (let i = 0; i < 80; i++) {
    if (await p.locator('[data-a=randplace]').count()) break;
    await p.click('[data-a=rnddraft]', { timeout: 800 }).catch(() => {});
    if (i === 3) await p.screenshot({ path: out + '_draft.png' });
    await p.waitForTimeout(1200);
  }
  await p.click('[data-a=randplace]'); await p.waitForTimeout(400);
  await p.screenshot({ path: out + '_place.png' });
  await p.evaluate(() => document.querySelector('[data-a=placeok]').click());
  await p.waitForSelector('#bvhost canvas', { timeout: 60000 });
  for (let i = 0; i < 60; i++) { if (!(await p.innerText('body')).includes('Chargement')) break; await p.waitForTimeout(1000); }
  await p.waitForTimeout(9000);
  const rect = await p.evaluate(() => { const r = document.querySelector('#bvhost canvas').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  console.log('canvas', JSON.stringify(rect));
  await p.screenshot({ path: out + '_play.png', timeout: 120000 });
  // sélection d'une unité : montre les cases de déplacement
  await p.evaluate(() => { const D = window.__duel, g = D.g; const pc = g.s.pieces.find(x => x.owner === g.me && !x.king); D.cellClick(pc.idx); });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + '_sel.png', timeout: 120000 });
  console.log('errors', JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch(e => console.log('FAIL', e.message.slice(0, 300)));
