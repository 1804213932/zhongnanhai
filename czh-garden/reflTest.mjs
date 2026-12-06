import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', e => console.log('ERR', e.message.slice(0, 140)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);
fs.mkdirSync('shots/refl', { recursive: true });

// 切 ultra（会弹风险确认，需点确认）
await p.evaluate(() => window.CZH.engine.UI.setTier('ultra'));
await p.waitForTimeout(600);
if (await p.$('#cz-uw-ok')) {
  await p.evaluate(() => document.querySelector('#cz-uw-ok').click());
  await p.waitForTimeout(400);
}
await p.waitForTimeout(2500);

// 切到步行模式（平视湖面 → 掠射角，菲涅尔反射最强）
async function shot(name) {
  await p.waitForTimeout(2200);
  await p.screenshot({ path: `shots/refl/${name}.png`, timeout: 90000 });
  console.log('shot', name, JSON.stringify(await p.evaluate(() => {
    const s = window.__CZH_STATE();
    return { mode: s.viewMode, cam: s.camera, player: s.player };
  })));
}

await p.waitForTimeout(500);

// 用原版按钮切步行
// 游船模式：船在湖中央，平视水面，观察倒影最佳
const boatBtn = await p.$('#btn-mode-boat');
if (boatBtn) { await boatBtn.click(); await p.waitForTimeout(2500); }
else console.log('no boat btn');

// 把玩家放到湖边、面朝水面
// 站到北岸边、面朝湖面（掠射角最大，菲涅尔反射最强）
await p.evaluate(() => {
  const S = window.CZH.engine;
  // 通过 UI 暴露的接口无法直接改，这里用玩家对象（场景闭包内全局可见）
  if (window.player === undefined) {
    // player 在闭包内，尝试通过 __CZH_STATE 读取确认存在
  }
});
await shot('walk-ultra');

// 关闭反射做对照
await p.evaluate(() => {
  window.CZH.state.config.water.reflection = false;
  window.CZH.engine.applyQuality({ fade: false });
});
await shot('walk-norefl');

// 恢复反射
await p.evaluate(() => {
  window.CZH.state.config.water.reflection = true;
  window.CZH.engine.applyQuality({ fade: false });
});
await shot('walk-ultra2');

const info = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  return {
    hasRT: !!E.reflectRT,
    rtSize: E.reflectRT ? [E.reflectRT.width, E.reflectRT.height] : null,
    useRefl: window.CZH.engine.waterUniforms.uUseReflection ? window.CZH.engine.waterUniforms.uUseReflection.value : 'MISSING',
    texBound: !!(window.CZH.engine.waterUniforms.uReflection && window.CZH.engine.waterUniforms.uReflection.value),
    reflectLast: E.reflectLast, reflectFrame: E.reflectFrame,
  };
});
console.log('REFL INFO', JSON.stringify(info, null, 2));
await b.close();