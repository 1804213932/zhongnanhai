/* 验证桌面端：顶栏画质/性能入口存在且能打开面板 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)));
await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

const R = {};

// 1) 顶栏按钮存在且在视口内
R.buttons = await p.evaluate(() => {
  const q = document.getElementById('btn-quality-top');
  const pf = document.getElementById('btn-perf-top');
  const pick = (el) => {
    if (!el) return 'MISSING';
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { display: cs.display, vis: cs.visibility,
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      inViewport: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  };
  return { quality: pick(q), perf: pick(pf) };
});

// 2) 点画质按钮 → 面板打开
await p.click('#btn-quality-top');
await p.waitForTimeout(700);
R.qualityOpened = await p.evaluate(() => {
  const s = document.getElementById('cz-quality-sheet');
  const m = document.getElementById('cz-quality-mask');
  return { sheet: s ? s.className : 'MISSING', mask: m ? m.className : 'MISSING' };
});
await p.screenshot({ path: 'shots/desk_quality_sheet.png' });

// 关闭：点遮罩（等同于用户点空白处）
await p.evaluate(() => {
  const m = document.querySelector('.cz-sheet-mask.on');
  if (m) m.click();
});
await p.waitForTimeout(600);
R.sheetClosed = await p.evaluate(() => {
  const s = document.getElementById('cz-quality-sheet');
  const m = document.querySelector('.cz-sheet-mask.on');
  return { sheetOn: s ? s.classList.contains('on') : 'MISSING', maskOn: !!m };
});

// 3) 点性能按钮 → 面板打开 + 按钮高亮
await p.click('#btn-perf-top');
await p.waitForTimeout(900);
R.perfOpened = await p.evaluate(() => {
  const el = document.getElementById('cz-perf');
  const btn = document.getElementById('btn-perf-top');
  return { perf: el ? el.className : 'MISSING', btnOn: btn.classList.contains('on'), showPerf: window.CZH.state.showPerf };
});
await p.screenshot({ path: 'shots/desk_perf.png' });

// 4) 再点一次 → 关闭 + 高亮消失
await p.click('#btn-perf-top');
await p.waitForTimeout(700);
R.perfClosed = await p.evaluate(() => {
  const el = document.getElementById('cz-perf');
  const btn = document.getElementById('btn-perf-top');
  return { perf: el ? el.className : 'MISSING', btnOn: btn.classList.contains('on'), showPerf: window.CZH.state.showPerf };
});

R.mobileHudHidden = await p.evaluate(() => getComputedStyle(document.getElementById('cz-mobile-hud') || document.body).display);
R.errors = errs.length ? errs.slice(0, 5) : 'NONE';
console.log(JSON.stringify(R, null, 2));
await b.close();
