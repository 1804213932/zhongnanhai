/* 六项改进的验收测试：
   ① 移动端车/船速度控件（分别可调、即时生效）
   ② 游船「中海环游」航线
   ③ 轿车「南海环绕 / 中海环绕 / 中海西部环绕」
   ④ 全园环绕沿园区道路、不入水、不穿建筑
   ⑤ 实时全园小地图（位置 + 路线 + 景点）
   ⑥ 移动端景点标签显隐开关
*/
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');

function ok(name, pass, extra) {
  console.log((pass ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  ' + extra : ''));
  return pass;
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const allPass = [];

/* ============ 桌面端：路线几何 ============ */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(9000);

  const info = await page.evaluate(() => {
    const out = {};
    out.roads = Object.keys(window.__CZ_ROAD_SEG || {});
    // 车行路线采样：用运行时曲线
    out.car = {};
    ['all', 'nanhai', 'zhonghai', 'west'].forEach((k) => {
      const c = window.__CZ_DEBUG.carCurves[k];
      if (!c) { out.car[k] = null; return; }
      const N = 600;
      const pts = [];
      for (let i = 0; i < N; i++) { const p = c.getPointAt(i / N); pts.push([+p.x.toFixed(1), +p.z.toFixed(1)]); }
      out.car[k] = { len: +c.getLength().toFixed(0), pts };
    });
    out.boat = {};
    ['nanhai', 'zhonghai', 'zhonghaiLoop'].forEach((k) => {
      const c = window.__CZ_DEBUG.boatCurves[k];
      if (!c) { out.boat[k] = null; return; }
      const N = 400;
      const pts = [];
      for (let i = 0; i < N; i++) { const p = c.getPointAt(i / N); pts.push([+p.x.toFixed(1), +p.z.toFixed(1)]); }
      out.boat[k] = { len: +c.getLength().toFixed(0), pts };
    });
    return out;
  });

  allPass.push(ok('道路段已登记', info.roads.length >= 8, JSON.stringify(info.roads)));
  allPass.push(ok('四条车行路线都存在', ['all', 'nanhai', 'zhonghai', 'west'].every((k) => info.car[k])));
  allPass.push(ok('三条游船航线都存在', ['nanhai', 'zhonghai', 'zhonghaiLoop'].every((k) => info.boat[k])));

  // 入水检测（车）
  const carWater = await page.evaluate((car) => {
    const res = {};
    Object.entries(car).forEach(([k, v]) => {
      if (!v) { res[k] = -1; return; }
      let bad = 0;
      v.pts.forEach(([x, z]) => { if (window.__CZ_DEBUG.isWaterPoint(x, z)) bad++; });
      res[k] = bad;
    });
    return res;
  }, info.car);
  allPass.push(ok('车行路线不入水', Object.values(carWater).every((v) => v === 0), JSON.stringify(carWater)));

  // 入水检测（船）
  const boatLand = await page.evaluate((boat) => {
    const res = {};
    Object.entries(boat).forEach(([k, v]) => {
      if (!v) { res[k] = -1; return; }
      let bad = 0;
      v.pts.forEach(([x, z]) => { if (!window.__CZ_DEBUG.isWaterPoint(x, z)) bad++; });
      res[k] = bad;
    });
    return res;
  }, info.boat);
  allPass.push(ok('游船航线不登岸', Object.values(boatLand).every((v) => v === 0), JSON.stringify(boatLand)));

  // 建筑碰撞检测
  const carHit = await page.evaluate((car) => {
    const res = {};
    Object.entries(car).forEach(([k, v]) => {
      if (!v) { res[k] = -1; return; }
      let hit = 0, first = null;
      v.pts.forEach(([x, z]) => {
        const b = window.__CZ_DEBUG.checkBlocked(x, z);
        if (b && b !== '太液池水域') { hit++; if (!first) first = { x, z, b }; }
      });
      res[k] = { hit, first };
    });
    return res;
  }, info.car);
  allPass.push(ok('车行路线不穿建筑', Object.values(carHit).every((v) => v.hit === 0), JSON.stringify(carHit)));

  // 车行路线必须整体更长（全园环绕 > 南海环绕 / 中海环绕）
  const L = { all: info.car.all.len, nanhai: info.car.nanhai.len, zhonghai: info.car.zhonghai.len, west: info.car.west.len };
  allPass.push(ok('全园环绕周长最长', L.all > L.nanhai && L.all > L.zhonghai && L.all > L.west, JSON.stringify(L)));
  allPass.push(ok('全园环绕长度合理(4000~5000m)', L.all > 4000 && L.all < 5000, String(L.all)));
  allPass.push(ok('中海环游长度合理(2000~2500m)', info.boat.zhonghaiLoop.len > 2000 && info.boat.zhonghaiLoop.len < 2500, String(info.boat.zhonghaiLoop.len)));

  // 中海环游必须真的到过中海北端（z < -700）和南端（z > 30）
  const zRange = info.boat.zhonghaiLoop.pts.reduce((a, p) => [Math.min(a[0], p[1]), Math.max(a[1], p[1])], [1e9, -1e9]);
  allPass.push(ok('中海环游覆盖中海南北全境', zRange[0] < -700 && zRange[1] > 30, JSON.stringify(zRange)));

  // 小地图：展开面板 → 等一帧刷新 → 读像素
  await page.evaluate(() => {
    const mb = document.getElementById('minimap-box');
    if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); }
  });
  await page.waitForTimeout(600);
  const mini = await page.evaluate(() => {
    const cv = document.getElementById('minimap-canvas');
    const g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let nonEmpty = 0;
    const colors = new Set();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 8) nonEmpty++;
      if (i % 400 === 0) colors.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
    }
    return { w: cv.width, h: cv.height, nonEmpty, total: cv.width * cv.height, colors: colors.size };
  });
  allPass.push(ok('小地图画布已绘制', mini.nonEmpty > mini.total * 0.9, JSON.stringify(mini)));
  allPass.push(ok('小地图内容有层次(多色)', mini.colors >= 5, String(mini.colors)));

  // 小地图必须能区分「有路线 / 无路线」：切到轿车应出现蓝色路线，切到游船应出现紫色路线。
  // 注意：路线配色在视觉返工中已从暖橙 #c2410c 改成冷色（车蓝 #1d4ed8 / 船紫 #7c3aed），
  // 因为橙色和园墙 #9c4b3f 几乎同色，半透明叠加后根本认不出来。判据必须同步改成冷色。
  // 另外不要用固定 sleep —— headless 软件渲染下 fps 可能只有 3~8，改成轮询等路线出现。
  const routePixels = await page.evaluate(async () => {
    const cv = document.getElementById('minimap-canvas');
    const g = cv.getContext('2d');
    function scan() {
      const d = g.getImageData(0, 0, cv.width, cv.height).data;
      let blue = 0, purple = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], gg = d[i + 1], bb = d[i + 2];
        if (bb > 140 && bb - r > 60) blue++;                        // #1d4ed8 系
        if (bb > 120 && r > 90 && bb - gg > 40 && r - gg > 20) purple++; // #7c3aed 系
      }
      return { blue, purple };
    }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // 等某一指标超过阈值的轮询（最多 6 秒）
    async function waitFor(pred) {
      for (let i = 0; i < 60; i++) {
        const s = scan();
        if (pred(s)) return s;
        await sleep(100);
      }
      return scan();
    }
    document.getElementById('btn-mode-aerial').click();
    await sleep(500);
    const aerial = scan();                                  // 鸟瞰：两种路线都不该有
    document.getElementById('btn-mode-car').click();
    const car = await waitFor((s) => s.blue > 200);         // 车行路线为蓝色
    document.getElementById('btn-mode-boat').click();
    const boat = await waitFor((s) => s.purple > 200);      // 游船航线为紫色
    return { aerial, car, boat };
  });
  allPass.push(ok('小地图在鸟瞰模式不画路线',
    routePixels.aerial.blue < 80 && routePixels.aerial.purple < 80, JSON.stringify(routePixels.aerial)));
  allPass.push(ok('小地图会画出车行路线',
    routePixels.car.blue > 200 && routePixels.car.blue > routePixels.aerial.blue * 3, JSON.stringify(routePixels)));
  allPass.push(ok('小地图会画出游船航线',
    routePixels.boat.purple > 200 && routePixels.boat.purple > routePixels.aerial.purple * 3, JSON.stringify(routePixels)));

  allPass.push(ok('页面无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | ')));
  await ctx.close();
}

