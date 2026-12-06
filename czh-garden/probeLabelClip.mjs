import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({viewport:{width:1600,height:900}})).newPage();
await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(9000);
const r = await p.evaluate(() => {
  const cv = document.getElementById('minimap-canvas');
  const W = cv.width, H = cv.height;
  const out = { W, H, lm: [] };
  const X0=-410,X1=410,Z0=-805,Z1=875;
  window.__CZ_DEBUG && void 0;
  // 复刻 worldToMap
  const w2m = (x,z)=>({mx:((x-X0)/(X1-X0))*W, my:((z-Z0)/(Z1-Z0))*H});
  // LANDMARKS 在闭包里，用 __CZ_DEBUG 是否暴露？没有。改从地图点阵推断不现实。
  // 直接用已知新华门坐标验证几何
  const p1 = w2m(0,778);
  out.xinhuamen = { mx:+p1.mx.toFixed(1), my:+p1.my.toFixed(1) };
  out.bottomMargin = +(H - p1.my).toFixed(1);
  return out;
});
console.log(JSON.stringify(r,null,1));
await b.close();
