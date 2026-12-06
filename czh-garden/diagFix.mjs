import { chromium } from 'playwright';
import path from 'node:path';

const file = process.argv[2] || '中南海数字孪生项目园林漫游.html';
const url = 'file:///' + path.resolve(file).replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
p.on('console', m => { const t = m.text(); if (/ERROR|error|shader/i.test(t)) console.log('C:', t.slice(0, 400)); });
p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0, 300)));

await p.addInitScript(() => {
  localStorage.setItem('czh.quality.v1', JSON.stringify({
    v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false,
    showPerf: false, custom: null, userOverrode: true
  }));
});

await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

/* ---------------- 1) 竹叶材质诊断 ---------------- */
const leafInfo = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const E = eng.E;
  const out = { leafMats: [], leafMeshCount: 0, leafTris: 0, sample: null };
  const mats = new Map();
  eng.scene.traverse(o => {
    if (!o.isMesh || !o.userData || o.userData.role !== 'leaf') return;
    out.leafMeshCount++;
    out.leafTris += o.geometry.index ? o.geometry.index.count / 3 : 0;
    const m = o.material;
    if (!mats.has(m.uuid)) mats.set(m.uuid, m);
  });
  mats.forEach(m => {
    out.leafMats.push({
      uuid: m.uuid.slice(0, 8), type: m.type,
      hasMap: !!m.map,
      mapImgW: m.map && m.map.image ? m.map.image.width : null,
      mapEncoding: m.map ? m.map.encoding : null,
      alphaTest: m.alphaTest, transparent: m.transparent,
      side: m.side, depthWrite: m.depthWrite, vertexColors: m.vertexColors,
      color: m.color ? m.color.getHexString() : null
    });
  });
  // 采样一株竹子的竹竿材质
  const culms = [];
  eng.scene.traverse(o => {
    if (!o.isMesh || !o.userData || o.userData.role !== 'culm') return;
    if (culms.length) return;
    const m = o.material;
    culms.push({
      hasMap: !!m.map, mapImgW: m.map && m.map.image ? m.map.image.width : null,
      vertexColors: m.vertexColors, roughness: m.roughness
    });
  });
  out.culmMat = culms[0] || null;
  return out;
});

/* ---------------- 2) 反射相机矩阵诊断 ---------------- */
const reflInfo = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  const cam = E.reflectCam;
  return {
    hasRT: !!E.reflectRT,
    rtSize: E.reflectRT ? [E.reflectRT.width, E.reflectRT.height] : null,
    bufSize: [E.reflectCam ? 0 : 0],
    matrixAutoUpdate: cam.matrixAutoUpdate,
    matrixWorld: Array.from(cam.matrixWorld.elements).map(v => +v.toFixed(3)),
    position: cam.position.toArray(),
    useRefl: E.waterUniforms ? E.waterUniforms.uUseReflection.value : null,
    uResolution: E.waterUniforms ? E.waterUniforms.uResolution.value.toArray() : null
  };
});

/* ---------------- 3) 反射贴图是否随相机变化 ---------------- */
const reflDynamic = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const E = eng.E;
  const r = eng.renderer;
  const cam = eng.camera;
  const rt = E.reflectRT;
  if (!rt) return { error: 'no RT' };

  const w = rt.width, h = rt.height;
  const buf = new Uint8Array(w * h * 4);

  function sampleHash() {
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let s = 0, nz = 0;
    for (let i = 0; i < buf.length; i += 17) { s = (s * 31 + buf[i]) >>> 0; if (buf[i] > 8) nz++; }
    return { hash: s, nonBlack: nz };
  }
  // 强制刷新一次
  E.reflectLast = -999;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const a = sampleHash();

  // 移动相机（绕场景平移）
  const p0 = cam.position.clone();
  cam.position.x += 60; cam.position.z += 40;
  cam.updateMatrixWorld(true);
  E.reflectLast = -999;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const b2 = sampleHash();

  const reflCamAfter = Array.from(E.reflectCam.matrixWorld.elements).map(v => +v.toFixed(3));
  cam.position.copy(p0);
  cam.updateMatrixWorld(true);
  E.reflectLast = -999;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));

  return {
    rtSize: [w, h],
    hashA: a.hash, hashB: b2.hash, changed: a.hash !== b2.hash,
    nonBlackA: a.nonBlack, nonBlackB: b2.nonBlack,
    reflCamMatrixWorld: reflCamAfter,
    reflCamPos: E.reflectCam.position.toArray().map(v => +v.toFixed(2))
  };
});

/* ---------------- 4) 反射 pass 帧计数 ---------------- */
const frameCount = await p.evaluate(async () => {
  const E = window.CZH.engine.E;
  const a = { frame: E.reflectFrame, last: E.reflectLast };
  const r = window.CZH.engine.renderer;
  let renders = 0;
  const orig = r.render.bind(r);
  r.render = function (s, c) { if (c === E.reflectCam) renders++; return orig(s, c); };
  await new Promise(res => setTimeout(res, 1500));
  r.render = orig;
  const b = { frame: E.reflectFrame, last: E.reflectLast };
  return { before: a, after: b, reflectRendersIn1500ms: renders };
});

console.log('==== 竹叶 ====');
console.log(JSON.stringify(leafInfo, null, 2));
console.log('==== 反射相机 ====');
console.log(JSON.stringify(reflInfo, null, 2));
console.log('==== 反射动态性 ====');
console.log(JSON.stringify(reflDynamic, null, 2));
console.log('==== 反射渲染频率 ====');
console.log(JSON.stringify(frameCount, null, 2));

await b.close();
