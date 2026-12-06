import fs from 'node:fs';
const h = fs.readFileSync('src.html', 'utf8');
const i = h.indexOf('const LANDMARKS = [');
let depth = 0, start = h.indexOf('[', i), end = -1;
for (let k = start; k < h.length; k++) {
  if (h[k] === '[') depth++;
  else if (h[k] === ']') { depth--; if (depth === 0) { end = k; break; } }
}
const seg = h.slice(start, end + 1);
const names = [...seg.matchAll(/name:\s*'([^']+)'/g)].map(m => m[1]);
const zones = [...seg.matchAll(/zone:\s*'([^']+)'/g)].map(m => m[1]);
console.log('LANDMARKS 数量:', names.length);
names.forEach((n, idx) => console.log('  ' + (idx + 1) + '. ' + n));
const zc = {};
zones.forEach(z => zc[z] = (zc[z] || 0) + 1);
console.log('分区统计:', JSON.stringify(zc));
