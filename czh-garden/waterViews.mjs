import { chromium } from 'playwright';
import path from 'node:path';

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

await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera;
  window.__FORCE = { on: true, px: 0, py: 2.2, pz: -120, tx: 0, ty: 1.4, tz: -420 };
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

const views = [
  { n: 'A_zhonghai_north', px: 10, py: 2.0, pz: -120, tx: 10, ty: 1.3, tz: -430 },
  { n: 'B_zhonghai_south', px: -20, py: 2.6, pz: -520, tx: -20, ty: 1.3, tz: -180 },
  { n: 'C_nanhai', px: -60, py: 2.2, pz: 300, tx: -60, ty: 1.3, tz: 620 },
  { n: 'D_boat', px: 40, py: 1.9, pz: -250, tx: -40, ty: 1.2, tz: -410 }
];

for (const v of views) {
  await p.evaluate((vv) => {
    window.__FORCE.px = vv.px; window.__FORCE.py = vv.py; window.__FORCE.pz = vv.pz;
    window.__FORCE.tx = vv.tx; window.__FORCE.ty = vv.ty; window.__FORCE.tz = vv.tz;
    window.CZH.engine.waterUniforms.uUseReflection.value = 1;
  }, v);
  await p.waitForTimeout(1600);
  await p.screenshot({ path: `shots/w_${v.n}_on.png` });

  await p.evaluate(() => { window.CZH.engine.waterUniforms.uUseReflection.value = 0; });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `shots/w_${v.n}_off.png` });
  await p.evaluate(() => { window.CZH.engine.waterUniforms.uUseReflection.value = 1; });
  console.log('done', v.n);
}

await b.close();
