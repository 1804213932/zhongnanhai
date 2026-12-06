import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,200)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

// 真实进入「轿车漫游」模式，让内置追逐相机接管，不劫持 renderFrame
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(1500);

// 让车跑起来，追拍几个瞬间
for (let i = 0; i < 3; i++) {
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `shots/car_drive_${i}.png` });
  console.log('shot car_drive_' + i);
}

// 切成车内前视
await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find(b => /车外跟拍|车内前视/.test(b.textContent));
  if (btn) btn.click();
});
await p.waitForTimeout(1600);
await p.screenshot({ path: 'shots/car_hood.png' });
console.log('shot car_hood');

await b.close();
