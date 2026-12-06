import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', e => console.log('ERR', e.message.slice(0, 120)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(3000);

const samples = [];
// 长跑：轮换档位 + 天气 + 昼夜，制造大量实时切换（最容易暴露泄漏）
const tiers = ['low', 'medium', 'high', 'ultra', 'medium'];
const weather = ['clear', 'rain', 'snow', 'autumn'];
const times = ['dawn', 'noon', 'dusk', 'night'];

const DURATION_MS = 150000;   // 2.5 分钟
const t0 = Date.now();
let round = 0;
while (Date.now() - t0 < DURATION_MS) {
  const tier = tiers[round % tiers.length];
  await p.evaluate((t) => {
    const r = window.CZH.engine.UI.setTier(t);
    return r;
  }, tier).catch(() => {});
  await p.waitForTimeout(300);
  await p.evaluate(() => { const b = document.querySelector('#cz-uw-ok'); if (b) b.click(); });
  await p.waitForTimeout(1800);

  // 切天气/昼夜（走原版按钮，制造场景更新与材质重建压力）
  const w = weather[round % weather.length];
  await p.evaluate((w) => {
    const btn = document.querySelector(`[data-weather="${w}"]`);
    if (btn) btn.click();
  }, w).catch(() => {});
  const tm = times[round % times.length];
  await p.evaluate((tm) => {
    const btn = document.querySelector(`[data-time="${tm}"]`);
    if (btn) btn.click();
  }, tm).catch(() => {});
  await p.waitForTimeout(1800);

  // 视角切换
  const modes = ['#btn-mode-aerial', '#btn-mode-walk', '#btn-mode-boat', '#btn-mode-car'];
  const m = modes[round % modes.length];
  await p.evaluate((m) => { const el = document.querySelector(m); if (el) el.click(); }, m).catch(() => {});
  await p.waitForTimeout(1500);

  const s = await p.evaluate(() => {
    const m = performance.memory;
    const info = window.CZH.engine.renderer.info;
    return {
      heapMB: m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : null,
      totalHeapMB: m ? +(m.totalJSHeapSize / 1048576).toFixed(1) : null,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
      programs: info.programs ? info.programs.length : null,
      calls: info.render.calls,
      tier: window.CZH.state.preset,
    };
  });
  samples.push({ t: Math.round((Date.now() - t0) / 1000), round, tier, weather: w, time: tm, mode: m, ...s });
  console.log(`t=${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s r=${round} ${tier.padEnd(6)} ${w.padEnd(5)} ${tm.padEnd(4)} heap=${s.heapMB}MB tex=${s.textures} geo=${s.geometries} prog=${s.programs}`);
  round++;
}

// 分析趋势
const first = samples.slice(0, 3);
const last = samples.slice(-3);
const avg = (a, k) => a.reduce((x, y) => x + (y[k] || 0), 0) / a.length;
console.log('\n=== 趋势（前3轮均值 → 后3轮均值）===');
for (const k of ['heapMB', 'textures', 'geometries', 'programs']) {
  const f = avg(first, k), l = avg(last, k);
  const delta = l - f;
  const pct = f ? ((delta / f) * 100).toFixed(1) : '0';
  console.log(`${k.padEnd(12)} ${f.toFixed(1).padStart(8)} → ${l.toFixed(1).padStart(8)}  Δ=${delta >= 0 ? '+' : ''}${delta.toFixed(1)} (${pct}%)`);
}

fs.mkdirSync('shots', { recursive: true });
fs.writeFileSync('shots/memtest.json', JSON.stringify({ samples, rounds: round }, null, 2));
console.log('\nrounds:', round, 'saved shots/memtest.json');
await b.close();