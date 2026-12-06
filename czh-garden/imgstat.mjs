import sharp from 'sharp';

// 统计图像的颜色指标：平均亮度、对比度(标准差)、饱和度、绿色像素占比
const files = process.argv.slice(2);
for (const f of files) {
  const img = sharp(f);
  const { width, height } = await img.metadata();
  // 只取中央景观区，避开左侧标题与右侧面板
  const left = Math.floor(width * 0.20), top = Math.floor(height * 0.18);
  const w = Math.floor(width * 0.55), h = Math.floor(height * 0.72);
  const raw = await img.extract({ left, top, width: w, height: h }).raw().toBuffer();
  const ch = 3; // sharp 默认去 alpha? 用 ensureAlpha 更稳；这里按实际 channels 处理
  const meta = await sharp(f).metadata();
  const channels = meta.channels;
  let n = 0, sum = 0, sum2 = 0, sat = 0, green = 0;
  const step = channels;
  for (let i = 0; i < raw.length; i += step) {
    const r = raw[i], g = raw[i + 1], b = raw[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += lum; sum2 += lum * lum; n++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx === 0 ? 0 : (mx - mn) / mx;
    if (g > r + 8 && g > b + 8) green++;
  }
  const mean = sum / n;
  const sd = Math.sqrt(sum2 / n - mean * mean);
  console.log(`${f.padEnd(34)} mean=${mean.toFixed(1).padStart(6)} sd=${sd.toFixed(1).padStart(5)} sat=${(sat / n * 100).toFixed(1).padStart(5)}% green=${(green / n * 100).toFixed(2).padStart(5)}%`);
}