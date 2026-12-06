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
await p.waitForTimeout(700);
const r = await p.evaluate(() => {
  const ENG=window.CZH.engine, E=ENG.E;
  let car=null; ENG.scene.traverse(o=>{ if(!car && o.isGroup && o.children.filter(c=>c.isGroup).length>=4) car=o; });
  const R=ENG.renderer,S=ENG.scene,C=ENG.camera;
  ENG.renderFrame=function(){};
  const place=()=>{
    const yaw=car.rotation.y, cy=Math.cos(yaw), sy=Math.sin(yaw);
    const fx=-sy, fz=-cy, gy=car.position.y-0.02;
    C.position.set(car.position.x-fx*0.6, gy+1.55, car.position.z-fz*0.6);
    C.lookAt(car.position.x+fx*24, gy+1.55, car.position.z+fz*24);
    C.updateMatrixWorld(true);
  };
  place();
  R.shadowMap.enabled = true;
  R.render(S,C); const withShadow = R.domElement.toDataURL('image/png');
  R.shadowMap.enabled = false;
  car.materialNeedsUpdate = true;
  S.traverse(o=>{ if(o.isMesh&&o.material){ o.material.needsUpdate=true; }});
  R.render(S,C); const noShadow = R.domElement.toDataURL('image/png');
  return { withShadow, noShadow };
});
fs.writeFileSync('shots/hs_with.png', Buffer.from(r.withShadow.split(',')[1],'base64'));
fs.writeFileSync('shots/hs_without.png', Buffer.from(r.noShadow.split(',')[1],'base64'));
const st = await p.evaluate(async ({a,b})=>{
  const load=(s)=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});
  const [ia,ib]=await Promise.all([load(a),load(b)]);
  const cv=document.createElement('canvas'); cv.width=ia.width; cv.height=ia.height;
  const cx=cv.getContext('2d',{willReadFrequently:true});
  cx.drawImage(ia,0,0); const A=cx.getImageData(0,0,cv.width,cv.height).data;
  cx.clearRect(0,0,cv.width,cv.height); cx.drawImage(ib,0,0); const B=cx.getImageData(0,0,cv.width,cv.height).data;
  // 只统计底部 30%
  const y0=Math.floor(cv.height*0.7); let d=0,n=0;
  for(let y=y0;y<cv.height;y++)for(let x=0;x<cv.width;x++){const i=(y*cv.width+x)*4;
    d+=Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2]);n++;}
  return { bottomDiff:+(d/n).toFixed(2) };
},{a:r.withShadow,b:r.noShadow});
console.log('SHADOW-TEST', JSON.stringify(st));
await b.close();
