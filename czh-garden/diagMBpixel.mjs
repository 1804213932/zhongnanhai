/* 验证运动模糊「真的在画面上生效 / 真的完全禁用」
   方法：固定相机，连续两帧截图做像素差。
   - 打开：步行前进一步，画面应有拖影（拖影表现为与"关闭态"的差异）
   - 关闭：同样前进一步，与静态帧的差异应只来自位移本身，且不含 mblur pass
   更严谨的做法：同一相机位姿下，对比 on/off 两帧 —— 静止时两者应几乎相同
   （shader 里有 uMinPx 软阈值 + 近场门控，静止必然不模糊）；
   运动中两者应有明显差异。
*/
import { chromium } from 'playwright';
import fs from 'fs';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=gl', '--enable-gpu'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__CZH_READY, { timeout: 120000 });
await p.waitForTimeout(2000);

// 进入步行态，站到一处有明显中景植被的位置
await p.evaluate(() => {
  const CZH = window.CZH;
  CZH.state.preset = 'medium';
  CZH.state.config = JSON.parse(JSON.stringify(CZH.PRESETS.medium));
  CZH.engine.applyQuality({ fade: false });
  if (typeof window.setViewMode === 'function') window.setViewMode('walk');
});
await p.waitForTimeout(1500);

async function setMB(v) {
  return p.evaluate((on) => {
    const CZH = window.CZH;
    CZH.setPath(CZH.state.config, 'post.motionBlur', on);
    return window.CZH.engine.E.setMotionBlur(on);
  }, v);
}

async function grab(tag) {
  const buf = await p.screenshot({ type: 'png' });
  fs.writeFileSync(`shots/mbv-${tag}.png`, buf);
  return `shots/mbv-${tag}.png`;
}

// 静止对比：先停 600ms 让相机完全静止
async function settle() { await p.waitForTimeout(700); }

// 1) 静止：on vs off 应几乎一致
await settle();
await setMB(false); await settle(); const sOff = await grab('static-off');
await setMB(true);  await settle(); const sOn  = await grab('static-on');

// 2) 运动中：用键盘 W 前进，两帧都取"已开始移动"的同一时段
async function walkShot(v, tag) {
  await setMB(v);
  await settle();
  await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); });
  await p.waitForTimeout(320);
  const f = await grab(tag);
  await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); });
  await p.waitForTimeout(500);
  return f;
}
const mOff = await walkShot(false, 'walk-off');
const mOn = await walkShot(true, 'walk-on');

const st = await p.evaluate(() => {
  const E = window.CZH.engine.E; const s = window.CZH.engine.snapshot();
  return { active: !!E.mblurActive, post: !!E.postActive, depth: !!E.sceneRT.depthTexture, snap: { calls: s.calls, tris: s.triangles } };
});
console.log('最终状态:', JSON.stringify(st));

// 关闭后应彻底禁用
await setMB(false);
await p.waitForTimeout(300);
const offFinal = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  return { active: !!E.mblurActive, post: !!E.postActive };
});
console.log('关闭后:', JSON.stringify(offFinal));
console.log('错误:', errs.length ? errs.slice(0, 5) : '无');
await b.close();
