import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

/* 用独立相机 + 独立 RT 渲染，完全不受漫游循环影响。
   这样能精确控制观察角度，验证竹叶的真实外观。 */
const shots = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const E = eng.E, r = eng.renderer, scene = eng.scene;

  // 竹林真实位置：从 leaf 网格的顶点数据求包围盒（比 userData.bbox 更可靠）
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9, maxY = -1e9, n = 0;
  scene.traverse(o => {
    if (!o.isMesh || !o.userData || o.userData.role !== 'leaf') return;
    n++;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    minX = Math.min(minX, bb.min.x); maxX = Math.max(maxX, bb.max.x);
    minY = Math.min(minY, bb.min.y); maxY = Math.max(maxY, bb.max.y);
    minZ = Math.min(minZ, bb.min.z); maxZ = Math.max(maxZ, bb.max.z);
  });
  if (!n) return { err: 'no leaf mesh' };

  // 选一个靠近有竹子区域的具体位置：扫描顶点找密度最高的地方
  const cam = new THREE.PerspectiveCamera(55, 16 / 10, 0.1, 4000);
  const rt = new THREE.WebGLRenderTarget(1280, 800, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    depthBuffer: true, stencilBuffer: false
  });
  rt.texture.encoding = THREE.LinearEncoding;

  const buf = new Uint8Array(1280 * 800 * 4);
  function shoot(px, py, pz, tx, ty, tz, name) {
    cam.position.set(px, py, pz);
    cam.up.set(0, 1, 0);
    cam.lookAt(tx, ty, tz);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    const prevTone = r.toneMapping, prevExp = r.toneMappingExposure;
    r.setRenderTarget(rt);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(null);
    r.toneMapping = prevTone;
    r.toneMappingExposure = prevExp;
    r.readRenderTargetPixels(rt, 0, 0, 1280, 800, buf);
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 800;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(1280, 800);
    for (let y = 0; y < 800; y++) {
      const src = (800 - 1 - y) * 1280 * 4;
      img.data.set(buf.subarray(src, src + 1280 * 4), y * 1280 * 4);
    }
    ctx.putImageData(img, 0, 0);
    return { name, data: c.toDataURL('image/png').split(',')[1] };
  }

  const out = [];
  // 竹叶包围盒中心
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const cy = (minY + maxY) / 2;
  // 取包围盒内某个点，站在 8m 外平视
  out.push(shoot(cx - 9, cy - 3.5, cz + 9, cx, cy - 1, cz, 'bamboo_8m'));
  out.push(shoot(cx + 5, cy - 5, cz + 7, cx, cy - 1.5, cz, 'bamboo_side'));

  rt.dispose();
  return { n, bbox: { minX, maxX, minY, maxY, minZ, maxZ, cx, cy, cz }, out };
});

if (shots.err) console.log('ERR', shots.err);
else {
  console.log('leaf meshes:', shots.n, 'bbox:', JSON.stringify(shots.bbox));
  fs.mkdirSync('shots', { recursive: true });
  for (const s of shots.out) {
    fs.writeFileSync(`shots/v_${s.name}.png`, Buffer.from(s.data, 'base64'));
    console.log('saved shots/v_' + s.name + '.png');
  }
}
console.log('errors:', errs.length ? errs.slice(0, 4) : 'NONE');
await b.close();
