import { chromium } from 'playwright';
import fs from 'fs';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text()); });
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
await p.evaluate(() => { const mb = document.getElementById('minimap-box'); if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); } });
await p.waitForTimeout(500);

async function dump(tag) {
  const info = await p.evaluate(() => {
    const mb = document.getElementById('minimap-box');
    const cv = document.getElementById('minimap-canvas');
    const r = mb ? mb.getBoundingClientRect() : null;
    const cs = mb ? getComputedStyle(mb) : null;
    const D = window.__CZ_DEBUG;
    let curveInfo = null;
    if (D) {
      const c = D.carCurves && D.carCurves[D.carState.route];
      curveInfo = {
        route: D.carState.route, mode: D.viewMode,
        hasCurve: !!c,
        keys: D.carCurves ? Object.keys(D.carCurves) : null,
        p0: c ? [c.getPointAt(0).x, c.getPointAt(0).z] : null,
        pmid: c ? [c.getPointAt(0.5).x, c.getPointAt(0.5).z] : null,
        t: D.carState.t,
      };
    }
    return {
      cls: mb ? mb.className : null,
      rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
      display: cs ? cs.display : null,
      cvSize: cv ? [cv.width, cv.height] : null,
      curveInfo,
      dataUrl: cv ? cv.toDataURL('image/png') : null,
    };
  });
  if (info.dataUrl) fs.writeFileSync(`shots/mini-${tag}.png`, Buffer.from(info.dataUrl.split(',')[1], 'base64'));
  const { dataUrl, ...rest } = info;
  console.log(tag, JSON.stringify(rest));
}

await p.click('#btn-mode-aerial'); await p.waitForTimeout(600); await dump('aerial');
await p.click('#btn-mode-car');    await p.waitForTimeout(800); await dump('car');
await p.click('#btn-mode-boat');   await p.waitForTimeout(800); await dump('boat');
console.log('ERRS', errs.slice(0, 5));
await b.close();
