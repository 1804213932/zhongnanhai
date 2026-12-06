import { chromium, devices } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ ...devices['iPhone 12'], hasTouch: true, isMobile: true });
const p = await ctx.newPage();
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3500);

// 切步行
await p.evaluate(() => { const el = document.getElementById('cz-m-walk') || document.querySelector('[data-mode="walk"]'); if (el) el.click(); });
await p.waitForTimeout(1500);

const box = await p.evaluate(() => {
  const el = document.getElementById('cz-joystick');
  const r = el.getBoundingClientRect();
  return { cx: r.x + r.width/2, cy: r.y + r.height/2, w: r.width };
});
console.log('摇杆中心:', JSON.stringify(box), '客户端宽:', box.w);

const getPos = () => p.evaluate(() => {
  const c = window.CZH.engine.camera || window.CZH.engine.camera;
  return c ? [ +c.position.x.toFixed(2), +c.position.y.toFixed(2), +c.position.z.toFixed(2) ] : null;
});

// 用 CDP 触摸事件模拟真实手指（Playwright 的 touchscreen 只支持 tap）
const cdp = await ctx.newCDPSession(p);
async function touchDrag(from, to, durationMs, extraHold) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 1 }]
  });
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, id: 1 }]
    });
    await p.waitForTimeout(durationMs / steps);
  }
  await p.waitForTimeout(extraHold || 400);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(380);
}

const results = {};
for (const [name, dx, dy] of [['向右', 34, 0], ['向左', -34, 0], ['向上', 0, -34], ['向下', 0, 34]]) {
  const before = await getPos();
  await touchDrag({ x: box.cx, y: box.cy }, { x: box.cx + dx, y: box.cy + dy }, 500);
  const after = await getPos();
  const d = [ +(after[0]-before[0]).toFixed(2), +(after[2]-before[2]).toFixed(2) ];
  results[name] = { before: before.slice(0,1).concat(before[2]), after: after.slice(0,1).concat(after[2]), delta: d };
  await p.waitForTimeout(300);
}
console.log('单指四方向:', JSON.stringify(results, null, 1));

await b.close();
