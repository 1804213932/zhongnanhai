import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 640 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(1500);
const r = await p.evaluate(() => {
  const eng = window.CZH.engine;
  let car = eng.scene.children.find(o => o.isGroup && o.children.length > 8);
  const out = [];
  car.children.forEach((c, i) => {
    if (c.isGroup) {
      out.push({ i, type:'wheel', pos:[+c.position.x.toFixed(3),+c.position.y.toFixed(3),+c.position.z.toFixed(3)],
        kids: c.children.map(k => ({ t:k.type, g:k.geometry?k.geometry.type:'', n:k.geometry&&k.geometry.index?k.geometry.index.count/3:0 })) });
    }
  });
  const box = new THREE.Box3().setFromObject(car);
  return { wheels: out, minY: +box.min.y.toFixed(3), size:[+(box.max.x-box.min.x).toFixed(2),+(box.max.y-box.min.y).toFixed(2),+(box.max.z-box.min.z).toFixed(2)] };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
