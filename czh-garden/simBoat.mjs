import { catmullRom } from './curveKit.mjs';
import { shoreMargin, isWater, DONG8, YINGTAI, pointInPoly } from './routeGeom.mjs';

/* 关键障碍：水心榭石台+引桥 x162..218 z-433..-417；东八所岛 */
function obstacles(x, z) {
  const hits = [];
  if (x >= 158 && x <= 222 && z >= -437 && z <= -413) hits.push('水心榭');
  if (pointInPoly(x, z, DONG8)) hits.push('东八所');
  if (pointInPoly(x, z, YINGTAI)) hits.push('瀛台');
  return hits;
}

const LOOP = [
  // 北端：贴北岸但留足余量
  [155,-722],[245,-734],[320,-700],
  // 东岸南下
  [330,-600],[318,-548],[300,-518],[268,-500],
  // 绕万善殿半岛西侧（同时避开水心榭）
  [170,-465],[140,-425],[145,-390],[175,-358],
  // 出湾后沿东岸
  [230,-335],[285,-310],[310,-280],[305,-150],[295,-40],[285,40],
  // 南端收口
  [252,42],[180,50],[95,45],[30,28],[-20,6],
  // 西岸北上
  [-20,-70],[-12,-150],[-15,-250],[-5,-350],[5,-450],
  // 西北角回接
  [40,-540],[80,-620],[100,-680],[125,-720],
];

const c = catmullRom(LOOP, true, 'catmullrom', 0.35);
const N = 4000;
let minM = Infinity, minAt = null, land = 0, obs = [], len = 0;
let prev = c.getPointAt(0);
for (let i = 0; i < N; i++) {
  const [x, z] = c.getPointAt(i / N);
  const m = shoreMargin(x, z);
  if (m < minM) { minM = m; minAt = { x: +x.toFixed(1), z: +z.toFixed(1) }; }
  if (m <= 0) land++;
  const o = obstacles(x, z);
  if (o.length) obs.push({ x: +x.toFixed(0), z: +z.toFixed(0), o: o.join('/'), m: +m.toFixed(1) });
  const p2 = c.getPointAt((i + 1) / N);
  len += Math.hypot(p2[0] - x, p2[1] - z);
  prev = p2;
}
console.log(`中海环游：周长 ${len.toFixed(0)}m  最小岸距 ${minM.toFixed(2)}m @ ${JSON.stringify(minAt)}  上岸 ${land}/${N}  障碍命中 ${obs.length}`);
if (obs.length) {
  const uniq = [];
  obs.forEach(o => { if (!uniq.some(u => u.o === o.o && Math.abs(u.x - o.x) < 12 && Math.abs(u.z - o.z) < 12)) uniq.push(o); });
  console.log('  障碍命中点:', JSON.stringify(uniq.slice(0, 20)));
}

/* 逐点岸距表，便于微调 */
console.log('\n逐点岸距（<12m 标红）：');
LOOP.forEach(([x, z], i) => {
  const m = shoreMargin(x, z);
  const o = obstacles(x, z);
  console.log(`  ${String(i).padStart(2)} (${String(x).padStart(5)},${String(z).padStart(5)}) 岸距 ${m.toFixed(1).padStart(6)}${m < 12 ? '  <<' : ''}${o.length ? '  障碍:' + o.join('/') : ''}`);
});
