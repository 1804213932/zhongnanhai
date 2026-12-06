import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1100, height: 720 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,200)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

// 进入鸟瞰模式
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot{display:none!important}`;
  document.head.appendChild(s);
});
const btnOk = await p.evaluate(() => {
  const b = document.getElementById('btn-mode-aerial') ||
    [...document.querySelectorAll('button')].find(x => /鸟瞰|航拍/.test(x.textContent));
  if (b) { b.click(); return b.id || b.textContent.trim(); }
  return null;
});
console.log('aerial btn:', btnOk);
await p.waitForTimeout(2000);

// 让鸟瞰相机稳定（orbit 可能自动旋转），先拍 mblur 开
await p.waitForTimeout(800);
await p.screenshot({ path: 'shots/bug_aerial_on.png' });
console.log('shot bug_aerial_on');

// 关掉运动模糊再拍同机位
const st = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  const before = { postActive: E.postActive, mblurActive: !!E.mblurActive };
  E.setMotionBlur(false);
  return { before, after: !!E.mblurActive };
});
console.log('MB', JSON.stringify(st));
await p.waitForTimeout(900);
await p.screenshot({ path: 'shots/bug_aerial_off.png' });
console.log('shot bug_aerial_off');

await b.close();
