/* Optional real-model QA: npm install onnxruntime-web@1.22.0
   node test-neural.cjs /path/to/rife49.onnx (uses the actual WASM model). */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{Worker}=require('node:worker_threads');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),js=html.match(/<script>([\s\S]*)<\/script>/)[1];
const plan=new Function(js.slice(js.indexOf('function neuralPairPlan('),js.indexOf('function neuralPlan('))+';return neuralPairPlan')();
const frames=[{id:1},{id:2},{id:3}],segs=[{a:0,b:1},{a:1,b:2},{a:2,b:1},{a:1,b:0}];
assert.equal(plan(segs,frames,256,144,7).pairs.length,2);assert.equal(plan(segs,frames,256,144,7).generated,14);
assert(plan(segs,frames,768,768,31).error);
const bracket=new Function('clamp',js.slice(js.indexOf('function neuralBracket('),js.indexOf('function drawNeural('))+';return neuralBracket')((x)=>Math.min(1,Math.max(0,x)));
assert.deepEqual(bracket(7,0),{lo:0,hi:1,blend:0});assert.deepEqual(bracket(7,1),{lo:7,hi:8,blend:1});assert.deepEqual(bracket(7,.5),{lo:4,hi:5,blend:0});
const workerSource=fs.readFileSync(path.join(__dirname,'neural-worker.js'),'utf8');
const core=new Function(workerSource.slice(workerSource.indexOf('function padRgb('),workerSource.indexOf('function message('))+';return {padRgb,cropRgb}')();
const a=new Uint8ClampedArray([10,20,30,255,80,90,100,255]),p=core.padRgb(a,2,1);
assert.equal(p.W,32);assert.equal(p.H,32);assert(Math.abs(p.data[31*32+31]-80/255)<1e-6);assert.deepEqual(core.cropRgb(p.data,p.W,p.H,2,1),a);
console.log('PASS: neural pair planning, memory bounds, interpolation brackets, edge-replicated padding and crop.');
if(!process.argv[2]){console.log('Optional real inference skipped: provide the verified RIFE ONNX model file.');process.exit(0)}
const ortPath=require.resolve('onnxruntime-web'),model=fs.readFileSync(process.argv[2]);
const wrapper=`
const {parentPort,workerData}=require('node:worker_threads');
const vm=require('node:vm');global.self=globalThis;
global.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
global.importScripts=()=>{global.ort=require(workerData.ortPath);Object.defineProperty(global.ort.env.wasm,'wasmPaths',{configurable:true,set(){},get(){return undefined}})};
vm.runInThisContext(workerData.source,{filename:'neural-worker.js'});
parentPort.on('message',data=>global.onmessage({data}));
`;
const worker=new Worker(wrapper,{eval:true,workerData:{ortPath,source:workerSource}});let serial=0;
function request(type,payload,transfer,onFrame){return new Promise((resolve,reject)=>{
 const id=++serial;
 const message=d=>{if(d.id!==id)return;if(d.type==='progress'){console.log(d.message);return}if(d.type==='frame'){onFrame?.(d);return}cleanup();if(d.type==='error')reject(Error(d.message));else resolve(d)};
 const error=e=>{cleanup();reject(e)};function cleanup(){worker.off('message',message);worker.off('error',error)}
 worker.on('message',message);worker.on('error',error);worker.postMessage({type,id,...payload},transfer);
})}
(async()=>{
 const bytes=Uint8Array.from(model).buffer;
 const ready=await request('init',{model:bytes,preference:'wasm'},[bytes]);assert.equal(ready.provider,'wasm');
 const width=93,height=65;function square(offset){const arr=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){let i=(y*width+x)*4,v=y>=18&&y<42&&x>=offset&&x<offset+24?255:0;arr[i]=arr[i+1]=arr[i+2]=v;arr[i+3]=255}return arr}
 const A=square(6),B=square(45),sourceA=A.slice(),sourceB=B.slice(),generated=[];
 const done=await request('interpolate',{first:A.buffer,second:B.buffer,width,height,count:3},[A.buffer,B.buffer],d=>generated.push(d));
 assert.equal(done.provider,'wasm');assert.equal(generated.length,3);
 for(const [i,d] of generated.entries()){assert.equal(d.phase,(i+1)/4);assert.equal(d.pixels.byteLength,width*height*4);assert.equal(d.width,width);assert.equal(d.height,height)}
 const mid=new Uint8ClampedArray(generated[1].pixels);let distance=0;for(let i=0;i<mid.length;i+=4){distance+=Math.abs(mid[i]-(sourceA[i]+sourceB[i])*.5);assert.equal(mid[i+3],255)}
 assert(distance>10000,'neural result unexpectedly equals a dissolve');
 assert.notDeepEqual(new Uint8ClampedArray(generated[0].pixels),new Uint8ClampedArray(generated[2].pixels));
 console.log('PASS: actual RIFE WebAssembly worker generated three distinct neural frames, cropped from 96×96 to 93×65; midpoint differs from ordinary crossfade by',Math.round(distance),'RGB-channel units.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>worker.terminate());
