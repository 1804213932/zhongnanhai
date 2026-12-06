import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
await p.evaluate(() => { const mb = document.getElementById('minimap-box'); if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); } });
await p.waitForTimeout(600);
const out = await p.evaluate(async () => {
  const cv = document.getElementById('minimap-canvas');
  const g = cv.getContext('2d');
  function scan() {
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let warm = 0, blue = 0, purple = 0, white = 0, gold = 0;
    const hist = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i+1], bb = d[i+2];
      if (r > 150 && r - bb > 50) warm++;
      if (bb > 140 && bb - r > 60) blue++;
      if (bb > 120 && r > 90 && bb - gg > 40 && r - gg > 20) purple++;
      if (r > 240 && gg > 240 && bb > 240) white++;
      if (r > 230 && gg > 190 && bb < 120) gold++;
      const k = (r >> 4) + ',' + (gg >> 4) + ',' + (bb >> 4);
      hist.set(k, (hist.get(k) || 0) + 1);
    }
    const top = [...hist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    return { warm, blue, purple, white, gold, top };
  }
  document.getElementById('btn-mode-aerial').click();
  await new Promise(r => setTimeout(r, 450));
  const aerial = scan();
  document.getElementById('btn-mode-car').click();
  await new Promise(r => setTimeout(r, 600));
  const car = scan();
  document.getElementById('btn-mode-boat').click();
  await new Promise(r => setTimeout(r, 600));
  const boat = scan();
  return { aerial, car, boat, mode: window.__CZ_DEBUG.viewMode, route: window.__CZ_DEBUG.carState.route, lake: window.__CZ_DEBUG.boatState.lake };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
