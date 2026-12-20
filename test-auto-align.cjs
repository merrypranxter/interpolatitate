// Deterministic pixel-domain registration, including actual worker messaging. No browser needed.
const assert=require('node:assert/strict'),{Worker}=require('node:worker_threads'),path=require('node:path');
const AA=require('./auto-align.js'),FA=require('./frame-alignment.js');
function pattern(seed){
 let s=seed;
 const r=()=>((s=Math.imul(s,1664525)+1013904223|0)>>>0)/4294967296;
 const blobs=Array.from({length:30},()=>({x:r()-.5,y:r()-.5,sx:.018+r()*.12,sy:.018+r()*.12,a:r()*1.7-.85}));
 return (x,y)=>Math.max(0,Math.min(255,128+150*blobs.reduce((v,b)=>v+b.a*Math.exp(-((x-b.x)**2/b.sx**2+(y-b.y)**2/b.sy**2)),0)));
}
function image(w,h,fn,opts={}){
 const rgba=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const v=fn((x+.5)/w-.5,(y+.5)/h-.5,x,y),i=(y*w+x)*4;
  rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=255;
 }
 return {w,h,iw:w,ih:h,rgba,...opts};
}
const source=image(224,176,pattern(210)),base=pattern(210);
function ref(t,fn=base,fit='cover'){
 const w=144,h=112,m=AA.mapping(source.iw,source.ih,w,h,fit,t);
 return image(w,h,(u,v,x,y)=>{
  const dx=x+.5-m.cx,dy=y+.5-m.cy,xx=(dx*m.c+dy*m.s)/(m.z*m.bw),yy=(-dx*m.s+dy*m.c)/(m.z*m.bh);
  return Math.abs(xx)>.5||Math.abs(yy)>.5?8:fn(xx,yy);
 },{iw:source.iw,ih:source.ih,alignment:t});
}
function run(t,{mode='similarity',initial={...FA.DEFAULT,edge:t?.edge||'matte'},reference=ref(t),kind='suggestion',fit='cover'}={}){
 const input={source,reference,initial,fit,mode};const start=Date.now(),result=AA.estimate(input);
 console.log(JSON.stringify({expected:t,kind:result.kind,reason:result.reason,transform:result.transform,score:result.after,overlap:result.overlap,elapsedMs:Date.now()-start}));
 assert.equal(result.kind,kind);
 if(kind==='suggestion'){
  assert(Math.abs(t.x-result.transform.x)<.035,'x');assert(Math.abs(t.y-result.transform.y)<.035,'y');
  assert(Math.abs(t.angle-result.transform.angle)<7,'angle');
  if(t.edge!=='lock')assert(Math.abs(t.zoom-result.transform.zoom)<.10,'zoom');
  assert.equal(result.transform.edge,initial.edge);assert(result.after>result.before+.035);
 }
 return input;
}
async function main(){
 const t={x:.13,y:-.09,zoom:1.12,angle:23,edge:'matte'};
 const input=run(t);
 run({x:-.23,y:.14,zoom:.87,angle:-37,edge:'matte'});
 run({x:.09,y:.08,zoom:1.3,angle:-17,edge:'lock'});
 run({x:.16,y:-.17,zoom:1.10,angle:10,edge:'matte'},{mode:'translation',initial:{x:0,y:0,zoom:1.10,angle:10,edge:'matte'}});
 run(FA.DEFAULT,{kind:'already',initial:FA.DEFAULT});
 run(FA.DEFAULT,{kind:'none',reference:ref(FA.DEFAULT,()=>128)});
 run(FA.DEFAULT,{kind:'none',reference:ref(FA.DEFAULT,pattern(8242))});
 const worker=new Worker(`const {parentPort,workerData}=require('node:worker_threads'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');const sandbox=vm.createContext({Uint8Array,Uint8ClampedArray,Float32Array,postMessage:d=>parentPort.postMessage(d)});sandbox.self=sandbox;sandbox.importScripts=(...xs)=>xs.forEach(x=>vm.runInContext(fs.readFileSync(path.join(workerData,x),'utf8'),sandbox));sandbox.importScripts('auto-align-worker.js');parentPort.on('message',data=>sandbox.onmessage({data}));`,{eval:true,workerData:__dirname});
 let progress=0;try{
  const result=await new Promise((resolve,reject)=>{
   worker.on('error',reject);
   worker.on('message',d=>{assert.equal(d.id,7);if(d.type==='progress')progress++;else if(d.type==='error')reject(Error(d.message));else resolve(d)});
   const pack=im=>({...im,pixels:im.rgba.buffer,rgba:undefined});
   worker.postMessage({...input,id:7,type:'align',source:pack(input.source),reference:pack(input.reference)});
  });assert.equal(result.type,'done');assert.equal(result.kind,'suggestion');assert(progress>=2);
 }finally{await worker.terminate()}
 console.log('PASS: similarity, translation, cover-lock, no-match, already-aligned and worker protocol');
}
main().catch(e=>{console.error(e);process.exitCode=1});
