/* 树叶特写：近景 / 中景 / 远景 三档，用于对比优化前后 */
import { chromium } from 'playwright';
import path from 'node:path';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const tag = process.argv[2] || 'now';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2800);
await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
  const bm = document.getElementById('btn-mode-aerial'); if (bm) bm.click();
});
await p.waitForTimeout(1800);
await p.evaluate(() => {
  const ENG = window.CZH.engine; ENG.renderFrame = function () { };
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
});
async function shot(name, pos, look, fov) {
  await p.evaluate(({ pos, look, fov }) => {
    const c = window.__C; c.position.set(pos[0], pos[1], pos[2]); c.lookAt(look[0], look[1], look[2]);
    c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, { pos, look, fov });
  await p.waitForTimeout(280);
  await p.screenshot({ path: `shots/leaf_${tag}_${name}.png` });
  await sharp(`shots/leaf_${tag}_${name}.png`).resize({ width: 1240 }).jpeg({ quality: 88, mozjpeg: true }).toFile(`shots/leaf_${tag}_${name}.jpg`);
  console.log('shot', tag, name);
}
// 近景：站在树旁 4m 处看叶簇细节
await shot('near', [136, 2.4, 705], [141, 5.4, 699], 52);
// 中景：14m 外看整棵树
await shot('mid', [126, 3.2, 713], [141, 6.2, 699], 55);
// 远景：从湖面望对岸树线（真实的远景视距）
await shot('far', [60, 6.0, 560], [-40, 7.0, 700], 55);
await b.close();
