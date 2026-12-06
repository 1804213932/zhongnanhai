import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const file = process.argv[2] || '中南海数字孪生项目园林漫游.html';
const url = 'file:///' + path.resolve(file).replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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

// 1) 主画面
await p.screenshot({ path: 'shots/fix_before_main.png' });

// 2) 反射 RT 内容
const b64 = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const E = eng.E;
  const r = eng.renderer;
  const rt = E.reflectRT;
  if (!rt) return null;
  const w = rt.width, h = rt.height;
  const buf = new Uint8Array(w * h * 4);
  r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  // readRenderTargetPixels 是自下而上，需要翻转行
  for (let y = 0; y < h; y++) {
    const src = (h - 1 - y) * w * 4;
    const dst = y * w * 4;
    for (let x = 0; x < w * 4; x++) img.data[dst + x] = buf[src + x];
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png').split(',')[1];
});
if (b64) {
  fs.mkdirSync('shots', { recursive: true });
  fs.writeFileSync('shots/fix_before_reflectRT.png', Buffer.from(b64, 'base64'));
  console.log('saved shots/fix_before_reflectRT.png');
} else console.log('no RT');

// 3) 反射 pass 里实际渲染了多少对象 / 水面是否被隐藏
const detail = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const E = eng.E;
  const r = eng.renderer;
  // 拦截一次反射渲染，统计可见性
  let snapshot = null;
  const orig = r.render.bind(r);
  r.render = function (s, c) {
    if (c === E.reflectCam && !snapshot) {
      const vis = { water: 0, ground: 0, meshes: 0, total: 0 };
      s.traverse(o => {
        if (!o.isMesh) return;
        vis.total++;
        if (!o.visible) return;
        vis.meshes++;
        if (o.material && o.material === E.waterUniforms.__mat) vis.water++;
        if (o.userData && o.userData.isWater) vis.water++;
      });
      snapshot = vis;
    }
    return orig(s, c);
  };
  E.reflectLast = -999;
  await new Promise(res => setTimeout(res, 300));
  r.render = orig;
  return snapshot;
});
console.log('reflect pass visible:', JSON.stringify(detail));

// 4) 水面网格的 userData 与材质
const waterMeshes = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const out = [];
  eng.scene.traverse(o => {
    if (!o.isMesh) return;
    if (o.material && o.material.uniforms && o.material.uniforms.uUseReflection) {
      out.push({
        pos: o.position.toArray(),
        rotX: +o.rotation.x.toFixed(3),
        side: o.material.side,
        transparent: o.material.transparent,
        depthWrite: o.material.depthWrite,
        userData: JSON.stringify(o.userData),
        renderOrder: o.renderOrder
      });
    }
  });
  return out;
});
console.log('water meshes:', JSON.stringify(waterMeshes, null, 2));

await b.close();
