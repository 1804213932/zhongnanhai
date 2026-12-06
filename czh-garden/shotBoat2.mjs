import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 980, height: 700 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
p.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0,300)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.evaluate(() => {
  document.querySelectorAll('.ui-chrome').forEach(e => e.style.setProperty('display','none','important'));
  ['boat-controls','car-controls','walk-controls','telemetry-container','minimap-box','btn-expand-minimap'].forEach(id=>{
    const e=document.getElementById(id); if(e){e.style.setProperty('display','none','important');}
  });
  const boot = document.getElementById('cz-boot'); if (boot) boot.remove();
  document.getElementById('btn-mode-boat').click();
});
await p.waitForTimeout(2000);
const st = await p.evaluate(() => {
  const eng = window.CZH.engine;
  let boat=null;
  eng.scene.traverse(o=>{ if(!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length>30) boat=o; });
  window.__boat = boat;
  // 冻结船的移动，便于稳定取景
  window.__frozen = boat.position.clone();
  return { pos:[+boat.position.x.toFixed(1),+boat.position.y.toFixed(2),+boat.position.z.toFixed(1)], vis:boat.visible };
});
console.log(JSON.stringify(st));
// 用 CDP 截图：先让页面渲染，再在 rAF 里覆盖相机后立刻截图不可行，
// 改为直接改 camera 且屏蔽 renderFrame 的相机覆盖
await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera;
  const orig = eng.renderFrame;
  // 在 renderFrame 之后立刻重设相机并再渲染一次
  eng.renderFrame = function(){
    orig.call(eng);
    if (window.__P) {
      cam.position.copy(window.__P);
      cam.quaternion.copy(window.__Q);
      cam.updateMatrixWorld(true);
      eng.renderer.render(eng.scene, cam);
    }
  };
  window.__aim = (px,py,pz,tx,ty,tz) => {
    const pos=new THREE.Vector3(px,py,pz), tgt=new THREE.Vector3(tx,ty,tz);
    const m=new THREE.Matrix4().lookAt(pos,tgt,new THREE.Vector3(0,1,0));
    window.__P=pos; window.__Q=new THREE.Quaternion().setFromRotationMatrix(m);
  };
});
const bp = await p.evaluate(() => ({x:window.__boat.position.x, y:window.__boat.position.y, z:window.__boat.position.z}));
// 机位：从右前方 45° 看全船
await p.evaluate(({x,y,z}) => window.__aim(x+13, y+6.0, z+13, x, y+1.0, z), bp);
await p.waitForTimeout(1200);
await p.screenshot({ path: 'shots/boat_a.png' });
console.log('shot boat_a');
// 正侧
await p.evaluate(({x,y,z}) => window.__aim(x+17, y+2.4, z+0.5, x, y+1.3, z), bp);
await p.waitForTimeout(1000);
await p.screenshot({ path: 'shots/boat_b.png' });
console.log('shot boat_b');
// 近景船首
await p.evaluate(({x,y,z}) => window.__aim(x+5.5, y+3.0, z-6.5, x, y+1.2, z-3), bp);
await p.waitForTimeout(1000);
await p.screenshot({ path: 'shots/boat_c.png' });
console.log('shot boat_c');
await b.close();
