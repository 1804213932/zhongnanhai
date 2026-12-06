import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 660 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
const r = await p.evaluate(() => {
  const ENG=window.CZH.engine;
  ENG.renderFrame=function(){};
  const R=ENG.renderer,S=ENG.scene,C=ENG.camera;
  C.position.set(252, 670, 562); C.lookAt(0, 0, 200); C.updateMatrixWorld(true);
  R.render(S,C);
  const rc=new THREE.Raycaster();
  rc.far = 4000;
  // 左侧白斜条区域（NDC 约 -0.55..-0.25, -0.35..-0.15）
  const pts=[];
  for (let nx=-0.56; nx<=-0.20; nx+=0.06)
    for (let ny=-0.34; ny<=-0.12; ny+=0.055) pts.push([+nx.toFixed(2),+ny.toFixed(2)]);
  const found = new Map();
  for (const [nx,ny] of pts) {
    rc.setFromCamera(new THREE.Vector2(nx,ny), C);
    const hs = rc.intersectObjects(S.children, true);
    if (!hs.length) continue;
    const h = hs[0];
    const key = (h.object.name||h.object.type) + '|' + (h.object.material && h.object.material.name ? h.object.material.name : '')
      + '|' + (h.object.material && h.object.material.color ? '#'+h.object.material.color.getHexString() : '')
      + '|' + (h.object.isInstancedMesh ? 'inst' : 'mesh');
    if (!found.has(key)) found.set(key, { key, count:0, dist:+h.distance.toFixed(1),
      pt:[+h.point.x.toFixed(1),+h.point.y.toFixed(1),+h.point.z.toFixed(1)],
      tris: h.object.geometry && h.object.geometry.index ? h.object.geometry.index.count/3 : 0,
      geoType: h.object.geometry ? h.object.geometry.type : '' });
    found.get(key).count++;
  }
  return { camPos:[252,670,562], result: [...found.values()].sort((a,b)=>b.count-a.count).slice(0,10) };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
