import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

/* 静止稳定性：相机完全不动，连续渲染两帧，两帧必须逐像素一致。
   若运动模糊实现有误（例如历史矩阵没更新、或阈值没滤掉浮点噪声），
   静止画面会出现「呼吸感」抖动 —— 这是运动模糊最常见的翻车点。 */
const r = await p.evaluate(() => {
  const ENG = window.CZH.engine, E = ENG.E;
  const R = ENG.renderer, C = ENG.camera, fn = ENG.renderFrame;
  const pose = () => { C.position.set(80, 3.0, 300); C.lookAt(40, 1.4, 260); C.updateMatrixWorld(true); };
  const shot = () => { fn(); return R.domElement.toDataURL('image/png'); };

  E.setMotionBlur(true);
  pose(); shot(); pose(); shot();          // 预热 2 帧建立历史
  pose(); const f1 = shot();
  pose(); const f2 = shot();               // 同一机位再渲染一帧
  return { f1, f2, active: E.mblurActive };
});

const stat = await p.evaluate(async ({ f1, f2 }) => {
  const load = (b64) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = b64; });
  const [ia, ib] = await Promise.all([load(f1), load(f2)]);
  const cv = document.createElement('canvas');
  cv.width = ia.width; cv.height = ia.height;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(ia, 0, 0);
  const da = cx.getImageData(0, 0, cv.width, cv.height).data;
  cx.clearRect(0, 0, cv.width, cv.height);
  cx.drawImage(ib, 0, 0);
  const db = cx.getImageData(0, 0, cv.width, cv.height).data;
  let diff = 0, n = 0, maxd = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.abs(da[i]-db[i]) + Math.abs(da[i+1]-db[i+1]) + Math.abs(da[i+2]-db[i+2]);
    diff += d; if (d > maxd) maxd = d; n++;
  }
  return { avg: +(diff/n).toFixed(4), max: maxd };
}, { f1: r.f1, f2: r.f2 });

console.log('STATIC-STABILITY', JSON.stringify(stat), '| mblur active =', r.active);
fs.writeFileSync('shots/mb_static.png', Buffer.from(r.f1.split(',')[1], 'base64'));
await b.close();
