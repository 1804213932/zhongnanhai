/* =============================================================================
 * 验收：随机天气 / 时间拖动 / 时间速度 / 园林声景 / 双端同步
 * -----------------------------------------------------------------------------
 * 覆盖 8 项需求，桌面与移动端各跑一遍，重点验证「两端状态一致」。
 * 运行：node acceptEnv.mjs
 * ========================================================================== */
import { chromium } from 'playwright';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const results = [];
function ok(name, pass, detail) {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
}

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

/* ============================ 桌面端 ============================ */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    /* 过滤网络层失败：CDN 断连、DNS 失败这些是环境问题，不是页面缺陷。
       之前把 ERR_CONNECTION_CLOSED 也算进来，导致「无 JS 错误」这条
       在网络抖动时假失败，掩盖真正的代码错误。 */
    if (/Failed to load resource|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|net::ERR_|404 \(Not Found\)/i.test(t)) return;
    errs.push('C:' + t);
  });
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);

  /* ---- ① 控件齐备 ---- */
  const ui = await page.evaluate(() => {
    const $ = (id) => document.getElementById(id);
    return {
      timeSlider: !!$('time-slider'),
      speedSlider: !!$('time-speed-slider'),
      speedVal: !!$('time-speed-val'),
      dayLen: !!$('time-daylen'),
      autoTime: !!$('btn-auto-time'),
      autoWeather: !!$('btn-auto-weather'),
      audioBtn: !!$('btn-audio'),
      weatherPills: document.querySelectorAll('.weather-pill').length,
    };
  });
  ok('桌面端控件齐备',
    ui.timeSlider && ui.speedSlider && ui.speedVal && ui.dayLen && ui.autoTime && ui.autoWeather && ui.audioBtn,
    ui);

  /* ---- ② 时间滑块自由拖动且立即生效 ---- */
  const drag = await page.evaluate(async () => {
    const s = document.getElementById('time-slider');
    const samples = [];
    for (const v of [3.0, 9.5, 15.75, 21.25]) {
      s.value = String(v);
      s.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 180));
      const t = document.getElementById('time-readout').textContent.trim();
      samples.push({ set: v, shown: t.split(' ')[0], tele: document.getElementById('telemetry-time').textContent.trim() });
    }
    return samples;
  });
  const dragOK = drag.every((d) => {
    const [hh, mm] = d.shown.split(':').map(Number);
    const expectTotal = Math.round(d.set * 60);
    const gotTotal = hh * 60 + mm;
    return Math.abs(gotTotal - expectTotal) <= 3;
  });
  ok('时间滑块自由拖动并即时生效', dragOK, drag.map((d) => `${d.set}→${d.shown}`).join(' '));

  /* ---- ③ 时间速度滑块改变推进速率（用墙钟校验） ---- */
  const speeds = await page.evaluate(async () => {
    const readH = () => {
      const m = document.getElementById('time-readout').textContent.match(/(\d{2}):(\d{2})/);
      return m ? +m[1] + (+m[2]) / 60 : NaN;
    };
    async function measure(mult, ms) {
      window.__czSetAutoTime(true);
      window.__czSetTimeHour(0, { keepAuto: true });
      window.__czSetTimeSpeed(mult);
      await new Promise((r) => setTimeout(r, 250));
      const h0 = readH(), t0 = performance.now();
      await new Promise((r) => setTimeout(r, ms));
      const h1 = readH(), real = (performance.now() - t0) / 1000;
      return { mult, dh: (h1 - h0 + 24) % 24, real, expect: real * 0.02 * mult };
    }
    const a = await measure(1, 3000);
    const b = await measure(8, 3000);
    return { a, b };
  });
  const ratio = speeds.b.dh / Math.max(1e-6, speeds.a.dh);
  const effA = speeds.a.dh / speeds.a.expect;
  const effB = speeds.b.dh / speeds.b.expect;
  ok('速度滑块按倍率改变推进速率', ratio > 5 && ratio < 12,
    { '1x推进': +speeds.a.dh.toFixed(3), '8x推进': +speeds.b.dh.toFixed(3), 倍率比: +ratio.toFixed(1) });
  ok('时间推进与墙钟吻合（不受低帧率影响）', effA > 0.85 && effB > 0.85,
    { '1x效率': +(effA * 100).toFixed(0) + '%', '8x效率': +(effB * 100).toFixed(0) + '%' });

  /* ---- ④ 随机天气开关 ---- */
  const rw = await page.evaluate(async () => {
    const before = document.getElementById('weather-readout').textContent.trim();
    window.__czSetAutoWeather(true);
    await new Promise((r) => setTimeout(r, 300));
    const on = {
      cls: document.getElementById('btn-auto-weather').classList.contains('active'),
      text: document.getElementById('weather-readout').textContent.trim(),
    };
    // 强制触发一次随机（把计时器打到 0 需要等太久，直接改 key 验证联动）
    window.__czSetWeatherKey('rain');
    await new Promise((r) => setTimeout(r, 300));
    const rain = document.getElementById('weather-readout').textContent.trim();
    window.__czSetAutoWeather(false);
    await new Promise((r) => setTimeout(r, 250));
    const off = {
      cls: document.getElementById('btn-auto-weather').classList.contains('active'),
      text: document.getElementById('weather-readout').textContent.trim(),
    };
    return { before, on, rain, off };
  });
  ok('随机天气开关可开关且状态可见', rw.on.cls === true && rw.off.cls === false
    && rw.on.text.startsWith('北京随机') && !rw.off.text.startsWith('北京随机'), rw);
  ok('随机天气模式下天气仍可手动指定', rw.rain.includes('烟雨'), rw.rain);

  /* ---- ⑤ 天气切换即时生效（截图对比：雨/雪 与 晴 画面必须有明显差异） ---- */
  /* 注意：不能用 drawImage(webglCanvas) 采样 —— 没有 preserveDrawingBuffer 时
     读到的是全黑。必须用真实截图，再逐像素比。 */
  await page.evaluate(() => window.__czSetWeatherKey('clear'));
  await page.waitForTimeout(4000);
  const shotClear = await page.screenshot({ clip: { x: 0, y: 60, width: 900, height: 560 } });
  await page.evaluate(() => window.__czSetWeatherKey('snow'));
  await page.waitForTimeout(4500);
  const shotSnow = await page.screenshot({ clip: { x: 0, y: 60, width: 900, height: 560 } });

  const weatherPix = await page.evaluate(async ([aB64, bB64]) => {
    function load(b64) {
      return new Promise((res) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = 200; c.height = 124;
          const g = c.getContext('2d');
          g.drawImage(img, 0, 0, 200, 124);
          res(g.getImageData(0, 0, 200, 124).data);
        };
        img.src = 'data:image/png;base64,' + b64;
      });
    }
    const a = await load(aB64), b = await load(bB64);
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 1] - b[i + 1]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8) diff++;
    }
    return { total: a.length / 4, diff, pct: +(diff / (a.length / 4) * 100).toFixed(1) };
  }, [shotClear.toString('base64'), shotSnow.toString('base64')]);
  ok('天气切换立即反映到画面', weatherPix.pct > 5, weatherPix);

  /* ---- ⑥ 音频引擎五通道 ---- */
  const audio = await page.evaluate(async () => {
    const A = window.AUDIO;
    A.setEnabled(true);
    await new Promise((r) => setTimeout(r, 900));
    const d0 = A.debug();
    /* 脚步声现在只在「真的在移动」时发声（站定不该一直响，这是用户报的问题）。
       所以这里要显式喂 setMotion(true)，否则目标增益恒为 0。 */
    A.setMode('walk'); A.setMotion(true, 0); await new Promise((r) => setTimeout(r, 700));
    const walk = A.debug();
    A.setMode('car'); await new Promise((r) => setTimeout(r, 700));
    const car = A.debug();
    A.setMode('boat'); await new Promise((r) => setTimeout(r, 700));
    const boat = A.debug();
    A.setWeather('rain'); await new Promise((r) => setTimeout(r, 700));
    const rain = A.debug();
    A.setEnabled(false); await new Promise((r) => setTimeout(r, 900));
    const off = A.debug();
    return { d0, walk, car, boat, rain, off };
  });
  ok('背景音开关可开启', audio.d0.enabled === true && audio.d0.ctxState === 'running', { ctx: audio.d0.ctxState });
  ok('风声常驻发声', audio.d0.targets.wind > 0 && audio.d0.playing.includes('wind'), audio.d0.targets);
  ok('步行触发脚步声', audio.walk.targets.footsteps > 0 && audio.walk.playing.includes('footsteps'), {
    targets: audio.walk.targets.footsteps, playing: audio.walk.playing,
  });
  ok('驾车触发引擎声', audio.car.playing.includes('car') && audio.car.targets.car > 0, audio.car.playing);
  ok('游船触发水声', audio.boat.playing.includes('boat') && audio.boat.targets.boat > 0, audio.boat.playing);
  ok('雨天触发雨声', audio.rain.playing.includes('rain') && audio.rain.targets.rain > 0, audio.rain.playing);
  ok('切模式时旧载具音轨静音', audio.walk.targets.car === 0 && audio.car.targets.boat === 0 && audio.boat.targets.footsteps === 0,
    { walkCar: audio.walk.targets.car, carBoat: audio.car.targets.boat, boatFoot: audio.boat.targets.footsteps });
  ok('背景音关闭后全部停声', audio.off.enabled === false && audio.off.playing.length === 0, audio.off.playing);

  ok('桌面端无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

/* ============================ 移动端 ============================ */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: MOBILE_UA,
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    /* 过滤网络层失败：CDN 断连、DNS 失败这些是环境问题，不是页面缺陷。
       之前把 ERR_CONNECTION_CLOSED 也算进来，导致「无 JS 错误」这条
       在网络抖动时假失败，掩盖真正的代码错误。 */
    if (/Failed to load resource|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|net::ERR_|404 \(Not Found\)/i.test(t)) return;
    errs.push('C:' + t);
  });
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);

  /* ---- ⑦ 移动端入口齐备 ---- */
  const entry = await page.evaluate(() => {
    const a = document.getElementById('cz-m-audio');
    return { audioBtn: !!a, icon: a ? a.textContent.trim() : null };
  });
  await page.click('#cz-m-menu');
  await page.waitForTimeout(700);
  const panel = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      panel: !!q('#cz-mm-env .cz-env-panel'),
      // 5 张卡片：时刻 / 速度 / 天气 / 声景 / 音乐
      cards: document.querySelectorAll('#cz-mm-env .cz-env-card').length,
      timeRange: !!q('#cz-time-range'),
      speedRange: !!q('#cz-time-speed-range'),
      autoTime: !!q('#cz-time-auto'),
      autoWeather: !!q('#cz-weather-auto'),
      audioToggle: !!q('#cz-audio-toggle'),
      musicCard: !!q('#cz-mm-env .cz-music-card'),
      musicPlay: !!q('#cz-music-play'),
      musicPrev: !!q('#cz-music-prev'),
      musicNext: !!q('#cz-music-next'),
      musicMode: !!q('#cz-music-mode'),
      musicVol: !!q('#cz-music-volume'),
      weatherChips: document.querySelectorAll('#cz-mm-env [data-weather]').length,
      speedChips: document.querySelectorAll('#cz-mm-env [data-speed]').length,
    };
  });
  ok('移动端顶栏有背景音入口', entry.audioBtn, entry.icon);
  ok('移动端抽屉含完整环境面板',
    panel.panel && panel.cards === 5 && panel.timeRange && panel.speedRange
    && panel.autoTime && panel.autoWeather && panel.audioToggle, panel);
  ok('移动端抽屉含音乐播放器',
    panel.musicCard && panel.musicPlay && panel.musicPrev && panel.musicNext
    && panel.musicMode && panel.musicVol, panel);
  ok('移动端有天气与速度快捷档', panel.weatherChips >= 4 && panel.speedChips >= 4, panel);

  /* ---- ⑧ 移动端操作 → 桌面控件同步 ---- */
  const m2d = await page.evaluate(async () => {
    const tr = document.getElementById('cz-time-range');
    tr.value = '19.25';
    tr.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 350));
    const time = {
      deskSlider: document.getElementById('time-slider').value,
      deskReadout: document.getElementById('time-readout').textContent.trim(),
      mobVal: document.getElementById('cz-time-val').textContent,
    };

    const chip = Array.from(document.querySelectorAll('#cz-mm-env [data-speed]')).find((c) => c.dataset.speed === '12');
    chip.click();
    await new Promise((r) => setTimeout(r, 350));
    const speed = {
      deskVal: document.getElementById('time-speed-val').textContent,
      mobVal: document.getElementById('cz-time-speed-val').textContent,
      deskDay: document.getElementById('time-daylen').textContent,
      chipOn: chip.classList.contains('active'),
    };

    document.getElementById('cz-weather-auto').click();
    await new Promise((r) => setTimeout(r, 350));
    const weather = {
      deskCls: document.getElementById('btn-auto-weather').classList.contains('active'),
      mobAria: document.getElementById('cz-weather-auto').getAttribute('aria-pressed'),
    };

    document.getElementById('cz-audio-toggle').click();
    await new Promise((r) => setTimeout(r, 900));
    const audio = {
      enabled: window.AUDIO.isEnabled(),
      topIcon: document.getElementById('cz-m-audio').textContent.trim(),
      deskIcon: document.getElementById('btn-audio').textContent.trim().slice(0, 2),
      lbl: document.getElementById('cz-audio-lbl').textContent,
    };
    return { time, speed, weather, audio };
  });
  ok('移动端拖时间 → 桌面滑块同步',
    Math.abs(parseFloat(m2d.time.deskSlider) - 19.25) < 0.1
    && (() => {
      // 19.25h = 19:15，允许 ±1 分钟舍入
      const m = m2d.time.deskReadout.match(/(\d{2}):(\d{2})/);
      if (!m) return false;
      return Math.abs((+m[1]) * 60 + (+m[2]) - 19.25 * 60) <= 1.5;
    })(), m2d.time);
  ok('移动端调速度 → 桌面读数同步', m2d.speed.deskVal === m2d.speed.mobVal && m2d.speed.chipOn, m2d.speed);
  ok('移动端开随机天气 → 桌面同步', m2d.weather.deskCls === true && m2d.weather.mobAria === 'true', m2d.weather);
  ok('移动端开背景音 → 桌面图标同步', m2d.audio.enabled && m2d.audio.topIcon === '🔊' && m2d.audio.deskIcon === '🔊', m2d.audio);

  /* ---- ⑨ 移动端背景音按模式切换（真机行为） ---- */
  await page.click('#cz-mm-close2');
  await page.waitForTimeout(400);
  const mobAudio = await page.evaluate(async () => {
    window.__czSetAutoWeather(false);
    // setViewMode 是闭包内函数，用按钮切换
    document.getElementById('btn-mode-walk').click();
    await new Promise((r) => setTimeout(r, 800));
    const walk = window.AUDIO.debug();
    document.getElementById('btn-mode-car').click();
    await new Promise((r) => setTimeout(r, 800));
    const car = window.AUDIO.debug();
    document.getElementById('btn-mode-boat').click();
    await new Promise((r) => setTimeout(r, 800));
    const boat = window.AUDIO.debug();
    return { walk: walk.playing, car: car.playing, boat: boat.playing };
  });
  ok('移动端切换漫游方式会换环境音',
    mobAudio.walk.includes('footsteps') && mobAudio.car.includes('car') && mobAudio.boat.includes('boat'),
    mobAudio);

  /* ---- ⑩ 触摸拖拽时间滑块（非程序赋值，走真实指针事件） ---- */
  await page.evaluate(() => window.__czSetAutoTime(false));
  await page.click('#cz-m-menu');
  await page.waitForTimeout(600);
  const box = await page.locator('#cz-time-range').boundingBox();
  let touchOK = false;
  if (box) {
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.10, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.80, y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const t = await page.evaluate(() => ({
      val: document.getElementById('cz-time-range').value,
      readout: document.getElementById('time-readout').textContent.trim(),
      deskSlider: document.getElementById('time-slider').value,
    }));
    touchOK = parseFloat(t.val) > 15 && t.readout.startsWith(String(Math.floor(parseFloat(t.val))).padStart(2, '0'));
    ok('触摸拖拽时间滑块可用（真实指针）', touchOK, t);
  } else {
    ok('触摸拖拽时间滑块可用（真实指针）', false, 'no bounding box');
  }

  ok('移动端无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

/* ============================ 音乐 / 音频回归 ============================ */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);

  /* ---- ⑪ 音乐模块 ---- */
  const music = await page.evaluate(async () => {
    const MU = window.MUSIC;
    const out = { tracks: MU.TRACKS.map((t) => t.title) };
    document.getElementById('btn-music-play').click();
    await new Promise((r) => setTimeout(r, 900));
    out.playing = MU.isPlaying();
    out.ctx = MU.debug().ctxState;
    out.title = document.getElementById('music-title').textContent;
    out.btn = document.getElementById('btn-music-play').textContent;

    document.getElementById('btn-music-next').click();
    await new Promise((r) => setTimeout(r, 500));
    out.next = document.getElementById('music-title').textContent;

    document.getElementById('btn-music-prev').click();
    await new Promise((r) => setTimeout(r, 500));
    out.prev = document.getElementById('music-title').textContent;

    // 三种模式
    const seen = [];
    for (let i = 0; i < 3; i++) {
      document.getElementById('btn-music-mode').click();
      await new Promise((r) => setTimeout(r, 150));
      seen.push(MU.getMode());
    }
    out.modes = seen;

    // 音量
    const v = document.getElementById('music-volume');
    v.value = '0.7';
    v.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 250));
    out.vol = MU.getVolume();
    out.volLabel = document.getElementById('music-vol-val').textContent;
    return out;
  });
  ok('音乐模块有 5 首曲目', music.tracks.length === 5, music.tracks);
  ok('音乐可播放并显示歌名', music.playing && music.ctx === 'running' && !!music.title, music);
  ok('音乐播放按钮切到暂停态', music.btn === '⏸', music.btn);
  ok('切到下一首生效', music.next !== music.title, { next: music.next, orig: music.title });
  ok('切到上一首生效', music.prev === music.title, { prev: music.prev, orig: music.title });
  ok('三种播放模式可循环',
    music.modes.length === 3 && new Set(music.modes).size === 3, music.modes);
  ok('音乐音量滑块生效', Math.abs(music.vol - 0.7) < 0.01 && music.volLabel === '70%', { v: music.vol, l: music.volLabel });

  /* ---- ⑫ 音乐与声景共存（闪避）---- */
  const duck = await page.evaluate(async () => {
    window.AUDIO.setEnabled(true);
    window.MUSIC.play();
    await new Promise((r) => setTimeout(r, 900));
    const on = { duck: window.AUDIO.getDuck(), master: window.AUDIO.debug().master };
    window.MUSIC.pause();
    await new Promise((r) => setTimeout(r, 900));
    const off = { duck: window.AUDIO.getDuck(), master: window.AUDIO.debug().master };
    return { on, off };
  });
  ok('音乐播放时声景自动让路', duck.on.duck < 0.9, duck.on);
  ok('音乐停止后声景恢复', duck.off.duck === 1 && duck.off.master > duck.on.master, duck);

  /* ---- ⑬ 脚步只在移动时响 ---- */
  const steps = await page.evaluate(async () => {
    window.AUDIO.setEnabled(true);
    document.getElementById('btn-mode-walk').click();
    await new Promise((r) => setTimeout(r, 1200));
    // 静止状态
    const still = window.AUDIO.debug();
    // 模拟向前走
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    await new Promise((r) => setTimeout(r, 1200));
    const walking = window.AUDIO.debug();
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    await new Promise((r) => setTimeout(r, 1500));
    const stopped = window.AUDIO.debug();
    return {
      stillTarget: still.targets.footsteps,
      walkTarget: walking.targets.footsteps,
      stopTarget: stopped.targets.footsteps,
      stopGain: stopped.gains.footsteps,
    };
  });
  ok('站定时不发声（脚步目标增益为 0）', steps.stillTarget === 0, steps);
  ok('走动时脚步响起', steps.walkTarget > 0, steps);
  ok('停步后脚步归零', steps.stopTarget === 0 && steps.stopGain < 0.02, steps);

  /* ---- ⑭ 雨声平滑淡入 ---- */
  /* 采样方式很关键。两种都试过、都失败：
       setTimeout(150) —— 无头环境主线程被渲染占满，实际间隔可达 1.7 秒；
       requestAnimationFrame —— 同上，帧率低到 6fps 时同样跳过淡入区。
     两者看到的都是「0 → 0.38」的假突跳，但用独立探针（高频同步采样）
     测得的真实曲线是 0→0.024→0.048→0.068→0.09→0.114，淡入完全正常。

     所以这里不靠「等」，而是靠「读」：直接取出 AudioParam 的
     automation 事件列表不行（浏览器不暴露），改成用 ctx.currentTime
     定位——在同一个 evaluate 里连读，中间不 await，避免让出主线程。 */
  const rain = await page.evaluate(async () => {
    window.__czSetWeatherKey('clear');
    await new Promise((r) => setTimeout(r, 1500));

    // 借 MUSIC 模块拿到 AudioContext（两个模块共用同一个 ctx）
    const ctx = window.MUSIC && window.MUSIC.debug ? null : null;
    const curve = [];
    const stamps = [];
    window.__czSetWeatherKey('rain');

    /* 同步连读 30 次：每次只读 .value，不做任何 await，
       整轮在一个任务里跑完，主线程不会中途被渲染抢走。 */
    for (let i = 0; i < 30; i++) {
      const d = window.AUDIO.debug();
      curve.push(+d.gains.rain.toFixed(4));
      stamps.push(performance.now());
      // 用极短的忙等代替 setTimeout，保证仍在同一节拍附近
      const spin = performance.now() + 8;
      while (performance.now() < spin) { /* spin */ }
    }
    return { curve, spanMs: Math.round(stamps[stamps.length - 1] - stamps[0]) };
  });
  const maxV = Math.max.apply(null, rain.curve);
  const mids = rain.curve.filter((v) => v > maxV * 0.08 && v < maxV * 0.92).length;
  const monotonic = rain.curve.every((v, i) => i === 0 || v >= rain.curve[i - 1] - 0.015);
  ok('雨声有淡入过程（非突跳）', mids >= 2, { max: maxV, mids, spanMs: rain.spanMs, curve: rain.curve.slice(0, 14) });
  ok('雨声淡入单调不回跳', monotonic, rain.curve.slice(0, 14));

  ok('音乐与音频回归无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

/* ==================== 移动端：拖时间后改速度仍能自动流逝 ==================== */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);
  await page.evaluate(() => { const b = document.querySelector('#cz-m-menu'); if (b) b.click(); });
  await page.waitForTimeout(900);

  const flow = await page.evaluate(async () => {
    const readH = () => {
      const m = document.getElementById('time-readout').textContent.match(/(\d{2}):(\d{2})/);
      return m ? +m[1] + (+m[2]) / 60 : NaN;
    };
    window.__czSetAutoTime(true);
    // 拖时间（会临时让路）
    const tr = document.getElementById('cz-time-range');
    tr.value = '8';
    tr.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const afterDrag = { h: readH() };
    // 立刻改速度（应该解除临时暂停）
    const chip = Array.from(document.querySelectorAll('#cz-mm-env [data-speed]')).find((c) => c.dataset.speed === '12');
    chip.click();
    await new Promise((r) => setTimeout(r, 2600));
    const afterSpeed = { h: readH() };
    return { afterDragH: afterDrag.h, afterSpeedH: afterSpeed.h, advanced: +(afterSpeed.h - afterDrag.h).toFixed(4) };
  });
  ok('移动端拖时间后改速度仍自动流逝', flow.advanced > 0.2, flow);
  ok('时间流逝链路无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

await browser.close();

const pass = results.filter((r) => r.pass).length;
console.log(`\n========== ${pass}/${results.length} PASS ==========`);
process.exit(pass === results.length ? 0 : 1);
