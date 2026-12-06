import { chromium, devices } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ ...devices['iPhone 12'] });
const p = await ctx.newPage();
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

const geo = await p.evaluate(() => {
  const q = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      id, x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0),
      display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
      pointerEvents: cs.pointerEvents, zIndex: cs.zIndex,
      clientW: el.clientWidth, maxR34: +(el.clientWidth * 0.34).toFixed(1)
    };
  };
  return {
    viewport: [window.innerWidth, window.innerHeight],
    joyZone: q('joystick-zone'),
    czJoystick: q('cz-joystick'),
    czHudWrap: q('cz-joystick-wrap'),
    touchDevice: window.CZH.device.touch
  };
});
console.log('布局:', JSON.stringify(geo, null, 1));

// 对每个摇杆分别做一次"纯向右拖"和"纯向上拖"，读 joy 值
async function dragTest(zoneId, label) {
  const box = await p.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height };
  }, zoneId);
  if (!box) { console.log(label, '→ 元素不可用'); return; }

  const results = {};
  for (const [name, dx, dy] of [['右', 34, 0], ['左', -34, 0], ['上', 0, -34], ['下', 0, 34], ['右上', 24, -24]]) {
    await p.mouse.move(box.cx, box.cy);
    await p.mouse.down();
    await p.mouse.move(box.cx + dx, box.cy + dy, { steps: 4 });
    await p.waitForTimeout(120);
    const v = await p.evaluate(() => {
      // joy 在闭包内，通过移动位移间接验证太慢；直接读 touchState 若存在
      const E = window.CZH.engine;
      return { x: E.__joyX !== undefined ? E.__joyX : null, y: E.__joyY !== undefined ? E.__joyY : null };
    });
    results[name] = v;
    await p.mouse.up();
    await p.waitForTimeout(80);
  }
  console.log(label, JSON.stringify(results));
}

await dragTest('cz-joystick', 'HUD摇杆');
await dragTest('joystick-zone', '主摇杆');

// 直接观察 joy 对象：把它挂到 window 上以便观测
const probe = await p.evaluate(() => {
  // 通过 pointerdown 顺序推断哪个摇杆在接收
  const hits = [];
  const ids = ['cz-joystick', 'joystick-zone'];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    hits.push({ id, topElement: (document.elementFromPoint(cx, cy) || {}).id || '', cx: +cx.toFixed(0), cy: +cy.toFixed(0) });
  }
  return hits;
});
console.log('中心点命中:', JSON.stringify(probe));

await b.close();
