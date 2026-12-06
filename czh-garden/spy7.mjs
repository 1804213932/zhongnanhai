import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.addInitScript(() => {
  window.__HITS = [];
  const iv = setInterval(() => {
    if (!window.THREE) return;
    clearInterval(iv);
    const orig = THREE.BufferGeometry.prototype.computeBoundingSphere;
    THREE.BufferGeometry.prototype.computeBoundingSphere = function () {
      const r = orig.call(this);
      if (this.boundingSphere && isNaN(this.boundingSphere.radius)) {
        const pos = this.attributes.position;
        let badCount=0;
        for (let i=0;i<pos.count;i++){ const x=pos.array[i*3],y=pos.array[i*3+1],z=pos.array[i*3+2]; if(!isFinite(x)||!isFinite(y)||!isFinite(z)) badCount++; }
        if (window.__HITS.length < 5) {
          const st = (new Error()).stack.split('\n').slice(1,7).map(s=>s.trim()).join(' << ');
          window.__HITS.push({ uuid: this.uuid, verts: pos.count, badCount, idx: this.index?this.index.count:0, matName: this.userData&&this.userData.matName, stack: st.slice(0,300) });
        }
      }
      return r;
    };
  }, 1);
});
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(()=>window.__CZH_READY===true, null, {timeout:240000});
await p.waitForTimeout(1000);
const hits = await p.evaluate(()=>window.__HITS);
console.log(JSON.stringify(hits, null, 2));
// 在场景中查找该几何体的父级
const owner = await p.evaluate((uuid)=>{
  let found = null;
  window.CZH.engine.scene.traverse(o=>{
    if (found) return;
    if (o.geometry && o.geometry.uuid === uuid) {
      found = { type:o.type, name:o.name, parent: o.parent?o.parent.name||o.parent.type:null, pos: o.position.toArray().map(v=>+v.toFixed(1)), mat: o.material? (o.material.name||o.material.type) : null, visible:o.visible };
    }
  });
  return found;
}, hits[0] && hits[0].uuid);
console.log('OWNER', JSON.stringify(owner));
await b.close();
