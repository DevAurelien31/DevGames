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
    p.setDefaultTimeout(30000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    // la page demande le bundle au site publié : on sert la copie locale
    await p.route('**/duel/data/bundle.json', (r) => r.fulfill({ path: path.join(root, 'data/bundle.json') }));
    await p.goto(`http://localhost:${server.address().port}/3d/index.html`);
    await p.fill('#pseudo', 'Test');
    await p.click('[data-a=welcomeok]');
    await p.click('.mcard[data-a=match]');
    await p.click('[data-a=mode][data-v=f]');
    await p.click('[data-a=start]');
    await p.click('[data-a=rndking]');
    for (let i = 0; i < 80 && !(await p.locator('[data-a=randplace]').count()); i++) {
      await p.click('[data-a=rnddraft]', { timeout: 800 }).catch(() => {});
      await p.waitForTimeout(1200);
    }
    await p.click('[data-a=randplace]');
    await p.screenshot({ path: path.join(shots, 'placement.png') });
    await p.evaluate(() => document.querySelector('[data-a=placeok]').click());
    await p.waitForSelector('#bvhost canvas', { timeout: 60000 });
    for (let i = 0; i < 60 && (await p.innerText('body')).includes('Chargement'); i++) await p.waitForTimeout(1000);
    await p.waitForTimeout(9000);
    const r = await p.locator('#bvhost canvas').boundingBox();
    console.log('canvas', JSON.stringify(r), await p.evaluate(() => JSON.stringify((window.__towers || []).slice(-4).map((t) => [t.position.x, t.position.y, t.position.z].map((v) => +v.toFixed(3))))));
    await p.screenshot({ path: path.join(shots, 'partie.png'), timeout: 120000 });
    if (errors.length) throw new Error('erreurs JavaScript : ' + errors.slice(0, 5).join(' | '));
    console.log('OK : partie lancée sans erreur JavaScript');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error('ÉCHEC', e.message.slice(0, 400));
  process.exit(1);
});
