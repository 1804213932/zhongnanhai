import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { const t = m.text(); if (/ctx:|backed up|rebuilt/i.test(t)) console.log('LOG:', t.slice(0, 160)); });

await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3600);   // 等备份完成

await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1200);

const place = () => {
  const c = window.__C;
  c.position.set(140, 2.4, 742); c.lookAt(105, 3.0, 700);
  c.fov = 66; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
};

await p.evaluate(() => {
  const E = window.CZH.engine; E.renderFrame = function(){};
  window.__R = E.renderer; window.__S = E.scene; window.__C = E.camera;
  // 记录恢复事件是否真的触发
  window.__evLost = 0; window.__evRestored = 0;
  const cv = E.renderer.domElement;
  cv.addEventListener('webglcontextlost', () => window.__evLost++, false);
  cv.addEventListener('webglcontextrestored', () => window.__evRestored++, false);
});
await p.evaluate(place);
await p.waitForTimeout(250);
await p.screenshot({ path: 'shots/e2e_1_normal.png' });

const bak = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  return { backupFn: typeof E.backupCanvasTextures === 'function', restoreFn: typeof E.restoreCanvasTextures === 'function' };
});
console.log('接口:', JSON.stringify(bak));

/* ① 模拟 iOS 回收 canvas 内容 */
const cleared = await p.evaluate(() => {
  const S = window.__S; let n = 0; const seen = new Set();
  S.traverse(o => {
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.map || !m.map.image || !m.alphaTest || seen.has(m.uuid)) continue;
      seen.add(m.uuid);
      const cv = m.map.image;
      if (cv && cv.getContext) { cv.getContext('2d').clearRect(0,0,cv.width,cv.height); m.map.needsUpdate = true; n++; }
    }
  });
  return n;
});
console.log('模拟回收贴图:', cleared);
await p.evaluate(place);
await p.waitForTimeout(250);
await p.screenshot({ path: 'shots/e2e_2_broken.png' });
await sharp('shots/e2e_2_broken.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/e2e_2_broken.jpg');

/* ② 真实触发上下文丢失 → 恢复 */
const loseOk = await p.evaluate(() => {
  const gl = window.CZH.engine.renderer.getContext();
  const ext = gl.getExtension('WEBGL_lose_context');
  if (!ext) return false;
  window.__ext = ext;
  ext.loseContext();
  return true;
});
console.log('loseContext:', loseOk);
await p.waitForTimeout(1200);
await p.evaluate(() => { window.__ext.restoreContext(); });
await p.waitForTimeout(3000);

const st = await p.evaluate(() => ({
  evLost: window.__evLost, evRestored: window.__evRestored,
  E_lost: window.CZH.engine.E.ctxLost || 0,
  E_restored: window.CZH.engine.E.ctxRestored || 0
}));
console.log('事件:', JSON.stringify(st));

await p.evaluate(place);
await p.waitForTimeout(500);
await p.screenshot({ path: 'shots/e2e_3_fixed.png' });
await sharp('shots/e2e_3_fixed.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/e2e_3_fixed.jpg');

await b.close();
