import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });
for (const vw of [360, 390, 414]) {
  const ctx = await b.newContext({ viewport:{width:vw,height:844}, isMobile:true, hasTouch:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'});
  const p = await ctx.newPage();
  await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(8500);
  const r = await p.evaluate(() => {
    const top = document.getElementById('cz-hud-top');
    const bars = Array.from(top.querySelectorAll('.cz-topbar'));
    const vw = window.innerWidth;
    return {
      vw,
      topRect: top.getBoundingClientRect().width,
      bars: bars.map(b=>{const r=b.getBoundingClientRect(); return {x:+r.x.toFixed(0), w:+r.width.toFixed(0), right:+r.right.toFixed(0), over: +(r.right-vw).toFixed(1)};}),
      pureRight: (()=>{ const e=document.getElementById('cz-m-pure'); const r=e.getBoundingClientRect(); return {right:+r.right.toFixed(0), over:+(r.right-vw).toFixed(1)}; })(),
      scrollW: document.documentElement.scrollWidth
    };
  });
  console.log(JSON.stringify(r));
  await ctx.close();
}
await b.close();
