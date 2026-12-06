import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2400);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1800);
await p.evaluate(() => {
  const ENG=window.CZH.engine; ENG.renderFrame=function(){};
  window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
});
async function shoot(name, pos, look, fov){
  await p.evaluate(({pos,look,fov})=>{
    const c=window.__C;
    c.position.set(pos[0],pos[1],pos[2]); c.lookAt(look[0],look[1],look[2]);
    c.fov=fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    window.__R.render(window.__S,c);
  },{pos,look,fov});
  await p.waitForTimeout(260);
  await p.screenshot({path:`shots/try_${name}.png`});
  await sharp(`shots/try_${name}.png`).resize({width:1200}).jpeg({quality:82,mozjpeg:true}).toFile(`shots/try_${name}.jpg`);
  console.log('try',name);
}
// A: 站在瀛台北岸，回望瀛台建筑群
await shoot('a',[5,3.0,330],[5,5.5,438],54);
// B: 树荫下小径，低视点
await shoot('b',[-120,1.9,470],[-60,3.0,400],58);
// C: 沿湖岸看水面与红墙
await shoot('c',[-180,2.4,420],[-60,4.0,330],56);
// D: 高一点看瀛台全貌
await shoot('d',[80,26,520],[5,2,438],50);
await b.close();
