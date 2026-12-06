import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.addInitScript(() => {
  // 劫持 computeBoundingSphere，打印出问题的几何体信息
  let patched = false;
  const patch = () => {
    if (patched || !window.THREE) return;
    patched = true;
    const orig = THREE.BufferGeometry.prototype.computeBoundingSphere;
    THREE.BufferGeometry.prototype.computeBoundingSphere = function () {
      const r = orig.call(this);
      if (this.boundingSphere && isNaN(this.boundingSphere.radius)) {
        const pos = this.attributes.position;
        let bad = -1;
        if (pos) for (let i = 0; i < pos.count * 3; i++) { if (!isFinite(pos.array[i])) { bad = i; break; } }
        window.__NaNGeo = {
          name: this.name || '(unnamed)',
          verts: pos ? pos.count : 0,
          firstBadIndex: bad,
          hasIndex: !!this.index,
          attrs: Object.keys(this.attributes),
          userData: JSON.stringify(this.userData || {}).slice(0, 200)
        };
      }
      return r;
    };
  };
  const iv = setInterval(() => { if (window.THREE) { patch(); clearInterval(iv); } }, 1);
});
p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0,100)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(()=>window.__CZH_READY===true, null, {timeout:240000});
await p.waitForTimeout(3000);
const r = await p.evaluate(()=>window.__NaNGeo || null);
console.log('NaN GEO:', JSON.stringify(r, null, 2));
await b.close();
