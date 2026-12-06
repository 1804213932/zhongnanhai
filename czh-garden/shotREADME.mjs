import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const OUT = '.';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=d3d11','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type()==='error') console.log('CONSERR', m.text().slice(0,200)); });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#car-controls,#boat-controls,#cz-mobile-hud{display:none!important}`;
  document.head.appendChild(s);
});

async function save(name) {
  const tmp = `shots/_rw_${name}.png`;
  await p.screenshot({ path: tmp });
  await sharp(tmp).resize({ width: 1400 }).jpeg({ quality: 84, mozjpeg: true }).toFile(`${OUT}/${name}.jpg`);
  const st = fs.statSync(`${OUT}/${name}.jpg`);
  console.log(name, (st.size / 1024).toFixed(0) + ' KB');
  fs.unlinkSync(tmp);
}

/* ---- 1. 鸟瞰全景（默认视角） ---- */
await p.evaluate(() => document.getElementById('btn-mode-aerial').click());
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const ENG = window.CZH.engine;
  ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
});
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(210, 520, 640); c.lookAt(0, 0, 200);
  c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(300);
await save('overview');

/* ---- 2. 园林近景（步行视角，湖岸 + 建筑 + 植被） ---- */
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(120, 2.2, 300); c.lookAt(60, 4.5, 250);
  c.fov = 52; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(300);
await save('scene-walk');

/* ---- 3. 黄昏 ---- */
await p.evaluate(() => {
  const pill = document.querySelector('.time-pill[data-time="dusk"]');
  if (pill) pill.click();
});
await p.waitForTimeout(1600);
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(150, 3.0, 330); c.lookAt(60, 6.0, 250);
  c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(400);
await save('scene-dusk');

/* ---- 4. 夜晚 ---- */
await p.evaluate(() => {
  const pill = document.querySelector('.time-pill[data-time="night"]');
  if (pill) pill.click();
});
await p.waitForTimeout(1800);
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(150, 3.0, 330); c.lookAt(60, 6.0, 250);
  c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(400);
await save('scene-night');

// 恢复正午
await p.evaluate(() => {
  const pill = document.querySelector('.time-pill[data-time="noon"]');
  if (pill) pill.click();
});
await p.waitForTimeout(1200);

/* ---- 5. 花坛俯视 ---- */
await p.evaluate(() => {
  const c = window.__C;
  c.position.set(-46, 9, 604); c.lookAt(-46, 0.4, 604);
  c.fov = 42; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  window.__R.render(window.__S, c);
});
await p.waitForTimeout(400);
await save('detail-flowerbed');

/* ---- 6. 游船 ---- */
await p.evaluate(() => document.getElementById('btn-mode-boat').click());
await p.waitForTimeout(2600);
const boatOk = await p.evaluate(() => {
  const ENG = window.CZH.engine;
  ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
  let boat = null;
  ENG.scene.traverse(o => { if (!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length > 30) boat = o; });
  window.__B = boat;
  return !!boat;
});
console.log('boat found:', boatOk);
if (boatOk) {
  await p.evaluate(() => {
    const bp = window.__B, c = window.__C;
    const cy = Math.cos(bp.rotation.y), sy = Math.sin(bp.rotation.y);
    const W = (x,y,z) => new THREE.Vector3(bp.position.x + x*cy + z*sy, bp.position.y + y, bp.position.z - x*sy + z*cy);
    c.fov = 38; c.updateProjectionMatrix();
    c.position.copy(W(7.2, 3.6, 6.0));
    const m = new THREE.Matrix4().lookAt(c.position, W(0, 0.7, 0), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  });
  await p.waitForTimeout(300);
  await save('model-boat');
}

/* ---- 7. 轿车 ---- */
await p.evaluate(() => document.getElementById('btn-mode-car').click());
await p.waitForTimeout(2000);
const carOk = await p.evaluate(() => {
  const ENG = window.CZH.engine;
  ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
  const btn = [...document.querySelectorAll('button')].find(x => /暂停/.test(x.textContent));
  if (btn) btn.click();
  let car = null;
  ENG.scene.traverse(o => { if (!car && o.isGroup && o.children.filter(x => x.isGroup).length >= 4) car = o; });
  window.__CR = car;
  return !!car;
});
console.log('car found:', carOk);
if (carOk) {
  await p.waitForTimeout(700);
  await p.evaluate(() => {
    const car = window.__CR, c = window.__C;
    const cy = Math.cos(car.rotation.y), sy = Math.sin(car.rotation.y);
    const W = (x,y,z) => new THREE.Vector3(car.position.x + x*cy + z*sy, car.position.y + y, car.position.z - x*sy + z*cy);
    c.fov = 36; c.updateProjectionMatrix();
    c.position.copy(W(-5.4, 1.95, -6.2));
    const m = new THREE.Matrix4().lookAt(c.position, W(0, 0.75, -0.3), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  });
  await p.waitForTimeout(300);
  await save('model-sedan');
}

await b.close();
console.log('DONE');
