import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3500);

// 先看 orbit / viewMode 的真实结构
const st = await p.evaluate(() => window.__CZH_STATE());
console.log('state:', JSON.stringify({ viewMode: st.viewMode, orbit: st.orbit, cam: st.camera, player: st.player }));

// 竹林包围盒中心
const bb = await p.evaluate(() => {
  let sx = 0, sz = 0, n = 0;
  window.CZH.engine.scene.traverse(o => {
    if (o.isMesh && o.userData && o.userData.role === 'leaf' && o.userData.bbox) {
      sx += (o.userData.bbox.minX + o.userData.bbox.maxX) / 2;
      sz += (o.userData.bbox.minZ + o.userData.bbox.maxZ) / 2;
      n++;
    }
  });
  return { n, cx: n ? sx / n : 0, cz: n ? sz / n : 0 };
});
console.log('bamboo center:', JSON.stringify(bb));

// 尝试切到步行/飞行模式，然后直接把玩家放到竹林边、朝向竹林
const modes = await p.evaluate(() => {
  const out = {};
  const eng = window.CZH.engine;
  out.hasPlayer = !!eng.E;
  return out;
});

// 用 orbit：绕竹林近距离俯视，让枝叶占满画面
await p.evaluate((c) => {
  const eng = window.CZH.engine;
  const st = window.__CZH_STATE();
  // orbit 通过全局变量控制；尝试直接改
  if (typeof orbit !== 'undefined' && orbit) {
    orbit.theta = Math.PI * 0.25;
    orbit.phi = Math.PI * 0.42;   // 接近水平
    orbit.radius = 26;
    if (typeof orbitTarget !== 'undefined' && orbitTarget) {
      orbitTarget.set(c.cx, 6, c.cz);
    } else if (orbit.target) {
      orbit.target.set(c.cx, 6, c.cz);
    }
  }
}, bb);
await p.waitForTimeout(1200);
const st2 = await p.evaluate(() => window.__CZH_STATE());
console.log('after orbit set:', JSON.stringify({ cam: st2.camera, orbit: st2.orbit, viewMode: st2.viewMode }));
await p.screenshot({ path: 'shots/fix_bamboo_close.png' });

console.log('errors:', errs.length ? errs.slice(0, 5) : 'NONE');
await b.close();
