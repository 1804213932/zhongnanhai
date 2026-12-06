import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('C:/Users/zhang/Downloads/中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });

// ---- 桌面：默认鸟瞰 ----
{
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: 'shots/final_desktop.png' });
  const info = await p.evaluate(() => {
    const s = window.__CZH_STATE();
    const pr = window.__CZH_PROBE();
    return { tier: s.tier, fps: Math.round(window.CZH.perf.medianFps || 0), calls: pr.calls, tris: pr.tris, reflection: pr.reflection, veg: pr.veg };
  });
  console.log('DESKTOP', JSON.stringify(info), 'errors:', errs.length ? errs : 'NONE');
  await p.close();
}

// ---- 移动端竖屏 ----
{
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
    isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: 'shots/final_mobile.png' });
  const s = await p.evaluate(() => {
    const st = window.__CZH_STATE();
    return { tier: st.tier, orient: window.__CZH_PROBE().orient, device: window.__CZH_PROBE().device };
  });
  console.log('MOBILE', JSON.stringify(s), 'errors:', errs.length ? errs : 'NONE');
  await ctx.close();
}

await b.close();
console.log('done');
