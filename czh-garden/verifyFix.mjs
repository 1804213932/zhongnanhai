import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3500);

// 找到竹林中心，把相机搬到竹林里做近距离观察
const camInfo = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const scene = eng.scene;
  // 找 role=leaf 的网格，取其包围盒中心的平均
  let sx = 0, sz = 0, n = 0, minY = 1e9, maxY = -1e9;
  scene.traverse(o => {
    if (o.isMesh && o.userData && o.userData.role === 'leaf') {
      const bb = o.userData.bbox;
      if (bb) { sx += (bb.minX + bb.maxX) / 2; sz += (bb.minZ + bb.maxZ) / 2; n++; }
      const g = o.geometry;
      if (g && g.boundingBox) { minY = Math.min(minY, g.boundingBox.min.y); maxY = Math.max(maxY, g.boundingBox.max.y); }
    }
  });
  return { n, cx: n ? sx / n : 0, cz: n ? sz / n : 0, minY, maxY };
});
console.log('bamboo chunks:', JSON.stringify(camInfo));

// 用探针里的相机接口摆位：直接改 camera + 强制刷新
await p.evaluate((c) => {
  const eng = window.CZH.engine;
  const cam = eng.camera;
  // 站到竹林边缘，朝林子里看，视线略高于人眼
  cam.position.set(c.cx + 26, 1.7, c.cz + 26);
  cam.lookAt(c.cx, 5.5, c.cz);
  cam.updateMatrixWorld(true);
}, camInfo);
await p.waitForTimeout(1200);
await p.screenshot({ path: 'shots/fix_bamboo_close.png' });

// 换个角度看侧向（验证不再是纸片）
await p.evaluate((c) => {
  const cam = window.CZH.engine.camera;
  cam.position.set(c.cx - 14, 2.2, c.cz + 30);
  cam.lookAt(c.cx, 6.0, c.cz);
  cam.updateMatrixWorld(true);
}, camInfo);
await p.waitForTimeout(1000);
await p.screenshot({ path: 'shots/fix_bamboo_side.png' });

// 水面反射：把相机放到岸边低角度望向水面
await p.evaluate(() => {
  const cam = window.CZH.engine.camera;
  cam.position.set(-60, 3.2, -160);
  cam.lookAt(20, 1.0, -260);
  cam.updateMatrixWorld(true);
});
await p.waitForTimeout(1500);
await p.screenshot({ path: 'shots/fix_water_low.png' });

// 反射是否随相机变化：连续两个不同机位对比反射 RT
const dyn = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const E = eng.E, r = eng.renderer, cam = eng.camera, rt = E.reflectRT;
  if (!rt) return { err: 'no rt' };
  const w = rt.width, h = rt.height;
  const buf = new Uint8Array(w * h * 4);
  function grab() {
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let s = 0;
    for (let i = 0; i < buf.length; i += 13) s = (s * 33 + buf[i]) >>> 0;
    return s;
  }
  E.reflectLast = -999;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const h1 = grab();
  const p0 = cam.position.clone(), q0 = cam.quaternion.clone();
  cam.position.set(120, 40, 300); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  E.reflectLast = -999;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const h2 = grab();
  cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(true);
  E.reflectLast = -999;
  await new Promise(res => requestAnimationFrame(res));
  return { h1, h2, changed: h1 !== h2, rt: [w, h], camPos: E.reflCamPos };
});
console.log('reflect dynamic:', JSON.stringify(dyn));

console.log('errors:', errs.length ? errs.slice(0, 5) : 'NONE');
await b.close();
