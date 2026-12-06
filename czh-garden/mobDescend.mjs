/* 单独验证「下降」按钮：飞行模式下按住应让相机 y 单调下降 */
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

// 进入飞行
await p.click('#cz-m-fly');
await p.waitForTimeout(600);

// 先升高到一个明显的高度（按住上升 2.5 秒）
await p.dispatchEvent('#cz-m-jump', 'pointerdown', { pointerId: 21, bubbles: true });
await p.waitForTimeout(2500);
await p.dispatchEvent('#cz-m-jump', 'pointerup', { pointerId: 21, bubbles: true });
await p.waitForTimeout(400);
const high = await p.evaluate(() => +window.CZH.engine.camera.position.y.toFixed(2));

// 记录起点后再按住下降
const start = await p.evaluate(() => +window.CZH.engine.camera.position.y.toFixed(2));
await p.dispatchEvent('#cz-m-down', 'pointerdown', { pointerId: 22, bubbles: true });
await p.waitForTimeout(1500);
const mid = await p.evaluate(() => +window.CZH.engine.camera.position.y.toFixed(2));
await p.dispatchEvent('#cz-m-down', 'pointerup', { pointerId: 22, bubbles: true });
await p.waitForTimeout(400);
const end = await p.evaluate(() => +window.CZH.engine.camera.position.y.toFixed(2));

// 松开后应停止下降
await p.waitForTimeout(700);
const afterRelease = await p.evaluate(() => +window.CZH.engine.camera.position.y.toFixed(2));

console.log(JSON.stringify({
  afterAscend: high,
  descendFrom: start,
  descendMid: mid,
  descendEnd: end,
  deltaDescend: +(mid - start).toFixed(2),
  stoppedAfterRelease: Math.abs(afterRelease - end) < 1.0,
  drift: +(afterRelease - end).toFixed(2),
  errors: errs.length ? errs.slice(0, 4) : 'NONE',
}, null, 2));
await b.close();
