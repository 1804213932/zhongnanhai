import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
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
await p.waitForTimeout(1000);
await p.evaluate(() => {
  const btn=[...document.querySelectorAll('button')].find(b=>/暂停/.test(b.textContent));
  if(btn) btn.click();
});
await p.waitForTimeout(600);

const r = await p.evaluate(() => {
  const ENG = window.CZH.engine;
  const R=ENG.renderer,S=ENG.scene,C=ENG.camera;
  let car=null; S.traverse(o=>{ if(!car && o.isGroup && o.children.filter(c=>c.isGroup).length>=4) car=o; });

  /* 精确复刻游戏内 hood 相机：
     camPos = (pos.x - tan.x*0.6, groundY + 1.55, pos.z - tan.z*0.6)
     lookAt = (pos + tan*24, aheadY + 1.55, ...)  —— 水平视线 */
  const yaw = car.rotation.y;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  // 车头方向（本地 -Z）在世界中的单位向量
  const fx = -sy, fz = -cy;
  const gy = car.position.y - 0.02;   // groundY
  const cp = new THREE.Vector3(
    car.position.x - fx * 0.6, gy + 1.55, car.position.z - fz * 0.6);
  C.position.copy(cp);
  C.lookAt(car.position.x + fx * 24, gy + 1.55, car.position.z + fz * 24);
  C.updateMatrixWorld(true);
  ENG.renderFrame = function(){};
  R.render(S, C);

  // 从画面底部几个点反投射，看打到什么
  const rc = new THREE.Raycaster();
  const hits = [];
  const ndcPts = [[-0.30,-0.90],[-0.12,-0.86],[0.12,-0.86],[0.30,-0.90],[-0.30,-0.80],[0.30,-0.80]];
  for (const [nx,ny] of ndcPts) {
    rc.setFromCamera(new THREE.Vector2(nx,ny), C);
    const hs = rc.intersectObject(car, true).slice(0,3).map(h => ({
      dist: +h.distance.toFixed(3),
      pt: [+h.point.x.toFixed(2), +h.point.y.toFixed(2), +h.point.z.toFixed(2)],
      mat: h.object.material && h.object.material.color ? '#'+h.object.material.color.getHexString() : '?',
      tris: h.object.geometry.index ? h.object.geometry.index.count/3 : 0
    }));
    hits.push({ ndc:[nx,ny], hits: hs });
  }
  return { camera: [+cp.x.toFixed(2), +cp.y.toFixed(2), +cp.z.toFixed(2)], carPos:[+car.position.x.toFixed(2),+car.position.y.toFixed(2),+car.position.z.toFixed(2)], hits };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
