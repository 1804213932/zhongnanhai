import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
const out = await p.evaluate(() => {
  // 1) 控制点折线 vs 真样条 的最大偏差（判断底图是否真的会错位）
  const segs = window.__CZ_DEBUG.roadSeg;
  const devs = [];
  for (const [name, s] of Object.entries(segs)) {
    if (!s.points || s.points.length < 3 || !s.curve) continue;
    let worst = 0;
    const n = Math.max(60, Math.ceil(s.length / 4));
    for (let i = 0; i <= n; i++) {
      const q = s.curve.getPointAt(i / n);
      // 到控制点折线的最短距离
      let best = Infinity;
      for (let k = 0; k < s.points.length - 1; k++) {
        const [x1, z1] = s.points[k], [x2, z2] = s.points[k + 1];
        const dx = x2 - x1, dz = z2 - z1;
        const L2 = dx * dx + dz * dz;
        let t = L2 > 0 ? ((q.x - x1) * dx + (q.z - z1) * dz) / L2 : 0;
        t = Math.max(0, Math.min(1, t));
        const px = x1 + dx * t, pz = z1 + dz * t;
        best = Math.min(best, Math.hypot(q.x - px, q.z - pz));
      }
      if (best > worst) worst = best;
    }
    devs.push({ name, maxDev: +worst.toFixed(2), nPts: s.points.length });
  }
  devs.sort((a, b) => b.maxDev - a.maxDev);

  // 2) 沿车行路线采样，检查静态底图上该处是否是米色路面
  const cv = document.getElementById('minimap-canvas');
  const g = cv.getContext('2d');
  // 先切到无路线模式再取静态底图不可行 —— 直接用 __CZ_DEBUG + 手算 map 坐标判断
  return { devs, worst: devs[0] };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
