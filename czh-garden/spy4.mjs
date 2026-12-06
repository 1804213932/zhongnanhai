import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.addInitScript(() => {
  let patched = false;
  const iv = setInterval(() => {
    if (patched || !window.THREE) return;
    patched = true; clearInterval(iv);
    // 劫持 IcosahedronGeometry，检查是否本身就含 NaN
    const OI = THREE.IcosahedronGeometry;
    THREE.IcosahedronGeometry = function (radius, detail) {
      const g = new OI(radius, detail);
      const pos = g.attributes.position;
      let bad = -1;
      for (let i = 0; i < pos.count * 3; i++) if (!isFinite(pos.array[i])) { bad = i; break; }
      if (bad >= 0) window.__ICO_NAN = { radius, detail, verts: pos.count, bad };
      return g;
    };
    const orig = THREE.BufferGeometry.prototype.computeBoundingSphere;
    THREE.BufferGeometry.prototype.computeBoundingSphere = function () {
      const r = orig.call(this);
      if (this.boundingSphere && isNaN(this.boundingSphere.radius)) {
        const pos = this.attributes.position;
        let badCount = 0, sample = [];
        if (pos) {
          for (let i = 0; i < pos.count; i++) {
            const x = pos.array[i*3], y = pos.array[i*3+1], z = pos.array[i*3+2];
            if (!isFinite(x) || !isFinite(y) || !isFinite(z)) {
              badCount++;
              if (sample.length < 3) sample.push({i, x: String(x), y: String(y), z: String(z)});
            }
          }
        }
        window.__NaNGeo = { verts: pos.count, badCount, sample, icoNan: window.__ICO_NAN || null };
      }
      return r;
    };
  }, 1);
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(()=>window.__CZH_READY===true, null, {timeout:240000});
await p.waitForTimeout(2000);
console.log(JSON.stringify(await p.evaluate(()=>window.__NaNGeo), null, 2));
await b.close();
