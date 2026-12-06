/* 忠实复刻 three.js 的 CatmullRomCurve3（closed / curveType / tension 全支持），
   并提供「折线曲线」构建器（用于车行路线，保证 100% 贴合路面）。
   仅用于离线校验，不参与打包。 */

/* ---------------- three.js CatmullRomCurve3 ---------------- */
function CubicPoly() {
  let c0 = 0, c1 = 0, c2 = 0, c3 = 0;
  return {
    init(x0, x1, t0, t1) {
      c0 = x0; c1 = t0;
      c2 = -3 * x0 + 3 * x1 - 2 * t0 - t1;
      c3 = 2 * x0 - 2 * x1 + t0 + t1;
    },
    initNonuniformCatmullRom(x0, x1, x2, x3, dt0, dt1, dt2) {
      let t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
      let t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
      t1 *= dt1;
      t2 *= dt1;
      this.init(x1, x2, t1, t2);
    },
    initCatmullRom(x0, x1, x2, x3, tension) {
      this.init(x1, x2, tension * (x2 - x0), tension * (x3 - x1));
    },
    calc(t) {
      const t2 = t * t, t3 = t2 * t;
      return c0 + c1 * t + c2 * t2 + c3 * t3;
    },
  };
}

export function catmullRom(pts, closed, curveType, tension) {
  const points = pts.map((p) => (Array.isArray(p) ? { x: p[0], z: p[1] } : p));
  const l = points.length;
  const px = CubicPoly(), pz = CubicPoly();

  function getPoint(t) {
    const p = (l - (closed ? 0 : 1)) * t;
    let intPoint = Math.floor(p);
    let weight = p - intPoint;
    if (closed) {
      intPoint += intPoint > 0 ? 0 : (Math.floor(Math.abs(intPoint) / l) + 1) * l;
    } else if (weight === 0 && intPoint === l - 1) {
      intPoint = l - 2; weight = 1;
    }
    let p0, p3;
    if (closed || intPoint > 0) {
      p0 = points[(intPoint - 1 + l) % l];
    } else {
      p0 = { x: 2 * points[0].x - points[1].x, z: 2 * points[0].z - points[1].z };
    }
    const p1 = points[intPoint % l];
    const p2 = points[(intPoint + 1) % l];
    if (closed || intPoint + 2 < l) {
      p3 = points[(intPoint + 2) % l];
    } else {
      p3 = { x: 2 * points[l - 1].x - points[l - 2].x, z: 2 * points[l - 1].z - points[l - 2].z };
    }

    if (curveType === 'catmullrom') {
      px.initCatmullRom(p0.x, p1.x, p2.x, p3.x, tension);
      pz.initCatmullRom(p0.z, p1.z, p2.z, p3.z, tension);
    } else {
      const pow = curveType === 'chordal' ? 0.5 : 0.25;
      const d2 = (a, b) => (a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z);
      let dt0 = Math.pow(d2(p0, p1), pow);
      let dt1 = Math.pow(d2(p1, p2), pow);
      let dt2 = Math.pow(d2(p2, p3), pow);
      if (dt1 < 1e-4) dt1 = 1.0;
      if (dt0 < 1e-4) dt0 = dt1;
      if (dt2 < 1e-4) dt2 = dt1;
      px.initNonuniformCatmullRom(p0.x, p1.x, p2.x, p3.x, dt0, dt1, dt2);
      pz.initNonuniformCatmullRom(p0.z, p1.z, p2.z, p3.z, dt0, dt1, dt2);
    }
    return [px.calc(weight), pz.calc(weight)];
  }

  /* 弧长表（复刻 Curve.getLengths） */
  const divisions = 200;
  const lengths = [0];
  let sum = 0, last = getPoint(0);
  for (let i = 1; i <= divisions; i++) {
    const cur = getPoint(i / divisions);
    sum += Math.hypot(cur[0] - last[0], cur[1] - last[1]);
    lengths.push(sum);
    last = cur;
  }
  const total = sum;
  if (total > 0) for (let i = 1; i <= divisions; i++) lengths[i] /= total;

  function getUtoTmapping(u) {
    let lo = 0, hi = divisions;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const cmp = lengths[mid] - u;
      if (cmp < 0) lo = mid + 1;
      else if (cmp > 0) hi = mid - 1;
      else { hi = mid; break; }
    }
    const i = hi;
    if (lengths[i] === u) return i / divisions;
    const lenBefore = lengths[i], lenAfter = lengths[i + 1];
    return (i + (u - lenBefore) / (lenAfter - lenBefore)) / divisions;
  }

  return {
    getPoint,
    getLength: () => total,
    getLengths: () => lengths.slice(),
    getPointAt(u) { return getPoint(getUtoTmapping(Math.min(1, Math.max(0, u)))); },
    getTangentAt(u) {
      const e = 0.0006, t2 = Math.min(1, Math.max(0, u));
      const a = getPoint(getUtoTmapping(Math.max(0, t2 - e)));
      const b = getPoint(getUtoTmapping(Math.min(1, t2 + e)));
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const n = Math.hypot(dx, dz) || 1;
      return [dx / n, dz / n];
    },
  };
}

/* ---------------- 折线曲线（车行路线专用） ---------------- */
/* 车必须严格贴着 addCurvedGardenPath 铺出的路面走。
   把路面样条按 2.2m 采成折线后，再走一遍 Chaikin 平滑（只用于抹掉路口
   的硬折角，整体仍在原折线的凸包内，偏移 < 0.5m），最后做精确弧长参数化。
   相比「再套一层 CatmullRom」，折线不会在急弯处过冲（overshoot）。 */
export function chaikinClosed(pts, passes) {
  let p = pts.slice();
  for (let k = 0; k < passes; k++) {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    p = out;
  }
  return p;
}

export function polylineCurve(pts) {
  const p = pts.slice();
  // 去掉过近的重复点，避免除零
  const clean = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const q = clean[clean.length - 1];
    if (Math.hypot(p[i][0] - q[0], p[i][1] - q[1]) > 0.02) clean.push(p[i]);
  }
  const n = clean.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    cum[i] = cum[i - 1] + Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]);
  }
  const total = cum[n - 1];

  function at(dist) {
    let d = ((dist % total) + total) % total;
    let lo = 0, hi = n - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const seg = cum[hi] - cum[lo] || 1;
    const w = (d - cum[lo]) / seg;
    return [clean[lo][0] + (clean[hi][0] - clean[lo][0]) * w,
            clean[lo][1] + (clean[hi][1] - clean[lo][1]) * w];
  }
  return {
    points: clean,
    getLength: () => total,
    getPointAt(u) { return at(u * total); },
    getTangentAt(u) {
      const e = 0.9;
      const a = at(u * total - e), b = at(u * total + e);
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const m = Math.hypot(dx, dz) || 1;
      return [dx / m, dz / m];
    },
  };
}
