import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');

const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,240)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

/* ── 受控实验（顺序是关键）────────────────────────────────────────────
   陷阱：E.setMotionBlur() 内部会 resetMotionHistory()，紧接着渲染的那一帧
   prev == cur，速度恒为 0，完全没有拖影。正确顺序：

     ① setMotionBlur(true)  只调一次，之后不再触碰历史
     ② 机位 A → 渲染        建立历史 = A
     ③ 机位 B → 渲染        prev=A cur=B，速度非零 → 产生拖影  ← 取样
     ④ setMotionBlur(false)
     ⑤ 机位 B → 渲染        同机位同内容，但走直出路径，无模糊  ← 取样

   ③⑤ 的画面内容完全一致（同一机位），唯一差异是模糊本身，
   逐像素差分即可量化拖影强度。 */
const out = await p.evaluate(() => {
  const ENG = window.CZH.engine, E = ENG.E;
  const R = ENG.renderer, C = ENG.camera;
  const fn = ENG.renderFrame;

  const poseA = () => { C.position.set(0, 46, 250); C.lookAt(0, 2, 0); C.updateMatrixWorld(true); };
  const poseB = () => { C.position.set(30, 44, 226); C.lookAt(0, 2, 0); C.updateMatrixWorld(true); };
  const shot = () => { fn(); return R.domElement.toDataURL('image/png'); };

  E.setMotionBlur(true);
  poseA(); shot();
  poseB(); const blurred = shot();
  E.setMotionBlur(false);
  poseB(); const sharp = shot();

  return { blurred, sharp, active: E.mblurActive };
});

fs.writeFileSync('shots/mb_blurred.png', Buffer.from(out.blurred.split(',')[1], 'base64'));
fs.writeFileSync('shots/mb_sharp.png', Buffer.from(out.sharp.split(',')[1], 'base64'));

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
console.log('MB-DIFF', JSON.stringify(stat), '| active=', out.active);

await b.close();
