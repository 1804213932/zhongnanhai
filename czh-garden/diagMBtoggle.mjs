/* 验证「运动模糊独立开关 + 自定义档失效修复」
   断言：
   1) 各档位（low/medium/high/ultra）+ 手动开关的组合，E.mblurActive 与配置一致
   2) 切到 custom 后打开开关，mblurActive 必须为 true（原 bug 恒 false）
   3) 关闭后 mblurActive 必须为 false，且若泛光也关，postActive 应退掉
   4) 面板里的独立开关 DOM 在非 custom 档也可见，且 aria-checked 与真实状态一致
*/
import { chromium } from 'playwright';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=gl', '--enable-gpu'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

await p.goto(FILE, { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__CZH_READY, { timeout: 120000 });
await p.waitForTimeout(1200);

/* 直接驱动状态机：不点 UI（避免抽屉遮挡），但同步调用与 UI 相同的代码路径 */
async function setTierPreset(tier) {
  return p.evaluate((t) => {
    const CZH = window.CZH; const E = window.CZH.engine.E;
    CZH.state.preset = t;
    CZH.state.userOverrode = true;
    CZH.state.config = JSON.parse(JSON.stringify(t === 'custom' ? CZH.PRESETS.high : CZH.PRESETS[t]));
    E.scaleOverride = null;
    window.CZH.engine.applyQuality({ fade: false });
    return { active: !!E.mblurActive, post: !!E.postActive, want: !!CZH.state.config.post.motionBlur };
  }, tier);
}

async function setMB(on) {
  return p.evaluate((v) => {
    const CZH = window.CZH; const E = window.CZH.engine.E;
    CZH.setPath(CZH.state.config, 'post.motionBlur', v);
    const applied = E.setMotionBlur(v);
    return { active: !!E.mblurActive, post: !!E.postActive, applied: !!applied, want: !!CZH.state.config.post.motionBlur };
  }, on);
}

const rows = [];
for (const tier of ['low', 'medium', 'high', 'ultra', 'custom']) {
  const base = await setTierPreset(tier);
  const on = await setMB(true);
  const off = await setMB(false);
  rows.push({ tier, defaultWant: base.want, baseActive: base.active, onActive: on.active, offActive: off.active, offPost: off.post });
}
console.log('tier            defWant  baseAct  ON->act  OFF->act  OFF->post');
for (const r of rows) {
  console.log(
    r.tier.padEnd(15),
    String(r.defaultWant).padEnd(8),
    String(r.baseActive).padEnd(8),
    String(r.onActive).padEnd(8),
    String(r.offActive).padEnd(9),
    String(r.offPost)
  );
}

/* 关键断言 */
const fail = [];
for (const r of rows) {
  if (r.onActive !== true) fail.push(`${r.tier}: 打开开关后 mblurActive=false`);
  if (r.offActive !== false) fail.push(`${r.tier}: 关闭开关后 mblurActive 仍为 true`);
}

/* UI：独立开关在 non-custom 档也必须存在 */
await setTierPreset('medium');
await p.evaluate(() => { window.CZH.engine.UI.openSheet(); });
await p.waitForTimeout(350);
const uiMid = await p.evaluate(() => {
  const el = document.getElementById('cz-sw-mblur');
  return {
    exists: !!el,
    disabled: !!(el && el.disabled),
    ariaOn: el ? el.getAttribute('aria-checked') : null,
    label: (() => {
      const row = el && el.closest('.cz-row');
      return row ? row.querySelector('.cz-label').textContent.trim().slice(0, 30) : null;
    })(),
    inCustomOnly: !!(el && el.closest('.cz-sheet-body') && document.body.innerHTML.indexOf('自定义参数') > -1)
  };
});
console.log('\nUI(medium):', JSON.stringify(uiMid));

/* 点一次开关，验证真实生效 + aria 同步 */
await p.click('#cz-sw-mblur');
await p.waitForTimeout(260);
const afterClick = await p.evaluate(() => {
  const E = window.CZH.engine.E; const el = document.getElementById('cz-sw-mblur');
  return {
    active: !!E.mblurActive, post: !!E.postActive,
    ariaOn: el.getAttribute('aria-checked'),
    clsOn: el.classList.contains('on'),
    cfg: !!window.CZH.state.config.post.motionBlur,
    preset: window.CZH.state.preset
  };
});
console.log('点击后:', JSON.stringify(afterClick));
if (!afterClick.active) fail.push('UI 点击后 mblurActive 未生效');
if (afterClick.ariaOn !== 'true') fail.push('UI 点击后 aria-checked 未同步');
if (afterClick.preset === 'custom') fail.push('独立开关不应把档位改成 custom');

await p.click('#cz-sw-mblur');
await p.waitForTimeout(260);
const afterOff = await p.evaluate(() => {
  const E = window.CZH.engine.E; const el = document.getElementById('cz-sw-mblur');
  return { active: !!E.mblurActive, post: !!E.postActive, ariaOn: el.getAttribute('aria-checked'), cfg: !!window.CZH.state.config.post.motionBlur };
});
console.log('再点击:', JSON.stringify(afterOff));
if (afterOff.active) fail.push('UI 再点击后 mblurActive 未关闭');
if (afterOff.post) fail.push('medium 档泛光也关，关闭 mblur 后 postActive 应退掉');

await p.screenshot({ path: 'shots/mb-sheet.png' });
console.log('\n页面错误:', errs.length ? errs.slice(0, 6) : '无');
if (fail.length) { console.log('\n❌ 失败项:'); fail.forEach((x) => console.log('  - ' + x)); }
else console.log('\n✅ 全部通过');
await b.close();
process.exit(fail.length || errs.length ? 1 : 0);
