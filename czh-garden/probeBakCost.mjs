import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 620 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3600);

const r = await p.evaluate(() => {
  const S = window.CZH.engine.scene;
  const seen = new Set();
  const items = [];
  const add = (t) => {
    if (!t || !t.isTexture || !t.image || seen.has(t.uuid)) return;
    const cv = t.image;
    if (typeof cv.getContext !== 'function' || !cv.width || !cv.height) return;
    seen.add(t.uuid);
    items.push({ tex: t, w: cv.width, h: cv.height });
  };
  S.traverse(o => {
    if (o.material) {
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of arr) {
        if (!m) continue;
        ['map','alphaMap','bumpMap','normalMap','emissiveMap','roughnessMap','metalnessMap'].forEach(k => add(m[k]));
      }
    }
    if (o.customDepthMaterial) { add(o.customDepthMaterial.map); add(o.customDepthMaterial.alphaMap); }
  });

  let totalBytes = 0, alphaRelated = 0, opaqueBytes = 0;
  const t0 = performance.now();
  const detail = [];
  for (const it of items) {
    let len = 0;
    try { len = it.tex.image.toDataURL('image/png').length; } catch (e) { continue; }
    totalBytes += len;
    const isAlpha = !!(it.tex.userData && it.tex.userData.__alphaLike) || it.tex === null;
    detail.push({ w: it.w, h: it.h, kb: +(len / 1024).toFixed(1) });
  }
  const ms = performance.now() - t0;
  detail.sort((a, b) => b.kb - a.kb);
  return {
    count: items.length,
    totalKB: +(totalBytes / 1024).toFixed(0),
    encodeMs: +ms.toFixed(0),
    perTexMs: +(ms / Math.max(1, items.length)).toFixed(1),
    topBiggest: detail.slice(0, 6)
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
