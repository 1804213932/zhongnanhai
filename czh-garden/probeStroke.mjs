import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE:' + m.text()); });
await p.addInitScript(() => {
  window.__strokeLog = [];
  const orig = CanvasRenderingContext2D.prototype.stroke;
  CanvasRenderingContext2D.prototype.stroke = function (...a) {
    try {
      const cv = this.canvas;
      if (cv && cv.id === 'minimap-canvas') {
        // 只记录宽描边（路线相关）
        if (this.lineWidth >= 2.5) window.__strokeLog.push({ w: this.lineWidth, a: this.globalAlpha, c: this.strokeStyle });
      }
    } catch (_) {}
    return orig.apply(this, a);
  };
  const origMove = CanvasRenderingContext2D.prototype.moveTo;
  CanvasRenderingContext2D.prototype.moveTo = function (x, y) {
    try { if (this.canvas && this.canvas.id === 'minimap-canvas' && (!isFinite(x) || !isFinite(y))) window.__strokeLog.push({ nanMove: [x, y] }); } catch (_) {}
    return origMove.call(this, x, y);
  };
});
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
await p.evaluate(() => { const mb = document.getElementById('minimap-box'); if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); } });
await p.waitForTimeout(400);

for (const m of ['aerial', 'car', 'boat']) {
  await p.evaluate(() => { window.__strokeLog.length = 0; });
  await p.click('#btn-mode-' + m);
  await p.waitForTimeout(700);
  const r = await p.evaluate(() => {
    const log = window.__strokeLog.slice();
    const fps = window.CZH && CZH.perf ? CZH.perf.fps : null;
    return { n: log.length, sample: log.slice(0, 8), fps };
  });
  console.log(m, JSON.stringify(r));
}
console.log('ERRS', errs.slice(0, 6));
await b.close();
