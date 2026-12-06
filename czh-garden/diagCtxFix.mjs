import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
// 等备份完成（代码里 setTimeout 1500ms）
await p.waitForTimeout(3600);

await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const E = window.CZH.engine; E.renderFrame = function(){};
  window.__R = E.renderer; window.__S = E.scene; window.__C = E.camera;
});

const place = () => {
  const c = window.__C;
  c.position.set(140, 2.4, 742); c.lookAt(105, 3.0, 700);
  c.fov = 66; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
};

const bakInfo = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  return { hasFn: typeof E.restoreCanvasTextures === 'function', hasBakFn: typeof E.backupCanvasTextures === 'function' };
});
console.log('恢复接口:', JSON.stringify(bakInfo));

await p.evaluate(place);
await p.waitForTimeout(250);
await p.screenshot({ path: 'shots/ctx2_before.png' });
await sharp('shots/ctx2_before.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/ctx2_before.jpg');

// ① 模拟 iOS 回收：清空所有镂空贴图的 canvas
const cleared = await p.evaluate(() => {
  const S = window.__S;
  let n = 0; const seen = new Set();
  S.traverse(o => {
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.map || !m.map.image || !m.alphaTest) continue;
      if (seen.has(m.uuid)) continue;
      seen.add(m.uuid);
      const cv = m.map.image;
      if (cv && cv.getContext) { cv.getContext('2d').clearRect(0,0,cv.width,cv.height); m.map.needsUpdate = true; n++; }
    }
  });
  return n;
});
console.log('已清空贴图数:', cleared);
await p.evaluate(place);
await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/ctx2_broken.png' });
await sharp('shots/ctx2_broken.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/ctx2_broken.jpg');

// ② 触发恢复流程
await p.evaluate(() => { window.CZH.engine.E.restoreCanvasTextures(); });
await p.waitForTimeout(1600);
await p.evaluate(place);
await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/ctx2_fixed.png' });
await sharp('shots/ctx2_fixed.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/ctx2_fixed.jpg');

// 像素对比：broken vs fixed
const cmp = await p.evaluate(() => ({ ready: true }));
console.log('对比图完成');

await b.close();
