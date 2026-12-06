import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

const info = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const out = { leaf: null, mesh: null, colorSample: null, uvSample: null };
  eng.scene.traverse(o => {
    if (!o.isMesh || !o.userData || o.userData.role !== 'leaf') return;
    if (out.leaf) return;
    const m = o.material;
    out.leaf = {
      type: m.type,
      uuid: m.uuid.slice(0, 8),
      hasMap: !!m.map,
      mapUuid: m.map ? m.map.uuid.slice(0, 8) : null,
      mapImageType: m.map && m.map.image ? (m.map.image.constructor ? m.map.image.constructor.name : 'unknown') : null,
      mapImageWH: m.map && m.map.image ? [m.map.image.width, m.map.image.height] : null,
      mapEncoding: m.map ? m.map.encoding : null,
      mapFlipY: m.map ? m.map.flipY : null,
      mapVersion: m.map ? m.map.version : null,
      mapNeedsUpdate: m.map ? m.map.needsUpdate : null,
      alphaTest: m.alphaTest,
      transparent: m.transparent,
      side: m.side,
      vertexColors: m.vertexColors,
      color: m.color.getHexString(),
      roughness: m.roughness,
      metalness: m.metalness,
      toneMapped: m.toneMapped,
      fog: m.fog,
      emissive: m.emissive ? m.emissive.getHexString() : null,
      hasOnBeforeCompile: !!m.onBeforeCompile,
      customDepth: !!o.customDepthMaterial
    };
    // 顶点色采样
    const col = o.geometry.attributes.color;
    if (col) {
      out.colorSample = [];
      for (let i = 0; i < Math.min(col.count, 5); i++) {
        out.colorSample.push([+col.getX(i).toFixed(3), +col.getY(i).toFixed(3), +col.getZ(i).toFixed(3)]);
      }
      // 统计全 0 的比例
      let zero = 0, tot = 0;
      for (let i = 0; i < col.count; i++) {
        tot++;
        if (col.getX(i) === 0 && col.getY(i) === 0 && col.getZ(i) === 0) zero++;
      }
      out.colorZeroRatio = +(zero / tot).toFixed(3);
    }
    // uv 采样
    const uv = o.geometry.attributes.uv;
    if (uv) {
      out.uvSample = [];
      for (let i = 0; i < Math.min(uv.count, 5); i++) {
        out.uvSample.push([+uv.getX(i).toFixed(3), +uv.getY(i).toFixed(3)]);
      }
      let bad = 0;
      for (let i = 0; i < uv.count; i++) {
        if (!isFinite(uv.getX(i)) || !isFinite(uv.getY(i))) bad++;
      }
      out.uvBadRatio = +(bad / uv.count).toFixed(3);
    }
    // 法线
    const nor = o.geometry.attributes.normal;
    if (nor) {
      out.normalSample = [];
      for (let i = 0; i < Math.min(nor.count, 4); i++) {
        out.normalSample.push([+nor.getX(i).toFixed(2), +nor.getY(i).toFixed(2), +nor.getZ(i).toFixed(2)]);
      }
    }
  });
  return out;
});
console.log(JSON.stringify(info, null, 2));

// 导出竹叶贴图原始像素，确认 canvas 画出来的内容
const texPix = await p.evaluate(() => {
  const eng = window.CZH.engine;
  let mat = null;
  eng.scene.traverse(o => {
    if (!mat && o.isMesh && o.userData && o.userData.role === 'leaf') mat = o.material;
  });
  if (!mat || !mat.map || !mat.map.image) return null;
  const img = mat.map.image;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, S, S);
  const d = ctx.getImageData(0, 0, S, S).data;
  // 统计：不透明像素占比、平均 RGB（仅不透明）
  let opaque = 0, r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 107) { opaque++; r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  }
  return {
    opaqueRatio: +(opaque / (S * S)).toFixed(3),
    avgRGB: opaque ? [Math.round(r / opaque), Math.round(g / opaque), Math.round(b / opaque)] : null,
    dataUrl: c.toDataURL('image/png').split(',')[1]
  };
});
if (texPix) {
  const fs = await import('node:fs');
  fs.writeFileSync('shots/v_leaftex.png', Buffer.from(texPix.dataUrl, 'base64'));
  console.log('leaf texture: opaqueRatio=' + texPix.opaqueRatio + ' avgRGB=' + JSON.stringify(texPix.avgRGB));
  console.log('saved shots/v_leaftex.png');
} else console.log('no leaf map image');

await b.close();
