import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 660 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const s=document.createElement('style');
  s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls{display:none!important}`;
  document.head.appendChild(s);
  document.getElementById('btn-mode-car').click();
});
await p.waitForTimeout(1000);
await p.evaluate(() => {
  const btn=[...document.querySelectorAll('button')].find(b=>/暂停/.test(b.textContent));
  if(btn) btn.click();
});
await p.waitForTimeout(600);
await p.evaluate(() => {
  const ENG=window.CZH.engine; ENG.renderFrame=function(){};
  window.__R=ENG.renderer; window.__S=ENG.scene; window.__C=ENG.camera;
  let car=null; ENG.scene.traverse(o=>{ if(!car && o.isGroup && o.children.filter(c=>c.isGroup).length>=4) car=o; });
  window.__CAR=car;
  // 列出车门附近（车头前半段、y 0.9~1.2）的所有 mesh
  window.__LIST = car.children.filter(c=>c.isMesh).map((c,i)=>({
    idx:i, mat:'#'+(c.material.color?c.material.color.getHexString():'?'),
    tris: c.geometry.index? c.geometry.index.count/3 : c.geometry.attributes.position.count/3
  }));
});
// 从仪表台位置俯视正下方 —— 看到什么就是那些条纹
async function shoot(name, lx,ly,lz, ltx,lty,ltz, fov){
  await p.evaluate(({lx,ly,lz,ltx,lty,ltz,fov})=>{
    const car=window.__CAR; const cx0=car.position.x,cy0=car.position.y,cz0=car.position.z,yaw=car.rotation.y;
    const c=window.__C, cy=Math.cos(yaw), sy=Math.sin(yaw);
    const W=(x,y,z)=>new THREE.Vector3(cx0+x*cy+z*sy, cy0+y, cz0-x*sy+z*cy);
    if(fov){c.fov=fov;c.updateProjectionMatrix();}
    c.position.copy(W(lx,ly,lz));
    const m=new THREE.Matrix4().lookAt(c.position, W(ltx,lty,ltz), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S,c);
  },{lx,ly,lz,ltx,lty,ltz,fov});
  await p.waitForTimeout(240);
  await p.screenshot({path:'shots/'+name+'.png'});
  console.log('shot',name);
}
// 完全复刻 hood 相机，但直视前方（不带俯仰）
await shoot('hd_exact', 0, 1.53, -0.60, 0, 1.53, -20, 55);
// 从同一高度往下看
await shoot('hd_down',  0, 1.75, -0.60, 0, 0.0, -1.6, 55);
// 侧上方看车头前部
await shoot('hd_front', -2.4, 2.1, -3.6, 0, 0.9, -2.9, 45);
console.log(JSON.stringify(await p.evaluate(()=>window.__LIST)));
await b.close();
