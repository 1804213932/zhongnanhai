/* 用与运行期一致的算法复算车行路线，并校验贴路/入水。 */
import { catmullRom, polylineCurve, chaikinClosed } from './curveKit.mjs';
import { ROADS, isWater } from './routeGeom.mjs';

const SEG = {};
function regCurved(name, pts) {
  const c = catmullRom(pts, false, 'centripetal', 0.35);  // addCurvedGardenPath
  SEG[name] = { get: (t) => c.getPoint(t), length: c.getLength() };
}
function regStraight(name, pts) {
  // registerStraightSeg: catmullrom tension 0.5, 非闭合
  const c = catmullRom(pts, false, 'catmullrom', 0.5);
  SEG[name] = { get: (t) => c.getPoint(t), length: c.getLength() };
}

regCurved('westMain', ROADS.A_西岸主线);
regCurved('jilingWest', ROADS.B_集灵囿西环);
regCurved('nanhaiDike', ROADS.C_南海北堤);
regCurved('wugongLink', ROADS.D_蜈蚣桥东引);
regCurved('yingtaiApproach', ROADS.E_瀛台桥北引);
regCurved('eastMain', ROADS.F_东岸主线);
regStraight('bridgeJinao', ROADS.I_金鳌玉蝀桥);
regStraight('bridgeWugong', ROADS.J_蜈蚣桥);
regStraight('bridgeYingtai', ROADS.K_瀛台桥);

/* 稠密路面采样（1m 步长），用于测量车到「真实路面中心线」的距离。
   注意：不能拿 ROADS 的控制点折线当参照——control polygon 在急弯处
   与 centripetal 样条相差可达十余米，会误判成「偏离路面」。 */
