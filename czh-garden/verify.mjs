import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

/**
 * 综合验证脚本
 * 用法：
 *   node verify.mjs <kind> [tag]
 * kind: stat | mobile | portrait | desktop-tier | perf | custom | rotate | ctx
 */

const FILE = '中南海数字孪生项目园林漫游.html';
const kind = process.argv[2] || 'stat';
const tag = process.argv[3] || kind;
const url = 'file:///' + path.resolve(FILE).replace(/\\/g, '/');

const SHOT = (n) => {
  fs.mkdirSync('shots', { recursive: true });
  return path.resolve(`shots/${n}.png`);
};

const GPU_ARGS = ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];

function log(...a) { console.log(...a); }

async function newPage(browser, opts) {
  const ctx = await browser.newContext(opts.ctx || {});
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log('  [PAGEERROR]', e.message.slice(0, 200)));
  page.on('console', (m) => { const t=m.text(); if (m.type() === 'error') log('  [console.error]', t.slice(0, 200)); else if (t.includes('[CZ]')) log('  ' + t); });
  await page.goto(url, { waitUntil: 'load', timeout: 240000 });
  await page.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
  await page.waitForTimeout(2500);
  return { ctx, page };
}

async function sample(page, dur = 4000) {
  return page.evaluate(async (d) => {
    const times = [];
    let last = performance.now();
    const start = last;
    await new Promise((res) => {
      const loop = () => {
        const now = performance.now();
        times.push(now - last);
        last = now;
        if (now - start < d) requestAnimationFrame(loop); else res();
      };
      requestAnimationFrame(loop);
    });
    const n = times.length;
    const s = [...times].sort((a, b) => a - b);
    const p = (q) => s[Math.min(n - 1, Math.floor(n * q))];
    return {
      fps: +(n / ((performance.now() - start) / 1000)).toFixed(2),
      avgMs: +(times.reduce((a, b) => a + b, 0) / n).toFixed(2),
      p95: +p(0.95).toFixed(2),
      p99: +p(0.99).toFixed(2),
      onePctLow: +(1000 / p(0.99)).toFixed(1),
      probe: window.__CZH_PROBE ? window.__CZH_PROBE() : null,
    };
  }, dur);
}

const browser = await chromium.launch({ args: GPU_ARGS });
const results = {};

