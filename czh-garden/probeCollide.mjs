import { catmullRom } from './curveKit.mjs';
import { ROADS } from './routeGeom.mjs';
const jw = catmullRom(ROADS.B_集灵囿西环, false, 'centripetal', 0.35);
console.log('集灵囿西环 起点段（是否与内红墙北端 z=-750 相交）：');
for (let t=0; t<=0.12; t+=0.01){
  const [x,z]=jw.getPoint(t);
  if (x > -170 && x < -110) console.log(`  t=${t.toFixed(2)} (${x.toFixed(1)}, ${z.toFixed(1)})  x=-135 处路面 z 范围 [${(z-2.6).toFixed(1)}, ${(z+2.6).toFixed(1)}]`);
}
// 精确求 x=-135 时的 z
let best=null;
for (let t=0;t<=0.2;t+=0.0005){ const [x,z]=jw.getPoint(t); if(best===null||Math.abs(x+135)<Math.abs(best[0]+135)) best=[x,z,t]; }
console.log(`\n最接近 x=-135 的路面中心: x=${best[0].toFixed(2)} z=${best[1].toFixed(2)} (t=${best[2].toFixed(3)})`);
console.log(`路面半宽 2.6 → 路幅 z ∈ [${(best[1]-2.6).toFixed(1)}, ${(best[1]+2.6).toFixed(1)}]`);
console.log(`内红墙北段 实际 z ∈ [-750.0, -490.0] → 墙体端头落在路面内? ${-750 > best[1]-2.6 && -750 < best[1]+2.6}`);
