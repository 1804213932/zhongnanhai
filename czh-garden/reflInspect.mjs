import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', m => { const t = m.text(); if (t.includes('ERROR') || t.includes('shader')) console.log('C:', t.slice(0, 500)); });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.evaluate(() => window.CZH.engine.UI.setTier('ultra'));
await p.waitForTimeout(500);
await p.evaluate(() => { const b = document.querySelector('#cz-uw-ok'); if (b) b.click(); });
await p.waitForTimeout(2500);

const info = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const scene = eng.scene;
  const wu = eng.waterUniforms;
  // 找出所有使用 waterMat / ShaderMaterial 且含 uUseReflection 的材质
  const mats = [];
  const seen = new Set();
  scene.traverse(o => {
    if (!o.material) return;
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    arr.forEach(m => {
      if (!m || seen.has(m.uuid)) return;
      seen.add(m.uuid);
      if (m.uniforms && m.uniforms.uUseReflection !== undefined) {
        mats.push({
          name: m.name || m.type, uuid: m.uuid.slice(0, 8),
          useRefl: m.uniforms.uUseReflection.value,
          strength: m.uniforms.uReflectionStrength ? m.uniforms.uReflectionStrength.value : null,
          hasTex: !!(m.uniforms.uReflection && m.uniforms.uReflection.value),
          texIsRT: !!(m.uniforms.uReflection && m.uniforms.uReflection.value && m.uniforms.uReflection.value.isTexture),
          sameAsEng: m.uniforms === wu,
          progId: m.program ? m.program.id : null,
          needsUpdate: m.needsUpdate,
        });
      }
    });
  });
  // 检查 program 里的 uniform 是否真的被 shader 使用
  let progUniforms = null;
  if (eng.renderer.info.programs) {
    progUniforms = eng.renderer.info.programs.length;
  }
  return { matCount: mats.length, mats, progCount: progUniforms, wuUse: wu.uUseReflection ? wu.uUseReflection.value : 'none' };
});
console.log(JSON.stringify(info, null, 2));
await b.close();