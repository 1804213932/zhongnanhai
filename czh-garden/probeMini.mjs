import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({viewport:{width:1280,height:800}})).newPage();
await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(9000);
const r = await p.evaluate(async () => {
  const mb = document.getElementById('minimap-box');
  mb.classList.remove('hidden'); mb.classList.add('flex');
  await new Promise(r=>setTimeout(r,300));
  const out = { offsetParentNull: mb.offsetParent === null, offsetWidth: mb.offsetWidth, rectW: mb.getBoundingClientRect().width, pos: getComputedStyle(mb).position };
  const cv = document.getElementById('minimap-canvas'); const g = cv.getContext('2d');
  function stats(){ const d=g.getImageData(0,0,cv.width,cv.height).data; let warm=0, ring=0, opaque=0;
    for(let i=0;i<d.length;i+=4){ if(d[i+3]>8)opaque++; const rb=d[i]-d[i+2];
      if(d[i]>150&&d[i+1]<110&&d[i+2]<80)warm++; if(d[i]>150&&rb>50)ring++; }
    return {warm,ring,opaque}; }
  document.getElementById('btn-mode-aerial').click(); await new Promise(r=>setTimeout(r,400));
  out.aerial = stats();
  document.getElementById('btn-mode-car').click(); await new Promise(r=>setTimeout(r,600));
  out.car = stats();
  document.getElementById('btn-mode-boat').click(); await new Promise(r=>setTimeout(r,600));
  out.boat = stats();
  return out;
});
console.log(JSON.stringify(r,null,1));
await b.close();
