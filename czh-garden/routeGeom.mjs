/* 复用的路线几何工具：与 src.html 中的多边形 / 道路控制点同源。
   仅用于离线校验，不参与打包。 */

export const BEIHAI = [[88,-870],[372,-870],[364,-750],[98,-750]];
export const ZHONGHAI = [[105,-762],[355,-762],[360,-680],[335,-560],[332,-512],[312,-496],[285,-488],[254,-486],[228,-480],[216,-468],[211,-450],[210,-425],[212,-398],[218,-380],[232,-367],[254,-360],[282,-358],[298,-358],[302,-372],[312,-372],[316,-355],[336,-352],[340,-180],[315,-50],[295,110],[268,200],[235,225],[215,195],[235,105],[220,65],[135,95],[35,145],[-60,195],[-105,125],[-40,-15],[-30,-170],[-45,-280],[-20,-395],[-5,-495],[40,-595],[85,-700]];
export const NANHAI = [[-200,252],[-65,275],[-12,275],[22,275],[80,285],[175,295],[235,250],[265,245],[288,315],[292,415],[282,480],[292,525],[288,605],[250,668],[168,700],[65,706],[-75,706],[-208,690],[-308,628],[-346,518],[-348,410],[-316,305],[-264,265]];
export const YINGTAI = [[-36,376],[46,376],[58,412],[56,462],[38,498],[-28,498],[-46,462],[-46,412]];
export const DONG8 = [[145,108],[218,92],[228,178],[165,205]];

/* 权威道路中心线（与 src.html addCurvedGardenPath / createArchBridge 完全一致） */
export const ROADS = {
  A_西岸主线: [[0,726],[-125,724],[-255,696],[-346,618],[-368,480],[-366,330],[-302,185],[-238,95],[-185,10],[-135,-110],[-106,-205],[-102,-280],[-75,-420],[-65,-560],[-55,-710],[-10,-758],[87,-758]],
  B_集灵囿西环: [[-55,-710],[-145,-755],[-250,-785],[-345,-760],[-345,-580],[-335,-410],[-338,-210],[-338,-40],[-334,95],[-312,175],[-265,165]],
  C_南海北堤: [[-265,165],[-165,192],[-75,216],[5,242],[95,234],[145,185],[160,162],[190,154],[217,148]],
  D_蜈蚣桥东引: [[299,148],[318,150],[328,132],[335,110]],
  E_瀛台桥北引: [[5,242],[5,272]],
  F_东岸主线: [[0,725],[135,718],[265,712],[338,650],[335,480],[324,320],[305,215],[335,110],[355,-40],[360,-160],[355,-310],[355,-455],[376,-575],[378,-685],[373,-758]],
  G_瀛台东环: [[5,380],[17,386],[26,398],[25,417],[24,442],[22,466],[12,482],[5,492]],
  H_瀛台西环: [[5,380],[-12,386],[-20,402],[-18,424],[-16,446],[-12,480],[5,492]],
  I_金鳌玉蝀桥: [[87,-758],[373,-758]],
  J_蜈蚣桥: [[217,148],[299,148]],
  K_瀛台桥: [[5,272],[5,380]],
  L_万善殿引路: [[355,-408],[334,-405],[312,-404],[292,-405],[274,-412],[266,-420]],
  M_西苑门道: [[360,-160],[392.5,-160]],
  N_勤政殿堤: [[116,166],[164,166]],
};

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi + 1e-9) + xi)) inside = !inside;
  }
  return inside;
}

export function isWater(x, z) {
  // 与 src.html isWaterPoint() 完全一致：桥梁与堤道视为可通行陆地
  if (z >= -768 && z <= -748 && x >= 85 && x <= 375) return false;
  if (z >= 140 && z <= 156 && x >= 215 && x <= 302) return false;
  if (z >= 158 && z <= 174 && x >= 120 && x <= 162) return false;
  if (x >= -2 && x <= 12 && z >= 272 && z <= 380) return false;
  if (x >= 162 && x <= 218 && z >= -433 && z <= -417) return false;
  if (pointInPoly(x, z, YINGTAI)) return false;
  if (pointInPoly(x, z, DONG8)) return false;
  return pointInPoly(x, z, ZHONGHAI) || pointInPoly(x, z, NANHAI) || pointInPoly(x, z, BEIHAI);
}

export function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const L2 = vx * vx + vz * vz;
  let t = L2 > 1e-12 ? (wx * vx + wz * vz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

export function distToRoads(x, z) {
  let best = Infinity, tag = '';
  for (const k of Object.keys(ROADS)) {
    const pts = ROADS[k];
    for (let i = 0; i < pts.length - 1; i++) {
      const d = segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < best) { best = d; tag = k; }
    }
  }
  return { d: best, tag };
}

