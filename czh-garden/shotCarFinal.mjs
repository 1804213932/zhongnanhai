import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(1200);

// 停车，让车静止，这样能看清模型本身
await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find(b => /暂停/.test(b.textContent));
  if (btn) btn.click();
});
await p.waitForTimeout(1200);

// 接管渲染，绕车环拍（车静止时不受追逐相机干扰）
const info = await p.evaluate(() => {
  const ENG = window.CZH.engine;
  const R = ENG.renderer, S = ENG.scene, C = ENG.camera;
  let car = null;
  S.traverse(o => { if (!car && o.isGroup && o.children.filter(c=>c.isGroup).length >= 4) car = o; });
  ENG.renderFrame = function(){};
  window.__R = R; window.__S = S; window.__C = C; window.__CAR = car;
  let tris=0, meshes=0;
  car.traverse(o=>{ if(o.isMesh){ meshes++; const g=o.geometry; tris += g.index?g.index.count/3:g.attributes.position.count/3; }});
  const box = new THREE.Box3().setFromObject(car);
  return { meshes, tris: Math.round(tris),
    size:[+(box.max.x-box.min.x).toFixed(2),+(box.max.y-box.min.y).toFixed(2),+(box.max.z-box.min.z).toFixed(2)] };
});
console.log('CAR', JSON.stringify(info));

async function shoot(name, lx, ly, lz, ltx, lty, ltz, fov) {
  await p.evaluate(({lx,ly,lz,ltx,lty,ltz,fov}) => {
    const car = window.__CAR;
    const cx0=car.position.x, cy0=car.position.y, cz0=car.position.z, yaw=car.rotation.y;
    const c = window.__C, cy=Math.cos(yaw), sy=Math.sin(yaw);
    const W=(x,y,z)=>new THREE.Vector3(cx0+x*cy+z*sy, cy0+y, cz0-x*sy+z*cy);
    if (fov) { c.fov=fov; c.updateProjectionMatrix(); }
    c.position.copy(W(lx,ly,lz));
    const m=new THREE.Matrix4().lookAt(c.position, W(ltx,lty,ltz), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {lx,ly,lz,ltx,lty,ltz,fov});
  await p.waitForTimeout(240);
  await p.screenshot({ path: 'shots/'+name+'.png' });
  console.log('shot', name);
}

await shoot('carF_hero',   -6.0, 2.05, -6.8,  0, 0.78, -0.4, 36);
await shoot('carF_side',   -6.4, 1.05,  0.05, 0, 0.82,  0.05, 40);
await shoot('carF_rear34',  5.4, 1.95,  6.6,  0, 0.78,  0.9, 36);
await shoot('carF_top',     0.01, 9.8,  0.02, 0, 0,     0, 48);
await b.close();