try {
  if (kind === 'stat' || kind === 'perf') {
    const { ctx, page } = await newPage(browser, { ctx: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 } });
    await page.waitForTimeout(3500); // 等 LOD 全部构建
    const s = await sample(page, 5000);
    results.desktop = s;
    log('DESKTOP', JSON.stringify(s, null, 2));

    if (kind === 'perf') {
      await page.keyboard.press('F9');
      await page.waitForTimeout(1200);
      const vis = await page.evaluate(() => {
        const p = document.getElementById('perf-panel');
        if (!p) return { exists: false };
        const r = p.getBoundingClientRect();
        return {
          exists: true,
          visible: getComputedStyle(p).display !== 'none' && r.width > 0,
          rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
          text: p.innerText.replace(/\n+/g, ' | ').slice(0, 900),
        };
      });
      results.perfPanel = vis;
      log('PERF PANEL', JSON.stringify(vis, null, 2));
      await page.screenshot({ path: SHOT(`${tag}-perf`), timeout: 90000 });
    }

    // 画质抽屉
    await page.evaluate(() => window.CZH.engine.UI.openSheet());
    await page.waitForTimeout(900);
    const sheet = await page.evaluate(() => {
      const s = document.getElementById('cz-quality-sheet');
      if (!s) return { exists: false };
      const r = s.getBoundingClientRect();
      return { exists: true, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, text: s.innerText.replace(/\n+/g, ' | ').slice(0, 1400) };
    });
    results.sheet = sheet;
    log('SHEET', JSON.stringify(sheet, null, 2));
    await page.screenshot({ path: SHOT(`${tag}-sheet`), timeout: 90000 });
    await ctx.close();
  }

  else if (kind === 'tier') {
    const { ctx, page } = await newPage(browser, { ctx: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 } });
    await page.waitForTimeout(3000);
    for (const t of ['low', 'medium', 'high', 'ultra']) {
      const r = await page.evaluate((tt) => window.CZH.engine.UI.setTier(tt), t);
      if (r === 'warn') {
        // Ultra 风险提示：点「仍要启用」确认
        await page.waitForTimeout(400);
        await page.click('#cz-uw-ok').catch(() => {});
        log(`  (${t} 触发风险提示并确认)`);
      }
      await page.waitForTimeout(3500);
      const s = await sample(page, 3500);
      const st = await page.evaluate(() => {
        const c = window.CZH.state.config;
        return {
          tier: window.CZH.state.tier,
          scale: c.renderScale, dpr: c.dprCap,
          shadow: c.shadows.enabled ? c.shadows.mapSize : 0,
          refl: c.water.reflection, reflRes: c.water.reflectionRes,
          bloom: c.post.bloom, veg: c.vegetation.density,
        };
      });
      results[t] = { ...s, cfg: st };
      log(t.toUpperCase(), JSON.stringify({ fps: s.fps, avgMs: s.avgMs, onePctLow: s.onePctLow, draws: s.probe?.calls, tris: s.probe?.triangles, st }));
      await page.screenshot({ path: SHOT(`${tag}-${t}`), timeout: 90000 });
    }
    await ctx.close();
  }

  else if (kind === 'mobile' || kind === 'portrait' || kind === 'rotate') {
    const isPortrait = kind === 'portrait';
    const vp = isPortrait ? { width: 390, height: 844 } : { width: 844, height: 390 };
    const { ctx, page } = await newPage(browser, {
      ctx: {
        viewport: vp,
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
    });
    await page.waitForTimeout(3500);

    const bodyInfo = await page.evaluate(() => ({ state: window.__CZH_STATE(),
      cls: document.body.className,
      tier: window.CZH.state.tier,
      auto: window.CZH.state.auto,
      cfg: {
        scale: window.CZH.state.config.renderScale,
        dpr: window.CZH.state.config.dprCap,
        shadow: window.CZH.state.config.shadows.enabled ? window.CZH.state.config.shadows.mapSize : 0,
        veg: window.CZH.state.config.vegetation.density,
      },
      device: window.CZH.device,
      canvasCss: (() => { const c = document.querySelector('#canvas-container canvas'); return c ? { w: c.clientWidth, h: c.clientHeight, bw: c.width, bh: c.height } : null; })(),
      hud: ['#cz-mobile-hud', '#cz-joystick', '#cz-actions'].map((s) => {
        const e = document.querySelector(s);
        if (!e) return { sel: s, exists: false };
        const r = e.getBoundingClientRect();
        return { sel: s, exists: true, visible: getComputedStyle(e).display !== 'none', rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
      }),
      desktopPanelHidden: (() => { const e = document.querySelector('#control-panel'); return e ? getComputedStyle(e).display === 'none' : null; })(),
    }));
    results.mobile = bodyInfo;
    log('MOBILE', JSON.stringify(bodyInfo, null, 2));
    await page.screenshot({ path: SHOT(`${tag}-loaded`), timeout: 90000 });

    // 摇杆拖动测试
    const joy = await page.evaluate(() => {
      const e = document.getElementById('cz-joystick');
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, r: r.width / 2 };
    });
    if (joy) {
      await page.mouse.move(joy.cx, joy.cy);
      await page.mouse.down();
      await page.mouse.move(joy.cx, joy.cy - joy.r * 0.7, { steps: 8 });
      await page.waitForTimeout(1400);
      const moved = await page.evaluate(() => window.__CZH_STATE());
      await page.mouse.up();
      results.joystick = moved;
      log('JOYSTICK', JSON.stringify(moved));
      await page.screenshot({ path: SHOT(`${tag}-joystick`), timeout: 90000 });
    }

    if (kind === 'rotate') {
      // 竖屏 → 横屏
      const before = await page.evaluate(() => ({ probe: window.__CZH_PROBE(), cls: document.body.className }));
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(1800);
      const after = await page.evaluate(() => ({
        probe: window.__CZH_PROBE(),
        cls: document.body.className,
        canvasCss: (() => { const c = document.querySelector('#canvas-container canvas'); return c ? { w: c.clientWidth, h: c.clientHeight, bw: c.width, bh: c.height } : null; })(),
      }));
      results.rotate = { before, after };
      log('ROTATE', JSON.stringify(results.rotate, null, 2));
      await page.screenshot({ path: SHOT(`${tag}-landscape`), timeout: 90000 });
      // 再转回竖屏
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(1800);
      const back = await page.evaluate(() => ({ probe: window.__CZH_PROBE(), cls: document.body.className }));
      results.rotateBack = back;
      log('ROTATE BACK', JSON.stringify(back));
      await page.screenshot({ path: SHOT(`${tag}-portrait2`), timeout: 90000 });
    }

    // 移动端打开菜单抽屉
    const openBtn = await page.$('.cz-m-btn-menu, #cz-m-menu, [data-cz-menu]');
    if (openBtn) { await openBtn.click().catch(() => {}); await page.waitForTimeout(800); await page.screenshot({ path: SHOT(`${tag}-menu`), timeout: 90000 }); log('menu shot ok'); }
    else { log('no menu button found'); }

    await ctx.close();
  }

  else if (kind === 'custom') {
    const { ctx, page } = await newPage(browser, { ctx: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 } });
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      window.CZH.engine.UI.setTier('medium');
      window.CZH.engine.UI.openSheet();
    });
    await page.waitForTimeout(1200);
    // 点击「自定义」档位卡
    await page.click('.cz-tier[data-tier="custom"]').catch(async () => {
      await page.evaluate(() => window.CZH.engine.UI.setTier('custom'));
    });
    await page.waitForTimeout(1500);
    const sliders = await page.evaluate(() => {
      const s = document.getElementById('cz-quality-sheet');
      if (!s) return { exists: false };
      const body = s.querySelector('#cz-q-body');
      const ranges = [...body.querySelectorAll('input[type=range]')].map((i) => ({ key: i.dataset.key, v: i.value, min: i.min, max: i.max }));
      const checks = [...body.querySelectorAll('[data-bool]')].map((i) => ({ key: i.dataset.bool, on: i.classList.contains('on') }));
      return { exists: true, ranges, checks, tier: window.CZH.state.preset, text: body.innerText.replace(/\n+/g, ' | ').slice(0, 1200) };
    });
    results.custom = sliders;
    log('CUSTOM', JSON.stringify({ tier: sliders.tier, ranges: sliders.ranges?.length, checks: sliders.checks?.length }));
    log(sliders.text);
    await page.screenshot({ path: SHOT(`${tag}-sheet`), timeout: 90000 });

    // 拖动一个滑块，验证实时生效（走 UI 同一路径）
    const changed = await page.evaluate(() => {
      const before = window.CZH.state.config.vegetation.density;
      const after = window.CZH.engine.UI.setCustom('vegetation.density', 0.15);
      return { before, after, tier: window.CZH.state.preset };
    });
    await page.waitForTimeout(2000);
    const probe = await page.evaluate(() => window.__CZH_PROBE());
    await page.screenshot({ path: SHOT(`${tag}-veg15`), timeout: 90000 });
    results.customApply = { ...changed, draws: probe.calls, tris: probe.triangles };
    log('CUSTOM APPLY', JSON.stringify(results.customApply));
    await ctx.close();
  }

  else if (kind === 'ctx') {
    const { ctx, page } = await newPage(browser, { ctx: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 } });
    await page.waitForTimeout(2500);
    // 先保存 ext 引用（上下文丢失后 getContext 会返回 null，无法再取 ext）
    await page.evaluate(() => {
      const c = document.querySelector('#canvas-container canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      window.__LOSE_EXT = gl && gl.getExtension('WEBGL_lose_context');
    });
    const r1 = await page.evaluate(() => {
      const ext = window.__LOSE_EXT;
      if (!ext) return { ok: false, reason: 'no ext' };
      ext.loseContext();
      return { ok: true };
    });
    await page.waitForTimeout(2500);
    const lostShot = await page.screenshot({ path: SHOT(`${tag}-lost`), timeout: 90000 });
    const r2 = await page.evaluate(() => ({ probe: window.__CZH_PROBE ? window.__CZH_PROBE() : null, log: window.__CZH_CTXLOG || null }));
    log('LOST', JSON.stringify(r2));
    // 恢复
    await page.evaluate(() => {
      const ext = window.__LOSE_EXT;
      if (ext) ext.restoreContext();
    });
    await page.waitForTimeout(3500);
    const r3 = await page.evaluate(() => ({ probe: window.__CZH_PROBE ? window.__CZH_PROBE() : null }));
    const s = await sample(page, 3000);
    results.ctx = { lose: r1, afterLose: r2, afterRestore: { ...r3, ...s } };
    log('RESTORE', JSON.stringify(results.ctx, null, 2));
    await page.screenshot({ path: SHOT(`${tag}-restored`), timeout: 90000 });
    await ctx.close();
  }

  else {
    log('unknown kind', kind);
  }
} finally {
  await browser.close();
}

fs.mkdirSync('shots', { recursive: true });
fs.writeFileSync(`shots/verify-${tag}.json`, JSON.stringify(results, null, 2));
log('\nSAVED shots/verify-' + tag + '.json');