import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1800);
await p.evaluate(() => {
  const ENG=window.CZH.engine; ENG.renderFrame=function(){};
  window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
});
async function shot(name,pos,look,fov){
  await p.evaluate(({pos,look,fov})=>{
    const c=window.__C; c.position.set(pos[0],pos[1],pos[2]); c.lookAt(look[0],look[1],look[2]);
    c.fov=fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    window.__R.render(window.__S,c);
  },{pos,look,fov});
  await p.waitForTimeout(300);
  await p.screenshot({path:`shots/L_${name}.png`});
  await sharp(`shots/L_${name}.png`).resize({width:1300}).jpeg({quality:86,mozjpeg:true}).toFile(`shots/L_${name}.jpg`);
  console.log('shot',name);
}
// 南门内陆地，低视点看地面草
await shot('ground1',[110,1.75,712],[100,0.25,650],62);
// 花坛边低视点
await shot('ground2',[92,1.75,735],[110,0.5,735],62);
// 树林里
await shot('trees1',[150,1.75,690],[120,3.0,640],62);
// 中景看树冠
await shot('trees2',[60,6,700],[140,4,650],60);
await b.close();
