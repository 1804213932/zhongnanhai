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

// 打开菜单 → 切步行
await p.click('#cz-m-menu');
await p.waitForTimeout(500);
await p.click('[data-mode="walk"]');
await p.waitForTimeout(1800);
await p.evaluate(() => { const m = document.getElementById('cz-menu'); if (m) m.style.display='none'; if (window.CZH.engine && window.CZH.engine.E) {} });

const box = await p.evaluate(() => {
  const el = document.getElementById('cz-joystick');
  const r = el.getBoundingClientRect();
  return { cx: r.x + r.width/2, cy: r.y + r.height/2, w: r.width, h: r.height };
});
console.log('摇杆:', JSON.stringify(box));

const cdp = await ctx.newCDPSession(p);
async function drag(dirX, dirY, holdMs) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.cx, y: box.cy, id: 1 }] });
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: box.cx + dirX * t, y: box.cy + dirY * t, id: 1 }]
    });
    await p.waitForTimeout(30);
  }
  await p.waitForTimeout(holdMs);
  // 拖住时读旋钮位置
  const during = await p.evaluate(() => {
    const k = document.getElementById('cz-joy-knob');
    return getComputedStyle(k).transform;
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(350);
  const after = await p.evaluate(() => {
    const k = document.getElementById('cz-joy-knob');
    return getComputedStyle(k).transform;
  });
  return { during, after };
}

const knob = {};
for (const [name, dx, dy] of [['右', 34, 0], ['左', -34, 0], ['上', 0, -34], ['下', 0, 34], ['右上', 26, -26]]) {
  knob[name] = await drag(dx, dy, 400);
  await p.waitForTimeout(250);
}
console.log('旋钮 transform:', JSON.stringify(knob, null, 1));

// 位移验证
const pos = () => p.evaluate(() => {
  const c = window.CZH.engine.camera;
  return [+c.position.x.toFixed(2), +c.position.z.toFixed(2)];
});
const p0 = await pos();
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.cx, y: box.cy, id: 1 }] });
for (let i = 1; i <= 10; i++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.cx + 34 * i/10, y: box.cy, id: 1 }] });
  await p.waitForTimeout(30);
}
await p.waitForTimeout(700);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(400);
const p1 = await pos();
console.log('纯向右拖 0.7s 位移:', JSON.stringify({ from: p0, to: p1, dx: +(p1[0]-p0[0]).toFixed(2), dz: +(p1[1]-p0[1]).toFixed(2) }));

await b.close();
