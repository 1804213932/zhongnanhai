/* 验证「纯净观景模式（隐藏 UI）」的入口与状态切换
   覆盖：
   A. 桌面端
      - 顶栏 ⛶ 能进入；body.ui-hidden 生效
      - 所有 .ui-chrome 元素实际不可见（computed display:none）
      - 退出按钮显示且可点
      - 点退出按钮能恢复
      - 快捷键 H 双向切换
      - Esc 能退出
      - 进入时若画质抽屉开着，应被自动收起
   B. 移动端（touch 模拟）
      - HUD 里有 cz-m-pure 入口
      - 点它进入后，摇杆/动作按钮/顶部状态栏全部不可见
      - 退出按钮可见且可点，能恢复
   C. 不影响既有功能
      - 进入/退出前后主循环帧率正常
      - 退出后 WASD 键盘输入有效（player 位置变化）
*/
import { chromium, devices } from 'playwright';
import path from 'node:path';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const fail = [];

async function probe(page) {
  return page.evaluate(() => {
    const vis = (el) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
        w: Math.round(r.width), h: Math.round(r.height),
        shown: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 1 && r.height > 1
      };
    };
    const ex = document.getElementById('btn-exit-pure');
    return {
      uiHidden: document.body.classList.contains('ui-hidden'),
      header: vis(document.querySelector('header.ui-chrome')),
      hero: vis(document.getElementById('hero-overlay')),
      controlPanel: vis(document.getElementById('control-panel')),
      minimap: vis(document.getElementById('minimap-box')),
      labels: vis(document.getElementById('labels-layer')),
      exitBtn: vis(ex),
      exitAria: ex ? ex.getAttribute('aria-hidden') : null,
      hud: vis(document.getElementById('cz-mobile-hud')),
      joyWrap: vis(document.getElementById('cz-joystick-wrap')),
      actions: vis(document.getElementById('cz-actions')),
      hudTop: vis(document.getElementById('cz-hud-top')),
      pureBtn: vis(document.getElementById('btn-pure-mode')),
      mPure: vis(document.getElementById('cz-m-pure')),
      sheetOpen: (() => {
        const s = document.getElementById('cz-quality-sheet');
        return s ? s.classList.contains('on') : null;
      })()
    };
  });
}

/* ══════════ A. 桌面端 ══════════ */
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + m.text()); });
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(2200);

  const s0 = await probe(p);
  console.log('[桌面] 初始      ui-hidden=' + s0.uiHidden, ' header.shown=' + s0.header.shown, ' exit.shown=' + s0.exitBtn.shown);
  if (s0.uiHidden) fail.push('桌面初始不应处于纯净模式');
  if (!s0.header.shown) fail.push('桌面初始顶栏应可见');
  if (s0.exitBtn.shown) fail.push('桌面初始退出按钮应隐藏');

  // ① 先测干净的 ⛶ 点击
  await p.click('#btn-pure-mode');
  await p.waitForTimeout(320);
  const s1 = await probe(p);
  console.log('[桌面] 点⛶后    ui-hidden=' + s1.uiHidden, ' header=' + s1.header.shown,
    ' hero=' + s1.hero.shown, ' panel=' + s1.controlPanel.shown,
    ' minimap=' + s1.minimap.shown, ' labels=' + s1.labels.shown,
    ' exit=' + s1.exitBtn.shown);
  if (!s1.uiHidden) fail.push('点⛶后未进入纯净模式');
  for (const k of ['header', 'hero', 'controlPanel', 'minimap', 'labels']) {
    if (s1[k].shown) fail.push(`纯净模式下 ${k} 仍可见`);
  }
  if (!s1.exitBtn.shown) fail.push('纯净模式下退出按钮不可见');
  if (s1.exitAria !== 'false') fail.push('纯净模式下退出按钮 aria-hidden 应为 false');

  // 点退出按钮
  await p.click('#btn-exit-pure');
  await p.waitForTimeout(320);
  const s2 = await probe(p);
  console.log('[桌面] 点退出    ui-hidden=' + s2.uiHidden, ' header=' + s2.header.shown, ' exit=' + s2.exitBtn.shown);
  if (s2.uiHidden) fail.push('点退出按钮后仍未退出纯净模式');
  if (!s2.header.shown) fail.push('退出后顶栏未恢复');

  // ② 画质抽屉开着时进入纯净模式 → 抽屉必须被自动收起
  //    （此时 ⛶ 被遮罩挡住点不到，属正常交互；故直接调用入口函数）
  await p.evaluate(() => window.CZH.engine.UI.openSheet());
  await p.waitForTimeout(320);
  const sheetBefore = (await probe(p)).sheetOpen;
  if (sheetBefore !== true) fail.push('前置条件失败：抽屉未打开');
  await p.evaluate(() => window.togglePureMode(true));
  await p.waitForTimeout(340);
  const s1b = await probe(p);
  console.log('[桌面] 抽屉开着进入   ui-hidden=' + s1b.uiHidden + ' sheetOpen=' + s1b.sheetOpen +
    ' maskShown=' + await p.evaluate(() => {
      const m = document.querySelector('.cz-sheet-mask');
      return m ? getComputedStyle(m).display : 'none-el';
    }));
  if (!s1b.uiHidden) fail.push('抽屉开着时进入纯净模式失败');
  if (s1b.sheetOpen === true) fail.push('进入纯净模式时抽屉未被收起');
  await p.evaluate(() => window.togglePureMode(false));
  await p.waitForTimeout(300);

  // H 键双向
  await p.keyboard.press('KeyH');
  await p.waitForTimeout(280);
  const s3 = await probe(p);
  if (!s3.uiHidden) fail.push('按 H 未进入纯净模式');
  await p.keyboard.press('KeyH');
  await p.waitForTimeout(280);
  const s4 = await probe(p);
  if (s4.uiHidden) fail.push('再按 H 未退出纯净模式');
  console.log('[桌面] H 键双向  enter=' + s3.uiHidden + ' exit=' + !s4.uiHidden);

  // Esc 退出
  await p.keyboard.press('KeyH');
  await p.waitForTimeout(260);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  const s5 = await probe(p);
  if (s5.uiHidden) fail.push('Esc 未退出纯净模式');
  console.log('[桌面] Esc 退出   ui-hidden=' + s5.uiHidden);

  // 退出后输入是否仍有效：切到步行，按 W 看位置变化
  // 注意：setViewMode 是场景闭包内的函数，不挂在 window 上，
  //       必须通过真实的模式按钮切换（这也更接近用户操作）。
  await p.click('#btn-mode-walk');
  await p.waitForTimeout(2600);
  const vm = await p.evaluate(() => window.__CZH_STATE().viewMode);
  const before = await p.evaluate(() => window.__CZH_STATE().player);
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(800);
  await p.keyboard.up('KeyW');
  await p.waitForTimeout(220);
  const after = await p.evaluate(() => window.__CZH_STATE().player);
  const d = (before && after) ? Math.hypot(after.x - before.x, after.z - before.z) : -1;
  console.log('[桌面] 步行态=' + vm + ' 退出后 WASD 位移 = ' + d.toFixed(2) + 'm');
  if (vm !== 'walk') fail.push('未能切到步行态，无法验证输入 (viewMode=' + vm + ')');
  else if (!(d > 0.2)) fail.push('退出纯净模式后键盘移动失效 (d=' + d + ')');

  // 帧率仍正常
  const fps = await p.evaluate(() => window.CZH.perf.fps);
  console.log('[桌面] fps=' + fps.toFixed(1));
  if (fps < 30) fail.push('帧率异常 ' + fps);

  if (errs.length) fail.push('页面错误: ' + errs.slice(0, 3).join(' | '));
  await p.screenshot({ path: 'shots/pure-desktop.png' });
  await ctx.close();
}

