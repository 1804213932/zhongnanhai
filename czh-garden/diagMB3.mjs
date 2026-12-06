import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

const r = await p.evaluate(() => {
  const ENG = window.CZH.engine, E = ENG.E;
  const R = ENG.renderer, S = ENG.scene, C = ENG.camera;
  const fn = ENG.renderFrame;

  C.position.set(26, 42, 232); C.lookAt(0, 2, 0); C.updateMatrixWorld(true);
  fn();

  const gl = R.getContext();
  const W = R.domElement.width, H = R.domElement.height;

  // 直接读 sceneRT 的深度附件：先绑定其 framebuffer
  const rt = E.sceneRT;
  R.setRenderTarget(rt);
  const px = new Uint8Array(4);
  const samples = [];
  // 用 GL 原生命令从当前绑定的 FBO 读深度（DEPTH_COMPONENT）
  const tmp = new Uint16Array(1);
  const pts = [[0.5,0.05],[0.5,0.5],[0.5,0.95],[0.1,0.05],[0.9,0.9]];
  for (const [u,v] of pts) {
    try {
      gl.readPixels(Math.floor(u*W), Math.floor((1-v)*H), 1, 1, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, tmp);
      samples.push({ u, v, d: tmp[0] === 0 ? 0 : (tmp[0] / 4294967295) });
    } catch (e) { samples.push({ u, v, err: String(e).slice(0,60) }); }
  }
  R.setRenderTarget(null);

  // 同时用采样器读：把深度画进颜色后逐点取值
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: rt.depthTexture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader: `uniform sampler2D tDepth; varying vec2 vUv;
      void main(){ gl_FragColor = vec4(vec3(texture2D(tDepth, vUv).x), 1.0); }`,
    depthTest:false, depthWrite:false
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2,2), mat); q.frustumCulled=false;
  const qs = new THREE.Scene(); qs.add(q);
  const qc = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  R.setRenderTarget(null); R.clear(); R.render(qs, qc);
  const buf = new Uint8Array(4);
  const sampled = [];
  for (const [u,v] of pts) {
    gl.readPixels(Math.floor(u*W), Math.floor(v*H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    sampled.push({ u, v, byte: buf[0] });
  }
  return { W, H, glSamples: samples, samplerSamples: sampled,
    depthFormat: rt.depthTexture.format, depthType: rt.depthTexture.type,
    rtDepthBuffer: rt.depthBuffer };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
