import { ZHONGHAI, pointInPoly, NANHAI } from './routeGeom.mjs';
console.log('=== 中海：每 10m 水面 x 区间（含东八所水道） ===');
for (let z=-762; z<=225; z+=10) {
  const spans=[]; let inS=false,s=0;
  for(let x=-130;x<=380;x+=0.5){
    const w=pointInPoly(x,z,ZHONGHAI);
    if(w&&!inS){inS=true;s=x;}
    if(!w&&inS){inS=false;spans.push([s,x-0.5]);}
  }
  if(inS)spans.push([s,380]);
  console.log(`z=${String(z).padStart(5)} ` + (spans.map(([a,b])=>`[${a.toFixed(0)}..${b.toFixed(0)} ${(b-a).toFixed(0)}]`).join(' ')||'—'));
}
console.log('\n=== 中海中心线候选（每 z 取最宽 span 的中点、左右各留 30% 余量） ===');
for (let z=-750; z<=215; z+=15) {
  const spans=[]; let inS=false,s=0;
  for(let x=-130;x<=380;x+=0.5){
    const w=pointInPoly(x,z,ZHONGHAI);
    if(w&&!inS){inS=true;s=x;}
    if(!w&&inS){inS=false;spans.push([s,x-0.5]);}
  }
  if(inS)spans.push([s,380]);
  if(!spans.length){console.log(`z=${String(z).padStart(5)} 无水`);continue;}
  const best=spans.reduce((a,b)=>(b[1]-b[0])>(a[1]-a[0])?b:a);
  const mid=(best[0]+best[1])/2;
  console.log(`z=${String(z).padStart(5)} 宽${(best[1]-best[0]).toFixed(0).padStart(3)} 中心x=${mid.toFixed(0).padStart(4)}  建议[${(best[0]+8).toFixed(0)}..${(best[1]-8).toFixed(0)}]`);
}
