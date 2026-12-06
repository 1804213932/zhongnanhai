import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1100, height: 720 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(2000);

// 接管相机：拉近到能看清建筑的距离
const info = await p.evaluate(() => {
  const ENG=window.CZH.engine;
  ENG.renderFrame=function(){};
  window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
  return { near: ENG.camera.near, far: ENG.camera.far, fov: ENG.camera.fov,
    pos:[+ENG.camera.position.x.toFixed(0),+ENG.camera.position.y.toFixed(0),+ENG.camera.position.z.toFixed(0)] };
});
console.log('CAM', JSON.stringify(info));
async function shoot(name, pos, look, fov){
  await p.evaluate(({pos,look,fov})=>{
    const c=window.__C;
    c.position.set(pos[0],pos[1],pos[2]);
    c.lookAt(look[0],look[1],look[2]);
    if(fov){c.fov=fov;c.updateProjectionMatrix();}
    c.updateMatrixWorld(true);
    window.__R.render(window.__S,c);
  },{pos,look,fov});
  await p.waitForTimeout(240);
  await p.screenshot({path:'shots/'+name+'.png'});
  console.log('shot',name);
}
// 贴近围墙看那排白斜条
await shoot('ac_wall', [-120, 26, 250], [-30, 2, 200], 45);
// 中距离看建筑群
await shoot('ac_bld', [-60, 60, 300], [10, 2, 180], 50);
// 高压（远处建筑）
await shoot('ac_far', [0, 120, 420], [0, 0, 100], 55);
await b.close();
