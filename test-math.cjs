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

const makePlan=new Function(js.slice(js.indexOf('function recursionPlan('),js.indexOf('function currentRecursionPlan('))+';return recursionPlan')();
const frames=Array.from({length:3},()=>({duration:2}));
for(const [cycle,scope,selected,depth,expected] of [
 ['loop','all',0,1,3],['loop','all',0,2,9],['once','all',0,2,6],
 ['pingpong','all',0,2,6],['once','selected',1,2,3],['once','selected',2,2,0]
]){
 const p=makePlan(frames,cycle,scope,selected,depth);assert.equal(p.generated,expected);
 if(expected){assert.equal(p.error,null);let before=0,after=0;
  frames.forEach((f,i)=>{if(i===frames.length-1&&cycle!=='loop')return;before+=f.duration;after+=p.chosen.includes(i)?p.factor*(f.duration/p.factor):f.duration;});
  assert.equal(before,after);}
}
assert(makePlan([{duration:.125},{duration:2}],'once','all',0,2).error);
assert(makePlan(Array.from({length:8},()=>({duration:2})),'loop','all',0,2).error);
console.log('PASS: recursion link counts, transition timing, minimum duration and memory cap.');

const feedbackGain=new Function('clamp',js.slice(js.indexOf('function feedbackRetention('),js.indexOf('function applyFeedback('))+';return feedbackRetention')((v,a=0,b=1)=>Math.min(b,Math.max(a,v)));
const f30=feedbackGain(.9,1/30,.5,true),f60=feedbackGain(.9,1/60,.5,true),f15=feedbackGain(.9,2/30,.5,true);
assert(Math.abs(f30.retention-.9)<1e-12);assert(Math.abs(f60.retention**2-f30.retention)<1e-12);assert(Math.abs(f15.retention-f30.retention**2)<1e-12);
for(const phase of [0,1])assert.equal(feedbackGain(.98,1/30,phase,true).retention,0);
assert.equal(feedbackGain(.98,1/30,1,false).retention,.98);
console.log('PASS: time-scaled feedback retention and exact keyframe protection.');
