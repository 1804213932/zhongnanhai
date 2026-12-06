import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });

for (const [preset, tag] of [['low','msaa_low'],['ultra','msaa_ultra']]) {
  const p = await b.newPage({ viewport: { width: 1000, height: 660 } });
  await p.addInitScript((pr) => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:pr,autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})), preset);
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(2500);
  await p.evaluate(() => {
    const s=document.createElement('style');
    s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot{display:none!important}`;
    document.head.appendChild(s);
    document.getElementById('btn-mode-aerial').click();
  });
  await p.waitForTimeout(1600);
  const info = await p.evaluate(() => {
    const ENG=window.CZH.engine, E=ENG.E;
    ENG.renderFrame=function(){};
    window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
    const c=ENG.camera;
    c.position.set(0, 300, 470); c.lookAt(0, 0, 120); c.updateMatrixWorld(true);
    ENG.renderer.render(ENG.scene, c);
    return { postActive: E.postActive, preset: window.CZH.state.preset,
      samples: ENG.renderer.capabilities.maxSamples || 0 };
  });
  console.log(tag, JSON.stringify(info));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `shots/${tag}.png` });
  await p.close();
}
await b.close();
