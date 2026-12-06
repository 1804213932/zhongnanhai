import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 640 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(1200);
// 切到车内前视 + 车继续行驶
await p.evaluate(() => {
  const btn=[...document.querySelectorAll('button')].find(b=>/车外跟拍|车内前视/.test(b.textContent));
  if(btn) btn.click();
});
await p.waitForTimeout(1500);

const shotNormal = await p.screenshot({ path: 'shots/z_normal.png' });
console.log('shot z_normal');

// 把 uStrength 设 0（模糊 disabler 但仍走 mblur pass）
await p.evaluate(() => {
  const E=window.CZH.engine.E;
  if (E.postMatsRef && E.postMatsRef.mblur) E.postMatsRef.mblur.uniforms.uStrength.value = 0.0;
});
await p.waitForTimeout(600);
await p.screenshot({ path: 'shots/z_strength0.png' });
console.log('shot z_strength0');

// 彻底关闭 mblurActive
await p.evaluate(() => { window.CZH.engine.E.setMotionBlur(false); });
await p.waitForTimeout(600);
await p.screenshot({ path: 'shots/z_off.png' });
console.log('shot z_off');

await b.close();
