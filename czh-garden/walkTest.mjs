import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

// 从 UI 点「步行」进入步行模式
const clicked = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button, .cz-seg-item, [data-mode]')];
  const hit = btns.find(b => /步行/.test(b.textContent || ''));
  if (hit) { hit.click(); return hit.textContent.trim().slice(0, 20); }
  return null;
});
console.log('clicked mode:', clicked);
await p.waitForTimeout(1500);
const st = await p.evaluate(() => window.__CZH_STATE());
console.log('state:', JSON.stringify({ viewMode: st.viewMode, player: st.player, cam: st.camera }));

// 步行模式下 player.pos 可写；把它放到竹林边并设置朝向
const placed = await p.evaluate(() => {
  const s = window.__CZH_STATE();
  return s.player;
});
console.log('player:', JSON.stringify(placed));

// 尝试用 canvas 上的指针拖拽转向 + WASD 前进
const canvas = await p.$('#canvas-container canvas') || await p.$('canvas');
const box = await canvas.boundingBox();
await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await p.mouse.down();
for (let i = 0; i < 30; i++) {
  await p.mouse.move(box.x + box.width / 2 - i * 8, box.y + box.height / 2 + i * 2);
}
await p.mouse.up();
await p.waitForTimeout(600);

// 走一段路
await p.keyboard.down('w');
await p.waitForTimeout(4000);
await p.keyboard.up('w');
await p.waitForTimeout(800);
const st3 = await p.evaluate(() => window.__CZH_STATE());
console.log('after walk:', JSON.stringify({ viewMode: st3.viewMode, player: st3.player, cam: st3.camera }));
await p.screenshot({ path: 'shots/fix_walk.png' });

console.log('errors:', errs.length ? errs.slice(0, 5) : 'NONE');
await b.close();
