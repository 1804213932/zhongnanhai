import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(()=>window.__CZH_READY===true, null, {timeout:240000});
// 遍历所有 Mesh，找出 position 含 NaN 的
const r = await p.evaluate(() => {
  const out = [];
  window.CZH.engine.scene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const pos = o.geometry.attributes.position;
    if (!pos) return;
    let bad = 0;
    for (let i = 0; i < pos.count * 3; i++) if (!isFinite(pos.array[i])) bad++;
    if (bad > 0) {
      out.push({
        type: o.type, name: o.name, verts: pos.count, bad,
        parent: o.parent ? (o.parent.name || o.parent.type) : null,
        mat: o.material ? (o.material.name || o.material.type) : null,
        idxCount: o.geometry.index ? o.geometry.index.count : 0,
        pos: o.position.toArray().map(v=>+v.toFixed(1)),
        scale: o.scale.toArray().map(v=>+v.toFixed(2)),
        kind: o.userData ? o.userData.kind : null,
      });
    }
  });
  return out;
});
console.log('BAD MESHES:', JSON.stringify(r, null, 2));
await b.close();
