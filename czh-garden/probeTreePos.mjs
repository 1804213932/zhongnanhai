/* 从上方往下打射线，找树的实际水平位置（叶材质命中点） */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

const out = await p.evaluate(() => {
  const scene = window.CZH.engine.scene;
  // 收集叶材质网格
  const leaves = [];
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m && m.alphaTest > 0.3 && m.side === 2 && m.map) leaves.push(o);
  });
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  // 粗扫：找叶簇密集的采样点
  const hits = [];
  for (let x = -400; x <= 260; x += 10) {
    for (let z = 380; z <= 800; z += 10) {
      ray.set(new THREE.Vector3(x, 40, z), down);
      const h = ray.intersectObjects(leaves, false);
      if (h.length) hits.push({ x, z, y: +h[0].point.y.toFixed(1) });
    }
  }
  // 取 y 在 2..9 之间的（树冠中低部，便于近景拍摄）
  const good = hits.filter((h) => h.y > 1.5 && h.y < 9);
  // 落在地面 y≈0.2 附近说明那里没树
  return {
    leafMeshCount: leaves.length,
    hitCount: hits.length,
    goodCount: good.length,
    samples: good.filter((_, i) => i % Math.max(1, Math.floor(good.length / 40)) === 0).slice(0, 40)
  };
});
console.log('leafMesh', out.leafMeshCount, 'hits', out.hitCount, 'good', out.goodCount);
console.log(JSON.stringify(out.samples));
await b.close();
