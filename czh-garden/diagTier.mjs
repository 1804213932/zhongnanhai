import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
const r1 = await p.evaluate(() => ({
  device: window.CZH.device, guess: window.CZH.guessTier(),
  preset: window.CZH.state.preset, auto: window.CZH.autoOptimize, dyn: window.CZH.state.dynamicResolution,
  scale: window.CZH.state.config.renderScale,
  override: window.CZH.engine.E.scaleOverride, steps: window.CZH.engine.E.step,
  pixelRatio: window.CZH.engine.E ? window.CZH.engine.renderer.getPixelRatio() : null,
  panels: ['perf-panel', 'control-panel'].map(id => { const e = document.getElementById(id); return { id, exists: !!e, disp: e ? getComputedStyle(e).display : null }; }),
  uiKeys: Object.keys(window.CZH.engine.UI || {}),
}));
console.log('AFTER READY\n' + JSON.stringify(r1, null, 2));
await p.waitForTimeout(8000);
const r2 = await p.evaluate(() => ({
  override: window.CZH.engine.E.scaleOverride, steps: window.CZH.engine.E.step,
  scale: window.CZH.state.config.renderScale,
  pixelRatio: window.CZH.engine.renderer.getPixelRatio(),
  shadowSize: window.CZH.state.config.shadows.mapSize,
  refl: window.CZH.state.config.water.reflection,
  logs: window.__CZH_LOGS || null,
}));
console.log('AFTER 8s\n' + JSON.stringify(r2, null, 2));
console.log('ERRS', errs.slice(0, 5));
await b.close();