import sharp from 'sharp';
const src = 'shots/mini-car.png';
const meta = await sharp(src).metadata();
console.log('size', meta.width, meta.height);
// 左上角 1/3 区域放大 4 倍
await sharp(src).extract({ left: 0, top: 0, width: 90, height: 140 }).resize(90*4, 140*4, { kernel: 'nearest' }).png().toFile('shots/mini-car-zoom.png');
console.log('done');