/* ══════════ B. 移动端 ══════════ */
{
  const ctx = await b.newContext({
    ...devices['iPhone 13'],
    viewport: { width: 390, height: 844 },
    hasTouch: true, isMobile: true, deviceScaleFactor: 2
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(url, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await p.waitForTimeout(2400);

  const m0 = await probe(p);
  console.log('[移动] 初始      touchHUD=' + m0.hud.shown, ' joy=' + m0.joyWrap.shown,
    ' actions=' + m0.actions.shown, ' mPure=' + (m0.mPure ? m0.mPure.shown : 'null'));
  if (!m0.mPure || !m0.mPure.shown) fail.push('移动端 HUD 缺少纯净模式入口');
  if (!m0.joyWrap.shown) fail.push('移动端初始摇杆应可见');

  await p.tap('#cz-m-pure');
  await p.waitForTimeout(360);
  const m1 = await probe(p);
  console.log('[移动] 进入后    ui-hidden=' + m1.uiHidden, ' joy=' + m1.joyWrap.shown,
    ' actions=' + m1.actions.shown, ' hudTop=' + m1.hudTop.shown, ' exit=' + m1.exitBtn.shown);
  await p.screenshot({ path: 'shots/pure-mobile-hidden.png' });
  if (!m1.uiHidden) fail.push('移动端点纯净按钮未进入');
  if (m1.joyWrap.shown) fail.push('移动端纯净模式下摇杆仍可见');
  if (m1.actions.shown) fail.push('移动端纯净模式下动作按钮仍可见');
  if (m1.hudTop.shown) fail.push('移动端纯净模式下顶部状态栏仍可见');
  if (!m1.exitBtn.shown) fail.push('移动端纯净模式下退出按钮不可见');

  // 退出按钮必须真的可点（不能被 HUD / 安全区遮住）
  const box = await p.evaluate(() => {
    const el = document.getElementById('btn-exit-pure');
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, w: r.width, h: r.height, hit: top ? (top.id || top.className) : null, isSelf: top === el || (top && el.contains(top)) };
  });
  console.log('[移动] 退出按钮  rect=' + Math.round(box.w) + 'x' + Math.round(box.h) +
    ' 命中=' + box.hit + ' 自身=' + box.isSelf);
  if (!box.isSelf) fail.push('移动端退出按钮被其他元素遮挡（命中 ' + box.hit + '）');
  if (box.w < 40 || box.h < 24) fail.push('移动端退出按钮尺寸过小 ' + box.w + 'x' + box.h);

  await p.tap('#btn-exit-pure');
  await p.waitForTimeout(360);
  const m2 = await probe(p);
  console.log('[移动] 退出后    ui-hidden=' + m2.uiHidden, ' joy=' + m2.joyWrap.shown, ' actions=' + m2.actions.shown);
  if (m2.uiHidden) fail.push('移动端未退出纯净模式');
  if (!m2.joyWrap.shown) fail.push('移动端退出后摇杆未恢复');

  if (errs.length) fail.push('移动端页面错误: ' + errs.slice(0, 3).join(' | '));
  await p.screenshot({ path: 'shots/pure-mobile.png' });
  await ctx.close();
}

await b.close();
console.log('');
if (fail.length) { console.log('❌ 失败项 (' + fail.length + '):'); fail.forEach((x) => console.log('  - ' + x)); }
else console.log('✅ 纯净模式：桌面/移动端入口、状态切换、遮挡与既有功能全部正常');
process.exit(fail.length ? 1 : 0);
