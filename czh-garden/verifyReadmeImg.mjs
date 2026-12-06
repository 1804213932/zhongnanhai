import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const md = fs.readFileSync('README.md', 'utf8');

// 精简的 GitHub 风格样式，仅用于验证图片能否解析
const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
body{font-family:-apple-system,"Segoe UI","Noto Sans SC",sans-serif;max-width:980px;margin:0 auto;padding:36px 24px;color:#1f2328;line-height:1.6}
h1{border-bottom:1px solid #d1d9e0;padding-bottom:.3em}
h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em;margin-top:1.6em}
code{background:#eff1f3;padding:.2em .4em;border-radius:6px;font-size:85%}
pre{background:#f6f8fa;padding:16px;border-radius:6px;overflow:auto}
pre code{background:none;padding:0}
table{border-collapse:collapse;margin:1em 0}
th,td{border:1px solid #d1d9e0;padding:6px 13px}
img{max-width:100%}
a{color:#0969da;text-decoration:none}
hr{border:none;border-top:1px solid #d1d9e0;margin:2em 0}
</style></head><body><div id="c"></div>
<script src="https://cdn.jsdelivr.net/npm/marked@12/marked.min.js"></script>
<script>
document.getElementById('c').innerHTML = marked.parse(${JSON.stringify(md)}, {gfm:true});
</script></body></html>`;

fs.writeFileSync('_verify_readme.html', html);

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
const failed = [];
p.on('requestfailed', r => failed.push(r.url()));
p.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });

await p.goto('file:///' + path.resolve('_verify_readme.html').replace(/\\/g, '/'), { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);

const imgs = await p.evaluate(() => [...document.images].map(i => ({
  src: decodeURIComponent(i.currentSrc.split('/').pop() || ''),
  natural: i.naturalWidth + 'x' + i.naturalHeight,
  ok: i.naturalWidth > 0 && i.naturalHeight > 0
})));

console.log('=== 图片加载结果 ===');
let bad = 0;
for (const im of imgs) {
  const isBadge = /^https?:/.test(im.src) || im.src === '';
  if (isBadge) { console.log('  ~ 徽章(外链):', im.src.slice(0, 40)); continue; }
  console.log(im.ok ? '  ✓' : '  ✗', im.src, im.natural);
  if (!im.ok) bad++;
}
if (failed.length) { console.log('\n=== 请求失败 ==='); failed.forEach(f => console.log('  ', f)); }

// 局部截图：效果预览的图片网格
await p.evaluate(() => {
  const h = [...document.querySelectorAll('h2')].find(x => x.textContent.includes('效果预览'));
  if (h) h.scrollIntoView({ block: 'start' });
});
await p.waitForTimeout(500);
await p.screenshot({ path: 'shots/verify_readme_grid.png' });

console.log('\n本地图片失败数:', bad);
console.log(bad === 0 ? '✅ 全部图片解析成功' : '❌ 仍有失效链接');
await b.close();
fs.unlinkSync('_verify_readme.html');
