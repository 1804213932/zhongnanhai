import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 620 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

const r = await p.evaluate(() => {
  const S = window.CZH.engine.scene;
  const byMat = new Map();
  let total = 0;
  S.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    total++;
    const g = o.geometry;
    const tris = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
    const m = o.material;
    const key = (m && m.uuid) || 'nomaterial';
    let e = byMat.get(key);
    if (!e) {
      e = {
        matName: m && m.name ? m.name : '',
        color: m && m.color ? '#' + m.color.getHexString() : '',
        map: m && m.map ? 'map' : '-',
        vcolor: !!(m && m.vertexColors),
        alphaTest: m && m.alphaTest ? m.alphaTest : 0,
        transparent: !!(m && m.transparent),
        side: m && m.side,
        geoType: g.type,
        meshes: 0, tris: 0,
        roles: new Set(), kinds: new Set(),
        sample: null
      };
      byMat.set(key, e);
    }
    e.meshes++;
    e.tris += tris;
    if (o.userData) {
      if (o.userData.role) e.roles.add(o.userData.role);
      if (o.userData.kind) e.kinds.add(o.userData.kind);
    }
    if (!e.sample && o.position) e.sample = [+o.position.x.toFixed(0), +o.position.y.toFixed(0), +o.position.z.toFixed(0)];
  });

  const list = [...byMat.values()].map(e => ({
    color: e.color, map: e.map, vcolor: e.vcolor, alphaTest: e.alphaTest,
    transparent: e.transparent, side: e.side, geo: e.geoType,
    meshes: e.meshes, tris: Math.round(e.tris),
    roles: [...e.roles].join(','), kinds: [...e.kinds].join(','), at: e.sample
  })).sort((a, b) => b.tris - a.tris);

  // 找极简几何（三角形数很少但数量多的）
  const tiny = [];
  S.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const tris = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
    if (tris > 0 && tris <= 40) {
      tiny.push({
        tris, geo: g.type, mat: o.material && o.material.color ? '#' + o.material.color.getHexString() : '?',
        name: o.name || '', kind: o.userData && o.userData.kind, role: o.userData && o.userData.role,
        at: [+o.position.x.toFixed(0), +o.position.y.toFixed(0), +o.position.z.toFixed(0)]
      });
    }
  });

  return { totalMeshes: total, materials: list, tinyCount: tiny.length, tinySample: tiny.slice(0, 15) };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
