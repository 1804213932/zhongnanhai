import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 640 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(1000);
await p.evaluate(() => {
  const btn=[...document.querySelectorAll('button')].find(b=>/暂停/.test(b.textContent));
  if(btn) btn.click();
});
await p.waitForTimeout(600);
const r = await p.evaluate(() => {
  const ENG=window.CZH.engine;
  let car=null; ENG.scene.traverse(o=>{ if(!car && o.isGroup && o.children.filter(c=>c.isGroup).length>=4) car=o; });
  const R=ENG.renderer,S=ENG.scene,C=ENG.camera;
  ENG.renderFrame=function(){};
  // 把 M.dark 涂成品红，M.chrome 涂成亮绿，方便辨认
  car.children.forEach(c=>{
    if(!c.isMesh||!c.material||!c.material.color) return;
    const h=c.material.color.getHexString();
    if(h==='090a0c'){ c.material.color.setHex(0xff00ff); c.material.emissive.setHex(0x660066); c.material.emissiveIntensity=0.6; }
    if(h==='ccd2d9'){ c.material.color.setHex(0x00ff00); }
  });
  const yaw=car.rotation.y, cy=Math.cos(yaw), sy=Math.sin(yaw);
  const fx=-sy, fz=-cy, gy=car.position.y-0.02;
  C.position.set(car.position.x-fx*0.6, gy+1.55, car.position.z-fz*0.6);
  C.lookAt(car.position.x+fx*24, gy+1.55, car.position.z+fz*24);
  C.updateMatrixWorld(true);
  R.render(S,C);
  return R.domElement.toDataURL('image/png');
});
fs.writeFileSync('shots/iso_tint.png', Buffer.from(r.split(',')[1],'base64'));
console.log('done');
await b.close();
