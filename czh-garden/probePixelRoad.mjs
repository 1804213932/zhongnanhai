import { chromium } from 'playwright';
const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/%E4%B8%AD%E5%8D%97%E6%B5%B7%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E9%A1%B9%E7%9B%AE%E5%9B%AD%E6%9E%97%E6%BC%AB%E6%B8%B8.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(FILE, { waitUntil: 'load' });
await p.waitForTimeout(2500);
await p.evaluate(() => { const mb = document.getElementById('minimap-box'); if (mb) { mb.classList.remove('hidden'); mb.classList.add('flex'); } });
await p.waitForTimeout(400);

// 关键：在鸟瞰模式（不画路线）下取静态底图快照，用同样的 map 变换比对路线坐标处是否为路面
const out = await p.evaluate(async () => {
  const D = window.__CZ_DEBUG;
  const cv = document.getElementById('minimap-canvas');
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const WORLD_X0 = -410, WORLD_X1 = 410, WORLD_Z0 = -805, WORLD_Z1 = 875;
  const sx = W / (WORLD_X1 - WORLD_X0), sz = H / (WORLD_Z1 - WORLD_Z0);
  const toMap = (x, z) => ({ mx: (x - WORLD_X0) * sx, my: (z - WORLD_Z0) * sz });

  // 鸟瞰模式 = 不画路线，拿到的就是纯静态底图
  document.getElementById('btn-mode-aerial').click();
  await new Promise(r => setTimeout(r, 1200));
  const base = g.getImageData(0, 0, W, H).data;

  // 米色路面 #efe8d6 → (239,232,214)；容许抗锯齿
  const isRoad = (i) => {
    const r = base[i], gg = base[i+1], bb = base[i+2];
    return r > 215 && gg > 205 && bb > 180 && r - bb < 60 && Math.abs(r - gg) < 25;
  };

  const res = {};
  for (const [k, curve] of Object.entries(D.carCurves)) {
    const N = 1200;
    let hit = 0, miss = 0;
    const missAt = [];
    for (let i = 0; i <= N; i++) {
      const q = curve.getPointAt(i / N);
      const { mx, my } = toMap(q.x, q.z);
      // 在 ±1px 邻域里找路面（容忍 1px 量化）
      let found = false;
      for (let dy = -1; dy <= 1 && !found; dy++) {
        for (let dx = -1; dx <= 1 && !found; dx++) {
          const px = Math.round(mx) + dx, py = Math.round(my) + dy;
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          if (isRoad((py * W + px) * 4)) found = true;
        }
      }
      if (found) hit++;
      else { miss++; if (missAt.length < 10) missAt.push({ t: + (i/N).toFixed(3), x: +q.x.toFixed(1), z: +q.z.toFixed(1), mx: +mx.toFixed(1), my: +my.toFixed(1) }); }
    }
    res[k] = { hit, miss, total: N + 1, pct: +(hit / (N + 1) * 100).toFixed(1), missAt };
  }
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
