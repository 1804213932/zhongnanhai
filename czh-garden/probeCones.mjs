import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 620 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

const r = await p.evaluate(() => {
  const S = window.CZH.engine.scene;
  const out = [];
  S.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    if (!/Cone|Cylinder|Lathe|Plane|Shape/.test(g.type)) return;
    const pos = g.attributes.position;
    if (!pos) return;
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y, d = bb.max.z - bb.min.z;
    const tris = g.index ? g.index.count / 3 : pos.count / 3;
    out.push({
      geo: g.type, tris: Math.round(tris),
      size: [+w.toFixed(2), +h.toFixed(2), +d.toFixed(2)],
      mat: o.material && o.material.color ? '#' + o.material.color.getHexString() : '?',
      hasMap: !!(o.material && o.material.map),
      kind: (o.userData && o.userData.kind) || '', role: (o.userData && o.userData.role) || '',
      at: [+o.position.x.toFixed(0), +o.position.y.toFixed(0), +o.position.z.toFixed(0)]
    });
  });
  return out.sort((a, b) => b.tris - a.tris).slice(0, 40);
});
console.log(JSON.stringify(r, null, 1));
await b.close();
