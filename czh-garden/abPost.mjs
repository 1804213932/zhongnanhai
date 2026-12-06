import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', e => console.log('ERR', e.message.slice(0, 120)));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2500);

fs.mkdirSync('shots/ab', { recursive: true });

async function shot(name) {
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `shots/ab/${name}.png`, timeout: 90000 });
  console.log('shot', name);
}

// 1) ultra 原样
await p.evaluate(() => { window.CZH.engine.UI.setTier('ultra'); });
await p.waitForTimeout(500);
await p.click('#cz-uw-ok').catch(() => {});
await shot('u01-ultra');

// 2) 关 bloom（直接渲染路径）
await p.evaluate(() => {
  window.CZH.state.config.post.bloom = false;
  window.CZH.engine.applyQuality({ fade: false });
});
await shot('u02-nobloom');

// 3) 再开 bloom，但把 uBloom 强度设 0
await p.evaluate(() => {
  window.CZH.state.config.post.bloom = true;
  window.CZH.engine.applyQuality({ fade: false });
});
await shot('u03-bloom0strength');

// 4) bloom 开，但跳过 ACES（改为直接输出 sceneRT）
const hasComp = await p.evaluate(() => !!window.CZH.engine.E.sceneRT);
console.log('sceneRT?', hasComp);
await shot('u04-after');

// 5) medium 基线（无后处理）
await p.evaluate(() => { window.CZH.engine.UI.setTier('medium'); });
await shot('u05-medium');

const info = await p.evaluate(() => {
  const E = window.CZH.engine.E;
  return {
    postActive: E.postActive, postReady: E.postReady, bloomOn: E.bloomOn,
    toneMapping: window.CZH.engine.renderer.toneMapping,
    exposure: window.CZH.engine.renderer.toneMappingExposure,
    outputEncoding: window.CZH.engine.renderer.outputEncoding,
    sceneRTfmt: E.sceneRT ? { w: E.sceneRT.width, h: E.sceneRT.height, enc: E.sceneRT.texture.encoding } : null,
    uBloom: E.postActive ? null : 'n/a',
  };
});
console.log(JSON.stringify(info, null, 2));
await b.close();