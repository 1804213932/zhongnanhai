import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 300)));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

// A/B：uUseReflection = 0 / 1，比较水面区域像素差异（走真实管线 + 应用自身相机）
const ab = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const r = eng.renderer, wu = eng.waterUniforms, E = eng.E;
  const gl = r.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;

  function grab() {
    const buf = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return buf;
  }
  function diff(a, b) {
    let sum = 0, mx = 0, cnt = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      sum += d; if (d > mx) mx = d; cnt++;
    }
    return { avg: +(sum / cnt).toFixed(2), max: mx };
  }

  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));

  // 先记录反射 RT 尺寸与 uTexMatrix
  const info = {
    rt: E.reflectRT ? [E.reflectRT.width, E.reflectRT.height] : null,
    texMat: wu.uTexMatrix ? Array.from(wu.uTexMatrix.value.elements).map(v => +v.toFixed(3)) : null,
    reflCamPos: E.reflCamPos,
    drawBuf: [W, H]
  };

  // ON
  wu.uUseReflection.value = 1;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const on = grab();

  // OFF
  wu.uUseReflection.value = 0;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const off = grab();

  wu.uUseReflection.value = 1;

  info.diffONvsOFF = diff(on, off);
  return info;
});
console.log('A/B result:', JSON.stringify(ab, null, 2));

// 顺便导出反射 RT 内容确认它现在是"镜像的水上世界"
const rtB64 = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const E = eng.E, r = eng.renderer;
  const rt = E.reflectRT;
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
if (rtB64) { fs.writeFileSync('shots/v_rt_now.png', Buffer.from(rtB64, 'base64')); console.log('saved v_rt_now.png'); }

// 真实截图
await p.screenshot({ path: 'shots/v_real_aerial.png' });
console.log('errors:', errs.length ? errs.slice(0, 4) : 'NONE');
await b.close();
