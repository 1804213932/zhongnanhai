import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.addInitScript(() => {
  window.__routeStrokes = [];
  const orig = CanvasRenderingContext2D.prototype.stroke;
  CanvasRenderingContext2D.prototype.stroke = function (...a) {
    try {
      if (this.canvas && this.canvas.id === 'minimap-canvas' && this.lineWidth >= 2.5) {
        if (window.__routeStrokes.length < 400) window.__routeStrokes.push(String(this.strokeStyle) + '@' + this.lineWidth.toFixed(1));
      }
    } catch (_) {}
    return orig.apply(this, a);
  };
});
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(3000);
await p.evaluate(() => { const mb = document.getElementById('minimap-box'); if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); } });
await p.waitForTimeout(1000);

for (const m of ['aerial', 'car', 'boat', 'car', 'aerial']) {
  await p.evaluate(() => { window.__routeStrokes.length = 0; });
  await p.click('#btn-mode-' + m);
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const s = window.__routeStrokes;
    const uniq = {};
    s.forEach(k => { uniq[k] = (uniq[k] || 0) + 1; });
    return { total: s.length, uniq, mode: window.__CZ_DEBUG.viewMode, fps: CZH.perf.fps };
  });
  console.log(m.padEnd(7), JSON.stringify(r));
}
await b.close();
