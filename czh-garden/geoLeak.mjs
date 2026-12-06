import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.addInitScript(() => {
  const iv = setInterval(() => {
    if (!window.THREE) return;
    clearInterval(iv);
    window.__GEO_LOG = [];
    const Orig = THREE.BufferGeometry;
    const Wrapped = function (...a) {
      const g = new Orig(...a);
      const st = (new Error()).stack.split('\n')[1] || '';
      const caller = st.replace(/^at\s+/, '').split(' (')[0];
      const entry = window.__GEO_LOG.find(x => x.who === caller);
      if (entry) entry.n++;
      else window.__GEO_LOG.push({ who: caller, n: 1 });
      return g;
    };
    Wrapped.prototype = Orig.prototype;
    THREE.BufferGeometry = Wrapped;
    // 同时劫持常见几何体
    ['PlaneGeometry','BoxGeometry','SphereGeometry','CylinderGeometry','IcosahedronGeometry','BufferGeometry','RingGeometry','ConeGeometry','TorusGeometry'].forEach(k => {
      if (!THREE[k]) return;
      const O = THREE[k];
      const W = function (...a) {
        const g = new O(...a);
        const st = (new Error()).stack.split('\n')[1] || '';
        const caller = st.replace(/^at\s+/, '').split(' (')[0];
        const key = k + '@' + caller;
        const e = window.__GEO_LOG.find(x => x.who === key);
        if (e) e.n++; else window.__GEO_LOG.push({ who: key, n: 1 });
        return g;
      };
      W.prototype = O.prototype;
      THREE[k] = W;
    });
  }, 1);
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

async function geoCount() {
  return p.evaluate(() => window.CZH.engine.renderer.info.memory.geometries);
}
async function logLen() {
  return p.evaluate(() => window.__GEO_LOG.reduce((a, b) => a + b.n, 0));
}

console.log('baseline geometries:', await geoCount(), 'created:', await logLen());

// 只切档，不做别的（隔离变量）
for (const t of ['low', 'medium', 'high', 'ultra', 'medium', 'low']) {
  await p.evaluate((tt) => window.CZH.engine.UI.setTier(tt), t);
  await p.waitForTimeout(400);
  await p.evaluate(() => { const b = document.querySelector('#cz-uw-ok'); if (b) b.click(); });
  await p.waitForTimeout(1800);
  console.log(`after tier=${t.padEnd(6)} geometries=`, await geoCount(), 'created=', await logLen());
}

// 再切天气
for (const w of ['rain', 'snow', 'autumn', 'clear']) {
  await p.evaluate((ww) => { const b = document.querySelector(`[data-weather="${ww}"]`); if (b) b.click(); }, w);
  await p.waitForTimeout(1500);
  console.log(`after weather=${w.padEnd(6)} geometries=`, await geoCount(), 'created=', await logLen());
}

// 切昼夜
for (const tm of ['dusk', 'night', 'dawn', 'noon']) {
  await p.evaluate((tt) => { const b = document.querySelector(`[data-time="${tt}"]`); if (b) b.click(); }, tm);
  await p.waitForTimeout(1500);
  console.log(`after time=${tm.padEnd(5)} geometries=`, await geoCount(), 'created=', await logLen());
}

const top = await p.evaluate(() => window.__GEO_LOG.sort((a, b) => b.n - a.n).slice(0, 20));
console.log('\nTOP CREATORS:');
top.forEach(t => console.log(String(t.n).padStart(5), t.who));
await b.close();