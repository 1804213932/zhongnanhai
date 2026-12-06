import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
const out = await p.evaluate(() => {
  const D = window.__CZ_DEBUG;
  const segs = D.roadSeg;
  // 把每条道路中心线密集采样成点云
  const cloud = [];
  for (const [name, s] of Object.entries(segs)) {
    const n = Math.max(40, Math.ceil(s.length / 1.0));
    for (let i = 0; i <= n; i++) {
      const q = s.curve.getPointAt(i / n);
      cloud.push({ x: q.x, z: q.z, name, hw: s.width / 2 });
    }
  }
  const res = {};
  for (const [k, curve] of Object.entries(D.carCurves)) {
    const N = 1400;
    let worst = 0, worstAt = null, off = 0;
    const hist = { lt3: 0, lt6: 0, lt10: 0, gt10: 0 };
    const badSamples = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const q = curve.getPointAt(t);
      let best = Infinity, bestName = null, bestHw = 0;
      for (const c of cloud) {
        const dx = q.x - c.x, dz = q.z - c.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bestName = c.name; bestHw = c.hw; }
      }
      const dist = Math.sqrt(best);
      // 「在路上」= 距中心线不超过半路宽 + 0.6m 容差
      const tol = bestHw + 0.6;
      const excess = dist - tol;
      if (excess > 0) off++;
      if (dist < 3) hist.lt3++; else if (dist < 6) hist.lt6++; else if (dist < 10) hist.lt10++; else hist.gt10++;
      if (excess > worst) { worst = excess; worstAt = { t: +t.toFixed(4), x: +q.x.toFixed(1), z: +q.z.toFixed(1), road: bestName, dist: +dist.toFixed(2), hw: bestHw }; }
      if (excess > 3 && badSamples.length < 12) badSamples.push({ t: +t.toFixed(3), x: +q.x.toFixed(1), z: +q.z.toFixed(1), road: bestName, d: +dist.toFixed(2) });
    }
    res[k] = { len: Math.round(curve.getLength()), offSamples: off, of: N + 1, worstExcess: +worst.toFixed(2), worstAt, hist, badSamples };
  }
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
