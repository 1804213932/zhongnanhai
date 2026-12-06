/* 用「反射开 / 关」A/B 差分，精确量化反射通道成本（同一机位、同一档位） */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

async function measure(reflectOn, interval) {
  return await p.evaluate(async ({ reflectOn, interval }) => {
    const eng = window.CZH.engine;
    const r = eng.renderer;
    // 固定画质参数，只切换反射
    const q = window.CZH.state.config;
    q.water.reflection = reflectOn;
    if (interval != null) q.water.reflectionInterval = interval;
    q.water.reflectionRes = 512;
    eng.applyQuality({ fade: false });
    await new Promise(res => setTimeout(res, 900));

    // 统计固定 90 帧的真实 GL 提交
    const gl = r.getContext();
    let draws = 0, tris = 0;
    const origDE = gl.drawElements.bind(gl);
    const origDA = gl.drawArrays.bind(gl);
    gl.drawElements = function (mode, count, ...rest) { draws++; tris += count / 3; return origDE(mode, count, ...rest); };
    gl.drawArrays = function (mode, first, count, ...rest) { draws++; tris += count / 3; return origDA(mode, first, count, ...rest); };

    const t0 = performance.now();
    let frames = 0;
    await new Promise((resolve) => {
      function step() {
        frames++;
        if (performance.now() - t0 > 1800) resolve();
        else requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
    const dt = performance.now() - t0;

    gl.drawElements = origDE;
    gl.drawArrays = origDA;

    return {
      reflectOn,
      interval: q.water.reflectionInterval,
      frames,
      fps: +(frames / (dt / 1000)).toFixed(2),
      drawPerFrame: +(draws / frames).toFixed(1),
      trisPerFrame: Math.round(tris / frames),
    };
  }, { reflectOn, interval });
}

const off = await measure(false, 0);
const on = await measure(true, 2);
const on3 = await measure(true, 3);

console.log(JSON.stringify({ off, on, on3, delta: {
  draw: +(on.drawPerFrame - off.drawPerFrame).toFixed(1),
  tris: on.trisPerFrame - off.trisPerFrame,
  draw3: +(on3.drawPerFrame - off.drawPerFrame).toFixed(1),
} }, null, 2));

await b.close();
