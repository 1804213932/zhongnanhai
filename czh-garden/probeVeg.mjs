/* 统计植被构成与当前几何开销，作为「重建前基线」 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(1500);

const r = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const V = eng.VEG;
  const byType = {};
  for (const t of V.trees) byType[t.type] = (byType[t.type] || 0) + 1;
  // 按 role 汇总
  const roles = {};
  const scene = eng.scene;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const u = o.userData || {};
    if (u.kind !== 'veg') return;
    const role = u.role || '?';
    const tri = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    if (!roles[role]) roles[role] = { meshes: 0, tris: 0 };
    roles[role].meshes++;
    roles[role].tris += tri;
  });
  return {
    treeTotal: V.trees.length,
    bambooTotal: V.bamboo.length,
    byType,
    stats: V.stats,
    roles,
  };
});
console.log(JSON.stringify(r, null, 2));
await b.close();
