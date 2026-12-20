const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{Worker}=require('node:worker_threads');
const A=require('./neural-audition.js'),models=require('./neural-models.js');
const frames=[{id:1,name:'one'},{id:2,name:'two'},{id:3,name:'three'}],segs=[{a:0,b:1,d:2},{a:1,b:2,d:1},{a:2,b:1,d:1},{a:1,b:0,d:2},{a:0,b:1,d:2}];
const pairs=A.pairs(segs,frames);assert.deepEqual(pairs.map(p=>p.id),['1>2','2>3','3>2','2>1']);
const config={w:192,h:108,count:3,radius:'standard',aspect:16/9,fit:'contain'},p=A.plan(pairs[0],config);
assert.notEqual(p.key,A.plan(pairs[1],config).key);pairs[0].a.alignRev=1;assert.notEqual(p.key,A.plan(pairs[0],config).key);delete pairs[0].a.alignRev;assert.notEqual(p.key,A.plan(pairs[0],{...config,fit:'cover'}).key);assert.notEqual(p.key,A.plan(pairs[0],{...config,radius:'wide'}).key);
assert(A.plan(pairs[0],{...config,w:384,h:384,count:7}).bytes<=A.MAX_BYTES);assert.throws(()=>A.plan(pairs[0],{...config,count:31}));
for(const count of [3,7])for(let i=0;i<=count+1;i++){const b=A.bracket(count,i/(count+1));assert.equal(b.lo+b.mix,i)}
assert.deepEqual(A.bracket(3,0),{lo:0,hi:1,mix:0});assert.deepEqual(A.bracket(3,1),{lo:3,hi:4,mix:1});
const blank=new Uint8ClampedArray(p.w*p.h*4),id='rife49';
function sample(i,override={}){return {checkpoint:id,i,phase:i/(p.count+1),width:p.w,height:p.h,radius:'standard',provider:'wasm',pixels:blank.slice().buffer,...override}}
const c=A.collector(id,p);assert.throws(()=>c.add(sample(1,{checkpoint:'rife426'})));assert.throws(()=>c.add(sample(1,{phase:.5})));assert.throws(()=>c.add(sample(1,{pixels:new ArrayBuffer(1)})));assert.throws(()=>c.add(sample(1,{radius:'wide'})));c.add(sample(1));assert.throws(()=>c.finish({checkpoint:id,width:p.w,height:p.h,radius:'standard'}));c.add(sample(2));c.add(sample(3));const clip=c.finish({checkpoint:id,width:p.w,height:p.h,radius:'standard',provider:'wasm'});assert.equal(clip.frames.length,p.count);assert.equal(clip.frames[0].length,p.w*p.h*4);
console.log('PASS: directional pair selection, stale-plan invalidation, memory bounds, exact sample phases and strict frame validation');
(async()=>{
 const results=new Map(),job={cancelled:false},failures=[],starts=[];let concurrent=0,maxConcurrent=0;
 const load=async id=>{starts.push(id);concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent);await new Promise(r=>setTimeout(r,10));concurrent--;if(id==='rife425lite')throw Error('intentional failure');return {checkpoint:id}};
 let r=await A.run({results,job,load,onFailure:(id)=>failures.push(id)});
 assert.equal(r.completed,2);assert.equal(maxConcurrent,1);assert.deepEqual(failures,['rife425lite']);assert.deepEqual(starts,A.IDS);
 starts.length=0;r=await A.run({results,job,load:async id=>{starts.push(id);return {checkpoint:id}}});assert.equal(r.completed,3);assert.deepEqual(starts,['rife425lite']);
 const retained=new Map();let cancelled={cancelled:false};r=await A.run({results:retained,job:cancelled,load:async id=>{if(id==='rife425lite')cancelled.cancelled=true;return{checkpoint:id}}});assert.equal(r.cancelled,true);assert.deepEqual([...retained.keys()],['rife49']);
 console.log('PASS: sequential inference, isolated failures, retry of only missing checkpoints, cancellation preserves completed previews');
 const dir=process.argv[2];if(!dir)return;
 const registryPath=require.resolve('./neural-models.js'),ortPath=require.resolve('onnxruntime-web'),source=fs.readFileSync('neural-worker.js','utf8');
 const wrapper=`
 const {parentPort,workerData}=require('node:worker_threads'),vm=require('node:vm');global.self=globalThis;
 global.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
 global.importScripts=url=>{if(url==='neural-models.js'){global.NeuralModels=require(workerData.registryPath);return}global.ort=require(workerData.ortPath);Object.defineProperty(global.ort.env.wasm,'wasmPaths',{configurable:true,set(){},get(){return undefined}})};
 vm.runInThisContext(workerData.source);parentPort.on('message',data=>global.onmessage({data}));
 `;
 const actualPlan=A.plan(pairs[0],{...config,w:93,h:65,radius:'wide'}),actualResults=new Map();let active=0,maxActive=0;
 function image(offset){const rgba=new Uint8ClampedArray(actualPlan.w*actualPlan.h*4);for(let y=0;y<actualPlan.h;y++)for(let x=0;x<actualPlan.w;x++){const j=(y*actualPlan.w+x)*4,u=x-offset,v=y-32,inside=u*u+v*v<16*16;rgba[j]=inside?240:20;rgba[j+1]=inside?120+80*Math.sin(u*.4+v*.2):30;rgba[j+2]=inside?180:40;rgba[j+3]=255}return rgba}
 async function real(id){
  const worker=new Worker(wrapper,{eval:true,workerData:{registryPath,ortPath,source}});active++;maxActive=Math.max(active,maxActive);let serial=0;
  const ask=(type,payload,transfers=[],onFrame=()=>{})=>new Promise((resolve,reject)=>{
   const n=++serial;function clean(){worker.off('message',receive);worker.off('error',error)}function error(e){clean();reject(e)}function receive(d){if(d.id!==n||d.type==='progress')return;if(d.type==='frame'){try{onFrame(d)}catch(e){error(e)}return}clean();d.type==='error'?reject(Error(d.message)):resolve(d)}
   worker.on('message',receive);worker.on('error',error);worker.postMessage({type,id:n,...payload},transfers)
  });
  try{
   const bytes=Uint8Array.from(fs.readFileSync(path.join(dir,id+'.onnx'))).buffer;
   const ready=await ask('init',{checkpoint:id,model:bytes,preference:'wasm'},[bytes]);assert.equal(ready.checkpoint,id);assert.equal(ready.provider,'wasm');
   const a=image(22),b=image(67),collect=A.collector(id,actualPlan);
   const done=await ask('interpolate',{first:a.buffer,second:b.buffer,width:actualPlan.w,height:actualPlan.h,count:actualPlan.count,radius:actualPlan.radius},[a.buffer,b.buffer],d=>collect.add(d));
   const clip=collect.finish(done);assert.notDeepEqual(clip.frames[0],clip.frames[2]);
   return clip;
  }finally{await worker.terminate();active--}
 }
 const errors=[];r=await A.run({results:actualResults,job:{cancelled:false},load:real,onFailure:(id,e)=>errors.push([id,e.message])});
 assert.deepEqual(errors,[]);assert.equal(r.completed,3);assert.equal(maxActive,1);assert.equal(active,0);
 for(const [id,c] of actualResults){assert.equal(c.frames.length,3);assert.equal(c.radius,'wide');assert.deepEqual([c.w,c.h],A.dimensions(actualPlan.w,actualPlan.h,'wide'));assert.equal(c.checkpoint,id)}
 assert.notDeepEqual(actualResults.get('rife49').frames[1],actualResults.get('rife426').frames[1]);assert.notDeepEqual(actualResults.get('rife425lite').frames[1],actualResults.get('rife426').frames[1]);
 console.log('PASS: actual three verified RIFE WASM workers run sequentially, one pair at three phases each, produce distinct model predictions, release every worker');
})().catch(e=>{console.error(e);process.exitCode=1});
