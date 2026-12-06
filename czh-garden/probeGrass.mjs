import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const S = window.CZH.engine.scene;
  const out = [];
  S.traverse(o => {
    if (o.isInstancedMesh) {
      const g = o.geometry;
      out.push({
        count: o.count,
        tris: g.index ? g.index.count/3 : 0,
        mat: o.material && o.material.color ? '#'+o.material.color.getHexString() : '?',
        vcolor: !!(o.material && o.material.vertexColors),
        sample: o.instanceMatrix ? (() => {
          const m = new THREE.Matrix4(); o.getMatrixAt(0, m);
          const v = new THREE.Vector3().setFromMatrixPosition(m);
          return [+v.x.toFixed(1), +v.y.toFixed(2), +v.z.toFixed(1)];
        })() : null
      });
    }
  });
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
