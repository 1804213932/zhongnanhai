import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1040, height: 700 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,200)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2400);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const ENG=window.CZH.engine;
  ENG.renderFrame=function(){};
  window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
});
async function shoot(name, pos, look){
  await p.evaluate(({pos,look})=>{
    const c=window.__C;
    c.position.set(pos[0],pos[1],pos[2]); c.lookAt(look[0],look[1],look[2]);
    c.updateMatrixWorld(true);
    window.__R.render(window.__S,c);
  },{pos,look});
  await p.waitForTimeout(240);
  await p.screenshot({path:'shots/'+name+'.png'});
  console.log('shot',name);
}
// 环绕四个方位 + 一个低空
await shoot('ao_n',  [10, 420, 900], [10, 0, 200]);
await shoot('ao_e',  [760, 420, 260], [10, 0, 200]);
await shoot('ao_s',  [10, 420, -420],[10, 0, 200]);
await shoot('ao_w',  [-720, 420, 260],[10, 0, 200]);
await shoot('ao_low',[260, 70, 560], [0, 2, 200]);
await b.close();
