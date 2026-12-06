import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const file = process.argv[2] || 'src.html';
const tag = process.argv[3] || 'base';
const vw = Number(process.env.VW || 1600);
const vh = Number(process.env.VH || 900);
const url = 'file:///' + path.resolve(file).replace(/\\/g, '/');

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
// 可选：用 TIER 环境变量锁定画质档位，便于横向对比
const tier = process.env.TIER || '';
if (tier) {
  await page.addInitScript((t) => {
    localStorage.setItem('czh.quality.v1', JSON.stringify({
      v: 1, preset: t, autoOptimize: true, dynamicResolution: true,
      showPerf: false, custom: null, userOverrode: true
    }));
  }, tier);
}

// --- inject GL counters before any page script runs ---
await page.addInitScript(() => {
  window.__GL = { draw: 0, tris: 0, frames: 0, lastDraw: 0 };
  const patch = (proto) => {
    if (!proto) return;
    const de = proto.drawElements;
    if (de) proto.drawElements = function (mode, count, ...rest) {
      window.__GL.draw++; window.__GL.tris += count / 3;
      return de.call(this, mode, count, ...rest);
    };
    const da = proto.drawArrays;
    if (da) proto.drawArrays = function (mode, first, count, ...rest) {
      window.__GL.draw++; window.__GL.tris += count / 3;
      return da.call(this, mode, first, count, ...rest);
    };
    const dei = proto.drawElementsInstanced;
    if (dei) proto.drawElementsInstanced = function (mode, count, type, offset, countInst, ...rest) {
      window.__GL.draw++; window.__GL.tris += (count / 3) * countInst;
      return dei.call(this, mode, count, type, offset, countInst, ...rest);
    };
  };
  patch(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  patch(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
});

const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message.slice(0, 300)));

const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 180000 });
await page.waitForSelector('#canvas-container canvas', { timeout: 180000 });
const readyMs = Date.now() - t0;
await page.waitForTimeout(3000);

const res = await page.evaluate(async (dur) => {
  const gl = window.__GL;
  gl.draw = 0; gl.tris = 0;
  const times = [];
  let last = performance.now();
  const start = last;
  await new Promise((resolve) => {
    function loop() {
      const now = performance.now();
      times.push(now - last);
      last = now;
      if (now - start < dur) requestAnimationFrame(loop);
      else resolve();
    }
    requestAnimationFrame(loop);
  });
  const frames = times.length;
  const sorted = [...times].sort((a, b) => a - b);
  const p = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  // renderer.info if reachable
  let info = null;
  try {
    const c = document.querySelector('#canvas-container canvas');
    info = { cssW: c.clientWidth, cssH: c.clientHeight, bufW: c.width, bufH: c.height };
  } catch (e) {}
  return {
    frames,
    fps: +(frames / ((performance.now() - start) / 1000)).toFixed(2),
    avgMs: +(times.reduce((a, b) => a + b, 0) / frames).toFixed(2),
    p50: +p(0.5).toFixed(2),
    p95: +p(0.95).toFixed(2),
    p99: +p(0.99).toFixed(2),
    onePctLowFps: +(1000 / p(0.99)).toFixed(1),
    drawPerFrame: +(gl.draw / frames).toFixed(1),
    trisPerFrame: Math.round(gl.tris / frames),
    canvas: info,
    mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    dpr: window.devicePixelRatio,
    probe: window.__CZH_PROBE ? window.__CZH_PROBE() : null,
  };
}, Number(process.env.DUR || 6000));

const out = { tag, file, viewport: `${vw}x${vh}`, readyMs, ...res, errors: logs.slice(0, 6) };
console.log(JSON.stringify(out, null, 2));
fs.mkdirSync('shots', { recursive: true });
fs.appendFileSync('shots/results.jsonl', JSON.stringify(out) + '\n');

if (!process.env.NOSHOT) {
  try {
    await page.screenshot({ path: path.resolve(`shots/${tag}.png`), timeout: 60000 });
  } catch (e) { console.log('shot failed', e.message); }
}
await browser.close();