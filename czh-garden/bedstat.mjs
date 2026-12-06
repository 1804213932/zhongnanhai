import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 480 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
const s = await p.evaluate(() => {
  const beds = window.CZH.engine.VEG.beds || [];
  const big = beds.filter(b=>b.r>1);
  const small = beds.filter(b=>b.r<=1);
  const rr = big.map(b=>+b.r.toFixed(1));
  const hist = {};
  rr.forEach(r=>{ hist[r]=(hist[r]||0)+1; });
  return { total: beds.length, bigN: big.length, smallN: small.length,
    rHist: hist,
    bigRsum: +rr.reduce((a,c)=>a+c,0).toFixed(1),
    area: +big.reduce((a,c)=>a+Math.PI*(c.r-1.1)**2,0).toFixed(0),
    stats: window.CZH.engine.VEG.bedStats };
});
console.log(JSON.stringify(s,null,2));
await b.close();
