import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', e => console.log('ERR', e.message.slice(0, 140)));
p.on('console', m => { const t = m.text(); if (t.includes('shader') || t.includes('ERROR')) console.log('C:', t.slice(0, 400)); });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
fs.mkdirSync('shots/refl', { recursive: true });

await p.evaluate(() => window.CZH.engine.UI.setTier('ultra'));
await p.waitForTimeout(600);
await p.evaluate(() => { const b = document.querySelector('#cz-uw-ok'); if (b) b.click(); });
await p.waitForTimeout(2000);

// 游船模式
const boatBtn = await p.$('#btn-mode-boat');
if (boatBtn) { await boatBtn.click(); await p.waitForTimeout(2500); }

// 强制反射强度拉满，验证是否看得出差异
await p.evaluate(() => {
  const wu = window.CZH.engine.waterUniforms;
  wu.uReflectionStrength.value = 8.0;
});
await p.waitForTimeout(1800);
await p.screenshot({ path: 'shots/refl/debug-max.png', timeout: 90000 });
console.log('shot max');

// 读取反射 RT 的实际像素（用 readRenderTargetPixels）
const px = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  const r = window.CZH.engine.renderer;
  if (!E.reflectRT) return { err: 'no RT' };
  const w = E.reflectRT.width, h = E.reflectRT.height;
  const buf = new Uint8Array(4 * 16 * 16);
  try {
    // 采中心 16x16 区域
    r.readRenderTargetPixels(E.reflectRT, Math.floor(w/2)-8, Math.floor(h/2)-8, 16, 16, buf);
  } catch (e) { return { err: e.message }; }
  let sum = [0,0,0], n = 0, min = 255, max = 0;
  for (let i = 0; i < buf.length; i += 4) {
    sum[0]+=buf[i]; sum[1]+=buf[i+1]; sum[2]+=buf[i+2]; n++;
    const l = (buf[i]+buf[i+1]+buf[i+2])/3;
    if (l < min) min = l; if (l > max) max = l;
  }
  return { rtSize: [w,h], avg: sum.map(v=>+(v/n).toFixed(1)), min, max, sample: [...buf.slice(0,12)] };
});
console.log('RT PIXELS', JSON.stringify(px));

// 直接输出反射贴图到屏幕验证（用一个全屏 quad 采样 RT）
await p.evaluate(() => {
  const E = window.CZH.engine.E;
  const r = window.CZH.engine.renderer;
  const THREE = window.THREE;
  // 建一个调试场景
  const sc = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: E.reflectRT.texture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t,vUv).rgb, 1.0); }',
    depthTest: false, depthWrite: false
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2,2), mat);
  q.frustumCulled = false;
  sc.add(q);
  // 暂停主循环渲染，直接画一次
  window.__DBG_QUAD = { sc, cam, mat };
  r.setRenderTarget(null);
  r.render(sc, cam);
});
await p.waitForTimeout(300);
await p.screenshot({ path: 'shots/refl/debug-rt.png', timeout: 90000 });
console.log('shot rt-view');
await b.close();