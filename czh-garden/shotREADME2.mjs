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
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({
  v:1, preset:'ultra', autoOptimize:false, dynamicResolution:false, showPerf:false, custom:null, userOverrode:true
})));
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2600);

await p.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = `.ui-chrome{display:none!important} header,aside,#cz-boot,#cz-mobile-hud,#car-controls,#boat-controls{display:none!important}`;
  document.head.appendChild(s);
});

async function save(name) {
  const tmp = `shots/_rw2_${name}.png`;
  await p.screenshot({ path: tmp });
  await sharp(tmp).resize({ width: 1400 }).jpeg({ quality: 84, mozjpeg: true }).toFile(`${OUT}/${name}.jpg`);
  console.log(name, (fs.statSync(`${OUT}/${name}.jpg`).size / 1024).toFixed(0) + ' KB');
  fs.unlinkSync(tmp);
}
async function cam(pos, look, fov) {
  await p.evaluate(({pos,look,fov}) => {
    const c = window.__C;
    c.position.set(pos[0],pos[1],pos[2]); c.lookAt(look[0],look[1],look[2]);
    c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  }, {pos,look,fov});
  await p.waitForTimeout(280);
}

/* ===== 1. 鸟瞰全景（居中构图） ===== */
await p.evaluate(() => document.getElementById('btn-mode-aerial').click());
await p.waitForTimeout(2000);
await p.evaluate(() => {
  const ENG = window.CZH.engine; ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
});
await cam([300, 470, 760], [0, 0, 170], 52);
await save('overview');

/* ===== 2. 瀛台建筑群（正午，主展示图） ===== */
await cam([80, 26, 520], [5, 2, 438], 50);
await save('landmark-yingtai');

/* ===== 3. 花坛俯视 ===== */
await cam([-46, 9, 604], [-46, 0.4, 604], 42);
await save('detail-flowerbed');

/* ===== 4. 黄昏（瀛台机位，有主体） ===== */
await p.evaluate(() => { const el = document.querySelector('.time-pill[data-time="dusk"]'); if (el) el.click(); });
await p.waitForTimeout(1800);
await cam([80, 26, 520], [5, 2, 438], 50);
await save('time-dusk');

/* ===== 5. 夜晚 ===== */
await p.evaluate(() => { const el = document.querySelector('.time-pill[data-time="night"]'); if (el) el.click(); });
await p.waitForTimeout(2000);
await cam([80, 26, 520], [5, 2, 438], 50);
await save('time-night');

/* 恢复正午 */
await p.evaluate(() => { const el = document.querySelector('.time-pill[data-time="noon"]'); if (el) el.click(); });
await p.waitForTimeout(1200);

/* ===== 6. 轿车特写（干净背景） ===== */
await p.evaluate(() => document.getElementById('btn-mode-car').click());
await p.waitForTimeout(2000);
const carOk = await p.evaluate(() => {
  const ENG = window.CZH.engine; ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
  const btn = [...document.querySelectorAll('button')].find(x => /暂停/.test(x.textContent));
  if (btn) btn.click();
  let car = null;
  ENG.scene.traverse(o => { if (!car && o.isGroup && o.children.filter(x => x.isGroup).length >= 4) car = o; });
  window.__CR = car; return !!car;
});
if (carOk) {
  await p.waitForTimeout(900);
  await p.evaluate(() => {
    const car = window.__CR, c = window.__C;
    const cy = Math.cos(car.rotation.y), sy = Math.sin(car.rotation.y);
    const W = (x,y,z) => new THREE.Vector3(car.position.x + x*cy + z*sy, car.position.y + y, car.position.z - x*sy + z*cy);
    c.fov = 33; c.updateProjectionMatrix();
    c.position.copy(W(-5.6, 1.85, -5.9));
    const m = new THREE.Matrix4().lookAt(c.position, W(0, 0.72, -0.25), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  });
  await p.waitForTimeout(300);
  await save('model-sedan');
}

/* ===== 7. 游船 ===== */
await p.evaluate(() => document.getElementById('btn-mode-boat').click());
await p.waitForTimeout(2400);
const boatOk = await p.evaluate(() => {
  const ENG = window.CZH.engine; ENG.renderFrame = function(){};
  window.__R = ENG.renderer; window.__S = ENG.scene; window.__C = ENG.camera;
  let boat = null;
  ENG.scene.traverse(o => { if (!boat && o.isGroup && o.userData && o.userData.noMerge && o.children.length > 30) boat = o; });
  window.__B = boat; return !!boat;
});
if (boatOk) {
  await p.evaluate(() => {
    const bp = window.__B, c = window.__C;
    const cy = Math.cos(bp.rotation.y), sy = Math.sin(bp.rotation.y);
    const W = (x,y,z) => new THREE.Vector3(bp.position.x + x*cy + z*sy, bp.position.y + y, bp.position.z - x*sy + z*cy);
    c.fov = 36; c.updateProjectionMatrix();
    c.position.copy(W(6.8, 3.2, 5.6));
    const m = new THREE.Matrix4().lookAt(c.position, W(0.2, 0.85, 0.4), new THREE.Vector3(0,1,0));
    c.quaternion.setFromRotationMatrix(m); c.updateMatrixWorld(true);
    window.__R.render(window.__S, c);
  });
  await p.waitForTimeout(300);
  await save('model-boat');
}

await b.close();
console.log('DONE');
