import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true,
  userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const p = await ctx.newPage();
const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});
p.on('pageerror',e=>errs.push('PAGEERR '+e.message.slice(0,200)));
await p.addInitScript(()=>localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'medium',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url,{waitUntil:'load',timeout:240000});
await p.waitForFunction(()=>window.__CZH_READY===true,null,{timeout:240000});
await p.waitForTimeout(2200);

// 切步行
await p.click('#cz-m-menu'); await p.waitForTimeout(600);
await p.click('[data-mode="walk"]'); await p.waitForTimeout(900);
const p0 = await p.evaluate(()=>({x:+window.CZH.engine.camera.position.x.toFixed(1), y:+window.CZH.engine.camera.position.y.toFixed(1), z:+window.CZH.engine.camera.position.z.toFixed(1)}));

// 用 cz 摇杆向上推（前进）
const box = await p.locator('#cz-joystick').boundingBox();
const cx = box.x + box.width/2, cy = box.y + box.height/2;
await p.mouse.move(cx, cy);
await p.mouse.down();
await p.mouse.move(cx, cy - 34, {steps: 4});
await p.waitForTimeout(1600);
await p.mouse.up();
await p.waitForTimeout(400);
const p1 = await p.evaluate(()=>({x:+window.CZH.engine.camera.position.x.toFixed(1), y:+window.CZH.engine.camera.position.y.toFixed(1), z:+window.CZH.engine.camera.position.z.toFixed(1)}));

const dist = Math.hypot(p1.x-p0.x, p1.z-p0.z);
console.log(JSON.stringify({ from:p0, to:p1, movedMeters:+dist.toFixed(1), walkedOk: dist > 3, errors: errs.length?errs.slice(0,4):'NONE' }, null, 2));
await p.screenshot({path:'shots/mob_walk_final.png'});
await b.close();
