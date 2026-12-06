/* 确定性验证：直接统计后处理全屏 pass 的绘制次数。
   这比像素对拍可靠 —— 场景本身每帧都在变（风动树叶 / 水面波纹 / 云影），
   任何两帧对拍都带 ~2-4 的基线噪声，会把真实的 pass 差异淹没。

   期望的 quad draw 次数（不含主场景那 1 次）：
     bloom on  + mblur on  → mblur + bright + blurH + blurV + comp = 5
     bloom on  + mblur off → bright + blurH + blurV + comp         = 4
     bloom off + mblur on  → mblur + comp                          = 2
     bloom off + mblur off → 不进 post 链（0）
*/
import { chromium } from 'playwright';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=gl', '--enable-gpu'] });
const ctx = await b.newContext({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__CZH_READY, { timeout: 120000 });
await p.waitForTimeout(1800);

/* 在页面内直接统计一帧 renderFrame 的 draw call 增量。
   renderer.info.autoReset 默认 true，每次 render() 都会重置，
   所以不能用它累计 —— 改为代理 renderer.render 来计数。 */
await p.evaluate(() => {
  const E = window.CZH.engine.E;
  const r = window.CZH.engine.renderer;
  if (!E._quadCount) {
    E._quadCount = 0;
    const orig = r.render.bind(r);
    r.render = function (scene, cam) {
      if (scene === E.quadScene) E._quadCount++;
      return orig(scene, cam);
    };
  }
});

async function measure(bloom, mblur) {
  return p.evaluate(({ bloom, mblur }) => {
    const CZH = window.CZH; const E = window.CZH.engine.E;
    CZH.state.config.post.bloom = bloom;
    CZH.setPath(CZH.state.config, 'post.motionBlur', mblur);
    window.CZH.engine.applyQuality({ fade: false });
    // 手动跑一帧，单独计数（不受主循环干扰）
    E._quadCount = 0;
    window.CZH.engine.renderFrame();
    return {
      quads: E._quadCount,
      active: !!E.mblurActive,
      post: !!E.postActive,
      bloomOn: !!E.bloomOn,
      uBloom: E.postMatsRef ? E.postMatsRef.comp.uniforms.uBloom.value : null,
      uVig: E.postMatsRef ? E.postMatsRef.comp.uniforms.uVignette.value : null
    };
  }, { bloom, mblur });
}

const cases = [
  [true, true, 5],
  [true, false, 4],
  [false, true, 2],
  [false, false, 0]
];

const fail = [];
console.log('bloom  mblur | quads  expect | active post bloomOn uBloom uVig');
for (const [bloom, mblur, expect] of cases) {
  const r = await measure(bloom, mblur);
  const ok = r.quads === expect;
  console.log(
    String(bloom).padEnd(6),
    String(mblur).padEnd(5), '|',
    String(r.quads).padEnd(6),
    String(expect).padEnd(6), '|',
    String(r.active).padEnd(6),
    String(r.post).padEnd(4),
    String(r.bloomOn).padEnd(7),
    String(r.uBloom).padEnd(6),
    r.uVig,
    ok ? '' : '  <-- 不符'
  );
  if (!ok) fail.push(`bloom=${bloom} mblur=${mblur}: quad=${r.quads} 期望 ${expect}`);
  if (r.active !== mblur) fail.push(`bloom=${bloom} mblur=${mblur}: mblurActive=${r.active}`);
  // 泛光关时必须 uBloom=0 / uVig=0，否则会污染画面
  if (!bloom && (r.uBloom !== 0 || r.uVig !== 0)) fail.push(`bloom=false 但 uBloom=${r.uBloom} uVig=${r.uVig}（应为 0）`);
}

console.log('\n错误:', errs.length ? errs.slice(0, 4) : '无');
if (fail.length) { console.log('❌'); fail.forEach((x) => console.log('  - ' + x)); }
else console.log('✅ 后处理 pass 数与开关状态完全对应');
await b.close();
process.exit(fail.length || errs.length ? 1 : 0);
