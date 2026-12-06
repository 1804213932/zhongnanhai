import fs from 'node:fs';
import path from 'node:path';

const md = fs.readFileSync('README.md', 'utf8');
const lines = md.split('\n');

// 1. 代码围栏配对
const fences = lines.filter(l => l.trimStart().startsWith('```')).length;
console.log('代码围栏数:', fences, fences % 2 === 0 ? '配对 OK' : '✗ 未配对');

// 2. 图片引用与文件存在性
const imgs = [...md.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(m => m[1]);
console.log('图片引用:', imgs.length);
let bad = 0;
for (const src of imgs) {
  if (/^https?:\/\//.test(src)) { console.log('  ~ 外链(跳过):', src.slice(0, 60) + '...'); continue; }
  const p = path.resolve(src);
  if (!fs.existsSync(p)) { console.log('  ✗ 缺失:', src); bad++; }
  else console.log('  ✓', src, (fs.statSync(p).size / 1024).toFixed(0) + ' KB');
}

// 3. HTML 表格闭合
const opens = (md.match(/<table>/g) || []).length;
const closes = (md.match(/<\/table>/g) || []).length;
console.log('HTML table:', opens, '/', closes, opens === closes ? 'OK' : '✗ 不匹配');

// 4. 目录锚点 vs 实际标题
const headings = [...md.matchAll(/^##\s+(.+)$/gm)].map(m => m[1].trim());
console.log('二级标题:', headings.length);
headings.forEach(h => console.log('  -', h));

// 5. 内部锚点链接
const links = [...md.matchAll(/\]\(#([^)]+)\)/g)].map(m => m[1]);
const slug = (s) => s.toLowerCase().replace(/[^\w\u4e00-\u9fa5\s-]/g, '').replace(/\s+/g, '-');
const valid = new Set(headings.map(slug));
console.log('锚点链接:', links.length);
for (const l of links) {
  if (!valid.has(l)) console.log('  ✗ 可能失效:', '#' + l);
}

console.log('\nREADME 行数:', lines.length, '| 字符数:', md.length);
console.log(bad === 0 && fences % 2 === 0 && opens === closes ? '\n✅ 结构检查通过' : '\n❌ 存在问题');
