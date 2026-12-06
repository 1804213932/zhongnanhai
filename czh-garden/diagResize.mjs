import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,200)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1600);
await p.screenshot({ path: 'shots/rs_before.png' });

// 改变窗口尺寸两次，触发 RT 重建
await p.setViewportSize({ width: 820, height: 520 });
await p.waitForTimeout(1800);
await p.screenshot({ path: 'shots/rs_small.png' });
await p.setViewportSize({ width: 1320, height: 780 });
await p.waitForTimeout(1800);
await p.screenshot({ path: 'shots/rs_large.png' });

const st = await p.evaluate(() => {
  const E = window.CZH.engine.E, R = window.CZH.engine.renderer;
  const dt = E.sceneRT && E.sceneRT.depthTexture;
  return {
    buf: [R.domElement.width, R.domElement.height],
    rtSize: E.sceneRT ? [E.sceneRT.width, E.sceneRT.height] : null,
    depthTexSize: dt ? [dt.image.width, dt.image.height] : null,
    depthType: dt ? dt.type : null,
    mblurActive: !!E.mblurActive, postActive: E.postActive
  };
});
console.log('RESIZE', JSON.stringify(st));
await b.close();
