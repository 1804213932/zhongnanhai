import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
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

/* 1) 检查水面材质的 shader 源码里是否真的含反射采样 */
const shaderInfo = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const E = eng.E;
  const wm = E.waterMeshes && E.waterMeshes[0];
  if (!wm) return { err: 'no water mesh' };
  const m = wm.material;
  return {
    fragHasReflection: /texture2D\(\s*uReflection/.test(m.fragmentShader),
    fragHasVReflUv: /vReflUv/.test(m.fragmentShader),
    vertHasTexMatrix: /uTexMatrix/.test(m.vertexShader),
    vertHasVReflUv: /vReflUv/.test(m.vertexShader),
    uniformsKeys: Object.keys(m.uniforms),
    // 运行期 program 是否真的把这些 uniform 编进去了
    progOk: !!m.program,
    fragSnippet: m.fragmentShader.indexOf('uReflection') >= 0
      ? m.fragmentShader.slice(m.fragmentShader.indexOf('uReflection') - 120, m.fragmentShader.indexOf('uReflection') + 500)
      : null
  };
});
console.log('shader:', JSON.stringify(shaderInfo, null, 2).slice(0, 2500));

/* 2) 用 MeshBasicMaterial 直接把反射贴图铺到水面上，
      这样能直观确认 uTexMatrix 计算是否正确、贴图内容是否对齐 */
const aligned = await p.evaluate(async () => {
  const eng = window.CZH.engine;
  const r = eng.renderer, scene = eng.scene, E = eng.E;
  const wu = eng.waterUniforms;

  // 造一个与水面同形的 mesh，但用最简单的 shader 直接显示 uTexMatrix 采样结果
  const wm = E.waterMeshes[0];
  const geo = wm.geometry.clone();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uReflection: wu.uReflection,
      uTexMatrix: wu.uTexMatrix
    },
    vertexShader: `
      uniform mat4 uTexMatrix;
      varying vec4 vReflUv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vReflUv = uTexMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uReflection;
      varying vec4 vReflUv;
      void main() {
        if (vReflUv.w <= 0.0001) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; } // 红：w 无效
        vec2 uv = vReflUv.xy / vReflUv.w;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.0, 0.0, 1.0, 1.0); return;  // 蓝：UV 越界
        }
        gl_FragColor = vec4(texture2D(uReflection, uv).rgb, 1.0);
      }
    `,
    side: THREE.DoubleSide
  });
  const probe = new THREE.Mesh(geo, mat);
  probe.position.copy(wm.position);
  probe.rotation.copy(wm.rotation);
  probe.scale.copy(wm.scale);
  probe.position.y += 0.02;   // 抬高一点点，盖住原水面
  probe.renderOrder = 999;
  probe.userData.isWater = true;   // 反射通道要排除
  scene.add(probe);

  // 顺手统计 uv 分布
  const posAttr = geo.attributes.position;
  const m4 = wu.uTexMatrix.value;
  let outW = 0, outUV = 0, ok = 0;
  const v = new THREE.Vector3();
  const rot = wm.rotation, sc = wm.scale, po = wm.position;
  const mm = new THREE.Matrix4().compose(po, new THREE.Quaternion().setFromEuler(rot), sc);
  for (let i = 0; i < posAttr.count; i += Math.max(1, Math.floor(posAttr.count / 200))) {
    v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mm);
    const p4 = new THREE.Vector4(v.x, v.y, v.z, 1).applyMatrix4(m4);
    if (p4.w <= 0.0001) { outW++; continue; }
    const ux = p4.x / p4.w, uy = p4.y / p4.w;
    if (ux < 0 || ux > 1 || uy < 0 || uy > 1) outUV++;
    else ok++;
  }

  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  return { probeAdded: true, samples: { ok, outUV, outW }, texMatW: m4.elements.slice(12, 16).map(x => +x.toFixed(1)) };
});
console.log('probe:', JSON.stringify(aligned, null, 2));

await p.waitForTimeout(800);
await p.screenshot({ path: 'shots/v_probe_aligned.png' });
console.log('saved v_probe_aligned.png');
await b.close();
