import fs from 'node:fs';
const f = process.argv[2] || '中南海数字孪生项目园林漫游.html';
const html = fs.readFileSync(f, 'utf8');
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, i = 0, bad = 0;
while ((m = re.exec(html))) {
  const attrs = m[1] || '';
  if (/\bsrc\s*=/.test(attrs)) continue;
  i++;
  const code = m[2];
  if (!code.trim()) continue;
  try {
    new Function(code);
    console.log(`script#${i} OK (${code.length} chars)`);
  } catch (e) {
    bad++;
    console.log(`script#${i} FAIL: ${e.message}`);
    const lines = code.split('\n');
    // 尝试定位
    for (let n = 1; n <= lines.length; n++) {
      try { new Function(lines.slice(0, n).join('\n') + '\n});'.repeat(0)); } catch (e2) { }
    }
  }
}
console.log(bad === 0 ? `ALL ${i} INLINE SCRIPTS OK` : `${bad} SCRIPT(S) FAILED`);
