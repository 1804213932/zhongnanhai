import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';
const url='file:///'+path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1400,height:860}});
await p.addInitScript(()=>localStorage.setItem('czh.quality.v1',JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url,{waitUntil:'load',timeout:240000});
await p.waitForFunction(()=>window.__CZH_READY===true,null,{timeout:240000});
await p.waitForTimeout(2600);
await p.evaluate(()=>{
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1600);
await p.evaluate(()=>{const E=window.CZH.engine;E.renderFrame=function(){};window.__R=E.renderer;window.__S=E.scene;window.__C=E.camera;});
async function shot(n,pos,look,fov){
  await p.evaluate(({pos,look,fov})=>{
    const c=window.__C;c.position.set(pos[0],pos[1],pos[2]);c.lookAt(look[0],look[1],look[2]);
    c.fov=fov;c.updateProjectionMatrix();c.updateMatrixWorld(true);window.__R.render(window.__S,c);
  },{pos,look,fov});
  await p.waitForTimeout(320);
  await p.screenshot({path:`shots/W_${n}.png`});
  await sharp(`shots/W_${n}.png`).resize({width:1300}).jpeg({quality:86,mozjpeg:true}).toFile(`shots/W_${n}.jpg`);
  console.log('shot',n);
}
// 站在南岸看瀛台与对岸（水面占下半幅，倒影应清晰）
await shot('reflect',[5,3.2,340],[5,2.0,460],58);
await b.close();
