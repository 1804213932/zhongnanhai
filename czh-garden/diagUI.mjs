import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

async function dump(label) {
  const r = await p.evaluate(() => {
    const cp = document.querySelector('#control-panel');
    const nav = [...document.querySelectorAll('body > *')].slice(0, 14).map(e => {
      const cs = getComputedStyle(e);
      return { tag: e.tagName + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').slice(0, 2).join('.') : ''), disp: cs.display, op: cs.opacity, vis: cs.visibility, z: cs.zIndex };
    });
    return { bodyCls: document.body.className, cpDisp: cp ? getComputedStyle(cp).display : 'NO ELEMENT', cpOpacity: cp ? getComputedStyle(cp).opacity : null, nodes: nav };
  });
  console.log(label, JSON.stringify(r, null, 1));
}

await dump('BEFORE');
await p.evaluate(() => { window.CZH.engine.UI.setTier('ultra'); });
await p.waitForTimeout(400);
const warnExists = await p.evaluate(() => !!document.getElementById('cz-uw-ok'));
console.log('warn modal exists?', warnExists);
if (warnExists) await p.click('#cz-uw-ok');
await p.waitForTimeout(2500);
await dump('AFTER-ULTRA');
await p.screenshot({ path: 'shots/diag-ui.png' });
await b.close();