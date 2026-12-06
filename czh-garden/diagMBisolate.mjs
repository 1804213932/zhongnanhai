/* 隔离验证：让后处理链始终开启（泛光 on），只切换运动模糊，
   这样 on/off 的像素差就只剩运动模糊本身的贡献。
   期望：静止 ≈ 0（uMinPx 软阈值生效），运动中明显 > 0（拖影）。
*/
import { chromium } from 'playwright';
import fs from 'fs';
import sharp from 'sharp';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=gl', '--enable-gpu'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__CZH_READY, { timeout: 120000 });
await p.waitForTimeout(2000);

await p.evaluate(() => {
  const CZH = window.CZH;
  CZH.state.preset = 'high';                    // high: bloom 与 motionBlur 默认都开
  CZH.state.config = JSON.parse(JSON.stringify(CZH.PRESETS.high));
  CZH.state.config.post.bloom = true;           // 保证 post 链常驻
  CZH.engine.applyQuality({ fade: false });
  if (typeof window.setViewMode === 'function') window.setViewMode('walk');
});
await p.waitForTimeout(1600);

async function setMB(v) {
  return p.evaluate((on) => {
    const CZH = window.CZH;
    CZH.setPath(CZH.state.config, 'post.motionBlur', on);
    const wasBloom = CZH.state.config.post.bloom;
    CZH.state.config.post.bloom = true;   // 保持常驻，避免链被退掉
    const r = window.CZH.engine.E.setMotionBlur(on);
    CZH.state.config.post.bloom = wasBloom;
    return { applied: !!r, post: !!window.CZH.engine.E.postActive };
  }, v);
}

async function grab(tag) {
  fs.writeFileSync(`shots/mbi-${tag}.png`, await p.screenshot({ type: 'png' }));
}
async function settle() { await p.waitForTimeout(800); }

await settle(); await setMB(false); await settle(); await grab('static-off');
await setMB(true);  await settle(); await grab('static-on');

async function walk(shotTag) {
  await settle();
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })));
  await p.waitForTimeout(340);
  await grab(shotTag);
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })));
  await p.waitForTimeout(600);
}
await setMB(false); await walk('walk-off');
await setMB(true);  await walk('walk-on');

const st = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  return { active: !!E.mblurActive, post: !!E.postActive, uni: {
    strength: E.postMatsRef ? E.postMatsRef.mblur.uniforms.uStrength.value : null,
    minPx: E.postMatsRef ? E.postMatsRef.mblur.uniforms.uMinPx.value : null
  } };
});
console.log('状态:', JSON.stringify(st));

async function diff(a, c) {
  const A = await sharp(a).raw().toBuffer({ resolveWithObject: true });
  const B = await sharp(c).raw().toBuffer({ resolveWithObject: true });
  const n = Math.min(A.data.length, B.data.length);
  let sum = 0, over8 = 0, over24 = 0;
  for (let i = 0; i < n; i += 3) {
    const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]);
    sum += d; if (d > 8) over8++; if (d > 24) over24++;
  }
  const px = n / 3;
  return { mean: +(sum / px).toFixed(3), over8: +(over8 / px * 100).toFixed(2), over24: +(over24 / px * 100).toFixed(2) };
}
const r1 = await diff('shots/mbi-static-off.png', 'shots/mbi-static-on.png');
const r2 = await diff('shots/mbi-walk-off.png', 'shots/mbi-walk-on.png');
console.log('静止 on vs off  mean=' + r1.mean, ' >8:', r1.over8 + '%');
console.log('运动 on vs off  mean=' + r2.mean, ' >8:', r2.over8 + '%');
console.log('错误:', errs.length ? errs.slice(0, 4) : '无');

const fail = [];
if (r1.mean > 1.2) fail.push(`静止时差异过大 (${r1.mean})，运动模糊在静止态不该产生拖影`);
if (r2.mean < r1.mean * 2.5) fail.push(`运动中差异不明显 (${r2.mean} vs 静止 ${r1.mean})，拖影可能未真正生效`);
console.log(fail.length ? '❌ ' + fail.join(' | ') : '✅ 通过：静止无拖影，运动有拖影');
await b.close();
