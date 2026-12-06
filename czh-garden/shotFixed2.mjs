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

const res = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const r = eng.renderer, scene = eng.scene;

  // 找顶点数最多、且包围盒较小的 leaf 网格（即单个竹丛块）
  const cands = [];
  scene.traverse(o => {
    if (!o.isMesh || !o.userData || o.userData.role !== 'leaf') return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    const sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
    cands.push({
      mesh: o,
      area: sx * sz,
      cx: (bb.min.x + bb.max.x) / 2, cz: (bb.min.z + bb.max.z) / 2,
      minY: bb.min.y, maxY: bb.max.y,
      tris: g.index ? g.index.count / 3 : g.attributes.position.count / 3
    });
  });
  cands.sort((a, b) => a.area - b.area);
  const pick = cands[0];
  if (!pick) return { err: 'none' };

  // 在这个分块里找一个真实顶点（保证是竹子所在位置，而不是块内空白）
  const g = pick.mesh.geometry;
  const pos = g.attributes.position.array;
  // 取中点附近的一个顶点
  const mid = Math.floor(pos.length / 6) * 3;
  const vx = pos[mid], vy = pos[mid + 1], vz = pos[mid + 2];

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
    r.setRenderTarget(rt);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(null);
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
  // 站在 6m 外、2m 高平视这个顶点
  out.push(shoot(vx + 6, 2.0, vz + 6, vx, 3.5, vz, 'bam_6m'));
  // 更近：3m
  out.push(shoot(vx + 3, 2.5, vz + 3, vx, 4.0, vz, 'bam_3m'));
  // 侧向（验证不是纸片）
  out.push(shoot(vx - 4, 3.0, vz + 5, vx, 4.0, vz, 'bam_side'));

  rt.dispose();
  return {
    chunkCount: cands.length,
    pick: { area: pick.area, cx: pick.cx, cz: pick.cz, minY: pick.minY, maxY: pick.maxY, tris: pick.tris },
    vert: [vx, vy, vz],
    out
  };
});

if (res.err) console.log('ERR', res.err);
else {
  console.log('chunks:', res.chunkCount, 'pick:', JSON.stringify(res.pick), 'vert:', JSON.stringify(res.vert));
  for (const s of res.out) {
    fs.writeFileSync(`shots/v_${s.name}.png`, Buffer.from(s.data, 'base64'));
    console.log('saved v_' + s.name + '.png');
  }
}
console.log('errors:', errs.length ? errs.slice(0, 4) : 'NONE');
await b.close();
