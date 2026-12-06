import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 560 } });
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
await p.evaluate(() => {
  const ENG=window.CZH.engine;
  let car=null; ENG.scene.traverse(o=>{ if(!car && o.isGroup && o.children.filter(c=>c.isGroup).length>=4) car=o; });
  window.__CAR=car; window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
  ENG.renderFrame=function(){};
});

async function cap(tag, hideColors) {
  return await p.evaluate(({tag, hideColors}) => {
    const car=window.__CAR, R=window.__R, S=window.__S, C=window.__C;
    // 复原 hood 相机
    const yaw=car.rotation.y, cy=Math.cos(yaw), sy=Math.sin(yaw);
    const fx=-sy, fz=-cy, gy=car.position.y-0.02;
    C.position.set(car.position.x-fx*0.6, gy+1.55, car.position.z-fz*0.6);
    C.lookAt(car.position.x+fx*24, gy+1.55, car.position.z+fz*24);
    C.updateMatrixWorld(true);
    // 按颜色隐藏
    car.children.forEach(c => {
      if (!c.isMesh) return;
      const hex = c.material.color ? c.material.color.getHexString() : '';
      c.visible = !(hideColors || []).includes(hex);
    });
    R.render(S, C);
    return R.domElement.toDataURL('image/png');
  }, {tag, hideColors});
}

const all = await cap('all', []);
const noDark = await cap('noDark', ['090a0c']);
const noPaint = await cap('noPaint', ['141a1e']);
const noChrome = await cap('noChrome', ['ccd2d9']);
fs.writeFileSync('shots/iso_all.png', Buffer.from(all.split(',')[1],'base64'));
fs.writeFileSync('shots/iso_noDark.png', Buffer.from(noDark.split(',')[1],'base64'));
fs.writeFileSync('shots/iso_noPaint.png', Buffer.from(noPaint.split(',')[1],'base64'));
fs.writeFileSync('shots/iso_noChrome.png', Buffer.from(noChrome.split(',')[1],'base64'));

const st = await p.evaluate(async ({a,b,c,d}) => {
  const load=(s)=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});
  const [ia,ib,ic,id]=await Promise.all([load(a),load(b),load(c),load(d)]);
  const cv=document.createElement('canvas'); cv.width=ia.width; cv.height=ia.height;
  const cx=cv.getContext('2d',{willReadFrequently:true});
  const get=(img)=>{cx.clearRect(0,0,cv.width,cv.height);cx.drawImage(img,0,0);
    return cx.getImageData(0,0,cv.width,cv.height).data;};
  const A=get(ia), B=get(ib), Cc=get(ic), D=get(id);
  // 只看画面底部 40% 区域（条纹所在）
  const y0 = Math.floor(cv.height*0.62);
  const region=(X)=>{let s=0,n=0;for(let y=y0;y<cv.height;y++)for(let x=0;x<cv.width;x++){
    const i=(y*cv.width+x)*4; s+=X[i]+X[i+1]+X[i+2]; n++;}return s/n;};
  const diffRegion=(X,Y)=>{let s=0,n=0;for(let y=y0;y<cv.height;y++)for(let x=0;x<cv.width;x++){
    const i=(y*cv.width+x)*4; s+=Math.abs(X[i]-Y[i])+Math.abs(X[i+1]-Y[i+1])+Math.abs(X[i+2]-Y[i+2]); n++;}return s/n;};
  return { allAvg:+region(A).toFixed(2), noDarkDiff:+diffRegion(A,B).toFixed(2),
           noPaintDiff:+diffRegion(A,Cc).toFixed(2), noChromeDiff:+diffRegion(A,D).toFixed(2),
           regionY0: y0, h: cv.height };
}, {a:all,b:noDark,c:noPaint,d:noChrome});
console.log(JSON.stringify(st));
await b.close();