/* ============ 移动端：HUD 控件 ============ */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(9000);

  // ① 车速控件
  const carUi = await page.evaluate(() => {
    document.getElementById('btn-mode-car').click();
    if (window.__czSyncVehicleUI) window.__czSyncVehicleUI();
    const card = document.getElementById('cz-veh-car');
    const wrap = document.getElementById('cz-veh');
    const before = window.__CZ_DEBUG.carState.speed;
    document.getElementById('cz-car-faster').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const mid = window.__CZ_DEBUG.carState.speed;
    document.getElementById('cz-car-slower').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.getElementById('cz-car-slower').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const after = window.__CZ_DEBUG.carState.speed;
    return {
      visible: !!(card && getComputedStyle(card).display !== 'none'),
      wrapVisible: !!(wrap && getComputedStyle(wrap).display !== 'none'),
      before, mid, after,
      slider: document.getElementById('car-speed-slider').value,
      label: document.getElementById('cz-car-spd-val').textContent,
      deskLabel: document.getElementById('car-speed-val').textContent
    };
  });
  allPass.push(ok('移动端车速控件可见', carUi.visible && carUi.wrapVisible, JSON.stringify(carUi)));
  allPass.push(ok('车速 + 即时生效', carUi.mid === carUi.before + 4, `${carUi.before} -> ${carUi.mid}`));
  allPass.push(ok('车速 − 即时生效', carUi.after === carUi.before - 4, `${carUi.mid} -> ${carUi.after}`));
  allPass.push(ok('车速与桌面滑杆同步', carUi.slider === String(carUi.after), `${carUi.slider} vs ${carUi.after}`));
  allPass.push(ok('车速读数已更新', carUi.label === String(carUi.after) && carUi.deskLabel.includes(String(carUi.after)), `${carUi.label} / ${carUi.deskLabel}`));

  // ② 船速控件（与车速独立）
  const boatUi = await page.evaluate(() => {
    const carBefore = window.__CZ_DEBUG.carState.speed;
    document.getElementById('btn-mode-boat').click();
    if (window.__czSyncVehicleUI) window.__czSyncVehicleUI();
    const card = document.getElementById('cz-veh-boat');
    const before = window.__CZ_DEBUG.boatState.speed;
    for (let i = 0; i < 3; i++) document.getElementById('cz-boat-faster').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const after = window.__CZ_DEBUG.boatState.speed;
    return {
      visible: !!(card && getComputedStyle(card).display !== 'none'),
      carCardHidden: getComputedStyle(document.getElementById('cz-veh-car')).display === 'none',
      before, after, carBefore, carStill: window.__CZ_DEBUG.carState.speed,
      slider: document.getElementById('boat-speed-slider').value
    };
  });
  allPass.push(ok('移动端船速控件可见', boatUi.visible && boatUi.carCardHidden, JSON.stringify(boatUi)));
  allPass.push(ok('船速 + 即时生效', boatUi.after === boatUi.before + 9, `${boatUi.before} -> ${boatUi.after}`));
  allPass.push(ok('船速与车速互不影响', boatUi.carStill === boatUi.carBefore, `car ${boatUi.carBefore} -> ${boatUi.carStill}`));
  allPass.push(ok('船速与桌面滑杆同步', boatUi.slider === String(boatUi.after), `${boatUi.slider} vs ${boatUi.after}`));

  // ③ 中海环游按钮
  const boatRoute = await page.evaluate(() => {
    const btn = document.getElementById('btn-boat-loop');
    if (!btn) return { missing: true };
    btn.click();
    return { lake: window.__CZ_DEBUG.boatState.lake, len: +window.__CZ_DEBUG.boatRouteLengths[window.__CZ_DEBUG.boatState.lake].toFixed(0), t: window.__CZ_DEBUG.boatState.t };
  });
  allPass.push(ok('中海环游按钮可用', !boatRoute.missing && boatRoute.lake === 'zhonghaiLoop', JSON.stringify(boatRoute)));

  /* ③b 底部提示条不得压住车/船卡片
     曾经长期存在：提示条居中在 bottom:150px，速度卡从 bottom 14px 起、高 164px，
     两者在标题行重叠 43px，「22 m/s」被盖掉。这里用几何相交做回归。 */
  for (const [mode, btnId, cardId] of [['car', 'btn-mode-car', 'cz-veh-car'], ['boat', 'btn-mode-boat', 'cz-veh-boat']]) {
    const g = await page.evaluate(([b, c]) => {
      document.getElementById(b).click();
      if (window.__czSyncVehicleUI) window.__czSyncVehicleUI();
      const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const hint = box(document.getElementById('cz-hint'));
      const card = box(document.getElementById(c));
      const inter = !!(hint && card && hint.x < card.x + card.w && hint.x + hint.w > card.x && hint.y < card.y + card.h && hint.y + hint.h > card.y);
      // 提示文案不能还在教用户用摇杆（车船模式下摇杆是隐藏的）
      const txt = (document.getElementById('cz-hint') || {}).textContent || '';
      return { hint, card, inter, txt, badCopy: /摇杆/.test(txt) };
    }, [btnId, cardId]);
    allPass.push(ok(`提示条不遮挡${mode === 'car' ? '车' : '船'}速卡片`, !g.inter && g.hint && g.card, `${JSON.stringify(g.hint)} vs ${JSON.stringify(g.card)}`));
    allPass.push(ok(`${mode === 'car' ? '车' : '船'}模式下提示文案正确`, !g.badCopy, g.txt));
  }
  await page.evaluate(() => document.getElementById('btn-mode-walk').click());
  await page.waitForTimeout(300);

  // ④ 移动端标签开关
  const labels = await page.evaluate(() => {
    const btn = document.getElementById('cz-m-labels');
    const layer = document.getElementById('labels-layer');
    if (!btn) return { missing: true };
    const before = layer.style.display !== 'none';
    btn.click();
    const afterOff = layer.style.display === 'none';
    // 关闭后画布交互必须仍然可用（pointer-events 未被禁用）
    const pe = getComputedStyle(document.getElementById('canvas-container')).pointerEvents;
    const childPE = Array.from(layer.children).map((c) => getComputedStyle(c).pointerEvents);
    btn.click();
    const afterOn = layer.style.display !== 'none';
    return { before, afterOff, afterOn, pe, childPEBlocking: childPE.some((v) => v === 'none') };
  });
  allPass.push(ok('移动端标签开关存在', !labels.missing));
  allPass.push(ok('标签可一键隐藏', labels.before === true && labels.afterOff === true, JSON.stringify(labels)));
  allPass.push(ok('标签可恢复显示', labels.afterOn === true, JSON.stringify(labels)));
  allPass.push(ok('隐藏标签不影响画布交互', labels.pe !== 'none', JSON.stringify({ pe: labels.pe })));

  // ⑤ 移动端 HUD 结构审计
  const audit = await page.evaluate(() => ({
    hud: document.querySelectorAll('#cz-mobile-hud').length,
    joy: document.querySelectorAll('#cz-joystick').length,
    veh: document.querySelectorAll('#cz-veh').length,
    labels: document.querySelectorAll('#cz-m-labels').length,
    touch: document.body.classList.contains('cz-touch')
  }));
  allPass.push(ok('移动端 HUD 唯一且齐全', audit.hud === 1 && audit.joy === 1 && audit.veh === 1 && audit.labels === 1, JSON.stringify(audit)));

  allPass.push(ok('移动端无 JS 错误', errs.length === 0, errs.slice(0, 3).join(' | ')));
  await ctx.close();
}

await browser.close();

const failed = allPass.filter((v) => !v).length;
console.log('\n========== ' + (allPass.length - failed) + '/' + allPass.length + ' PASS ==========');
process.exit(failed ? 1 : 0);
