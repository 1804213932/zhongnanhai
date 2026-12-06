import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
for (const preset of ['low','medium','high','ultra']) {
  const p = await b.newPage({ viewport: { width: 700, height: 480 } });
  await p.addInitScript((pr) => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:pr,autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})), preset);
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(1800);
  const r = await p.evaluate(() => {
    const E = window.CZH.engine.E;
    return { postActive: E.postActive, mblurActive: !!E.mblurActive,
      cfgMB: !!(window.CZH.state.config.post && window.CZH.state.config.post.motionBlur),
      strength: E.postMatsRef && E.postMatsRef.mblur ? +E.postMatsRef.mblur.uniforms.uStrength.value.toFixed(2) : null };
  });
  console.log(preset.padEnd(7), JSON.stringify(r));
  await p.close();
}
await b.close();
