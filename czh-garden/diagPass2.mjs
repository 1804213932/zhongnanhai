/* 精确分通道 Draw Call：直接劫持 GL 绘制调用 + 标记当前绑定的 RT / 阴影通道 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const tier = process.env.TIER || 'ultra';

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });

await p.addInitScript((t) => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: t, autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
}, tier);

// 在页面脚本之前埋钩子：每个 draw 归入当前通道
await p.addInitScript(() => {
  const S = window.__PASS = { frame: 0, data: {} };
  S.begin = function () { S.data = {}; };
  S.hit = function (n) { S.data[S.cur] = (S.data[S.cur] || 0) + n; };
  S.cur = 'main';
  S.inShadow = false;

  function patch(proto) {
    if (!proto) return;
    const wrap = (name, countIdx, instIdx) => {
      const fn = proto[name];
      if (!fn) return;
      proto[name] = function (...a) {
        S.hit(instIdx != null ? (a[instIdx] || 1) : 1);
        return fn.apply(this, a);
      };
    };
    wrap('drawElements', 1, null);
    wrap('drawArrays', 2, null);
    wrap('drawElementsInstanced', 1, 4);
  }
  patch(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  patch(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

const res = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const r = eng.renderer;
  const E = eng.E;
  const S = window.__PASS;

  // 标记：setRenderTarget 时切换当前通道
  const origSRT = r.setRenderTarget.bind(r);
  r.setRenderTarget = function (rt, ...a) {
    if (rt === null || rt === undefined) S.cur = 'screen';
    else if (rt === E.reflectRT) S.cur = 'reflection';
    else S.cur = 'sceneRT';      // 后处理链里的场景渲染 / 各 pass
    return origSRT(rt, ...a);
  };

  // 标记：阴影通道
  const sm = r.shadowMap;
  const origSM = sm.render.bind(sm);
  sm.render = function (...a) {
    const prev = S.cur;
    S.cur = 'shadow';
    const out = origSM(...a);
    S.cur = prev;
    return out;
  };

  // 逐帧统计
  const acc = {};
  let frames = 0;
  const origRender = r.render.bind(r);

  function loop() {
    return new Promise((resolve) => {
      let f = 0;
      function tick() {
        f++;
        if (f >= 4) resolve();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  // 用 rAF 钩住：每帧开始时清零，帧末收集
  let collecting = false;
  const off = () => {};
  const tick = () => {
    if (!collecting) return;
    for (const k in S.data) acc[k] = (acc[k] || 0) + S.data[k];
    S.begin();
    frames++;
  };

  // 简化：直接连续跑 120 帧，手工在 rAF 里累计
  S.begin();
  await new Promise((resolve) => {
    let n = 0;
    function step() {
      // 先收上一帧
      if (n > 0) {
        for (const k in S.data) acc[k] = (acc[k] || 0) + S.data[k];
        frames++;
      }
      S.begin();
      n++;
      if (n > 120) resolve();
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });

  r.setRenderTarget = origSRT;
  sm.render = origSM;

  const out = {};
  for (const k in acc) out[k] = +(acc[k] / frames).toFixed(1);
  out._total = +Object.values(out).filter(v => typeof v === 'number').reduce((a, b) => a + b, 0).toFixed(1);
  out._frames = frames;
  out._tier = window.CZH.state.config.preset;
  out._reflectInterval = window.CZH.state.config.water.reflectionInterval;
  out._reflectionOn = window.CZH.state.config.water.reflection;
  return out;
});

console.log(JSON.stringify(res, null, 2));
await b.close();
