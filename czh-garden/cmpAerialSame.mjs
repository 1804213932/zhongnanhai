import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
for (const [preset, tag] of [['low','ap_low'],['ultra','ap_ultra']]) {
  const p = await b.newPage({ viewport: { width: 1000, height: 660 } });
  await p.addInitScript((pr) => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:pr,autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})), preset);
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const ENG=window.CZH.engine, E=ENG.E;
    ENG.renderFrame=function(){};
    window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
    const c=ENG.camera;
    // 复刻默认鸟瞰机位
    c.position.set(252, 670, 562); c.lookAt(0, 0, 200); c.updateMatrixWorld(true);
    ENG.renderer.render(ENG.scene, c);
    return { postActive: E.postActive, mblurActive: !!E.mblurActive };
  });
  console.log(tag, JSON.stringify(r));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `shots/${tag}.png` });
  await p.close();
}
await b.close();
