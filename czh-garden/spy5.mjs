import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0,120)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(()=>window.__CZH_READY===true, null, {timeout:240000});
await p.waitForTimeout(1500);
// 复算 waist 表达式在各 radius 下是否产生 NaN
const r = await p.evaluate(() => {
  const out = [];
  for (const radius of [0, 2.6, 3.3, 4.4*1.05, 4.6*1.05, 5.2*1.05, 0.001]) {
    const geo = new THREE.IcosahedronGeometry(radius, 2);
    const pos = geo.attributes.position;
    let bad = 0;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n1 = Math.sin(vx*0.9+1)*Math.cos(vz*0.85-0.7);
      const n2 = Math.abs(Math.sin(vy*1.3+vx*0.5+1.9));
      const strata = Math.sin(vy*2.6+1)*0.14;
      const disp = 0.76 + 0.24*n1 + 0.26*n2 + strata;
      const w = 1.0 - 0.16*Math.exp(-Math.pow(vy/Math.max(0.5, radius*0.6), 2));
      const X = vx*disp*w, Y = vy*(0.9+0.15*n2), Z = vz*disp*w;
      if (!isFinite(X)||!isFinite(Y)||!isFinite(Z)) bad++;
    }
    out.push({radius, bad, verts: pos.count});
  }
  return out;
});
console.log(JSON.stringify(r, null, 2));
await b.close();
