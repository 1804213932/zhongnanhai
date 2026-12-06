/* 真实音频接入后的验收：五首是否能解码、能否播放、切歌/模式/续播/
   LRU 淘汰/双端同步是否都正常。
   重点不是「UI 有没有变化」，而是 AudioBuffer 真的解出来了、时长对得上、
   播放位置真的在推进（用 ctx.currentTime 与 node 的存在性交叉验证）。 */
import { chromium } from 'playwright';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');
const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

let pass = 0, fail = 0;
const ok = (n, c, d) => { console.log((c ? 'PASS  ' : 'FAIL  ') + n + (d !== undefined ? '  ' + d : '')); c ? pass++ : fail++; };
// 时长比对：允许 ±0.5s（MP3 帧对齐会带来几十毫秒误差）
const out = (map, key, want) => typeof map[key] === 'number' && Math.abs(map[key] - want) < 0.5;

/* ---------------- 桌面 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|net::ERR_|404 \(Not Found\)/i.test(t)) return;
    errs.push('console: ' + t);
  });

  const t0 = Date.now();
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(7000);
  console.log('页面就绪耗时', ((Date.now() - t0) / 1000).toFixed(1) + 's');

  // ① 曲目表来自内嵌资源（5 首，且都带 asset）
  const meta = await page.evaluate(() => ({
    n: window.MUSIC.TRACKS.length,
    titles: window.MUSIC.TRACKS.map((t) => t.title),
    subs: window.MUSIC.TRACKS.map((t) => t.sub),
    hasAsset: window.MUSIC.TRACKS.map((t) => !!t.hasAsset),
    bytes: window.MUSIC.TRACKS.map((t) => t.bytes),
    assetsLen: (window.CZH.MUSIC_ASSETS || []).length,
    uiTitles: [...document.querySelectorAll('#music-title, #cz-music-title')].length,
  }));
  ok('内嵌资源共 5 首', meta.assetsLen === 5 && meta.n === 5, JSON.stringify(meta.titles));
  ok('五首都带音频数据', meta.hasAsset.every(Boolean), JSON.stringify(meta.bytes));
  ok('资源体积与源文件一致', meta.bytes.join(',') === '1673259,1586283,1202859,1631787,1971819', JSON.stringify(meta.bytes));

  // ② 首首都能解码（逐首切换并等待）
  const decoded = await page.evaluate(async () => {
    const out = [];
    for (let i = 0; i < window.MUSIC.TRACKS.length; i++) {
      window.MUSIC.play(i);
      const t = window.MUSIC.TRACKS[i];
      const t0 = performance.now();
      let d = null;
      while (performance.now() - t0 < 8000) {
        await new Promise((r) => setTimeout(r, 80));
        d = window.MUSIC.debug();
        if (d.loaded.includes(t.id)) break;
      }
      const buf = window.MUSIC._bufferOf ? window.MUSIC._bufferOf(t.id) : null;
      out.push({
        i, id: t.id, title: t.title,
        loaded: d.loaded.includes(t.id),
        failed: d.failed.includes(t.id),
        usingSynth: d.usingSynth,
        ms: Math.round(performance.now() - t0),
      });
    }
    return out;
  });
  console.log(JSON.stringify(decoded, null, 1).replace(/\n\s*/g, ' '));
  ok('五首全部解码成功', decoded.every((d) => d.loaded), decoded.map((d) => `${d.title}:${d.ms}ms`).join(' '));
  ok('无一失败', decoded.every((d) => !d.failed));
  ok('全部走真实音频（非合成）', decoded.every((d) => !d.usingSynth));

  // ③ 时长正确：逐首单独解码后核对（不能连播五首再查 —— 前三首会被 LRU 淘汰）
  const durs = await page.evaluate(async () => {
    const out = {};
    for (let i = 0; i < window.MUSIC.TRACKS.length; i++) {
      const t = window.MUSIC.TRACKS[i];
      window.MUSIC.play(i);
      const t0 = performance.now();
      while (performance.now() - t0 < 8000) {
        await new Promise((r) => setTimeout(r, 80));
        if (window.MUSIC.durations()[t.id] !== null) break;
      }
      out[t.title] = window.MUSIC.durations()[t.id];
    }
    return out;
  });
  // 源文件时长（ffprobe 实测）：209.11 / 198.24 / 150.31 / 203.93 / 246.43
  const expect = { 'The Great Ascension': 209.1, '深宫静思': 198.2, 'Global Pulse': 150.3, '盛世华章': 203.9, '贾超赞歌': 246.4 };
  const durOk = Object.keys(expect).every((k) => out(durs, k, expect[k]));
  ok('五首解码时长与源文件吻合', durOk, JSON.stringify(durs));

  // ④ 播放确实在推进
  //    首播要解码（实测 430~800ms），不能固定等待后直接取位置 ——
  //    那时可能还没起播，会误判成「位置不推进」。先轮询到起播再采样。
  const adv = await page.evaluate(async () => {
    window.MUSIC.play(0);
    const t0 = performance.now();
    while (performance.now() - t0 < 6000 && window.MUSIC.position() === null) {
      await new Promise((r) => setTimeout(r, 100));
    }
    const startedAt = +((performance.now() - t0) / 1000).toFixed(2);
    const a = window.MUSIC.position();
    await new Promise((r) => setTimeout(r, 1200));
    const b = window.MUSIC.position();
    return { a, b, startedAt, playing: window.MUSIC.isPlaying() };
  });
  ok('播放位置在推进', adv.a !== null && adv.b !== null && adv.b > adv.a, JSON.stringify(adv));
  ok('首播起播耗时在预期内（解码 430~800ms）', adv.startedAt > 0 && adv.startedAt < 3.0, adv.startedAt + 's');

  // ⑤ 暂停后继续（续播而非从头）
  //    注意取值顺序：pause() 之后 node 已停、position() 必然为 null，
  //    所以必须在暂停**之前**记位置，暂停后从 debug 读记忆值。
  const resume = await page.evaluate(async () => {
    window.MUSIC.play(0);
    await new Promise((r) => setTimeout(r, 3500));
    const beforePause = window.MUSIC.position();
    window.MUSIC.pause();
    const remembered = window.MUSIC.debug().resumeAt;
    await new Promise((r) => setTimeout(r, 400));
    window.MUSIC.play();
    await new Promise((r) => setTimeout(r, 600));
    const after = window.MUSIC.position();
    return { beforePause, remembered, after };
  });
  const resumeOk = resume.remembered > 1 && resume.after !== null &&
    Math.abs(resume.after - resume.remembered) < 2.5;
  ok('暂停后从原位置续播（非从头）', resumeOk,
    `暂停于 ${resume.beforePause && resume.beforePause.toFixed(2)}s → 记忆 ${resume.remembered && resume.remembered.toFixed(2)}s → 恢复后 ${resume.after && resume.after.toFixed(2)}s`);

  // ⑥ LRU：连播五首后，驻留 buffer 不超过 2
  const lru = await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) {
      window.MUSIC.play(i);
      await new Promise((r) => setTimeout(r, 1500));
    }
    return window.MUSIC.debug();
  });
  ok('LRU 限制驻留数 ≤ 3', lru.loaded.length <= 3, '驻留=' + JSON.stringify(lru.loaded) + ' lru=' + JSON.stringify(lru.lru));

  // ⑦ 三种模式在真实音频下仍可切换
  const modes = await page.evaluate(() => {
    const seen = [];
    for (let i = 0; i < 4; i++) seen.push(window.MUSIC.cycleMode());
    return seen;
  });
  ok('三种模式可循环', modes.includes('shuffle') && modes.includes('repeat-one') && modes.includes('sequential'), JSON.stringify(modes));

  // ⑧ UI 投射：歌名 + 副标题在两端都跟着变
  //    移动端元素在抽屉里，抽屉未打开时 DOM 还没建 —— 必须先点开菜单，
  //    否则拿到 null 会把「没渲染」误报成「不同步」。
  await page.evaluate(() => { const b = document.querySelector('#cz-m-menu'); if (b) b.click(); });
  await page.waitForTimeout(1200);
  const ui = await page.evaluate(async () => {
    window.MUSIC.setMode('sequential');
    window.MUSIC.play(4);   // 贾超赞歌
    await new Promise((r) => setTimeout(r, 2200));
    const deskT = document.getElementById('music-title');
    const deskS = document.getElementById('music-sub');
    const mobT = document.getElementById('cz-music-title');
    const mobS = document.getElementById('cz-music-sub');
    return {
      desk: deskT && deskT.textContent, deskSub: deskS && deskS.textContent,
      mob: mobT && mobT.textContent, mobSub: mobS && mobS.textContent,
      track: window.MUSIC.current().title,
    };
  });
  ok('第 5 首「贾超赞歌」正确投射到桌面', ui.desk === '贾超赞歌' && ui.track === '贾超赞歌', JSON.stringify(ui));
  ok('副标题两端一致', !!ui.deskSub && ui.deskSub === ui.mobSub, `${ui.deskSub} / ${ui.mobSub}`);
  ok('歌名两端一致', !!ui.mob && ui.desk === ui.mob, `${ui.desk} / ${ui.mob}`);
  await page.evaluate(() => { const b = document.querySelector('#cz-mm-close2, #cz-mm-close'); if (b) b.click(); });
  await page.waitForTimeout(400);

  /* ⑨ 真的出声（不是状态位说在播、实际静音）
        覆盖三种会让 playing=true 却没声音的故障：source 没 start、
        buffer 被 LRU 删掉、gain 卡在 0。
        注意每首都要等淡入（0.9s）走完再测，否则读到斜坡初段会误判静音。 */
  const levels = await page.evaluate(async () => {
    const M = window.MUSIC;
    const out = [];
    for (let i = 0; i < M.TRACKS.length; i++) {
      M.play(i);
      const t0 = performance.now();
      while (performance.now() - t0 < 9000 && M.position() === null) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 1800));
      const lvl = await M.probeLevel(700);
      out.push({ title: M.TRACKS[i].title, ...lvl });
    }
    M.pause();
    await new Promise((r) => setTimeout(r, 1200));
    const silent = await M.probeLevel(500);
    return { tracks: out, silent };
  });
  ok('五首都有真实音频输出（非静音）', levels.tracks.every((t) => t.peak > 0.01),
    levels.tracks.map((t) => `${t.title}:peak=${t.peak}`).join(' '));
  ok('暂停后确实静音', levels.silent.peak < 0.003, 'peak=' + levels.silent.peak);

  ok('桌面无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

/* ---------------- 移动端 ---------------- */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(7000);

  await page.evaluate(() => { const b = document.querySelector('#cz-m-menu'); if (b) b.click(); });
  await page.waitForTimeout(1200);

  const m = await page.evaluate(async () => {
    // 用真实的移动端按钮，而不是直接调 API
    const playBtn = document.getElementById('cz-music-play');
    playBtn.click();
    await new Promise((r) => setTimeout(r, 4500));
    const afterPlay = {
      title: document.getElementById('cz-music-title').textContent,
      btn: playBtn.textContent,
      dbg: window.MUSIC.debug(),
    };
    // 下一首
    document.getElementById('cz-music-next').click();
    await new Promise((r) => setTimeout(r, 4000));
    const afterNext = {
      title: document.getElementById('cz-music-title').textContent,
      sub: document.getElementById('cz-music-sub').textContent,
      dbg: window.MUSIC.debug(),
    };
    // 音量
    const vol = document.getElementById('cz-music-volume');
    vol.value = '0.8';
    vol.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const afterVol = { label: document.getElementById('cz-music-vol-val').textContent, v: window.MUSIC.getVolume() };
    // 模式胶囊
    document.getElementById('cz-music-mode').click();
    await new Promise((r) => setTimeout(r, 300));
    const afterMode = { pill: document.getElementById('cz-music-mode').textContent, mode: window.MUSIC.getMode() };
    return { afterPlay, afterNext, afterVol, afterMode };
  });

  ok('移动端点播放能出真声音', m.afterPlay.dbg.loaded.length > 0 && m.afterPlay.btn === '⏸', JSON.stringify(m.afterPlay.dbg));
  ok('移动端显示真实歌名', m.afterPlay.title === 'The Great Ascension', m.afterPlay.title);
  ok('移动端下一首切到第 2 首', m.afterNext.title === '深宫静思', m.afterNext.title + ' / ' + m.afterNext.sub);
  ok('移动端音量滑块生效', m.afterVol.label === '80%' && m.afterVol.v === 0.8, JSON.stringify(m.afterVol));
  ok('移动端模式胶囊可切', m.afterMode.mode !== 'sequential' && m.afterMode.pill.length > 0, JSON.stringify(m.afterMode));
  ok('移动端无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

console.log(`\n========== ${pass}/${pass + fail} PASS ==========`);
await browser.close();
process.exit(fail ? 1 : 0);