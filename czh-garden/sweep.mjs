import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);
fs.mkdirSync('shots/sw', { recursive: true });

await p.evaluate(() => { window.CZH.engine.UI.setTier('ultra'); });
await p.waitForTimeout(400);
await p.click('#cz-uw-ok').catch(() => {});
await p.waitForTimeout(3000);

const combos = [
  [0.55, 0.55], [0.70, 0.40], [0.78, 0.32], [0.85, 0.26], [0.90, 0.20],
];
for (const [th, st] of combos) {
  await p.evaluate(({ th, st }) => {
    const E = window.CZH.engine.E;
    // 直接改 uniform，避免重建材质
    const mats = E.postMatsRef;
    if (!mats) return;
    mats.bright.uniforms.uThreshold.value = th;
    mats.comp.uniforms.uBloom.value = st;
  }, { th, st });
  await p.waitForTimeout(1200);
  const tag = `th${th}-st${st}`;
  await p.screenshot({ path: `shots/sw/${tag}.png`, timeout: 90000 });
  console.log('shot', tag);
}
await b.close();