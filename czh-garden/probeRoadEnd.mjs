import { catmullRom } from './curveKit.mjs';
import { ROADS } from './routeGeom.mjs';
const em = catmullRom(ROADS.F_东岸主线, false, 'centripetal', 0.35);
console.log('eastMain 末端采样 (t, x, z, 距桥中心 z=-758 的偏移):');
[0.90,0.94,0.96,0.97,0.98,0.99,0.995,0.999,1].forEach(t=>{
  const [x,z]=em.getPoint(t);
  console.log(`  t=${String(t).padEnd(6)} (${x.toFixed(2)}, ${z.toFixed(2)})  偏移 ${(z+758).toFixed(2)}m`);
});
console.log('\nwestMain 起点附近（集灵囿北段内红墙 x=-133.9,z=-750.4）:');
const wm = catmullRom(ROADS.A_西岸主线, false, 'centripetal', 0.35);
for (let i=0;i<=10;i++){ const t=i/10*0.12; const [x,z]=wm.getPoint(t); console.log(`  t=${t.toFixed(3)} (${x.toFixed(1)}, ${z.toFixed(1)})`); }
console.log('\n集灵囿西环 北段:');
const jw = catmullRom(ROADS.B_集灵囿西环, false, 'centripetal', 0.35);
for (let i=0;i<=10;i++){ const t=i/10; const [x,z]=jw.getPoint(t); console.log(`  t=${t.toFixed(2)} (${x.toFixed(1)}, ${z.toFixed(1)})`); }
