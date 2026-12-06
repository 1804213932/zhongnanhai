/* 按渲染通道拆解 Draw Call：主通道 / 阴影通道 / 反射通道 / 后处理 */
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

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

const res = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const r = eng.renderer;
  const E = eng.E;

  // 关掉自动重置，改为手动分段读取
  r.info.autoReset = false;

  const buckets = {};
  let cur = 'other';

  // 记录每个通道的 calls / triangles
  function snap(label) {
    buckets[label] = { calls: r.info.render.calls, tris: r.info.render.triangles };
  }

  // 包装 setRenderTarget：RT=null 是主通道，RT=reflectRT 是反射通道
  const origSRT = r.setRenderTarget.bind(r);
  let lastRT = 'main';
  r.setRenderTarget = function (rt, ...a) {
    if (rt) {
      lastRT = (rt === E.reflectRT) ? 'reflection' : 'postRT';
    } else {
      lastRT = 'main';
    }
    return origSRT(rt, ...a);
  };

  // 包装阴影通道：shadowMap.render 是独立的 render 调用
  const sm = r.shadowMap;
  const origSM = sm.render.bind(sm);
  let shadowCalls = 0, shadowTris = 0;
  sm.render = function (shadows, scn, cam) {
    r.info.reset();
    const out = origSM(shadows, scn, cam);
    shadowCalls = r.info.render.calls;
    shadowTris = r.info.render.triangles;
    r.info.reset();
    return out;
  };

  const origRender = r.render.bind(r);
  let mainCalls = 0, mainTris = 0, reflCalls = 0, reflTris = 0, postCalls = 0;

  // 统计一帧：用 info.reset 在每个 render 前后夹取
  r.render = function (scn, cam) {
    r.info.reset();
    const out = origRender(scn, cam);
    const c = r.info.render.calls, t = r.info.render.triangles;
    if (lastRT === 'reflection') { reflCalls += c; reflTris += t; }
    else if (lastRT === 'main') { mainCalls += c; mainTris += t; }
    else { postCalls += c; }
    return out;
  };

  // 跑两帧取稳定值
  let frames = 0;
  await new Promise((resolve) => {
    function loop() {
      frames++;
      if (frames >= 3) resolve();
      else requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  });

  // 上面累加了 3 帧，除以 3
  const out = {
    tier: window.CZH.state.config.preset,
    perFrame: {
      main: +(mainCalls / frames).toFixed(1),
      reflection: +(reflCalls / frames).toFixed(1),
      shadow: +(shadowCalls).toFixed(1),
      post: +(postCalls / frames).toFixed(1),
    },
    tris: {
      main: Math.round(mainTris / frames),
      reflection: Math.round(reflTris / frames),
      shadow: Math.round(shadowTris),
    },
    total: +((mainCalls + reflCalls + postCalls) / frames + shadowCalls).toFixed(1),
  };

  r.render = origRender;
  r.setRenderTarget = origSRT;
  sm.render = origSM;
  r.info.autoReset = true;
  return out;
});

console.log(JSON.stringify(res, null, 2));
await b.close();
