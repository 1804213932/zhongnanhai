/* 对照实验：完全不做纯净模式操作，直接测 WASD 位移。
   若这里也得到 0，说明 diagPureMode 的位移测量方法有问题，
   而不是纯净模式破坏了输入。 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);

// 切步行并给足动画时间
await p.evaluate(() => { if (typeof window.setViewMode === 'function') window.setViewMode('walk'); });
await p.waitForTimeout(3000);

const info = await p.evaluate(async () => {
  const S = () => window.__CZH_STATE();
  const a = S();
  // 方法 1：window 上派发
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
  await new Promise((r) => setTimeout(r, 700));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  const b1 = S();
  return {
    viewMode: a.viewMode, flyMode: a.player ? a.player.flyMode : null,
    p0: a.player, p1: b1.player,
    cam0: a.camera, cam1: b1.camera,
    d: Math.hypot(b1.player.x - a.player.x, b1.player.z - a.player.z)
  };
});
console.log('viewMode=' + info.viewMode, 'flyMode=' + info.flyMode);
console.log('p0=', JSON.stringify(info.p0));
console.log('p1=', JSON.stringify(info.p1));
console.log('位移 =', info.d.toFixed(3), 'm');
console.log('camera 位移 =', Math.hypot(info.cam1.x - info.cam0.x, info.cam1.z - info.cam0.z).toFixed(3), 'm');

// 方法 2：用 playwright 真实键盘（更接近用户操作）
const before = await p.evaluate(() => window.__CZH_STATE().player);
await p.keyboard.down('KeyW');
await p.waitForTimeout(700);
await p.keyboard.up('KeyW');
await p.waitForTimeout(200);
const after = await p.evaluate(() => window.__CZH_STATE().player);
const d2 = Math.hypot(after.x - before.x, after.z - before.z);
console.log('真实键盘位移 =', d2.toFixed(3), 'm');

await b.close();
