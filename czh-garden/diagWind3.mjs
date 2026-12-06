/* 实测风动：必须先把相机真正挪到植被近处，且裁剪区域避开 UI 面板。
   上一版的问题：14 个竹叶分块中心取平均 ≈ 全图中心，相机被放到鸟瞰高度附近，
   画面里根本没有近景叶片；且 clip 区域右侧压到 DOM 面板上，
   面板是静止的，会把整片区域的平均差值稀释掉。
   本版做法：
   1) 只取「离相机最近的那个竹叶分块」，把相机放到它跟前 6m、高 4m 处；
   2) 关掉所有 HUD（性能面板 / 画质面板 / 标签），并显式切到步行视角；
   3) 采样窗口收在画面中心偏上（叶片所在区域），避开地面与水面。 */
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

// 关掉所有 UI，纯 3D 画面
await p.evaluate(() => {
  document.querySelectorAll('#cz-perf, #cz-sheet, #cz-labels, #cz-hud, #cz-actions, #cz-minimap, #cz-topbar, #walk-controls, #car-controls, #boat-controls, #tour-controls, .cz-hud, .cz-topbar')
    .forEach((e) => { e.style.display = 'none'; });
  document.querySelectorAll('[class*="pointer-events"]').forEach((e) => {
    if (e.tagName === 'DIV' && e.id && e.id.indexOf('cz-') === 0) e.style.display = 'none';
  });
});
await p.waitForTimeout(400);

const info = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera, scene = eng.scene;
  // 找离默认视点最近的竹叶分块
  const leaves = [];
  scene.traverse((o) => {
    if (o.isMesh && o.userData && o.userData.role === 'leaf' && o.userData.bbox) {
      const bb = o.userData.bbox;
      const cx = (bb.minX + bb.maxX) / 2, cz = (bb.minZ + bb.maxZ) / 2;
      leaves.push({ cx, cz, bb, d: Math.hypot(cx - 0, cz - 830) });
    }
  });
  leaves.sort((a, b) => a.d - b.d);
  const t = leaves[0];
  if (!t) return { ok: false };
  // 相机放在分块跟前，略高于视线，朝分块中心稍上方看
  cam.position.set(t.cx + 6.5, 4.2, t.cz + 6.5);
  cam.lookAt(t.cx, 5.0, t.cz);
  cam.updateMatrixWorld(true);
  // 强制步进视角，避免 orbit 每帧回写相机
  if (typeof window.__CZH_FREEZE_CAM === 'function') window.__CZH_FREEZE_CAM();

  // 统计画面里到底有没有叶片：用该分块的世界包围盒投影到屏幕
  const v = new THREE.Vector3(t.cx, 5.0, t.cz);
  v.project(cam);
  return {
    ok: true, cx: +t.cx.toFixed(1), cz: +t.cz.toFixed(1), d: +t.d.toFixed(1),
    leafChunks: leaves.length,
    screen: { x: Math.round((v.x * 0.5 + 0.5) * 900), y: Math.round((-v.y * 0.5 + 0.5) * 700) },
    tri: t.bb ? Math.round((t.bb.maxX - t.bb.minX) * 10) : 0,
  };
});
console.log('camera', JSON.stringify(info));

// 关键：覆盖 animate 里的 orbit 更新，把相机锁死在我们设定的位置
await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera;
  const lock = { p: cam.position.clone(), t: new THREE.Vector3().copy(cam.position).add(new THREE.Vector3(-1, 0, -1).normalize()) };
  // 用 Object.defineProperty 拦 position 的 setter 不现实，改为每帧回写
  const orig = eng.renderFrame;
  eng.renderFrame = function () {
    cam.position.copy(lock.p);
    cam.updateMatrixWorld(true);
    orig.call(eng);
  };
});
await p.waitForTimeout(1200);

async function diff(tag, frames = 8, delayMs = 200) {
  const bufs = [];
  for (let i = 0; i < frames; i++) {
    const buf = await p.screenshot({ clip: { x: 250, y: 100, width: 400, height: 400 } });
    bufs.push(buf);
    await p.waitForTimeout(delayMs);
  }
  let tot = 0;
  const base = await sharp(bufs[0]).raw().toBuffer({ resolveWithObject: true });
  for (let i = 1; i < bufs.length; i++) {
    const cur = await sharp(bufs[i]).raw().toBuffer({ resolveWithObject: true });
    let s = 0;
    for (let k = 0; k < base.data.length; k += 3) {
      s += Math.abs(base.data[k] - cur.data[k]) + Math.abs(base.data[k + 1] - cur.data[k + 1]) + Math.abs(base.data[k + 2] - cur.data[k + 2]);
    }
    tot += s / (base.data.length / 3) / 3;
  }
  const avg = tot / (bufs.length - 1);
  console.log(tag, 'avgPixelDiff=' + avg.toFixed(3));
  fs.writeFileSync('shots/wind2_' + tag + '_a.png', bufs[0]);
  fs.writeFileSync('shots/wind2_' + tag + '_b.png', bufs[bufs.length - 1]);
  return avg;
}

const withWind = await diff('on');
await p.evaluate(() => { window.CZH.engine.E.windUniforms.uWindAmp.value = 0; });
await p.waitForTimeout(900);
const noWind = await diff('off');

console.log(JSON.stringify({
  withWind: +withWind.toFixed(3),
  noWind: +noWind.toFixed(3),
  ratio: +(withWind / Math.max(0.0001, noWind)).toFixed(2),
  windWorks: withWind > 0.8 && withWind > noWind * 2.5,
}, null, 2));
await b.close();
