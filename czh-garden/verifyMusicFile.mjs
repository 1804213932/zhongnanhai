/* 验证「填了 file 就走真实音频」这条路径。
   现在 TRACKS 里 file 都是空串，走的是合成分支；这条路径从未被真实执行过，
   所以它是否成立不能靠读代码断言，必须真的跑一遍。
   做法：注入一段 data: URI 的小 WAV 到 TRACKS[0].file，点播放，
   看 debug() 里 loaded 是否出现该曲、usingSynth 是否为 false。 */
import { chromium } from 'playwright';

const FILE = 'file:///C:/Users/zhang/Documents/czh-garden/' + encodeURIComponent('中南海数字孪生项目园林漫游.html');
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(FILE, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(6000);

const r = await page.evaluate(async () => {
  // 造一个 0.6s 440Hz 的正弦 WAV，转成 data URI
  function makeWav(sec) {
    const sr = 22050, n = Math.floor(sr * sec);
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE');
    ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    ws(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 440 * i / sr) * 12000, true);
    let bin = '';
    const u8 = new Uint8Array(buf);
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
  }

  const url = makeWav(0.6);
  const before = window.MUSIC.debug();

  // 直接改写曲目表里的 file 字段
  window.MUSIC.TRACKS[0].file = url;
  window.MUSIC.play(0);

  // 轮询等待解码完成（最多 3s）
  const t0 = Date.now();
  let mid = null;
  while (Date.now() - t0 < 3000) {
    await new Promise((r) => setTimeout(r, 100));
    const d = window.MUSIC.debug();
    if (d.loaded.includes('ascension')) { mid = d; break; }
  }
  await new Promise((r) => setTimeout(r, 400));
  const after = window.MUSIC.debug();

  return {
    beforeFiles: before.files,
    afterFiles: after.files,
    loaded: after.loaded,
    loading: after.loading,
    failed: after.failed,
    usingSynth: after.usingSynth,
    playing: after.playing,
    title: after.title,
    gotReal: !!mid && after.loaded.includes('ascension'),
    elapsedMs: Date.now() - t0,
  };
});

console.log(JSON.stringify(r, null, 2));
console.log('pageerrors:', errs.length, errs.slice(0, 3));

let pass = 0, fail = 0;
const ok = (n, c, d) => { console.log((c ? 'PASS  ' : 'FAIL  ') + n + (d ? '  ' + d : '')); c ? pass++ : fail++; };
ok('填 file 后能解码出真实音频', r.gotReal, 'loaded=' + JSON.stringify(r.loaded));
ok('解码后不再走合成', r.gotReal && r.usingSynth === false, 'usingSynth=' + r.usingSynth);
ok('解码后确实在播放', r.playing === true, r.title);
ok('没有记录为失败', !r.failed.includes('ascension'), JSON.stringify(r.failed));
console.log(`\n========== ${pass}/${pass + fail} PASS ==========`);
await browser.close();
process.exit(fail ? 1 : 0);