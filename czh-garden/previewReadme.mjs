import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

// 用 GitHub 风格渲染 README 做一次目视检查（包含图片是否正确加载）
const md = fs.readFileSync('README.md', 'utf8');

const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
body{font-family:-apple-system,"Segoe UI","Noto Sans SC",sans-serif;max-width:980px;margin:0 auto;padding:36px 24px;color:#1f2328;line-height:1.6;background:#fff}
h1{border-bottom:1px solid #d1d9e0;padding-bottom:.3em;font-size:2em}
h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em;margin-top:1.6em;font-size:1.5em}
h3{font-size:1.2em;margin-top:1.3em}
code{background:#eff1f3;padding:.2em .4em;border-radius:6px;font-size:85%;font-family:ui-monospace,Consolas,monospace}
pre{background:#f6f8fa;padding:16px;border-radius:6px;overflow:auto}
pre code{background:none;padding:0}
table{border-collapse:collapse;display:block;overflow:auto;margin:1em 0}
th,td{border:1px solid #d1d9e0;padding:6px 13px}
th{background:#f6f8fa;font-weight:600}
tr:nth-child(2n){background:#f9fafb}
img{max-width:100%}
blockquote{border-left:.25em solid #d1d9e0;color:#59636e;margin:0;padding:0 1em}
a{color:#0969da;text-decoration:none}
hr{border:none;border-top:1px solid #d1d9e0;margin:2em 0}
</style></head><body><div id="c"></div>
<script src="https://cdn.jsdelivr.net/npm/marked@12/marked.min.js"></script>
<script>
document.getElementById('c').innerHTML = marked.parse(${JSON.stringify(md)}, {gfm:true});
</script></body></html>`;

fs.writeFileSync('_readme_preview.html', html);

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
await p.goto('file:///' + path.resolve('_readme_preview.html').replace(/\\/g, '/'), { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);

// 检查图片加载状态
const imgs = await p.evaluate(() => [...document.images].map(i => ({
  src: i.currentSrc.split('/').slice(-2).join('/'), w: i.naturalWidth, ok: i.naturalWidth > 0
})));
console.log('图片加载:', JSON.stringify(imgs, null, 1));

await p.screenshot({ path: 'shots/readme_top.png', clip: { x: 0, y: 0, width: 1100, height: 1400 } });
await p.evaluate(() => window.scrollTo(0, 2600));
await p.waitForTimeout(400);
await p.screenshot({ path: 'shots/readme_mid.png' });
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await p.waitForTimeout(400);
await p.screenshot({ path: 'shots/readme_end.png' });
console.log('文档总高度:', await p.evaluate(() => document.body.scrollHeight));
await b.close();
