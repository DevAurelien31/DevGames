// Mesure la position écran de la pointe basse des cristaux (partie tuto, sans placement).
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'); const page=path.resolve(process.argv[2]||'out/index.html');
const W=+process.env.W||422,H=+process.env.H||840;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=u==='/3d/index.html'?page:path.join(root,u);fs.readFile(f,(e,d)=>e?r.writeHead(404).end():r.writeHead(200).end(d));});
(async()=>{await new Promise(o=>srv.listen(0,o));const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:W,height:H}});p.setDefaultTimeout(90000);p.on('pageerror',e=>console.log('ERR',e.message));
await p.route('**/duel/data/bundle.json',r=>r.fulfill({path:path.join(root,'data/bundle.json')}));
await p.goto(`http://localhost:${srv.address().port}/3d/index.html`);
await p.fill('#pseudo','Test');await p.waitForTimeout(1500);await p.click('[data-a=welcomeok]');
await p.waitForTimeout(1500);
await p.evaluate(()=>{ const d=window.__duel; });
const click=(sel,i=0)=>p.evaluate(([s,i])=>{const e=document.querySelectorAll(s)[i];e&&e.click();},[sel,i]);
const go=(a,v)=>p.evaluate(([a,v])=>{const e=document.querySelector('[data-a]');const o=[e.dataset.a,e.dataset.v];e.dataset.a=a;if(v!==undefined)e.dataset.v=v;e.click();},[a,v]);
await go('tutolist');await p.waitForTimeout(800);console.log(await p.evaluate(()=>window.__duel.g.screen+' | '+document.body.innerText.slice(0,150).replace(/\n/g,' ')));await go('lesson','0');await p.waitForTimeout(1500);console.log(await p.evaluate(()=>window.__duel.g.screen));
await p.waitForFunction(()=>window.__duel.bv&&!window.__duel.bv.loadingUnits?.()&&!window.__duel.bv.busy(),null,{timeout:180000});
await p.waitForTimeout(3000);
console.log('STATE',await p.evaluate(()=>{const g=window.__duel.g,s=g.s;return JSON.stringify({keys:Object.keys(s).slice(0,40),me:g.me,pc:s.pieces.map(x=>[x.id,x.kind,x.owner,x.idx,x.king])})}));
for (const kind of ['telekinesiste','aimant','mage_chaine']) {
 await p.evaluate((kind)=>{const d=window.__duel,g=d.g,s=g.s;g.skill=false;g.clicked=[];g.atkMode=false;
  const mine=s.pieces.filter(x=>x.owner===g.me&&!x.king)[0],foes=s.pieces.filter(x=>x.owner!==g.me);
  const f=foes.find(x=>!x.king)||foes[0];
  s.occ[mine.idx]=-1; mine.idx=f.idx-12; s.occ[mine.idx]=mine.id; mine.kind=kind; s.mana[g.me]=9; mine.skillUsed=false; mine.lastSkillTurn=-9; mine.movesLeft=1; g.sel=mine.id; d.render();},kind);
 await p.waitForTimeout(1200);
 await click('[data-a=skill]',0);await p.waitForTimeout(800);
 const h0=await p.evaluate(()=>document.querySelector('.skhint')?.textContent);
 console.log('HINT',kind,'|',h0);
 await p.screenshot({path:'shots/hint_'+kind+'.png'});
}
const r=await p.evaluate(()=>{const w=(document.querySelector('.boardwrap')||document.querySelector('canvas').parentElement).getBoundingClientRect();return {wrap:[w.left,w.top,w.width,w.height],tips:window.__duel.bv.towerTips()}});
console.log(JSON.stringify(r));
await p.screenshot({path:'shots/crystal.png'});
await b.close();srv.close();})();
