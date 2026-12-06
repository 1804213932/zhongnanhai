/* 移动端 DOM 审计：列出所有可见的摇杆/控制元素及其位置，找出重叠的两套 */
import { chromium, devices } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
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
await p.waitForTimeout(2500);

const res = await p.evaluate(() => {
  const bodyCls = document.body.className;
  const ids = ['cz-mobile-hud', 'walk-controls', 'cz-joystick-wrap', 'cz-joystick',
               'joystick-zone', 'joystick-knob', 'cz-actions', 'cz-hint',
               'cz-hud-top', 'speed-slider', 'btn-toggle-fly', 'btn-jump-up',
               'btn-fly-down', 'autotour-bar', 'minimap-box', 'telemetry-container',
               'hero-overlay', 'control-panel'];
  const out = {};
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) { out[id] = 'MISSING'; continue; }
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    out[id] = {
      vis: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.01,
      display: cs.display,
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      zIndex: cs.zIndex,
    };
  }
  // 所有圆形控制元素的实际占位
  const circles = [];
  document.querySelectorAll('#cz-joystick-wrap, #cz-joystick, #joystick-zone').forEach(el => {
    const r = el.getBoundingClientRect();
    circles.push({ id: el.id, r: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] });
  });
  return { bodyCls, out, circles,
    hudCount: document.querySelectorAll('#cz-mobile-hud').length,
    joyZoneCount: document.querySelectorAll('#joystick-zone').length,
    czJoyCount: document.querySelectorAll('#cz-joystick').length };
});

console.log(JSON.stringify(res, null, 2));
await p.screenshot({ path: 'shots/mob_audit_before.png' });
await b.close();
