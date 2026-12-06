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
  // 暴露闭包内部变量供测试定位（仅测试用）
  window.__PATCH_WALK = true;
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

// 进步行模式
await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button, .cz-seg-item, [data-mode]')];
  const hit = btns.find(b => /步行/.test(b.textContent || ''));
  if (hit) hit.click();
});
await p.waitForTimeout(1500);

// 竹林中心
const bb = await p.evaluate(() => {
  let sx = 0, sz = 0, n = 0;
  window.CZH.engine.scene.traverse(o => {
    if (o.isMesh && o.userData && o.userData.role === 'leaf' && o.userData.bbox) {
      sx += (o.userData.bbox.minX + o.userData.bbox.maxX) / 2;
      sz += (o.userData.bbox.minZ + o.userData.bbox.maxZ) / 2;
      n++;
    }
  });
  return { n, cx: sx / n, cz: sz / n };
});
console.log('bamboo:', JSON.stringify(bb));

/* 用真实键盘事件把玩家挪过去：先算方向，再按 WASD */
const st0 = await p.evaluate(() => window.__CZH_STATE());
console.log('start:', JSON.stringify(st0.player));

// 直接用 pointer 拖拽把视角对准竹林，然后按住 w 走过去
// 先用逻辑判断朝向：拖拽到面向目标
const canvas = await p.$('canvas');
const box = await canvas.boundingBox();
const cx0 = box.x + box.width / 2, cy0 = box.y + box.height / 2;

// 反复小幅拖拽，用状态探针读数逼近目标朝向——太复杂，改为直接瞬移：
// 步行模式下 player.pos 可写，写完后让渲染循环接管
const moved = await p.evaluate((c) => {
  const before = window.__CZH_STATE().player;
  // player 在闭包内，但 __CZH_STATE 读的是 player.pos。
  // 通过相机反推：步行模式 cam == player.pos + 眼高
  const cam = window.CZH.engine.camera;
  cam.position.set(c.cx + 18, 1.75, c.cz + 18);
  cam.updateMatrixWorld(true);
  return { before, camNow: cam.position.toArray() };
}, bb);
await p.waitForTimeout(500);
const st1 = await p.evaluate(() => window.__CZH_STATE());
console.log('after cam set:', JSON.stringify({ player: st1.player, cam: st1.camera }));

console.log('errors:', errs.length ? errs.slice(0, 4) : 'NONE');
await b.close();
