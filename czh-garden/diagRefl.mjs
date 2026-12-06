import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 660 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

// 进入步行模式
await p.evaluate(() => document.getElementById('btn-mode-walk').click());
await p.waitForTimeout(1200);

// 拦截 reflectLast 赋值，统计反射实际刷新次数
await p.evaluate(() => {
  const E = window.CZH.engine.E;
  let v = E.reflectLast, n = 0;
  Object.defineProperty(E, 'reflectLast', {
    configurable: true,
    get() { return v; },
    set(x) { v = x; n++; }
  });
  window.__reflCount = () => n;
  window.__reflReset = () => { n = 0; };
  window.__frames = 0;
  const loop = () => { window.__frames++; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});

// ① 静止 2 秒
await p.evaluate(() => { window.__reflReset(); window.__frames = 0; });
await p.waitForTimeout(2000);
const still = await p.evaluate(() => ({ refl: window.__reflCount(), frames: window.__frames }));

// ② 前进 2 秒（按住 W）
await p.keyboard.down('KeyW');
await p.evaluate(() => { window.__reflReset(); window.__frames = 0; });
await p.waitForTimeout(2000);
const moving = await p.evaluate(() => ({ refl: window.__reflCount(), frames: window.__frames }));
await p.keyboard.up('KeyW');

console.log('静止 2s:', JSON.stringify(still), '→ 每', (still.frames / Math.max(1, still.refl)).toFixed(1), '帧刷新一次');
console.log('前进 2s:', JSON.stringify(moving), '→ 每', (moving.frames / Math.max(1, moving.refl)).toFixed(2), '帧刷新一次');
console.log(moving.refl >= moving.frames * 0.85
  ? '✅ 移动时反射逐帧刷新（不再跳帧 → 不抽搐）'
  : '❌ 移动时仍在跳帧');

await b.close();
