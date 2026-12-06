/* 单树特写：从 VEG.trees 里挑四种树各一棵，站到它们前方拍特写 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 900 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

await p.evaluate(() => {
  document.querySelectorAll('.ui-chrome').forEach((e) => e.style.setProperty('display', 'none', 'important'));
  const boot = document.getElementById('cz-boot');
  if (boot) boot.remove();
  // 锁定相机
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

// 每种树挑一棵，找它周围空旷的位置
const picks = await p.evaluate(() => {
  const V = window.CZH.engine.VEG;
  const want = ['willow', 'pine', 'ginkgo', 'blossom'];
  const out = [];
  for (const ty of want) {
    // 找一个同类型邻居多的（林地中心），但相机可以站远一点
    let best = null;
    for (const t of V.trees) {
      if (t.type !== ty) continue;
      if (Math.abs(t.x) > 400 || Math.abs(t.z) > 800) continue;
      let n = 0;
      for (const o of V.trees) if (Math.hypot(o.x - t.x, o.z - t.z) < 20) n++;
      if (!best || n > best.n) best = { x: t.x, z: t.z, n, scale: t.scale };
    }
    if (best) out.push({ type: ty, ...best });
  }
  return out;
});
console.log(JSON.stringify(picks));

for (const t of picks) {
  // 站到树前方 11m、高 2.2m，看向树冠中部（约 6m 高）
  await p.evaluate(({ x, z }) => {
    window.__aim(x + 16, 1.8, z + 16, x, 5.0, z);
  }, t);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `shots/tree1_${t.type}.png` });
  console.log('shot', t.type);
}
await b.close();
