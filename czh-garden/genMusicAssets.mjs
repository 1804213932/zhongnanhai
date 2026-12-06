/* 把五首 MP3 转成可内嵌的资源分片。
 *
 * 为什么单独一步、而不是写进 build.mjs：
 *   base64 化 7.8 MB 要几百毫秒，而 build.mjs 一轮只跑 ~200 ms。
 *   把这一步拆出来并把结果落盘成 parts/72-music-assets.js，
 *   build 就只是读一个字符串，改样式/改逻辑时构建速度不变。
 *   音频要换时重跑本脚本即可，产物随版本入库。
 *
 * 用法：node genMusicAssets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = 'C:/Users/zhang/Downloads/AirPortal-1796517152619';
const OUT = path.resolve('parts/72-music-assets.js');

/* 顺序即播放顺序。sub 是副标题（原 Suno 页面上的中文/英文别名），
   key/scale/bpm 只用于合成占位，真实音频下不参与播放。 */
const FILES = [
  { id: 'ascension',    title: 'The Great Ascension', sub: '长风万里',   name: 'The Great Ascension.mp3' },
  { id: 'deep-palace',  title: '深宫静思',             sub: 'Deep Palace', name: '深宫静思.mp3' },
  { id: 'global-pulse', title: 'Global Pulse',        sub: '脉搏',        name: 'Global Pulse.mp3' },
  { id: 'splendid',     title: '盛世华章',             sub: 'Splendid Era', name: '盛世华章.mp3' },
  { id: 'jia-chao',     title: '贾超赞歌',             sub: 'Anthem',      name: '贾超赞歌.mp3' },
];

const entries = [];
let total = 0;
for (const f of FILES) {
  const p = path.join(SRC_DIR, f.name);
  if (!fs.existsSync(p)) throw new Error('找不到音频：' + p);
  const buf = fs.readFileSync(p);
  total += buf.length;
  const b64 = buf.toString('base64');
  entries.push(
    `  { id: ${JSON.stringify(f.id)}, title: ${JSON.stringify(f.title)}, sub: ${JSON.stringify(f.sub)},\n` +
    `    bytes: ${buf.length}, b64: '${b64}' }`
  );
}

const js = `/* =============================================================================
 * 园林音乐 · 内嵌音频资源（自动生成，勿手改）
 * -----------------------------------------------------------------------------
 * 由 genMusicAssets.mjs 从五个 MP3 生成。共 ${FILES.length} 首，
 * 原始合计 ${(total / 1048576).toFixed(2)} MB，base64 后 ${(total * 4 / 3 / 1048576).toFixed(2)} MB。
 *
 * 为什么内嵌而不是外链：
 *   交付物是单个 HTML，双击即用、可离线、可直接发给别人。
 *   音频一旦外链，这个属性就没了（而且 file:// 下 fetch 本地文件会被 CORS 拦）。
 *
 * 为什么不在 build.mjs 里现算：
 *   base64 化 ${(total / 1048576).toFixed(1)} MB 要几百毫秒，每次改 CSS 都付这个成本不值。
 *   这里落盘成字符串，build 只做读取。
 *
 * 解码策略见 70-music.js：base64 只是「传输形态」，
 * 真正占内存的是 decodeAudioData 之后的 float32 PCM（全解约 185 MB），
 * 所以那边做了 LRU，最多同时驻留两首。
 * ========================================================================== */

(function () {
  'use strict';
  window.CZH = window.CZH || {};
  window.CZH.MUSIC_ASSETS = [
${entries.join(',\n')}
  ];
})();
`;

fs.writeFileSync(OUT, js);
console.log(`OK  ${FILES.length} 首 → ${OUT}`);
console.log(`    原始 ${(total / 1048576).toFixed(2)} MB，base64 ${(total * 4 / 3 / 1048576).toFixed(2)} MB，分片 ${(fs.statSync(OUT).size / 1048576).toFixed(2)} MB`);
for (const f of FILES) {
  const b = fs.statSync(path.join(SRC_DIR, f.name)).size;
  console.log(`    ${f.title.padEnd(22)} ${(b / 1048576).toFixed(2)} MB`);
}