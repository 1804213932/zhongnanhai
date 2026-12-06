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

/* 拦截 renderer.render：在每次「主相机」渲染前，把主相机强制摆到低角度机位，
   这样 updateReflection 与主画面用的是同一个相机，反射必然对齐。
   漫游循环的覆盖发生在 render 之前，所以在 render 里改是最后一手。 */
await p.evaluate(() => {
  const eng = window.CZH.engine;
  const r = eng.renderer, cam = eng.camera, E = eng.E;
  window.__FORCE = { on: true, px: 60, py: 2.6, pz: -230, tx: -80, ty: 1.2, tz: -420 };

  const orig = r.render.bind(r);
  r.render = function (scene, camera) {
    const f = window.__FORCE;
    if (f && f.on && camera === cam) {
      cam.position.set(f.px, f.py, f.pz);
      cam.up.set(0, 1, 0);
      cam.lookAt(f.tx, f.ty, f.tz);
      cam.updateMatrixWorld(true);
    }
    return orig(scene, camera);
  };
});

await p.waitForTimeout(2500);

// 记录当前 uTexMatrix 与反射相机（应由本机位算出）
const st = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const wu = eng.waterUniforms, E = eng.E;
  return {
    camPos: eng.camera.position.toArray().map(v => +v.toFixed(1)),
    reflCamPos: E.reflCamPos,
    rt: E.reflectRT ? [E.reflectRT.width, E.reflectRT.height] : null,
    texMat: Array.from(wu.uTexMatrix.value.elements).map(v => +v.toFixed(3))
  };
});
console.log('low-angle state:', JSON.stringify(st, null, 2));
await p.screenshot({ path: 'shots/v_low_on.png' });

// A/B：关掉反射再截一张
await p.evaluate(() => { window.CZH.engine.waterUniforms.uUseReflection.value = 0; });
await p.waitForTimeout(1200);
await p.screenshot({ path: 'shots/v_low_off.png' });

// 恢复并换机位，验证"实时更新"
await p.evaluate(() => {
  window.CZH.engine.waterUniforms.uUseReflection.value = 1;
  window.__FORCE.px = -70; window.__FORCE.py = 3.2; window.__FORCE.pz = -170;
  window.__FORCE.tx = 80; window.__FORCE.ty = 1.2; window.__FORCE.tz = -360;
});
await p.waitForTimeout(2000);
const st2 = await p.evaluate(() => {
  const eng = window.CZH.engine;
  return { camPos: eng.camera.position.toArray().map(v => +v.toFixed(1)), reflCamPos: eng.E.reflCamPos };
});
console.log('after move:', JSON.stringify(st2));
await p.screenshot({ path: 'shots/v_low_moved.png' });

// 导出此时反射 RT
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
if (b64) { fs.writeFileSync('shots/v_rt_low.png', Buffer.from(b64, 'base64')); console.log('saved v_rt_low.png'); }

// 像素差异（水面区域）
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
  let sum = 0, mx = 0, cnt = 0;
  for (let i = 0; i < on.length; i += 4) {
    const d = Math.abs(on[i] - off[i]) + Math.abs(on[i+1] - off[i+1]) + Math.abs(on[i+2] - off[i+2]);
    sum += d; if (d > mx) mx = d; cnt++;
  }
  return { avg: +(sum / cnt).toFixed(2), max: mx };
});
console.log('low-angle A/B diff:', JSON.stringify(diff));

await b.close();
