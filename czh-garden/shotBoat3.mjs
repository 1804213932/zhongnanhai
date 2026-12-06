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
  // 彻底隐藏所有非 canvas 的顶层 UI
  const style = document.createElement('style');
  style.id = '__shotcss';
  style.textContent = `.ui-chrome{display:none!important;visibility:hidden!important;opacity:0!important}
    #boat-controls,#car-controls,#walk-controls,#telemetry-container{display:none!important}
    header,aside,#cz-boot{display:none!important}`;
  document.head.appendChild(style);
  document.getElementById('btn-mode-boat').click();
});
await p.waitForTimeout(2200);

const bp = await p.evaluate(() => {
  const eng = window.CZH.engine;
  let boat=null;
  eng.scene.traverse(o=>{ if(!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length>30) boat=o; });
  // 完全接管渲染：停止引擎的 rAF
  if (eng._raf) cancelAnimationFrame(eng._raf);
  eng.renderFrame = function(){};
  window.__R = eng.renderer; window.__S = eng.scene; window.__C = eng.camera;
  return {x:boat.position.x, y:boat.position.y, z:boat.position.z,
          yaw:boat.rotation.y, vis:boat.visible};
});
console.log(JSON.stringify(bp));

async function shoot(name, dx, dy, dz, tx, ty, tz) {
  await p.evaluate(({bp, dx, dy, dz, tx, ty, tz}) => {
    const c = window.__C;
    c.position.set(bp.x + dx, bp.y + dy, bp.z + dz);
    const m = new THREE.Matrix4().lookAt(c.position, new THREE.Vector3(bp.x+tx, bp.y+ty, bp.z+tz), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m);
    c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {bp, dx,dy,dz, tx,ty,tz});
  await p.waitForTimeout(400);
  await p.screenshot({ path: 'shots/' + name + '.png' });
  console.log('shot', name);
}
// 侧前方俯视看全船
await shoot('boat_a', 10, 7.5, 14, 0, 1.4, 0);
// 正侧面平视
await shoot('boat_b', 20, 2.2, 1, 0, 1.5, 0);
// 船首近景
await shoot('boat_c', 5, 2.6, -9, 0, 1.4, -3);
// 船尾
await shoot('boat_d', -4, 3.0, 10, 0, 1.3, 2);
await b.close();
