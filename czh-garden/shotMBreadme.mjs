import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const OUT = '.';
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);
await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(4800);
await p.screenshot({ path: 'shots/_rw3_drive.png' });
await sharp('shots/_rw3_drive.png').resize({ width: 1400 }).jpeg({ quality: 84, mozjpeg: true })
  .toFile(`${OUT}/effect-motionblur.jpg`);
console.log('motionblur', (fs.statSync(`${OUT}/effect-motionblur.jpg`).size / 1024).toFixed(0) + ' KB');
fs.unlinkSync('shots/_rw3_drive.png');
await b.close();
