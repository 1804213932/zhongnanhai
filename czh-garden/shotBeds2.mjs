import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 760 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  document.querySelectorAll('.ui-chrome').forEach(e => e.style.setProperty('display','none','important'));
  const boot = document.getElementById('cz-boot'); if (boot) boot.remove();
  const eng = window.CZH.engine, cam = eng.camera, orig = eng.renderFrame;
  eng.renderFrame = function(){ if (window.__P){ cam.position.copy(window.__P); cam.quaternion.copy(window.__Q); cam.updateMatrixWorld(true);} orig.call(eng); };
  window.__aim = (px,py,pz,tx,ty,tz) => {
    const pos=new THREE.Vector3(px,py,pz), tgt=new THREE.Vector3(tx,ty,tz);
    const m=new THREE.Matrix4().lookAt(pos,tgt,new THREE.Vector3(0,1,0));
    window.__P=pos; window.__Q=new THREE.Quaternion().setFromRotationMatrix(m);
  };
});
const t = await p.evaluate(() => {
  const beds=(window.CZH.engine.VEG.beds||[]).filter(b=>b.r>1).sort((a,b)=>b.r-a.r)[0];
  return {x:beds.x, z:beds.z, r:beds.r};
});
console.log('bed', JSON.stringify(t));
// 1) 俯视全景（相机在坛心正上方 14m 垂直向下）
await p.evaluate(({x,z,r}) => window.__aim(x, r*2.0, z+0.01, x, 0.7, z), t);
await p.waitForTimeout(1500);
await p.screenshot({ path: 'shots/bed_top.png' });
console.log('shot bed_top');
// 2) 站坛中央 5m 高，看向坛边（看植株之间的空隙）
await p.evaluate(({x,z}) => window.__aim(x, 5.0, z, x+3.5, 0.5, z), t);
await p.waitForTimeout(1400);
await p.screenshot({ path: 'shots/bed_inside.png' });
console.log('shot bed_inside');
// 3) 贴地 1.2m 平视花头
await p.evaluate(({x,z}) => window.__aim(x-1.0, 1.2, z-1.0, x+2.0, 0.65, z+2.0), t);
await p.waitForTimeout(1400);
await p.screenshot({ path: 'shots/bed_eye.png' });
console.log('shot bed_eye');
await b.close();
