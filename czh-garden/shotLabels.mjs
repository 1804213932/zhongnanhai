import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true,
  userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'});
const p = await ctx.newPage();
await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(9000);
// 标签开启态
await p.locator('#cz-hud-top').screenshot({ path:'shots/lab-on.png' });
// 关闭标签
await p.evaluate(()=>document.getElementById('cz-m-labels').click());
await p.waitForTimeout(700);
await p.locator('#cz-hud-top').screenshot({ path:'shots/lab-off.png' });
const st = await p.evaluate(()=>({
  layerDisplay: document.getElementById('labels-layer').style.display,
  btnClass: document.getElementById('cz-m-labels').className,
  aria: document.getElementById('cz-m-labels').getAttribute('aria-pressed'),
  icon: document.querySelector('#cz-m-labels .ico').textContent,
  canvasPE: getComputedStyle(document.getElementById('canvas-container')).pointerEvents
}));
console.log(JSON.stringify(st));
// 再打开
await p.evaluate(()=>document.getElementById('cz-m-labels').click());
await p.waitForTimeout(600);
const st2 = await p.evaluate(()=>({
  layerDisplay: document.getElementById('labels-layer').style.display,
  icon: document.querySelector('#cz-m-labels .ico').textContent
}));
console.log(JSON.stringify(st2));
await b.close();
