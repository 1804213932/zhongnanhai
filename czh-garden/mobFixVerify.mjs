/* 验证移动端新增功能：下降按钮显隐、移速切换、按住上升/下降是否真正驱动移动 */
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
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'medium', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

const R = {};

// 1) 初始：下降按钮应隐藏
R.initial = await p.evaluate(() => ({
  downDisplay: getComputedStyle(document.getElementById('cz-m-down')).display,
  flyMode: window.CZH.engine.getSpeed ? 'api-ok' : 'no-api',
}));

// 2) 点「飞行」→ 下降按钮应出现
await p.click('#cz-m-fly');
await p.waitForTimeout(500);
R.afterFly = await p.evaluate(() => ({
  downDisplay: getComputedStyle(document.getElementById('cz-m-down')).display,
  jumpLabel: document.getElementById('cz-m-jump-lbl').textContent,
  downRect: (() => { const r = document.getElementById('cz-m-down').getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })(),
}));

// 3) 移速循环：28 → 56 → 100 → 4
const speeds = [];
for (let i = 0; i < 4; i++) {
  await p.click('#cz-m-speed');
  await p.waitForTimeout(240);
  speeds.push(await p.evaluate(() => ({
    speed: window.CZH.engine.getSpeed ? window.CZH.engine.getSpeed() : null,
    label: document.getElementById('cz-m-speed').lastElementChild.textContent,
    slider: document.getElementById('speed-slider').value,
  })));
}
R.speeds = speeds;

// 4) 按住「下降」应真的让相机 y 下降
await p.evaluate(() => { window.CZH.engine.setSpeed(28); });
const y0 = await p.evaluate(() => window.CZH.engine.camera.position.y);
await p.dispatchEvent('#cz-m-down', 'pointerdown', { pointerId: 11, bubbles: true });
await p.waitForTimeout(1100);
const y1 = await p.evaluate(() => window.CZH.engine.camera.position.y);
await p.dispatchEvent('#cz-m-down', 'pointerup', { pointerId: 11, bubbles: true });
await p.waitForTimeout(300);
const y2 = await p.evaluate(() => window.CZH.engine.camera.position.y);
R.descend = { y0: +y0.toFixed(2), y1: +y1.toFixed(2), y2: +y2.toFixed(2), moved: +(y1 - y0).toFixed(2) };

// 5) 按住「上升」应让相机 y 上升
await p.dispatchEvent('#cz-m-jump', 'pointerdown', { pointerId: 12, bubbles: true });
await p.waitForTimeout(1100);
const y3 = await p.evaluate(() => window.CZH.engine.camera.position.y);
await p.dispatchEvent('#cz-m-jump', 'pointerup', { pointerId: 12, bubbles: true });
R.ascend = { from: +y1.toFixed(2), to: +y3.toFixed(2), moved: +(y3 - y1).toFixed(2) };

// 6) 确认原版面板始终隐藏
R.legacyHidden = await p.evaluate(() => ({
  walk: getComputedStyle(document.getElementById('walk-controls')).display,
  joyZoneRect: (() => { const r = document.getElementById('joystick-zone').getBoundingClientRect();
    return [Math.round(r.width), Math.round(r.height)]; })(),
}));

R.errors = errs.length ? errs.slice(0, 5) : 'NONE';
console.log(JSON.stringify(R, null, 2));
await p.screenshot({ path: 'shots/mob_fly_fixed.png' });
await b.close();
