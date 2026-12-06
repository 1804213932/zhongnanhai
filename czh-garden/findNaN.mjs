import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
console.log(await p.evaluate(() => {
  const E = window.CZH.engine.E, S = window.CZH.engine.scene;
  const bad = [];
  S.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const a = o.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) {
      bad.push({ name: o.name || '(anon)', mat: o.material && o.material.color ? '#'+o.material.color.getHexString() : '?',
        parent: o.parent ? (o.parent.name || o.parent.type) : '-',
        count: a.length, firstBadIdx: i });
      break;
    }
  });
  return JSON.stringify({ total: bad.length, list: bad }, null, 1);
}));
await b.close();
