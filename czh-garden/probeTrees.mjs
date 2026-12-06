/* 探测场景中真实树木的位置（找 VEG 记录与已合批的树网格） */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

const info = await p.evaluate(() => {
  const out = {};
  const E = window.CZH.engine.E;
  const scene = window.CZH.engine.scene;
  // 1) 找所有用阔叶材质的网格，统计其包围盒
  const leafMeshes = [];
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || !m.map) return;
    const nm = m.name || '';
    if (/leaf|broad|willow|pine|veg/i.test(nm) || (m.alphaTest > 0.3 && m.side === 2)) {
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      leafMeshes.push({
        mat: nm || '(unnamed)',
        tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
        bb: { x: [+bb.min.x.toFixed(0), +bb.max.x.toFixed(0)], y: [+bb.min.y.toFixed(1), +bb.max.y.toFixed(1)], z: [+bb.min.z.toFixed(0), +bb.max.z.toFixed(0)] },
        alphaTest: m.alphaTest, side: m.side, vcol: !!m.vertexColors
      });
    }
  });
  out.leafMeshes = leafMeshes.slice(0, 20);
  out.leafCount = leafMeshes.length;
  // 2) VEG 记录
  if (window.VEG && window.VEG.records) {
    out.records = window.VEG.records.length;
    out.sample = window.VEG.records.slice(0, 16).map((r) => ({ x: +r.x.toFixed(0), z: +r.z.toFixed(0), type: r.type }));
  }
  // 3) 相机可用区域：找陆地上一点（用 raycast 向下打）
  const ray = new THREE.Raycaster();
  const pts = [];
  for (let x = 40; x < 260; x += 20) {
    for (let z = 620; z < 820; z += 20) {
      ray.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(scene.children, true).filter((h) => h.object.isMesh)[0];
      if (hit) pts.push({ x, z, y: +hit.point.y.toFixed(2) });
    }
  }
  out.landSamples = pts.slice(0, 40);
  out.E = { vegStats: window.VEG ? window.VEG.stats : null };
  return out;
});
console.log("leafCount=" + info.leafCount);
console.log("records=" + info.records);
console.log("sample=" + JSON.stringify(info.sample));
const ls = info.landSamples || [];
console.log("landSamples=" + ls.length + " y:" + (ls.length?Math.min(...ls.map(x=>x.y)):"-") + ".." + (ls.length?Math.max(...ls.map(x=>x.y)):"-"));
console.log("first=" + JSON.stringify(ls.slice(0,12)));
console.log("vegStats=" + JSON.stringify(info.E.vegStats));
await b.close();
