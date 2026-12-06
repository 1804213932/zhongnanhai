import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);
const r = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  window.__E = E;
  return {
    hasE: !!E,
    keys: E ? Object.keys(E).filter(k => /post|mblur|RT|render|Camera/i.test(k)) : [],
    postActive: E && E.postActive,
    postReady: E && E.postReady,
    setMotionBlur: E && typeof E.setMotionBlur,
    mblurActive: E && !!E.mblurActive,
    hasMblurMat: !!(E && E.postMatsRef && E.postMatsRef.mblur),
    hasDepthTex: !!(E && E.sceneRT && E.sceneRT.depthTexture),
    hasMblurRT: !!(E && E.mblurRT)
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
