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

const ranks=new Function('clamp',js.slice(js.indexOf('function hilbertOrder('),js.indexOf('function normalizedPixels('))+';return {hilbertOrder,rankPermutation,encodeRank}')(clamp);
const lattice=16,nn=lattice*lattice,hilbert=new Set();
for(let y=0;y<lattice;y++)for(let x=0;x<lattice;x++)hilbert.add(ranks.hilbertOrder(lattice,x,y));
assert.equal(hilbert.size,nn);
const ra=Float64Array.from({length:nn},(_,i)=>i/nn),rb=Float64Array.from({length:nn},(_,i)=>((i*37)%nn)/nn);
const rank=ranks.rankPermutation(ra,rb,lattice,0);
assert.equal(new Set(rank.map).size,nn);
for(let i=0;i<nn;i++){assert.equal(ra[i],rb[rank.map[i]]);assert.equal(rank.reverse[rank.map[i]],i)}
const same=ranks.rankPermutation(ra,ra,lattice,.4);for(let i=0;i<nn;i++)assert.equal(same.map[i],i);
console.log('PASS: Hilbert lattice bijection and reversible luminance-rank transport.');
const spec=new Function('clamp',js.slice(js.indexOf('function fft1D('),js.indexOf('function getFourierAtlas('))+';return {fft2D,preparePhase,interpolatePhase,buildSpectrumAtlas}')((v,a=0,b=1)=>Math.min(b,Math.max(a,v)));
const N=16,len=N*N,aReal=new Float64Array(len),bReal=new Float64Array(len);
for(let y=0;y<N;y++)for(let x=0;x<N;x++){aReal[y*N+x]=.5+.3*Math.cos(2*Math.PI*x/N);bReal[y*N+x]=.5+.3*Math.cos(2*Math.PI*(x-4)/N)}
function spectrum(x){const re=x.slice(),im=new Float64Array(x.length);spec.fft2D(re,im,N,false);return {re,im}}
const A2=spectrum(aReal),B2=spectrum(bReal),phase=spec.preparePhase(A2,B2,N);
for(let time of [0,.5,1]){const mid=spec.interpolatePhase(phase,N,time);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const expected=.5+.3*Math.cos(2*Math.PI*(x-4*time)/N),i=y*N+x;assert(Math.abs(mid.re[i]-expected)<1e-8);assert(Math.abs(mid.im[i])<1e-8)}}
const toPixels=arr=>{const p=new Uint8Array(len*4);for(let i=0;i<len;i++){p[i*4]=p[i*4+1]=p[i*4+2]=Math.round(arr[i]*255);p[i*4+3]=255}return p};
const apx=toPixels(aReal),bpx=toPixels(bReal),atlas=spec.buildSpectrumAtlas(apx,bpx,N);
for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4;assert.equal(atlas.data[(y*atlas.w+x)*4],apx[i]);assert.equal(atlas.data[((3*N+y)*atlas.w+3*N+x)*4],bpx[i])}
console.log('PASS: Fourier phase translates a sinusoid continuously, preserves conjugate symmetry and reconstructs atlas endpoints.');

const pointer=new Function(js.slice(js.indexOf('function pointerUV('),js.indexOf('function brushStamp('))+';return pointerUV')();
const box={left:0,top:0,width:400,height:400};
assert.deepEqual(pointer(200,200,box,1600,900),{x:.5,y:.5});
assert.equal(pointer(200,20,box,1600,900),null);
assert.deepEqual(pointer(200,200,box,900,1600),{x:.5,y:.5});
assert.equal(pointer(20,200,box,900,1600),null);
assert.deepEqual(pointer(0,87.5,box,1600,900),{x:0,y:0});
console.log('PASS: painted-pointer mapping accounts for wide and vertical letterboxing.');
