const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),js=html.match(/<script>([\s\S]*)<\/script>/)[1];new vm.Script(js);
const start=js.indexOf('function down('),end=js.indexOf('function blankFlow(');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));const estimate=new Function('clamp',js.slice(start,end)+';return estimate')(clamp);const ctx={estimate};
const w=128,h=128,A=new Float32Array(w*h),B=new Float32Array(w*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)A[y*w+x]=.5+.15*Math.sin(x*.31+y*.13)+.15*Math.cos(y*.43-x*.17)+.1*Math.sin(x*.09-y*.23)+.09*Math.sin(x*.71+y*.41);
const dx=9,dy=-6;for(let y=0;y<h;y++)for(let x=0;x<w;x++)B[y*w+x]=A[Math.max(0,Math.min(h-1,y-dy))*w+Math.max(0,Math.min(w-1,x-dx))];
function median(a){return a.sort((x,y)=>x-y)[Math.floor(a.length/2)]}
function measure(a,b){const f=ctx.estimate(a,b,w,h),xs=[],ys=[];for(let y=5;y<15;y++)for(let x=5;x<15;x++){const k=(y*f.w+x)*4;xs.push((f.data[k]-128)/127*.35*w);ys.push((f.data[k+1]-128)/127*.35*h)}return [median(xs),median(ys)]}
const f=measure(A,B),r=measure(B,A),zero=measure(A,A);
console.log({forward:f,reverse:r,identical:zero});
assert(Math.abs(f[0]-dx)<2&&Math.abs(f[1]-dy)<2);assert(Math.abs(r[0]+dx)<2&&Math.abs(r[1]+dy)<2);assert(zero.every(Number.isFinite)&&zero.every(x=>Math.abs(x)<.5));
console.log('PASS: JS syntax and translated synthetic-image bidirectional flow; identical input returns zero displacement.');
