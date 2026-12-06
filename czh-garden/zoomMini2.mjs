import sharp from 'sharp';
await sharp('shots/mini-route-all.png').extract({ left: 0, top: 0, width: 100, height: 150 }).resize(100*5, 150*5, { kernel: 'nearest' }).png().toFile('shots/zoom-all-tl.png');
await sharp('shots/mini-route-west.png').extract({ left: 10, top: 120, width: 90, height: 120 }).resize(90*5, 120*5, { kernel: 'nearest' }).png().toFile('shots/zoom-west.png');
console.log('ok');
