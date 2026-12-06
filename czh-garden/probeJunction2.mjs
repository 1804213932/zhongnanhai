import { ROADS, ZHONGHAI, NANHAI, isWater, pointInPoly } from './routeGeom.mjs';

function segInt(a,b,c,d){
  const r=[b[0]-a[0],b[1]-a[1]], s=[d[0]-c[0],d[1]-c[1]];
  const den=r[0]*s[1]-r[1]*s[0];
  if(Math.abs(den)<1e-12)return null;
  const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/den;
  const u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den;
  if(t<0||t>1||u<0||u>1)return null;
  return [+(a[0]+r[0]*t).toFixed(2), +(a[1]+r[1]*t).toFixed(2), t, u];
}
const keys=Object.keys(ROADS);
console.log('=== 道路中心线相互交叉点（车行可换向的真实节点） ===');
for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
  const A=ROADS[keys[i]],Bp=ROADS[keys[j]];
  for(let a=0;a<A.length-1;a++)for(let b=0;b<Bp.length-1;b++){
    const p=segInt(A[a],A[a+1],Bp[b],Bp[b+1]);
    if(p)console.log(`  ${keys[i]} [${a}] × ${keys[j]} [${b}]  →  (${p[0]}, ${p[1]})`);
  }
}

console.log('\n=== 中海细扫描：每 20m 的水面 x 区间 ===');
for (let z=-760; z<=220; z+=20) {
  const spans=[]; let inS=false,s=0;
  for(let x=-130;x<=380;x+=0.5){
    const w=pointInPoly(x,z,ZHONGHAI);
    if(w&&!inS){inS=true;s=x;}
    if(!w&&inS){inS=false;spans.push([s,x-0.5]);}
  }
  if(inS)spans.push([s,380]);
  console.log(`  z=${String(z).padStart(5)}  ` + (spans.map(([a,b])=>`[${a.toFixed(0)}..${b.toFixed(0)} w=${(b-a).toFixed(0)}]`).join(' ') || '—'));
}

console.log('\n=== 东八所水道（z 100..200）细扫描 ===');
for (let z=95; z<=205; z+=5) {
  const spans=[]; let inS=false,s=0;
  for(let x=-130;x<=380;x+=0.5){
    const w=pointInPoly(x,z,ZHONGHAI)||pointInPoly(x,z,NANHAI);
    if(w&&!inS){inS=true;s=x;}
    if(!w&&inS){inS=false;spans.push([s,x-0.5]);}
  }
  if(inS)spans.push([s,380]);
  console.log(`  z=${String(z).padStart(4)}  ` + (spans.map(([a,b])=>`[${a.toFixed(0)}..${b.toFixed(0)} w=${(b-a).toFixed(0)}]`).join(' ') || '—'));
}
