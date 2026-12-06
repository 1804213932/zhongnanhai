import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 680 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
p.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0,300)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
const info = await p.evaluate(() => {
  document.querySelectorAll('.ui-chrome').forEach(e => e.style.setProperty('display','none','important'));
  ['boat-controls','car-controls','walk-controls','telemetry-container'].forEach(id=>{const e=document.getElementById(id); if(e){e.style.setProperty('display','none','important'); e.style.setProperty('visibility','hidden','important');}});
  const boot = document.getElementById('cz-boot'); if (boot) boot.remove();
  const eng = window.CZH.engine, cam = eng.camera, orig = eng.renderFrame;
  eng.renderFrame = function(){ if (window.__P){ cam.position.copy(window.__P); cam.quaternion.copy(window.__Q); cam.updateMatrixWorld(true);} orig.call(eng); };
  window.__aim = (px,py,pz,tx,ty,tz) => {
    const pos=new THREE.Vector3(px,py,pz), tgt=new THREE.Vector3(tx,ty,tz);
    const m=new THREE.Matrix4().lookAt(pos,tgt,new THREE.Vector3(0,1,0));
    window.__P=pos; window.__Q=new THREE.Quaternion().setFromRotationMatrix(m);
  };
  // 强制显示游船并停到湖面已知点
  const tb = window.CZH.engine.scene.getObjectByProperty('type','Group');
  return { ok: true };
});
// 通过 viewMode 切到 boat
await p.evaluate(() => {
  const bb = document.getElementById('btn-mode-boat'); if (bb) bb.click();
});
await p.waitForTimeout(2500);
const st = await p.evaluate(() => {
  const eng = window.CZH.engine;
  // 找 tourBoat：userData.noMerge 的 Group 且子节点数 > 10
  let boat = null;
  eng.scene.traverse(o => { if (!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length > 30) boat = o; });
  if (!boat) return { found: false };
  let tris = 0, meshes = 0;
  boat.traverse(o => { if (o.isMesh) { meshes++; const g=o.geometry; tris += g.index ? g.index.count/3 : g.attributes.position.count/3; } });
  const box = new THREE.Box3().setFromObject(boat);
  return { found: true, pos: [ +boat.position.x.toFixed(1), +boat.position.y.toFixed(2), +boat.position.z.toFixed(1)],
    meshes, tris: Math.round(tris),
    size: [ +(box.max.x-box.min.x).toFixed(2), +(box.max.y-box.min.y).toFixed(2), +(box.max.z-box.min.z).toFixed(2) ],
    yMin: +box.min.y.toFixed(2), yMax: +box.max.y.toFixed(2),
    visible: boat.visible };
});
console.log(JSON.stringify(st));
if (st.found) {
  const [bx,by,bz] = st.pos;
  await p.evaluate(({bx,bz}) => window.__aim(bx+16, 5.5, bz+11, bx, 1.6, bz), {bx,bz});
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'shots/boat_1.png' });
  console.log('shot boat_1');
  await p.evaluate(({bx,bz}) => window.__aim(bx+7.5, 2.0, bz+5.0, bx, 1.5, bz), {bx,bz});
  await p.waitForTimeout(1400);
  await p.screenshot({ path: 'shots/boat_2.png' });
  console.log('shot boat_2');
  await p.evaluate(({bx,bz}) => window.__aim(bx+3.0, 5.5, bz-1.0, bx, 1.2, bz), {bx,bz});
  await p.waitForTimeout(1400);
  await p.screenshot({ path: 'shots/boat_3.png' });
  console.log('shot boat_3');
}
await b.close();
