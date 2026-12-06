import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 640 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(1200);
const r = await p.evaluate(() => {
  const eng = window.CZH.engine;
  let car = eng.scene.children.find(o => o.isGroup && o.children.length > 8);
  const info = [];
  car.children.forEach((c) => {
    if (!c.isMesh) return;
    const g = c.geometry;
    g.computeBoundingBox();
    const bb = g.boundingBox;
    info.push({ mat: '#'+(c.material.color?c.material.color.getHexString():'?'),
      tris: g.index? g.index.count/3 : g.attributes.position.count/3,
      y:[+bb.min.y.toFixed(2), +bb.max.y.toFixed(2)],
      z:[+bb.min.z.toFixed(2), +bb.max.z.toFixed(2)],
      x:[+bb.min.x.toFixed(2), +bb.max.x.toFixed(2)] });
  });
  return info;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
