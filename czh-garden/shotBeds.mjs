/* 花坛重建验证：找到花坛位置，近距离拍摄，并统计花坛几何开销 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 760 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 400)));
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

await p.evaluate(() => {
  document.querySelectorAll('.ui-chrome').forEach((e) => e.style.setProperty('display', 'none', 'important'));
  const boot = document.getElementById('cz-boot');
  if (boot) boot.remove();
  const eng = window.CZH.engine;
  const cam = eng.camera;
  const orig = eng.renderFrame;
  eng.renderFrame = function () {
    if (window.__camPos) {
      cam.position.copy(window.__camPos);
      cam.quaternion.copy(window.__camQuat);
      cam.updateMatrixWorld(true);
    }
    orig.call(eng);
  };
  window.__aim = function (px, py, pz, tx, ty, tz) {
    const pos = new THREE.Vector3(px, py, pz);
    const tgt = new THREE.Vector3(tx, ty, tz);
    const mtx = new THREE.Matrix4().lookAt(pos, tgt, new THREE.Vector3(0, 1, 0));
    window.__camPos = pos;
    window.__camQuat = new THREE.Quaternion().setFromRotationMatrix(mtx);
  };
});

const st = await p.evaluate(() => {
  const V = window.CZH.engine.VEG;
  // 统计花坛网格
  let roles = {};
  window.CZH.engine.scene.traverse((o) => {
    if (!o.isMesh || !o.userData || !o.userData.role) return;
    const r = o.userData.role;
    if (r.indexOf('bed') !== 0) return;
    const t = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    if (!roles[r]) roles[r] = { n: 0, tris: 0 };
    roles[r].n++; roles[r].tris += t;
  });
  // 找半径最大的花坛
  const beds = V.beds || [];
  const sorted = [...beds].filter((x) => x.r > 1).sort((a, b) => b.r - a.r);
  return {
    bedCount: beds.length,
    bigBeds: sorted.slice(0, 3).map((x) => ({ x: +x.x.toFixed(1), z: +x.z.toFixed(1), r: +x.r.toFixed(1) })),
    bedStats: V.bedStats,
    roles,
  };
});
console.log(JSON.stringify(st, null, 2));

if (st.bigBeds.length) {
  const t = st.bigBeds[0];
  // 站在坛边 9m、高 2.2m，俯视花坛
  await p.evaluate(({ x, z }) => window.__aim(x + 6.5, 2.4, z + 6.5, x, 1.6, z), t);
  await p.waitForTimeout(1600);
  await p.screenshot({ path: 'shots/bed_near.png' });
  console.log('shot bed_near');

  // 更低更近，看花头细节
  await p.evaluate(({ x, z }) => window.__aim(x + 3.2, 1.3, z + 3.2, x, 1.5, z), t);
  await p.waitForTimeout(1400);
  await p.screenshot({ path: 'shots/bed_macro.png' });
  console.log('shot bed_macro');
}
await b.close();
