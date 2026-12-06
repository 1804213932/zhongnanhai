import { chromium, devices } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });

async function run(label, vp, isLandscape) {
  const ctx = await b.newContext({
    viewport: vp, hasTouch: true, isMobile: true,
    deviceScaleFactor: 3, userAgent: devices['iPhone 12'].userAgent
  });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(3200);
  await p.click('#cz-m-menu').catch(()=>{});
  await p.waitForTimeout(400);
  await p.click('[data-mode="walk"]').catch(()=>{});
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const m = document.getElementById('cz-menu'); if (m) m.style.display='none'; });

  const geo = await p.evaluate(() => {
    const g = (id) => { const el = document.getElementById(id); if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x:+r.x.toFixed(0), y:+r.y.toFixed(0), w:+r.width.toFixed(0), h:+r.height.toFixed(0) }; };
    return { joyZone: g('joystick-zone'), czJoy: g('cz-joystick'), vp: [innerWidth, innerHeight] };
  });

  const box = await p.evaluate(() => {
    const el = document.getElementById('cz-joystick');
    const r = el.getBoundingClientRect();
    return { cx: r.x + r.width/2, cy: r.y + r.height/2 };
  });

  const cdp = await ctx.newCDPSession(p);
  const pos = () => p.evaluate(() => {
    const c = window.CZH.engine.camera;
    return [+c.position.x.toFixed(2), +c.position.z.toFixed(2)];
  });

  // 用例：右手一指压住摇杆向右，同时左手另一指在屏幕中部滑动转视角
  const p0 = await pos();
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x: box.cx, y: box.cy, id: 1 }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x: box.cx + 34*i/8, y: box.cy, id: 1 }] });
    await p.waitForTimeout(25);
  }
  // 第二指加入
  await cdp.send('Input.dispatchTouchEvent', {
    type:'touchStart',
    touchPoints:[{ x: box.cx + 34, y: box.cy, id: 1 }, { x: 280, y: 300, id: 2 }]
  });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type:'touchMove',
      touchPoints:[{ x: box.cx + 34, y: box.cy, id: 1 }, { x: 280 + 20*i, y: 300 + 8*i, id: 2 }]
    });
    await p.waitForTimeout(30);
  }
  await p.waitForTimeout(600);
  const knobDuring = await p.evaluate(() => getComputedStyle(document.getElementById('cz-joy-knob')).transform);
  const p1 = await pos();
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  await p.waitForTimeout(300);

  console.log(`[${label}] vp=${geo.vp} joyZone=${JSON.stringify(geo.joyZone)} czJoy=${JSON.stringify(geo.czJoy)}`);
  console.log(`  双指时 knob=${knobDuring} 位移 dx=${(p1[0]-p0[0]).toFixed(2)} dz=${(p1[1]-p0[1]).toFixed(2)}`);
  await ctx.close();
}

await run('竖屏 390x664', { width: 390, height: 664 });
await run('横屏 844x390', { width: 844, height: 390 });
await b.close();
