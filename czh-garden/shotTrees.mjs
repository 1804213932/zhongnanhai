/* 树木重建后的观感截图：近景平视 + 中景 + 鸟瞰，三类机位各拍一张 */
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const url = 'file:///' + path.resolve('中南海数字孪生项目园林漫游.html').replace(/\\/g, '/');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 720 } });
await p.addInitScript(() => localStorage.setItem('czh.quality.v1', JSON.stringify({ v: 1, preset: 'ultra', autoOptimize: false, dynamicResolution: false, showPerf: false, custom: null, userOverrode: true })));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
await p.goto(url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__CZH_READY === true, null, { timeout: 240000 });
await p.waitForTimeout(2000);

// 隐藏 UI（白名单，绝不碰 canvas 祖先链）
await p.evaluate(() => {
  const eng = window.CZH.engine;
  const canvasEl = eng.renderer.domElement;
  const keep = new Set();
  for (let n = canvasEl; n; n = n.parentElement) keep.add(n);
  // 隐藏 UI：场景给所有界面单元都加了 .ui-chrome 类（#canvas-container 没有），
  // 按类名隐藏最可靠 —— 上一版按 id 正则猜，漏掉了 #control-panel / #sidebar-panel
  // / #minimap-box / header / aside 等，截图里 UI 大面积残留。
  let hidden = 0;
  document.querySelectorAll('.ui-chrome').forEach((e) => {
    if (keep.has(e)) return;
    e.style.setProperty('display', 'none', 'important');
    hidden++;
  });
  const boot = document.getElementById('cz-boot');
  if (boot) boot.remove();
  return hidden;
});
const hiddenN = await p.evaluate(() => document.querySelectorAll('.ui-chrome').length);
console.log('ui-chrome hidden =', hiddenN);

/* 锁定相机：覆盖 renderFrame，每帧回写位置与朝向 */
await p.evaluate(() => {
  const eng = window.CZH.engine;
  const cam = eng.camera;
  window.__lockCam = function (px, py, pz, tx, ty, tz) {
    const pos = new THREE.Vector3(px, py, pz);
    const tgt = new THREE.Vector3(tx, ty, tz);
    const mtx = new THREE.Matrix4().lookAt(pos, tgt, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(mtx);
    if (!eng.__locked) {
      const orig = eng.renderFrame;
      eng.__locked = true;
      eng.renderFrame = function () {
        if (window.__camPos) {
          cam.position.copy(window.__camPos);
          cam.quaternion.copy(window.__camQuat);
          cam.updateMatrixWorld(true);
        }
        orig.call(eng);
      };
    }
    window.__camPos = pos;
    window.__camQuat = q;
  };
});

/* 机位设计：
   上一版把相机放在 (300, 3.2, 200) 这类林地坐标上，但那里树离相机只有 2~3m，
   视锥直接切进树冠内部，画面全是贴在镜头上的叶片 —— 既看不出树形，
   也无法判断好坏。改为站在主路中央、沿路看向行道树，
   相机与树保持 12~20m，能同时看到完整树形与树干。 */
const shots = [
  // 沿主干道看向行道树（距离 18m，略仰）
  { name: 'tree_near', cam: [0, 2.4, 830], look: [0, 6.0, 800] },
  // 斜看一片林地边缘
  { name: 'tree_near2', cam: [-120, 2.6, 700], look: [-150, 6.5, 680] },
  // 中景俯视林冠
  { name: 'tree_mid', cam: [0, 26, 800], look: [0, 6, 690] },
  // 鸟瞰整园
  { name: 'tree_aerial', cam: [0, 320, 900], look: [0, 0, 400] },
];

for (const s of shots) {
  await p.evaluate(({ cam, look }) => window.__lockCam(cam[0], cam[1], cam[2], look[0], look[1], look[2]), s);
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `shots/${s.name}.png` });
  console.log('shot', s.name);
}

// 统计：单棵树各类型三角形
const tbl = await p.evaluate(() => {
  const eng = window.CZH.engine;
  const V = eng.VEG;
  const out = {};
  // 统计各 role 总三角形与分块数（已合并，无法拆单棵，用总量/株数估算）
  let tris = { trunk: 0, crown: 0, culm: 0, leaf: 0 };
  eng.scene.traverse((o) => {
    if (!o.isMesh || !o.userData || o.userData.kind !== 'veg') return;
    const r = o.userData.role;
    const t = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    tris[r] = (tris[r] || 0) + t;
  });
  const treeN = V.trees.length, bambooN = V.bamboo.length;
  return {
    totalTris: V.stats.triangles,
    perTreeTrunk: Math.round(tris.trunk / treeN),
    perTreeCrown: Math.round(tris.crown / treeN),
    perBambooCulm: Math.round(tris.culm / bambooN),
    perBambooLeaf: Math.round(tris.leaf / bambooN),
    meshes: V.stats.meshes,
    bakeMs: V.stats.ms,
  };
});
console.log(JSON.stringify(tbl, null, 2));
await b.close();
