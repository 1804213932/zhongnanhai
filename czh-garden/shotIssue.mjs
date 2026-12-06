import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-aerial').click();
});
await p.waitForTimeout(1800);
await p.evaluate(() => {
  const ENG = window.CZH.engine; ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
});

async function shot(name, pos, look, fov) {
  await p.evaluate(({pos,look,fov}) => {
    const c = window.__C;
    c.position.set(pos[0],pos[1],pos[2]); c.lookAt(look[0],look[1],look[2]);
    c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {pos,look,fov});
  await p.waitForTimeout(300);
  await p.screenshot({ path: `shots/q_${name}.png` });
  await sharp(`shots/q_${name}.png`).resize({width:1200}).jpeg({quality:85,mozjpeg:true}).toFile(`shots/q_${name}.jpg`);
  console.log('shot', name);
}

// 低视点看地面草与树
await shot('g1', [-150, 1.6, 470], [-100, 0.2, 420], 60);
await shot('g2', [-60, 1.6, 560], [-10, 0.2, 520], 60);
await shot('g3', [120, 1.6, 300], [170, 0.2, 340], 60);
// 中景看树材质差异
await shot('t1', [-40, 12, 560], [60, 6, 460], 55);
await shot('t2', [180, 10, 360], [80, 5, 430], 55);

await b.close();
