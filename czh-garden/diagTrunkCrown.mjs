/* 检查 trunk / crown 的高度分布，确认竹林里那些棕色柱体是正常树干还是缺树冠 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

const res = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const out = { trunk: [], crown: [], culm: [], leaf: [], counts: {} };
  eng.scene.traverse(o => {
    if (!o.isMesh || !o.userData) return;
    const role = o.userData.role;
    if (!role) return;
    out.counts[role] = (out.counts[role] || 0) + 1;
    if (!out[role]) return;
    const g = o.geometry;
    g.computeBoundingBox();
    const bb = g.boundingBox;
    out[role].push({
      visible: o.visible,
      yMin: +bb.min.y.toFixed(2), yMax: +bb.max.y.toFixed(2),
      tris: g.index ? g.index.count / 3 : g.attributes.position.count / 3,
      mat: o.material && o.material.uuid,
      vertCount: !!o.material.vertexColors
    });
  });
  // 汇总每个 role 的整体竖向范围
  const sum = {};
  for (const k of ['trunk', 'crown', 'culm', 'leaf']) {
    const arr = out[k];
    if (!arr.length) { sum[k] = null; continue; }
    sum[k] = {
      meshes: arr.length,
      yMin: Math.min(...arr.map(a => a.yMin)),
      yMax: Math.max(...arr.map(a => a.yMax)),
      tris: arr.reduce((s, a) => s + a.tris, 0),
      allVisible: arr.every(a => a.visible),
      sample: arr.slice(0, 3)
    };
  }
  return { counts: out.counts, sum };
});

console.log(JSON.stringify(res, null, 2));
await b.close();
