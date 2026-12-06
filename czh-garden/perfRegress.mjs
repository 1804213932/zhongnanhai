import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({viewport:{width:1600,height:900}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(FILE,{waitUntil:'domcontentloaded',timeout:60000}); await p.waitForTimeout(10000);
for (const preset of ['low','medium','high','ultra']) {
  // 通过真实的画质面板点击切档（与用户操作完全一致）
  const tierRes = await p.evaluate((ps) => {
    document.getElementById('btn-quality-top').click();
    const btn = document.querySelector('#cz-quality-sheet .cz-tier[data-tier="' + ps + '"]');
    if (!btn) return 'no-button';
    btn.click();
    const close = document.querySelector('#cz-quality-sheet .cz-sheet-close, #cz-quality-sheet [data-close]');
    if (close) close.click();
    return CZH.state.preset;
  }, preset);
  console.log('  setTier(' + preset + ') ->', tierRes);
  await p.waitForTimeout(4500);
  const r = await p.evaluate(()=>{
    const perf = CZH.perf;
    const sArr = (perf.samples || []).slice(-150);
    const ms = sArr.map((x) => (x && (x.ms || x.dt)) || 0).filter((v) => v > 0);
    ms.sort((a, b) => a - b);
    const p95 = ms.length ? ms[Math.floor(ms.length * 0.95)] : 0;
    return {
      preset: CZH.state.preset,
      fps: +perf.fps.toFixed(1),
      avg: +perf.avgMs.toFixed(1),
      p95: +p95.toFixed(1),
      onePct: +perf.onePctLow.toFixed(1),
      draws: perf.drawCalls,
      tris: perf.triangles,
      scale: +perf.renderScale.toFixed(2),
      mem: Math.round((performance.memory ? performance.memory.usedJSHeapSize : 0) / 1048576)
    };
  });
  console.log(`${preset.padEnd(7)} → preset=${String(r.preset).padEnd(7)} fps=${String(r.fps).padStart(5)} avg=${String(r.avg).padStart(5)}ms p95=${String(r.p95).padStart(5)}ms 1%=${String(r.onePct).padStart(5)} draws=${String(r.draws).padStart(4)} tris=${(r.tris/1e6).toFixed(2)}M scale=${r.scale} heap=${r.mem}MB`);
}
console.log('errors:', errs.length, errs.slice(0,2));

/* 音乐播放态复测：四轨合成器每秒会排若干音符到音频图上，
   必须确认它不会把主线程拖出 60fps（音频调度若写在 rAF 里就会）。 */
{
  const q = await p.evaluate(async () => {
    if (window.MUSIC) { window.MUSIC.play(); }
    if (window.AUDIO && typeof window.AUDIO.setEnabled === 'function') window.AUDIO.setEnabled(true);
    await new Promise((r) => setTimeout(r, 6000));
    const perf = CZH.perf;
    const sArr = (perf.samples || []).slice(-150);
    const ms = sArr.map((x) => (x && (x.ms || x.dt)) || 0).filter((v) => v > 0).sort((a, b) => a - b);
    return {
      fps: +perf.fps.toFixed(1), avg: +perf.avgMs.toFixed(1),
      p95: +(ms.length ? ms[Math.floor(ms.length * 0.95)] : 0).toFixed(1),
      music: window.MUSIC ? window.MUSIC.isPlaying() : null,
      track: window.MUSIC ? window.MUSIC.current().title : null,
      duck: window.AUDIO ? window.AUDIO.debug().duck : null,
      heap: Math.round((performance.memory ? performance.memory.usedJSHeapSize : 0) / 1048576)
    };
  });
  console.log(`音乐播放中 → fps=${q.fps} avg=${q.avg}ms p95=${q.p95}ms playing=${q.music} track=${q.track} duck=${q.duck} heap=${q.heap}MB`);
}
await b.close();
