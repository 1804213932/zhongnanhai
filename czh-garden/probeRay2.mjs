import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

const r = await p.evaluate(() => {
  const ENG = window.CZH.engine;
  const S = ENG.scene, C = ENG.camera, R = ENG.renderer;
  ENG.renderFrame = function(){};
  C.position.set(92, 1.75, 735); C.lookAt(110, 0.5, 735);
  C.fov = 62; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
  R.render(S, C);

  const rc = new THREE.Raycaster();
  rc.far = 500;
  // 从 1400x860 的像素坐标采样
  const W = 1400, H = 860;
  const pts = [
    ['coneA', 965, 335], ['coneB', 950, 320], ['coneC', 975, 310],
    ['coneD', 1020, 300],
    ['darktreeA', 1010, 165], ['darktreeB', 990, 120],
    ['spikeA', 120, 250], ['spikeB', 640, 250], ['spikeC', 790, 250],
    ['trunkA', 620, 400]
  ];
  const out = [];
  for (const [tag, px, py] of pts) {
    const nx = (px / W) * 2 - 1;
    const ny = -((py / H) * 2 - 1);
    rc.setFromCamera(new THREE.Vector2(nx, ny), C);
    const hs = rc.intersectObjects(S.children, true);
    if (!hs.length) { out.push({ tag, hit: null }); continue; }
    const h = hs[0];
    const g = h.object.geometry;
    out.push({
      tag,
      dist: +h.distance.toFixed(2),
      world: [+h.point.x.toFixed(1), +h.point.y.toFixed(1), +h.point.z.toFixed(1)],
      geo: g ? g.type : '',
      tris: g && g.index ? Math.round(g.index.count / 3) : 0,
      mat: h.object.material && h.object.material.color ? '#' + h.object.material.color.getHexString() : '?',
      hasMap: !!(h.object.material && h.object.material.map),
      vcolor: !!(h.object.material && h.object.material.vertexColors),
      alphaTest: h.object.material ? h.object.material.alphaTest : null,
      kind: (h.object.userData && h.object.userData.kind) || '',
      role: (h.object.userData && h.object.userData.role) || ''
    });
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
