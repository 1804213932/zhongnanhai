import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
const out = await p.evaluate(() => {
  const D = window.__CZ_DEBUG;
  const res = {};
  for (const [k, c] of Object.entries(D.carCurves)) {
    const bad = [];
    const n = 260;
    let nanCount = 0;
    for (let i = 0; i <= n; i++) {
      const q = c.getPointAt(i / n);
      if (!q || !isFinite(q.x) || !isFinite(q.y) || !isFinite(q.z)) { nanCount++; if (bad.length < 4) bad.push([i, i / n, q ? [q.x, q.y, q.z] : null]); }
    }
    // also check pts array shape
    const arr = c.points || c.getPoints ? (c.points) : null;
    res[k] = {
      nanCount,
      bad,
      len: c.getLength(),
      nPts: c.points ? c.points.length : null,
      sample0: c.getPointAt(0),
      sample025: c.getPointAt(0.25),
      sample05: c.getPointAt(0.5),
      sample1: c.getPointAt(1),
      firstPts: c.points ? c.points.slice(0, 3) : null,
    };
  }
  return res;
});
console.log(JSON.stringify(out, null, 1).slice(0, 4000));
await b.close();
