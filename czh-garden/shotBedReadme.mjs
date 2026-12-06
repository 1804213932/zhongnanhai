import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

/* 读真实坛位：VEG.beds 里挑半径最大的几座 */
const info = await p.evaluate(() => {
  const VEG = window.CZH.engine.VEG;
  const beds = (VEG.beds || []).slice();
  beds.sort((a, b) => b.r - a.r);
  return { total: beds.length, top: beds.slice(0, 6).map(b => ({ x: +b.x.toFixed(1), z: +b.z.toFixed(1), r: +b.r.toFixed(2), y: b.y })) };
});
console.log('最大花坛:', JSON.stringify(info));

await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1800);
await p.evaluate(() => {
  const ENG = window.CZH.engine; ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
});

const bed = info.top[0];
// 俯视最大那座花坛，相机高度按坛半径自适应
const h = Math.max(3.2, bed.r * 2.6);
await p.evaluate(({bed, h}) => {
  const c = window.__C;
  c.position.set(bed.x + 0.01, bed.y + h, bed.z + 0.01);
  c.lookAt(bed.x, bed.y, bed.z);
  c.fov = 44; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
}, {bed, h});
await p.waitForTimeout(320);
await p.screenshot({ path: 'shots/_rw4_bed.png' });
await sharp('shots/_rw4_bed.png').resize({ width: 1400 }).jpeg({ quality: 86, mozjpeg: true })
  .toFile('detail-flowerbed.jpg');
console.log('flowerbed', (fs.statSync('detail-flowerbed.jpg').size / 1024).toFixed(0) + ' KB');
fs.unlinkSync('shots/_rw4_bed.png');
await b.close();
