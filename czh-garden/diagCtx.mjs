import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { const t = m.text(); if (/ctx|context|lost|restor|THREE/i.test(t)) console.log('LOG:', t.slice(0, 180)); });

await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

// 站到树丛里，让叶片占满画面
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
  const c = window.__C;
  c.position.set(140, 2.4, 742); c.lookAt(105, 3.0, 700);
  c.fov = 66; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/ctx_before.png' });
await sharp('shots/ctx_before.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/ctx_before.jpg');
console.log('shot ctx_before');

// 记录叶片材质在丢失前的状态
const before = await p.evaluate(() => {
  const S = window.__S;
  const out = [];
  S.traverse(o => {
    if (!o.isMesh || !o.userData || o.userData.role !== 'crown') return;
    const m = o.material;
    out.push({
      role: 'crown',
      alphaTest: m.alphaTest,
      hasMap: !!m.map,
      mapIsTex: !!(m.map && m.map.isTexture),
      mapImageW: m.map && m.map.image ? (m.map.image.width || 0) : -1,
      mapUUID: m.map ? m.map.uuid.slice(0, 8) : '',
      verts: o.geometry.attributes.position.count,
      visible: o.visible
    });
    if (out.length >= 2) return;
  });
  return out;
});
console.log('BEFORE', JSON.stringify(before, null, 1));

/* ── 真实触发上下文丢失 / 恢复 ── */
const lostOk = await p.evaluate(() => {
  const gl = window.CZH.engine.renderer.getContext();
  const ext = gl.getExtension('WEBGL_lose_context');
  if (!ext) return 'no-ext';
  window.__loseExt = ext;
  window.__ctxLostFired = false;
  window.__ctxRestoredFired = false;
  const cv = window.CZH.engine.renderer.domElement;
  cv.addEventListener('webglcontextlost', () => { window.__ctxLostFired = true; }, false);
  cv.addEventListener('webglcontextrestored', () => { window.__ctxRestoredFired = true; }, false);
  ext.loseContext();
  return 'lost-called';
});
console.log('lose:', lostOk);
await p.waitForTimeout(1200);

const mid = await p.evaluate(() => ({ lost: window.__ctxLostFired, restored: window.__ctxRestoredFired }));
console.log('after lose:', JSON.stringify(mid));

await p.evaluate(() => { window.__loseExt.restoreContext(); });
await p.waitForTimeout(2500);

const after = await p.evaluate(() => ({
  lost: window.__ctxLostFired, restored: window.__ctxRestoredFired,
  ctxLost: window.CZH.engine.E.ctxLost || 0,
  ctxRestored: window.CZH.engine.E.ctxRestored || 0,
  materials: (() => {
    const out = [];
    window.__S.traverse(o => {
      if (!o.isMesh || !o.userData || o.userData.role !== 'crown') return;
      const m = o.material;
      out.push({
        alphaTest: m.alphaTest, hasMap: !!m.map,
        mapImageW: m.map && m.map.image ? (m.map.image.width || 0) : -1,
        mapUUID: m.map ? m.map.uuid.slice(0, 8) : '',
        needsUpdate: m.needsUpdate, visible: o.visible
      });
      if (out.length >= 2) return;
    });
    return out;
  })()
}));
console.log('AFTER', JSON.stringify(after, null, 1));

// 重新渲染一帧并截图
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(140, 2.4, 742); c.lookAt(105, 3.0, 700);
  c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(400);
await p.screenshot({ path: 'shots/ctx_after.png' });
await sharp('shots/ctx_after.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/ctx_after.jpg');
console.log('shot ctx_after');

await b.close();
