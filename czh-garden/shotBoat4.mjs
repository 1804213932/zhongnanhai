import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 980, height: 700 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
p.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0,300)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.evaluate(() => {
  const style = document.createElement('style');
  style.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#boat-controls{display:none!important}`;
  document.head.appendChild(style);
  document.getElementById('btn-mode-boat').click();
});
await p.waitForTimeout(2200);
const bp = await p.evaluate(() => {
  const eng = window.CZH.engine;
  let boat=null;
  eng.scene.traverse(o=>{ if(!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length>30) boat=o; });
  eng.renderFrame = function(){};
  window.__R = eng.renderer; window.__S = eng.scene; window.__C = eng.camera; window.__B = boat;
  // 船体包围盒（世界坐标），用于判断吃水
  const box = new THREE.Box3().setFromObject(boat);
  return { x:boat.position.x, y:boat.position.y, z:boat.position.z, yaw:boat.rotation.y,
    minY:+box.min.y.toFixed(2), maxY:+box.max.y.toFixed(2) };
});
console.log(JSON.stringify(bp));

/* 关键：机位必须按船体本地坐标算，再绕 Y 旋转 yaw 到世界坐标。
   否则船航向一变，镜头就跑到船侧后方去了（前几版截图机位跑偏就是这原因）。 */
async function shoot(name, lx, ly, lz, ltx, lty, ltz) {
  await p.evaluate(({bp, lx, ly, lz, ltx, lty, ltz}) => {
    const c = window.__C, B = window.__B;
    const cy = Math.cos(bp.yaw), sy = Math.sin(bp.yaw);
    function toWorld(x, y, z) {
      // Three.js 绕 Y 旋转：x' = x*cos + z*sin, z' = -x*sin + z*cos
      return new THREE.Vector3(bp.x + x*cy + z*sy, bp.y + y, bp.z - x*sy + z*cy);
    }
    c.position.copy(toWorld(lx, ly, lz));
    const tgt = toWorld(ltx, lty, ltz);
    const m = new THREE.Matrix4().lookAt(c.position, tgt, new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m);
    c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {bp, lx,ly,lz, ltx,lty,ltz});
  await p.waitForTimeout(380);
  await p.screenshot({ path: 'shots/' + name + '.png' });
  console.log('shot', name);
}
// 本地系：船首在 -Z，右舷 +X
await shoot('boat_side', 16, 2.0, 0.5, 0, 1.2, 0);      // 正侧
await shoot('boat_q', 11, 6.5, 9, 0, 1.0, 0);            // 右后上俯视
await shoot('boat_bow', 4.5, 2.2, -8.5, 0, 1.3, -3.5);   // 船首斜前
await shoot('boat_top', 0.01, 22, 0.01, 0, 0, 0);        // 正俯视
await b.close();
