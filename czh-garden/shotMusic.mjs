import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');
const OUT = path.resolve('shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/* 桌面 */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);
  await page.evaluate(() => { window.MUSIC.play(); });
  await page.waitForTimeout(900);
  const box = await page.evaluate(() => {
    const c = document.querySelector('.cz-music-card');
    if (!c) return null;
    c.scrollIntoView({ block: 'center' });
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  console.log('desk music card:', JSON.stringify(box));
  await page.waitForTimeout(500);
  if (box) {
    await page.screenshot({ path: path.join(OUT, 'd-music.png'), clip: { x: Math.max(0, box.x - 22), y: Math.max(0, box.y - 42), width: box.w + 44, height: box.h + 64 } });
  }
  await page.screenshot({ path: path.join(OUT, 'd-music-full.png') });
  await ctx.close();
}

/* 移动 */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);
  await page.evaluate(() => { const b = document.querySelector('#cz-m-menu'); if (b) b.click(); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.MUSIC.play(); });
  await page.waitForTimeout(800);
  const box = await page.evaluate(() => {
    const c = document.querySelector('#cz-mm-env .cz-music-card');
    if (!c) return null;
    c.scrollIntoView({ block: 'center' });
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  console.log('mob music card:', JSON.stringify(box));
  await page.waitForTimeout(500);
  if (box) {
    await page.screenshot({ path: path.join(OUT, 'm-music.png'), clip: { x: 0, y: Math.max(0, box.y - 46), width: 390, height: Math.min(844, box.h + 70) } });
  }
  await page.screenshot({ path: path.join(OUT, 'm-music-full.png') });
  // 车/船路线胶囊
  await page.evaluate(() => { const b = document.querySelector('#cz-mm-close2, #cz-mm-close'); if (b) b.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { document.getElementById('btn-mode-car').click(); });
  await page.waitForTimeout(1500);
  const vb = await page.evaluate(() => {
    const c = document.getElementById('cz-veh-car');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, vis: r.width > 0 };
  });
  console.log('car card:', JSON.stringify(vb));
  if (vb && vb.vis) {
    await page.screenshot({ path: path.join(OUT, 'm-car-routes.png'), clip: { x: Math.max(0, vb.x - 10), y: Math.max(0, vb.y - 10), width: vb.w + 20, height: vb.h + 20 } });
  }
  await page.screenshot({ path: path.join(OUT, 'm-car-full.png') });
  await ctx.close();
}
await browser.close();

for (const f of ['d-music.png', 'm-music.png', 'm-car-routes.png']) {
  const p = path.join(OUT, f);
  if (!fs.existsSync(p)) continue;
  const m = await sharp(p).metadata();
  await sharp(p).resize({ width: Math.min(1500, Math.round(m.width * 1.6)), kernel: 'lanczos3' }).toFile(path.join(OUT, f.replace('.png', '@x.png')));
}
console.log('done');
