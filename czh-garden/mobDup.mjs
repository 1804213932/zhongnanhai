/* 复现：移动端切到步行模式后，是否出现两套摇杆/按钮 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const p = await ctx.newPage();
await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'medium', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

async function snap(tag) {
  return await p.evaluate((t) => {
    const get = (id) => {
      const el = document.getElementById(id);
      if (!el) return 'MISSING';
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { display: cs.display, inline: el.style.display || '(none)',
        rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
    };
    return {
      tag: t,
      walkControls: get('walk-controls'),
      joyZone: get('joystick-zone'),
      czJoyWrap: get('cz-joystick-wrap'),
      jumpUp: get('btn-jump-up'),
      flyDown: get('btn-fly-down'),
      czJump: get('cz-m-jump'),
      czActions: get('cz-actions'),
      speedSlider: get('speed-slider'),
    };
  }, tag);
}

console.log('=== 启动（默认鸟瞰）===');
console.log(JSON.stringify(await snap('boot'), null, 2));

// 模拟用户点「步行」：移动端菜单里 data-mode="walk"
await p.evaluate(() => {
  if (typeof setViewMode === 'function') setViewMode('walk');
  else window.CZH.engine.setViewMode && window.CZH.engine.setViewMode('walk');
});
await p.waitForTimeout(600);

console.log('=== 切到步行模式 ===');
const after = await snap('walk');
console.log(JSON.stringify(after, null, 2));
await p.screenshot({ path: 'shots/mob_dup_joystick.png' });

await b.close();
