import { chromium } from 'playwright';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = 'file:///' + path.join(__dirname, '中南海数字孪生项目园林漫游.html').replace(/\\/g,'/');
const b = await chromium.launch({ args:['--use-gl=angle','--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({viewport:{width:1600,height:900}})).newPage();
await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(9000);
console.log(JSON.stringify(await p.evaluate(()=>({
  perfKeys: Object.keys(CZH.perf||{}),
  stateKeys: window.__CZH_STATE ? Object.keys(window.__CZH_STATE()) : null,
  state: window.__CZH_STATE ? window.__CZH_STATE() : null,
})),null,1).slice(0,2500));
await b.close();
