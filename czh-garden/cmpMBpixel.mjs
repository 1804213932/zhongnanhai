/* 比较四张截图的像素差，判断运动模糊是否真的改变了画面 */
import sharp from 'sharp';

async function diff(a, b) {
  const A = await sharp(a).raw().toBuffer({ resolveWithObject: true });
  const B = await sharp(b).raw().toBuffer({ resolveWithObject: true });
  const n = Math.min(A.data.length, B.data.length);
  let sum = 0, over8 = 0, over24 = 0;
  for (let i = 0; i < n; i += 3) {
    const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]);
    sum += d;
    if (d > 8) over8++;
    if (d > 24) over24++;
  }
  const px = n / 3;
  return { mean: +(sum / px).toFixed(3), over8: +(over8 / px * 100).toFixed(2), over24: +(over24 / px * 100).toFixed(2) };
}

const pairs = [
  ['静止 on vs off', 'shots/mbv-static-off.png', 'shots/mbv-static-on.png'],
  ['运动中 on vs off', 'shots/mbv-walk-off.png', 'shots/mbv-walk-on.png'],
  ['off: 静止 vs 运动', 'shots/mbv-static-off.png', 'shots/mbv-walk-off.png'],
  ['on : 静止 vs 运动', 'shots/mbv-static-on.png', 'shots/mbv-walk-on.png']
];
for (const [name, a, b] of pairs) {
  const r = await diff(a, b);
  console.log(name.padEnd(22), 'mean=' + String(r.mean).padStart(6), ' >8:', String(r.over8).padStart(6) + '%', ' >24:', String(r.over24).padStart(6) + '%');
}
