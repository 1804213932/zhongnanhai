import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const file = process.argv[2] || 'src.html';
const tag = process.argv[3] || 'baseline';
const url = 'file:///' + path.resolve(file).replace(/\\/g, '/');

const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=d3d11',
    '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization',
    '--disable-frame-rate-limit',
    '--disable-gpu-vsync',
  ],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto(url, { waitUntil: 'load', timeout: 120000 });
// wait for scene to be ready
await page.waitForFunction(() => {
  const c = document.querySelector('#canvas-container canvas');
  return !!c && window.__CZH_READY === true;
}, { timeout: 180000 }).catch(() => {});

await page.waitForTimeout(4000);

const probe = await page.evaluate(async () => {
  const r = window.__CZH_PROBE ? window.__CZH_PROBE() : null;
  return r;
});

// measure fps over 6 seconds
const fps = await page.evaluate(async () => {
  if (window.__CZH_MEASURE) return await window.__CZH_MEASURE(6000);
  return new Promise((res) => {
    let n = 0; const t0 = performance.now();
    function loop() {
      n++;
      if (performance.now() - t0 < 6000) requestAnimationFrame(loop);
      else res({ frames: n, ms: performance.now() - t0, fps: (n * 1000) / (performance.now() - t0) });
    }
    requestAnimationFrame(loop);
  });
});

fs.mkdirSync('shots', { recursive: true });
console.log(JSON.stringify({ tag, probe, fps, logs: logs.slice(0, 40) }, null, 2));

if (!process.env.NOSHOT) {
  try {
    await page.screenshot({ path: path.resolve(`shots/${tag}.png`), timeout: 120000, animations: 'disabled' });
    console.log('shot ok');
  } catch (e) {
    console.log('shot failed:', e.message);
  }
}
await browser.close();