const ZHONGHAI = [[105,-762],[355,-762],[360,-680],[335,-560],[332,-512],[312,-496],[285,-488],[254,-486],[228,-480],[216,-468],[211,-450],[210,-425],[212,-398],[218,-380],[232,-367],[254,-360],[282,-358],[298,-358],[302,-372],[312,-372],[316,-355],[336,-352],[340,-180],[315,-50],[295,110],[268,200],[235,225],[215,195],[235,105],[220,65],[135,95],[35,145],[-60,195],[-105,125],[-40,-15],[-30,-170],[-45,-280],[-20,-395],[-5,-495],[40,-595],[85,-700]];
const NANHAI = [[-200,252],[-65,275],[-12,275],[22,275],[80,285],[175,295],[235,250],[265,245],[288,315],[292,415],[282,480],[292,525],[288,605],[250,668],[168,700],[65,706],[-75,706],[-208,690],[-308,628],[-346,518],[-348,410],[-316,305],[-264,265]];
function pip(x,z,poly){let ins=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const xi=poly[i][0],zi=poly[i][1],xj=poly[j][0],zj=poly[j][1];if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi+1e-9)+xi))ins=!ins;}return ins;}
function sd(px,pz,ax,az,bx,bz){const vx=bx-ax,vz=bz-az,wx=px-ax,wz=pz-az;const L2=vx*vx+vz*vz;let t=L2>1e-12?(wx*vx+wz*vz)/L2:0;t=Math.max(0,Math.min(1,t));return Math.hypot(px-(ax+vx*t),pz-(az+vz*t));}
function polyDist(x,z,poly){let b=Infinity;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const d=sd(x,z,poly[j][0],poly[j][1],poly[i][0],poly[i][1]);if(d<b)b=d;}return b;}
console.log('=== 西岸/集灵囿交汇区 (−265,165) vs 西岸主线 (-302,185) ===');
for (const [x,z] of [[-265,165],[-302,185],[-283,175],[-290,178],[-275,170]]) {
  console.log(`  (${x},${z}) 到中海岸 ${polyDist(x,z,ZHONGHAI).toFixed(1)}  到南海岸 ${polyDist(x,z,NANHAI).toFixed(1)}  在中海? ${pip(x,z,ZHONGHAI)} 在南海? ${pip(x,z,NANHAI)}`);
}
console.log('\n=== 中海横切扫描：每个 z 的水面 x 区间（用于布置船位） ===');
for (let z=-760; z<=210; z+=40) {
  let spans=[], inS=false, s=0;
  for (let x=-120; x<=380; x+=1) {
    const w = pip(x,z,ZHONGHAI);
    if (w && !inS) { inS=true; s=x; }
    if (!w && inS) { inS=false; spans.push([s,x-1]); }
  }
  if (inS) spans.push([s,380]);
  const txt = spans.map(([a,b])=>`${a}..${b}(宽${b-a})`).join('  ');
  console.log(`  z=${String(z).padStart(5)}  ${txt||'—'}`);
}
