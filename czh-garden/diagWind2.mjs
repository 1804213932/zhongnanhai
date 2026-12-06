/* 直接检查风动着色器是否真的被注入到最终 program 里 */
import { chromium } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

const r = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const gl = eng.renderer.getContext();
  const prog = eng.renderer.info.programs || [];

  // 从已编译 program 的顶点着色器中查找注入标记
  let found = [];
  for (const pr of prog) {
    let vs = '';
    try { vs = gl.getShaderSource(pr.vertexShader ? pr.vertexShader : null) || ''; } catch (e) {}
    if (!vs) continue;
    if (vs.indexOf('wGust') >= 0) found.push({ id: pr.id, hasGust: true });
  }

  // 更可靠：直接看材质的 onBeforeCompile 是否被调用过
  // 抓取 veg 材质，检查 userData 标记与 uniform 引用
  const scene = eng.scene;
  const mats = new Set();
  scene.traverse((o) => {
    if (o.isMesh && o.userData && o.userData.kind === 'veg' && o.material) mats.add(o.material);
  });
  const matInfo = [];
  for (const m of mats) {
    matInfo.push({
      type: m.type,
      hasMap: !!m.map,
      windPatched: !!m.userData._windPatched,
      windAmp: m.userData._windCfg ? m.userData._windCfg.amp : null,
      hasOBCompile: typeof m.onBeforeCompile === 'function',
      program: m.program ? { id: m.program.id } : null,
      id: m.id,
    });
  }

  return {
    programCount: prog.length,
    programsWithGust: found.length,
    matInfo,
    uTime: +eng.E.windUniforms.uTime.value.toFixed(2),
    uAmp: eng.E.windUniforms.uWindAmp.value,
  };
});
console.log(JSON.stringify(r, null, 2));
await b.close();
