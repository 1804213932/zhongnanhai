import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });

// 桌面：小地图全景
{
  const p = await (await b.newContext({viewport:{width:1600,height:900}})).newPage();
  await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(9000);
  await p.evaluate(()=>{ const mb=document.getElementById('minimap-box'); mb.classList.remove('hidden'); mb.classList.add('flex'); });
  await p.evaluate(()=>document.getElementById('btn-mode-car').click());
  await p.waitForTimeout(3500);
  await p.locator('#minimap-box').screenshot({ path:'shots/f-minimap-car.png' });
  await p.evaluate(()=>document.getElementById('btn-mode-boat').click());
  await p.waitForTimeout(2000);
  await p.evaluate(()=>document.getElementById('btn-boat-loop').click());
  await p.waitForTimeout(3000);
  await p.locator('#minimap-box').screenshot({ path:'shots/f-minimap-boat.png' });
  await p.close();
}
// 移动端：车/船控件 + 标签按钮
{
  const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const p = await ctx.newPage();
  await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(9000);
  await p.evaluate(()=>document.getElementById('btn-mode-car').click());
  await p.waitForTimeout(2500);
  await p.screenshot({ path:'shots/f-mobile-car.png' });
  await p.locator('#cz-veh').screenshot({ path:'shots/f-mobile-veh-car.png' });
  await p.evaluate(()=>document.getElementById('btn-mode-boat').click());
  await p.waitForTimeout(2500);
  await p.locator('#cz-veh').screenshot({ path:'shots/f-mobile-veh-boat.png' });
  await p.screenshot({ path:'shots/f-mobile-boat.png' });
  await p.evaluate(()=>document.getElementById('btn-mode-walk').click());
  await p.waitForTimeout(2000);
  await p.screenshot({ path:'shots/f-mobile-walk.png' });
  await p.close();
}
await b.close();
console.log('shots saved');
