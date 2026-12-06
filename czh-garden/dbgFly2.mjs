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

// 真实点击移动端「飞行」按钮
await p.click('#cz-m-fly');
await p.waitForTimeout(900);
const afterFly = await p.evaluate(()=>({
  downDisp: getComputedStyle(document.getElementById('cz-m-down')).display,
  jumpLbl: document.getElementById('cz-m-jump-lbl').textContent,
  flyOn: document.getElementById('cz-m-fly').classList.contains('on'),
  camY: +window.CZH.engine.camera.position.y.toFixed(1),
  downRect: (()=>{const r=document.getElementById('cz-m-down').getBoundingClientRect();
    return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)];})(),
}));
console.log('AFTER FLY CLICK', JSON.stringify(afterFly));

// 再通过移动菜单切到鸟瞰，下降应变回隐藏
await p.click('#cz-m-menu');
await p.waitForTimeout(700);
await p.click('[data-mode="aerial"]');
await p.waitForTimeout(900);
const afterAerial = await p.evaluate(()=>({
  downDisp: getComputedStyle(document.getElementById('cz-m-down')).display,
  jumpLbl: document.getElementById('cz-m-jump-lbl').textContent,
  flyOn: document.getElementById('cz-m-fly').classList.contains('on'),
}));
console.log('AFTER AERIAL', JSON.stringify(afterAerial));

// 再从菜单切回步行（非飞行）
await p.click('#cz-m-menu');
await p.waitForTimeout(700);
await p.click('[data-mode="walk"]');
await p.waitForTimeout(900);
const afterWalk = await p.evaluate(()=>({
  downDisp: getComputedStyle(document.getElementById('cz-m-down')).display,
  jumpLbl: document.getElementById('cz-m-jump-lbl').textContent,
  camY: +window.CZH.engine.camera.position.y.toFixed(1),
}));
console.log('AFTER WALK', JSON.stringify(afterWalk));
console.log('ERRS', errs.length?errs.slice(0,4):'NONE');
await b.close();
