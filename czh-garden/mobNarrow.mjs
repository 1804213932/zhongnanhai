import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport:{width:844,height:390}, deviceScaleFactor:2, isMobile:true, hasTouch:true,
  userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const p = await ctx.newPage();
await p.addInitScript(()=>localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'medium',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url,{waitUntil:'load',timeout:240000});
await p.waitForFunction(()=>window.__CZH_READY===true,null,{timeout:240000});
await p.waitForTimeout(2200);
await p.evaluate(()=>{ if(typeof setViewMode==='function') setViewMode('walk', true); });
await p.waitForTimeout(800);
const r = await p.evaluate(()=>{
  const pick=(id)=>{const el=document.getElementById(id); if(!el) return 'MISSING';
    const b=el.getBoundingClientRect(); const cs=getComputedStyle(el);
    return {display:cs.display, rect:[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)],
      overflow: b.right>innerWidth+1 || b.bottom>innerHeight+1 || b.x<-1 || b.y<-1};};
  return { vw:innerWidth, vh:innerHeight,
    joy:pick('cz-joystick-wrap'), actions:pick('cz-actions'),
    down:pick('cz-m-down'), walk:pick('walk-controls'),
    overlap: (()=>{const a=document.getElementById('cz-joystick-wrap').getBoundingClientRect();
      const c=document.getElementById('cz-actions').getBoundingClientRect();
      return !(a.right<c.left||c.right<a.left||a.bottom<c.top||c.bottom<a.top);})()
  };
});
console.log(JSON.stringify(r,null,2));
await p.screenshot({path:'shots/mob_narrow_landscape.png'});
await b.close();
