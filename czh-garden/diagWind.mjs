/* 实测风动是否生效：同一机位连续取帧，比较树叶区域像素差异 */
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport:{width:800,height:600} });
await p.addInitScript(()=>localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url,{waitUntil:'load',timeout:240000});
await p.waitForFunction(()=>window.__CZH_READY===true,null,{timeout:240000});
await p.waitForTimeout(2500);

// 站到竹林前，近距离看叶子
const info = await p.evaluate(()=>{
  const eng=window.CZH.engine, cam=eng.camera, scene=eng.scene;
  let sx=0,sz=0,n=0;
  scene.traverse(o=>{ if(o.isMesh&&o.userData&&o.userData.role==='leaf'){const bb=o.userData.bbox; if(bb){sx+=(bb.minX+bb.maxX)/2;sz+=(bb.minZ+bb.maxZ)/2;n++;}} });
  const cx=n?sx/n:0, cz=n?sz/n:0;
  cam.position.set(cx+7, 6.5, cz+7);
  cam.lookAt(cx, 7.5, cz);
  cam.updateMatrixWorld(true);
  return {n,cx:+cx.toFixed(1),cz:+cz.toFixed(1)};
});
console.log('bamboo', JSON.stringify(info));
await p.waitForTimeout(1200);

// 采样：先关风场，再看位移是否为 0
async function diff(tag, frames=6, delayMs=180){
  const bufs=[];
  for(let i=0;i<frames;i++){
    const buf = await p.screenshot({ clip:{x:200,y:80,width:400,height:380} });
    bufs.push(buf);
    await p.waitForTimeout(delayMs);
  }
  // 用 sharp 比较
  const sharp = (await import('sharp')).default;
  let tot=0;
  for(let i=1;i<bufs.length;i++){
    const a = await sharp(bufs[0]).raw().toBuffer({resolveWithObject:true});
    const c = await sharp(bufs[i]).raw().toBuffer({resolveWithObject:true});
    let s=0;
    for(let k=0;k<a.data.length;k+=3){ s += Math.abs(a.data[k]-c.data[k]); }
    tot += s/(a.data.length/3);
  }
  console.log(tag, 'avgPixelDiff=' + (tot/(bufs.length-1)).toFixed(3));
  fs.writeFileSync('shots/wind_'+tag+'_a.png', bufs[0]);
  fs.writeFileSync('shots/wind_'+tag+'_b.png', bufs[bufs.length-1]);
  return tot/(bufs.length-1);
}

const withWind = await diff('on');

// 把 uWindAmp 强制为 0 再测
await p.evaluate(()=>{ window.CZH.engine.E.windUniforms.uWindAmp.value = 0; });
await p.waitForTimeout(800);
const noWind = await diff('off');

// 检查 uniform 实际值
const u = await p.evaluate(()=>({
  uTime: +window.CZH.engine.E.windUniforms.uTime.value.toFixed(2),
  uAmp: window.CZH.engine.E.windUniforms.uWindAmp.value,
  windAmpCfg: window.CZH.state.config.vegetation.windAmp,
}));
console.log('uniforms', JSON.stringify(u));
console.log(JSON.stringify({withWind:+withWind.toFixed(3), noWind:+noWind.toFixed(3), windWorks: withWind > noWind*2.5}, null, 2));
await b.close();
