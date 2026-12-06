import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);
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
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(140, 2.4, 742); c.lookAt(105, 3.0, 700);
  c.fov = 66; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(200);
await p.screenshot({ path: 'shots/bl_sim_before.png' });
await sharp('shots/bl_sim_before.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/bl_sim_before.jpg');

// 模拟 iOS 回收：清空叶片 canvas 并重新上传
const r = await p.evaluate(() => {
  const S = window.__S;
  let cleared = 0, names = [];
  const seen = new Set();
  S.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.map || !m.map.image) continue;
      if (!m.alphaTest) continue;                     // 只清带镂空的（叶片/花瓣）
      if (seen.has(m.uuid)) continue;
      seen.add(m.uuid);
      const cv = m.map.image;
      if (cv && cv.getContext) {
        cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
        m.map.needsUpdate = true;
        cleared++;
        names.push((m.name || 'anon') + ' alphaTest=' + m.alphaTest);
      }
    }
  });
  return { cleared, names };
});
console.log('清空纹理数:', JSON.stringify(r, null, 1));

await p.waitForTimeout(400);
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(140, 2.4, 742); c.lookAt(105, 3.0, 700);
  c.fov = 66; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/bl_sim_after.png' });
await sharp('shots/bl_sim_after.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/bl_sim_after.jpg');
await sharp('shots/bl_sim_before.png').resize({width:1000}).jpeg({quality:88}).toFile('shots/bl_sim_before.jpg');
console.log('对比图已保存');

await b.close();
