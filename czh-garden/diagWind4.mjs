/* 风动实测（第三版）：用真实竹子坐标定位，彻底隐藏全站 UI。
   前两版失败的教训：
   - 竹叶分块是 200m×200m 的粗块，取块中心会落到空地上；
   - UI 元素 id 猜错（不存在 #cz-topbar / #cz-labels），面板没被隐藏，
     500px 宽的侧栏占了 1/4 画面且完全静止，把平均差值稀释掉。
   本版：直接遍历 VEG.bamboo 取真实株位；用通配把所有顶层 fixed 容器隐藏。 */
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

const info = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera, scene = eng.scene, V = eng.VEG;

  // 找一片密集的竹林：对每丛竹，统计 25m 内的邻居数
  const bs = V.bamboo;
  let best = null;
  for (let i = 0; i < bs.length; i += 3) {
    let n = 0;
    for (let j = 0; j < bs.length; j++) {
      if (Math.hypot(bs[i].x - bs[j].x, bs[i].z - bs[j].z) < 26) n++;
    }
    if (!best || n > best.n) best = { x: bs[i].x, z: bs[i].z, n };
  }
  if (!best) return { ok: false };

  // 相机放在竹林边缘内侧，站高 3.5m 平视竹丛中段
  cam.position.set(best.x + 8, 3.5, best.z + 8);
  cam.lookAt(best.x, 5.5, best.z);
  cam.updateMatrixWorld(true);

  // 锁死相机：覆盖 renderFrame，每帧回写（orbit / animate 会持续改相机）
  const lockP = cam.position.clone();
  const lockQ = cam.quaternion.clone();
  const orig = eng.renderFrame;
  eng.renderFrame = function () {
    cam.position.copy(lockP);
    cam.quaternion.copy(lockQ);
    cam.updateMatrixWorld(true);
    orig.call(eng);
  };

  /* 隐藏 UI 覆盖层。必须用白名单而非「所有 fixed 容器」：
     #canvas-container 本身是 body 下的顶层 div 且为 fixed，
     上一版按计算样式通配直接把它藏了，导致整帧空白、差值恒为 0。
     这里只隐藏「不在 canvas 祖先链上」且 id 以 cz-/labels 开头或已知 UI 容器。 */
  const canvasEl = eng.renderer.domElement;
  const keep = new Set();
  for (let n = canvasEl; n; n = n.parentElement) keep.add(n);

  const UI_IDS = ['cz-perf', 'cz-sheet', 'cz-fade', 'cz-boot', 'cz-hint', 'cz-hud-top',
    'cz-joystick', 'cz-joystick-wrap', 'cz-actions', 'cz-m-zone', 'cz-m-menu',
    'labels-layer', 'minimap', 'tour-controls', 'car-controls', 'boat-controls',
    'walk-controls', 'speed-panel', 'info-panel', 'top-bar', 'topbar'];
  let hidden = 0;
  document.querySelectorAll('body > div, body > header, body > aside, body > footer, body > nav').forEach((e) => {
    if (keep.has(e)) return;                       // 绝不碰 canvas 祖先链
    const id = e.id || '';
    const isUI = UI_IDS.indexOf(id) >= 0 || /^(cz-|tour-|car-|boat-|walk-|speed-|info-|top-|btn-)/.test(id);
    if (!isUI) return;
    e.style.setProperty('display', 'none', 'important');
    hidden++;
  });
  const ll = document.getElementById('labels-layer');
  if (ll) { ll.style.setProperty('display', 'none', 'important'); hidden++; }
  const boot = document.getElementById('cz-boot');
  if (boot) boot.remove();

  return { ok: true, x: +best.x.toFixed(1), z: +best.z.toFixed(1), density: best.n, bambooTotal: bs.length, hidden, keptCanvas: keep.size };
});
console.log('camera', JSON.stringify(info));
await p.waitForTimeout(1500);

async function diff(tag, frames = 10, delayMs = 200) {
  const bufs = [];
  for (let i = 0; i < frames; i++) {
    bufs.push(await p.screenshot({ clip: { x: 200, y: 120, width: 500, height: 460 } }));
    await p.waitForTimeout(delayMs);
  }
  let tot = 0;
  const base = await sharp(bufs[0]).raw().toBuffer({ resolveWithObject: true });
  for (let i = 1; i < bufs.length; i++) {
    const cur = await sharp(bufs[i]).raw().toBuffer({ resolveWithObject: true });
    let s = 0;
    for (let k = 0; k < base.data.length; k += 3) {
      s += (Math.abs(base.data[k] - cur.data[k]) + Math.abs(base.data[k + 1] - cur.data[k + 1]) + Math.abs(base.data[k + 2] - cur.data[k + 2])) / 3;
    }
    tot += s / (base.data.length / 3);
  }
  const avg = tot / (bufs.length - 1);
  console.log(tag, 'avgPixelDiff=' + avg.toFixed(3));
  fs.writeFileSync('shots/wind3_' + tag + '_a.png', bufs[0]);
  fs.writeFileSync('shots/wind3_' + tag + '_b.png', bufs[bufs.length - 1]);
  return avg;
}

const withWind = await diff('on');
await p.evaluate(() => { window.CZH.engine.E.windUniforms.uWindAmp.value = 0; });
await p.waitForTimeout(1000);
const noWind = await diff('off');

console.log(JSON.stringify({
  withWind: +withWind.toFixed(3), noWind: +noWind.toFixed(3),
  ratio: +(withWind / Math.max(0.0001, noWind)).toFixed(2),
  windWorks: withWind > 0.5 && withWind > noWind * 2.0,
}, null, 2));
await b.close();
