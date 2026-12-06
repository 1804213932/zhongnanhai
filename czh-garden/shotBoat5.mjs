import { chromium } from 'playwright';
import path from 'node:path';
const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 980, height: 700 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({v:1,preset:'ultra',autoOptimize:false,dynamicResolution:false,showPerf:false,custom:null,userOverrode:true})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.evaluate(() => {
  const s=document.createElement('style'); s.textContent=`.ui-chrome{display:none!important} header,aside,#cz-boot,#boat-controls{display:none!important}`; document.head.appendChild(s);
  document.getElementById('btn-mode-boat').click();
});
await p.waitForTimeout(2200);
const bp = await p.evaluate(() => {
  const eng=window.CZH.engine; let boat=null;
  eng.scene.traverse(o=>{ if(!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length>30) boat=o; });
  eng.renderFrame=function(){};
  window.__R=eng.renderer; window.__S=eng.scene; window.__C=eng.camera; window.__B=boat;
  let tris=0,meshes=0;
  boat.traverse(o=>{ if(o.isMesh){meshes++; const g=o.geometry; tris += g.index?g.index.count/3:g.attributes.position.count/3; }});
  const box=new THREE.Box3().setFromObject(boat);
  return {x:boat.position.x,y:boat.position.y,z:boat.position.z,yaw:boat.rotation.y,
    meshes, tris:Math.round(tris),
    size:[+(box.max.x-box.min.x).toFixed(2),+(box.max.y-box.min.y).toFixed(2),+(box.max.z-box.min.z).toFixed(2)],
    minY:+box.min.y.toFixed(2), maxY:+box.max.y.toFixed(2)};
});
console.log('BOAT', JSON.stringify(bp));
async function shoot(name, lx, ly, lz, ltx, lty, ltz) {
  await p.evaluate(({bp,lx,ly,lz,ltx,lty,ltz}) => {
    const c=window.__C, cy=Math.cos(bp.yaw), sy=Math.sin(bp.yaw);
    const W=(x,y,z)=>new THREE.Vector3(bp.x+x*cy+z*sy, bp.y+y, bp.z-x*sy+z*cy);
    c.position.copy(W(lx,ly,lz));
    const m=new THREE.Matrix4().lookAt(c.position, W(ltx,lty,ltz), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {bp,lx,ly,lz,ltx,lty,ltz});
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'shots/'+name+'.png' });
  console.log('shot', name);
}
await shoot('boat_top', 0.01, 18, 0.02, 0, 0, 0);
await shoot('boat_hero', 9, 5.0, 8, 0, 0.8, 0);
await b.close();
