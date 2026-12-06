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

const before = await p.evaluate(()=>({
  hasSync: typeof window.__czSyncFlyUI,
  hasEngSync: typeof (window.CZH.engine.syncMobileFlyUI),
  downDisp: getComputedStyle(document.getElementById('cz-m-down')).display,
}));
console.log('BEFORE', JSON.stringify(before));

await p.evaluate(()=>{ if(typeof setViewMode==='function') setViewMode('walk', true); });
await p.waitForTimeout(900);

const after = await p.evaluate(()=>({
  hasSync: typeof window.__czSyncFlyUI,
  downDisp: getComputedStyle(document.getElementById('cz-m-down')).display,
  downInline: document.getElementById('cz-m-down').style.display,
  jumpLbl: document.getElementById('cz-m-jump-lbl').textContent,
  flyMode: (typeof player!=='undefined') ? player.flyMode : 'n/a',
  viewMode2: (typeof viewMode!=='undefined') ? viewMode : 'n/a',
}));
console.log('AFTER', JSON.stringify(after));
console.log('ERRS', errs.length?errs.slice(0,4):'NONE');
await b.close();
