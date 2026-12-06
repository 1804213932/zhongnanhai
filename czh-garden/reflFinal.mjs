import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

/* 正确挂点：包装 eng.frame。
   animate() 的调用序是「更新相机 → eng.frame()（内部 updateReflection）→ renderFrame()」，
   所以在 eng.frame 之前覆盖相机，反射与主画面就都用同一个机位。 */
await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera;
  window.__FORCE = { on: true, px: 60, py: 2.4, pz: -230, tx: -80, ty: 1.4, tz: -420 };
  const origFrame = eng.frame.bind(eng);
  eng.frame = function (dt, now) {
    const f = window.__FORCE;
    if (f && f.on) {
      cam.position.set(f.px, f.py, f.pz);
      cam.up.set(0, 1, 0);
      cam.lookAt(f.tx, f.ty, f.tz);
      cam.updateMatrixWorld(true);
    }
    return origFrame(dt, now);
  };
});

await p.waitForTimeout(2500);
const s1 = await p.evaluate(() => {
  const eng = window.CZH.engine;
  return { cam: eng.camera.position.toArray().map(v => +v.toFixed(1)), refl: eng.E.reflCamPos };
});
console.log('机位1  cam=', s1.cam, ' reflCam=', s1.refl);
await p.screenshot({ path: 'shots/w_low1_on.png' });

// 关反射对照
await p.evaluate(() => { window.CZH.engine.waterUniforms.uUseReflection.value = 0; });
await p.waitForTimeout(1000);
await p.screenshot({ path: 'shots/w_low1_off.png' });
await p.evaluate(() => { window.CZH.engine.waterUniforms.uUseReflection.value = 1; });

// 换机位：验证实时更新
await p.evaluate(() => {
  window.__FORCE.px = -90; window.__FORCE.py = 3.0; window.__FORCE.pz = -160;
  window.__FORCE.tx = 100; window.__FORCE.ty = 1.4; window.__FORCE.tz = -380;
});
await p.waitForTimeout(2000);
const s2 = await p.evaluate(() => {
  const eng = window.CZH.engine;
  return { cam: eng.camera.position.toArray().map(v => +v.toFixed(1)), refl: eng.E.reflCamPos };
});
console.log('机位2  cam=', s2.cam, ' reflCam=', s2.refl);
console.log('镜像相机随主相机更新:', JSON.stringify(s1.refl) !== JSON.stringify(s2.refl));
await p.screenshot({ path: 'shots/w_low2_on.png' });

// 导出反射 RT
const b64 = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const E = eng.E, r = eng.renderer, rt = E.reflectRT;
  if (!rt) return null;
  const w = rt.width, h = rt.height;
  const buf = new Uint8Array(w * h * 4);
  r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const src = (h - 1 - y) * w * 4;
    img.data.set(buf.subarray(src, src + w * 4), y * w * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png').split(',')[1];
});
if (b64) { fs.writeFileSync('shots/w_rt_low2.png', Buffer.from(b64, 'base64')); console.log('saved w_rt_low2.png'); }

// A/B 像素差
const diff = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const r = eng.renderer, gl = r.getContext(), wu = eng.waterUniforms;
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const grab = () => { const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  wu.uUseReflection.value = 1;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const on = grab();
  wu.uUseReflection.value = 0;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const off = grab();
  wu.uUseReflection.value = 1;
  let sum = 0, mx = 0, cnt = 0, big = 0;
  for (let i = 0; i < on.length; i += 4) {
    const d = Math.abs(on[i] - off[i]) + Math.abs(on[i+1] - off[i+1]) + Math.abs(on[i+2] - off[i+2]);
    sum += d; if (d > mx) mx = d; if (d > 30) big++; cnt++;
  }
  return { avg: +(sum / cnt).toFixed(2), max: mx, notablePct: +(big / cnt * 100).toFixed(1) };
});
console.log('A/B diff:', JSON.stringify(diff));

await b.close();
