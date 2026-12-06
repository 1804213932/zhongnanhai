import sharp from 'sharp';
import fs from 'fs';
// 并排拼图：全园环绕 / 中海西部环绕 / 中海环游
const a = 'shots/mini-route-all.png', w = 'shots/mini-route-west.png', b = 'shots/mini-boat.png';
const M = await sharp(a).metadata();
const pad = 8;
await sharp({ create: { width: M.width * 3 + pad * 4, height: M.height + pad * 2, channels: 3, background: '#ffffff' } })
  .composite([
    { input: await sharp(a).toBuffer(), left: pad, top: pad },
    { input: await sharp(w).toBuffer(), left: pad * 2 + M.width, top: pad },
    { input: await sharp(b).toBuffer(), left: pad * 3 + M.width * 2, top: pad },
  ]).png().toFile('shots/mini-compare.png');
console.log('ok');