/* 距最近水岸的有符号距离：>0 在水里，<0 在岸上 */
export function shoreMargin(x, z) {
  const polys = [ZHONGHAI, NANHAI, BEIHAI, YINGTAI, DONG8];
  let best = Infinity;
  for (const poly of polys)
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const d = segDist(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
      if (d < best) best = d;
    }
  return isWater(x, z) ? best : -best;
}

/* 复刻 THREE.CatmullRomCurve3(closed, 'catmullrom', tension).getPoint(t) */
export function makeCurve(pts, closed, tension) {
  const l = pts.length;
  function poly(a, b, c, d) {
    const t0 = tension * (c - a), t1 = tension * (d - b);
    return { c0: b, c1: t0, c2: -3 * b + 3 * c - 2 * t0 - t1, c3: 2 * b - 2 * c + t0 + t1 };
  }
  return function getPoint(t) {
    const p = (l - (closed ? 0 : 1)) * t;
    let i = Math.floor(p), w = p - i;
    if (closed) i += i > 0 ? 0 : (Math.floor(Math.abs(i) / l) + 1) * l;
    else if (w === 0 && i === l - 1) { i = l - 2; w = 1; }
    const p0 = pts[(i - 1 + l) % l], p1 = pts[i % l], p2 = pts[(i + 1) % l], p3 = pts[(i + 2) % l];
    const fx = poly(p0[0], p1[0], p2[0], p3[0]);
    const fz = poly(p0[1], p1[1], p2[1], p3[1]);
    const ev = (f, u) => f.c0 + f.c1 * u + f.c2 * u * u + f.c3 * u * u * u;
    return [ev(fx, w), ev(fz, w)];
  };
}

export function reportCar(name, routes, tol = 3.0) {
  console.log(`\n===== ${name} =====`);
  for (const [k, pts] of Object.entries(routes)) {
    const g = makeCurve(pts, true, 0.08);
    const N = 4000;
    let maxD = 0, maxAt = null, waterHits = 0, len = 0;
    let prev = g(0);
    const bad = [];
    for (let i = 0; i < N; i++) {
      const [x, z] = g(i / N);
      const r = distToRoads(x, z);
      if (r.d > maxD) { maxD = r.d; maxAt = { x: +x.toFixed(1), z: +z.toFixed(1), near: r.tag }; }
      if (r.d > tol) bad.push([+x.toFixed(1), +z.toFixed(1), +r.d.toFixed(1)]);
      if (isWater(x, z)) waterHits++;
      const p2 = g((i + 1) / N);
      len += Math.hypot(p2[0] - x, p2[1] - z);
    }
    const flag = maxD > tol ? '  <== 偏离' : (waterHits > 0 ? '  <== 入水' : '  OK');
    console.log(`${k.padEnd(9)} 最大偏离 ${maxD.toFixed(2).padStart(5)}m @ ${JSON.stringify(maxAt).padEnd(46)} 入水 ${String(waterHits).padStart(3)}  周长 ${len.toFixed(0)}m${flag}`);
    if (bad.length && bad.length < 40) console.log(`          超标点 ${bad.length} 个: ${JSON.stringify(bad)}`);
    else if (bad.length) console.log(`          超标点 ${bad.length} 个（略）`);
  }
}

export function reportBoat(name, routes, minMargin = 8) {
  console.log(`\n===== ${name} =====`);
  for (const [k, pts] of Object.entries(routes)) {
    const g = makeCurve(pts, true, 0.35);
    const N = 3000;
    let minM = Infinity, minAt = null, land = 0, len = 0, prev = g(0);
    const tight = [];
    for (let i = 0; i < N; i++) {
      const [x, z] = g(i / N);
      const m = shoreMargin(x, z);
      if (m < minM) { minM = m; minAt = { x: +x.toFixed(1), z: +z.toFixed(1) }; }
      if (m < minMargin) tight.push([+x.toFixed(1), +z.toFixed(1), +m.toFixed(1)]);
      if (m <= 0) land++;
      const p2 = g((i + 1) / N);
      len += Math.hypot(p2[0] - x, p2[1] - z);
    }
    const flag = land > 0 ? '  <== 上岸' : (minM < minMargin ? '  <== 太贴岸' : '  OK');
    console.log(`${k.padEnd(13)} 最小岸距 ${minM.toFixed(2).padStart(6)}m @ ${JSON.stringify(minAt).padEnd(30)} 上岸 ${String(land).padStart(3)}/${N}  周长 ${len.toFixed(0)}m${flag}`);
    if (tight.length && tight.length < 40) console.log(`          贴岸点 ${tight.length} 个: ${JSON.stringify(tight)}`);
    else if (tight.length) console.log(`          贴岸点 ${tight.length} 个（略）`);
  }
}
