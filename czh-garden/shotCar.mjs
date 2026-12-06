import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 720 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type() === 'error') console.log('CONSERR', m.text().slice(0,300)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(2500);

const cp = await p.evaluate(() => {
  const eng=window.CZH.engine;
  let car = eng.scene.children.find(o => o.isGroup && o.children.length > 8 && o.visible);
  if (!car) {
    // fallback: 找含 4 个 wheel Group 的 Group
    eng.scene.traverse(o => { if (!car && o.isGroup && o.children.filter(c=>c.isGroup).length >= 4) car = o; });
  }
  eng.renderFrame = function(){};
  window.__R = eng.renderer; window.__S = eng.scene; window.__C = eng.camera; window.__CAR = car;
  let tris=0, meshes=0;
  car.traverse(o=>{ if(o.isMesh){ meshes++; const g=o.geometry; tris += g.index?g.index.count/3:g.attributes.position.count/3; }});
  const box = new THREE.Box3().setFromObject(car);
  return {
    x: car.position.x, y: car.position.y, z: car.position.z, yaw: car.rotation.y,
    meshes, tris: Math.round(tris),
    size: [+(box.max.x-box.min.x).toFixed(2), +(box.max.y-box.min.y).toFixed(2), +(box.max.z-box.min.z).toFixed(2)],
    minY: +box.min.y.toFixed(2), maxY: +box.max.y.toFixed(2),
    childInfo: car.children.map(c => c.type + (c.isMesh ? `(${(c.geometry.index?c.geometry.index.count/3:c.geometry.attributes.position.count/3)|0}t)` : '')).join(',')
  };
});
console.log('CAR', JSON.stringify(cp));

async function shoot(name, lx, ly, lz, ltx, lty, ltz, fov) {
  await p.evaluate(({lx,ly,lz,ltx,lty,ltz,fov}) => {
    /* 车辆在 animate() 里持续行驶（位置更新不在 renderFrame 内），
       所以每次拍摄都必须重新读取当前位姿，不能沿用第一次抓的快照。 */
    const car = window.__CAR;
    const cx0 = car.position.x, cy0 = car.position.y, cz0 = car.position.z, yaw = car.rotation.y;
    const c = window.__C, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const W = (x,y,z) => new THREE.Vector3(cx0 + x*cy + z*sy, cy0 + y, cz0 - x*sy + z*cy);
    if (fov) { c.fov = fov; c.updateProjectionMatrix(); }
    c.position.copy(W(lx,ly,lz));
    const m = new THREE.Matrix4().lookAt(c.position, W(ltx,lty,ltz), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m);
    c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {lx,ly,lz,ltx,lty,ltz,fov});
  await p.waitForTimeout(260);
  await p.screenshot({ path: 'shots/'+name+'.png' });
  console.log('shot', name);
}

// 前 3/4 视角（红旗最典型的车头姿态）
await shoot('car_front34', -5.2, 1.70, -6.4, 0, 0.80, -0.6, 38);
// 正侧
await shoot('car_side', -8.2, 1.05, 0.05, 0, 0.78, 0.05, 30);
// 正前
await shoot('car_front', 0.02, 1.10, -7.6, 0, 0.82, 0, 30);
// 后 3/4
await shoot('car_rear34', 5.0, 1.75, 6.2, 0, 0.80, 0.8, 38);
// 俯视
await shoot('car_top', 0.01, 9.5, 0.02, 0, 0, 0, 45);
// 车头特写（格栅/大灯/立标）
await shoot('car_nose', -1.55, 1.22, -3.55, 0, 0.80, -2.55, 34);

await b.close();
