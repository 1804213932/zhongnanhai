import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args: ['--use-gl=angle','--enable-unsafe-swiftshader'] });
const p = await (await b.newContext()).newPage();
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(9000);
const r = await p.evaluate(() => {
  const D = window.__CZ_DEBUG;
  const out = { T: {}, near: {} };
  // 打印 eastMain 末端采样与 bridgeJinao 采样
  const seg = D.roadSeg;
  const em = seg.eastMain, bj = seg.bridgeJinao;
  out.eastMainTail = [0.96,0.98,0.99,1].map(t => { const q = em.curve.getPoint(t); return [+q.x.toFixed(2), +q.z.toFixed(2)]; });
  out.bridgeEnds = [0,0.25,0.5,0.75,1].map(t => { const q = bj.curve.getPoint(t); return [+q.x.toFixed(2), +q.z.toFixed(2)]; });
  // 全园环绕在 x>340 段的点
  const c = D.carCurves.all;
  const N = 900; const bad = [];
  for (let i=0;i<N;i++){ const q=c.getPointAt(i/N); const bl=D.checkBlocked(q.x,q.z); if(bl && bl!=='太液池水域') bad.push([+q.x.toFixed(1),+q.z.toFixed(1),bl]); }
  out.badAll = bad.slice(0,10); out.badAllN = bad.length;
  const w = D.carCurves.west; const badW=[];
  for (let i=0;i<N;i++){ const q=w.getPointAt(i/N); const bl=D.checkBlocked(q.x,q.z); if(bl&&bl!=='太液池水域') badW.push([+q.x.toFixed(1),+q.z.toFixed(1),bl]); }
  out.badWest = badW.slice(0,10); out.badWestN = badW.length;
  // 原始折线（未平滑）里的极值
  out.ptsAllTail = D.carRoutesPts.all.slice(-8);
  out.ptsWestTail = D.carRoutesPts.west.slice(-8);
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
