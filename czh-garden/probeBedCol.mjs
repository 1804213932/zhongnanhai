import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2400);
console.log(await p.evaluate(() => {
  const E = window.CZH.engine.E || {};
  const V = window.CZH.engine.VEG;
  return JSON.stringify({
    beds: V ? (V.beds||[]).length : null,
    firstBeds: V ? (V.beds||[]).slice(0,3).map(b=>({x:+b.x.toFixed(1),z:+b.z.toFixed(1),r:+b.r.toFixed(2)})) : null
  }, null, 1);
}));
await b.close();
