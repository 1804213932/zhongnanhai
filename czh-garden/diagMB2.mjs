import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,300)); });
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

  // 用 debug 材质把深度纹理直接画到屏幕，看是否真有深度信息
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: E.sceneRT.depthTexture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader: `uniform sampler2D tDepth; varying vec2 vUv;
      void main(){ float d = texture2D(tDepth, vUv).x;
        gl_FragColor = vec4(vec3(pow(d, 40.0)), 1.0); }`,
    depthTest:false, depthWrite:false
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2,2), mat);
  q.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(q);
  const qc = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  R.setRenderTarget(null); R.clear();
  R.render(qs, qc);
  const urlDepth = R.domElement.toDataURL('image/png');

  // 再取一次真实后处理帧，看 mblur 是否被跳过
  const m = E.postMatsRef.mblur;
  return {
    urlDepth,
    depthTexExists: !!E.sceneRT.depthTexture,
    depthTexImage: E.sceneRT.depthTexture ? [E.sceneRT.depthTexture.image.width, E.sceneRT.depthTexture.image.height] : null,
    mblurActiveAfterSet: (() => { E.setMotionBlur(true); return E.mblurActive; })(),
    uMinPx: m.uniforms.uMinPx.value,
    uMaxPx: m.uniforms.uMaxPx.value,
    uStrength: m.uniforms.uStrength.value,
    camNear: C.near, camFar: C.far
  };
});
fs.writeFileSync('shots/mb_depth.png', Buffer.from(r.urlDepth.split(',')[1], 'base64'));
delete r.urlDepth;
console.log(JSON.stringify(r, null, 1));
await b.close();
