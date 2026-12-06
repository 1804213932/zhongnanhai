import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 480 } });
p.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0,500)));
p.on('console', m => { if(m.type()==='error') console.log('CONSOLE:', m.text().slice(0,400)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
try {
  await p.goto(url, { waitUntil: 'load', timeout: 120000 });
  console.log('loaded');
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 120000 });
  console.log('ready');
} catch(e) { console.log('TIMEOUT/ERR:', e.message.slice(0,200)); }
await b.close();
