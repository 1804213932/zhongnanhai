import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 660 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(1200);
await p.evaluate(() => {
  const btn=[...document.querySelectorAll('button')].find(b=>/暂停/.test(b.textContent));
  if(btn) btn.click();
});
await p.waitForTimeout(800);
await p.evaluate(() => {
  const ENG=window.CZH.engine; const R=ENG.renderer,S=ENG.scene,C=ENG.camera;
  let car=null; S.traverse(o=>{ if(!car && o.isGroup && o.children.filter(c=>c.isGroup).length>=4) car=o; });
  ENG.renderFrame=function(){}; window.__R=R; window.__S=S; window.__C=C; window.__CAR=car;
});
async function shoot(name, lx,ly,lz, ltx,lty,ltz, fov){
  await p.evaluate(({lx,ly,lz,ltx,lty,ltz,fov})=>{
    const car=window.__CAR; const cx0=car.position.x,cy0=car.position.y,cz0=car.position.z,yaw=car.rotation.y;
    const c=window.__C, cy=Math.cos(yaw), sy=Math.sin(yaw);
    const W=(x,y,z)=>new THREE.Vector3(cx0+x*cy+z*sy, cy0+y, cz0-x*sy+z*cy);
    if(fov){c.fov=fov;c.updateProjectionMatrix();}
    c.position.copy(W(lx,ly,lz));
    const m=new THREE.Matrix4().lookAt(c.position, W(ltx,lty,ltz), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S,c);
  },{lx,ly,lz,ltx,lty,ltz,fov});
  await p.waitForTimeout(240);
  await p.screenshot({path:'shots/'+name+'.png'});
  console.log('shot',name);
}
await shoot('gr_face',  0.35, 0.88, -4.4,  0, 0.80, -2.9, 30);
await shoot('gr_angle', -2.1, 1.10, -4.2,  0, 0.80, -2.9, 34);
await b.close();
