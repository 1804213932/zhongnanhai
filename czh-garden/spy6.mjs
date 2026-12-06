import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
p.on('console', m => { const t=m.text(); if (t.includes('NaN')) console.log('CONSOLE:', t.slice(0,500)); });
await p.addInitScript(() => {
  const iv = setInterval(() => {
    if (!window.THREE) return;
    clearInterval(iv);
    const orig = THREE.BufferGeometry.prototype.computeBoundingSphere;
    THREE.BufferGeometry.prototype.computeBoundingSphere = function () {
      const r = orig.call(this);
      if (this.boundingSphere && isNaN(this.boundingSphere.radius)) {
        const pos = this.attributes.position;
        window.__STACK = window.__STACK || (new Error('NaN geo').stack || '');
        window.__GEOINFO = { verts: pos.count, attrs: Object.keys(this.attributes), idxType: this.index ? this.index.array.constructor.name : null, idxCount: this.index ? this.index.count : 0, name: this.name, uuid: this.uuid };
      }
      return r;
    };
  }, 1);
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(()=>window.__CZH_READY===true, null, {timeout:240000});
await p.waitForTimeout(1200);
const info = await p.evaluate(()=>({ info: window.__GEOINFO, stack: window.__STACK }));
console.log('GEOINFO', JSON.stringify(info.info,null,2));
console.log('STACK\n', (info.stack||'').split('\n').slice(0,14).join('\n'));
await b.close();
