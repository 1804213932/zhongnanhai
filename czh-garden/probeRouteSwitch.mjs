import { chromium } from 'playwright';
import fs from 'fs';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e)));
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
await p.evaluate(() => { const mb = document.getElementById('minimap-box'); if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); } });
await p.click('#btn-mode-car');
await p.waitForTimeout(1200);

const results = [];
for (const r of ['all', 'nanhai', 'zhonghai', 'west']) {
  await p.click('#btn-car-route-' + r);
  await p.waitForTimeout(2500);
  const r2 = await p.evaluate(() => {
    const cv = document.getElementById('minimap-canvas');
    const g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let blue = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 140 && d[i + 2] - d[i] > 60) blue++;
    return { blue, route: window.__CZ_DEBUG.carState.route, url: cv.toDataURL('image/png') };
  });
  fs.writeFileSync(`shots/mini-route-${r}.png`, Buffer.from(r2.url.split(',')[1], 'base64'));
  results.push({ req: r, route: r2.route, blue: r2.blue });
  console.log(JSON.stringify(results[results.length - 1]));
}
console.log('ERRS', errs.slice(0, 5));
await b.close();
