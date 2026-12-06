import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');

const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

/* 用「步行 + 转身」的真实帧间位移（约 0.10m/帧 + 0.6°/帧）测拖影强度。
   这是玩家真正会遇到的运动量，能代表「实际游玩时看不看得出来」。 */
const out = await p.evaluate(() => {
  const ENG = window.CZH.engine, E = ENG.E;
  const R = ENG.renderer, C = ENG.camera;
  const fn = ENG.renderFrame;

  const BASE = { x: 120, y: 2.0, z: 300 };
  let yaw = 0;
  const pose = (n) => {
    yaw = n * 0.0105;                       // ≈0.6°/帧
    C.position.set(BASE.x + n * 0.10, BASE.y, BASE.z - n * 0.10);
    // 地面视角平视前方
    const tx = C.position.x - Math.sin(yaw) * 30;
    const tz = C.position.z - Math.cos(yaw) * 30;
    C.lookAt(tx, 1.6, tz);
    C.updateMatrixWorld(true);
  };
  const shot = () => { fn(); return R.domElement.toDataURL('image/png'); };

  E.setMotionBlur(true);
  pose(0); shot();
  pose(1); shot();
  pose(2); shot();
  pose(3); const blurred = shot();          // 已累积 3 帧历史，速度稳定
  E.setMotionBlur(false);
  pose(3); const sharp = shot();

  return { blurred, sharp };
});

fs.writeFileSync('shots/mb_walk_blur.png', Buffer.from(out.blurred.split(',')[1], 'base64'));
fs.writeFileSync('shots/mb_walk_sharp.png', Buffer.from(out.sharp.split(',')[1], 'base64'));

const stat = await p.evaluate(async ({ blurred, sharp }) => {
  const load = (b64) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = b64; });
  const [ia, ib] = await Promise.all([load(blurred), load(sharp)]);
  const cv = document.createElement('canvas');
  cv.width = ia.width; cv.height = ia.height;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(ia, 0, 0);
  const da = cx.getImageData(0, 0, cv.width, cv.height).data;
  cx.clearRect(0, 0, cv.width, cv.height);
  cx.drawImage(ib, 0, 0);
  const db = cx.getImageData(0, 0, cv.width, cv.height).data;
  let diff = 0, n = 0, maxd = 0, big = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.abs(da[i]-db[i]) + Math.abs(da[i+1]-db[i+1]) + Math.abs(da[i+2]-db[i+2]);
    diff += d; if (d > maxd) maxd = d; if (d > 10) big++; n++;
  }
  return { avgPixelDiff: +(diff/n).toFixed(3), maxDiff: maxd, changedPct: +(big/n*100).toFixed(2) };
}, { blurred: out.blurred, sharp: out.sharp });
console.log('WALK-MB-DIFF', JSON.stringify(stat));

await b.close();