const ROAD_PTS = [];
for (const name of Object.keys(SEG)) {
  const s = SEG[name];
  const n = Math.max(40, Math.ceil(s.length / 1.0));
  for (let i = 0; i <= n; i++) ROAD_PTS.push(s.get(i / n));
}
function distToCenter(x, z) {
  let best = Infinity;
  for (let i = 0; i < ROAD_PTS.length; i++) {
    const p = ROAD_PTS[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const STEP = 2.2;
/* 方向完全由 fromT → toT 决定：绝不交换参数、绝不额外 reverse。
   （旧版交换参数后再 reverse:true，等于「先去再回」，把环线拧成了 8 字。） */
function segArc(name, fromT, toT) {
  const s = SEG[name];
  if (!s) { console.log('  !! 缺少路段 ' + name); return []; }
  const span = Math.abs(toT - fromT) * s.length;
  const n = Math.max(4, Math.ceil(span / STEP));
  const out = [];
  for (let i = 0; i <= n; i++) {
    out.push(s.get(fromT + ((toT - fromT) * i) / n));
  }
  return out;
}
function joinArcs(list) {
  const out = [];
  list.forEach((arc) => arc.forEach((p, i) => {
    if (i === 0 && out.length) {
      const q = out[out.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.30) return;
    }
    out.push(p);
  }));
  // 闭合：尾点若已在起点附近就交给闭环自己接
  while (out.length > 4) {
    const a = out[0], b = out[out.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.5) out.pop(); else break;
  }
  return out;
}
function nearestT(name, x, z) {
  const s = SEG[name];
  let bt = 0, bd = Infinity;
  for (let i = 0; i <= 500; i++) {
    const p = s.get(i / 500);
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < bd) { bd = d; bt = i / 500; }
  }
  return bt;
}

const J = {
  WAB: [-291.84, 170.71], SAB: [-55, -710], BC: [-265, 165],
  CJ: [217, 148], DF: [335, 110], FI: [373, -758], AI: [87, -758],
};
const T = {
  westMain_JAB: nearestT('westMain', ...J.WAB),
  westMain_JSAB: nearestT('westMain', ...J.SAB),
  westMain_JAI: nearestT('westMain', ...J.AI),
  jilingWest_JSAB: nearestT('jilingWest', ...J.SAB),
  jilingWest_JAB: nearestT('jilingWest', ...J.WAB),
  jilingWest_JBC: nearestT('jilingWest', ...J.BC),
  nanhaiDike_JBC: nearestT('nanhaiDike', ...J.BC),
  nanhaiDike_JCJ: nearestT('nanhaiDike', ...J.CJ),
  eastMain_JDF: nearestT('eastMain', ...J.DF),
  eastMain_JFI: nearestT('eastMain', ...J.FI),
  wugongLink_JCJ: nearestT('wugongLink', ...J.CJ),
  wugongLink_JDF: nearestT('wugongLink', ...J.DF),
};
console.log('路口参数:');
for (const [k, v] of Object.entries(T)) console.log(`  ${k.padEnd(18)} = ${v.toFixed(4)}`);

const ROUTES = {};

/* ① 全园环绕：新华门 → 东岸北上 → 金鳌玉蝀桥 → 西岸内线南下 → 中海北口
   → 集灵囿西环北上 → 西岸路口 → 西岸北上 → 新华门 */
ROUTES.all = joinArcs([
  segArc('eastMain', 0, T.eastMain_JFI),
  segArc('bridgeJinao', 1, 0),
  segArc('westMain', T.westMain_JAI, T.westMain_JSAB),
  segArc('jilingWest', T.jilingWest_JSAB, T.jilingWest_JAB),
  segArc('westMain', T.westMain_JAB, 0),
]);

/* ② 南海环绕：南海一周（东岸 → 蜈蚣桥 → 南海北堤 → 西岸 → 新华门） */
ROUTES.nanhai = joinArcs([
  segArc('eastMain', 0, T.eastMain_JDF),
  segArc('wugongLink', T.wugongLink_JDF, T.wugongLink_JCJ),
  segArc('bridgeWugong', 1, 0),
  segArc('nanhaiDike', T.nanhaiDike_JCJ, T.nanhaiDike_JBC),
  segArc('jilingWest', T.jilingWest_JBC, T.jilingWest_JAB),
  segArc('westMain', T.westMain_JAB, 0),
]);

/* ③ 中海环绕：中海一周（西岸内线 → 北堤 → 蜈蚣桥 → 东岸 → 金鳌玉蝀桥） */
ROUTES.zhonghai = joinArcs([
  segArc('westMain', T.westMain_JSAB, T.westMain_JAB),
  segArc('jilingWest', T.jilingWest_JAB, 1),
  segArc('nanhaiDike', T.nanhaiDike_JBC, T.nanhaiDike_JCJ),
  segArc('bridgeWugong', 0, 1),
  segArc('wugongLink', T.wugongLink_JCJ, T.wugongLink_JDF),
  segArc('eastMain', T.eastMain_JDF, T.eastMain_JFI),
  segArc('bridgeJinao', 1, 0),
  segArc('westMain', T.westMain_JAI, T.westMain_JSAB),
]);

/* ④ 中海西部环绕：西岸内线 + 集灵囿外环构成的西侧小环（不跨桥） */
ROUTES.west = joinArcs([
  segArc('westMain', T.westMain_JSAB, T.westMain_JAB),
  segArc('jilingWest', T.jilingWest_JAB, T.jilingWest_JSAB),
]);

console.log('\n===== 拼接结果校验（折线 + Chaikin 平滑） =====');
for (const [k, pts] of Object.entries(ROUTES)) {
  const sm = chaikinClosed(pts, 2);
  const c = polylineCurve(sm);
  const N = 5000;
  let maxD = 0, maxAt = null, water = 0;
  for (let i = 0; i < N; i++) {
    const [x, z] = c.getPointAt(i / N);
    const d = distToCenter(x, z);
    if (d > maxD) { maxD = d; maxAt = { x: +x.toFixed(1), z: +z.toFixed(1) }; }
    if (isWater(x, z)) water++;
  }
  const tag = maxD > 2.6 ? '  <== 出路面' : (water > 0 ? '  <== 入水' : '  OK');
  console.log(`${k.padEnd(9)} 采样 ${String(pts.length).padStart(5)} 点  平滑后 ${String(sm.length).padStart(5)} 点  最大偏离中心线 ${maxD.toFixed(2).padStart(5)}m @ ${JSON.stringify(maxAt).padEnd(30)} 入水 ${water}/${N}  周长 ${c.getLength().toFixed(0)}m${tag}`);
}
