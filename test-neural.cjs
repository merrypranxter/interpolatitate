/* Optional real-model QA: npm install onnxruntime-web@1.22.0
   node test-neural.cjs /path/to/model.onnx 7 rife49 (or rife425lite/rife426; actual WASM model). */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{Worker}=require('node:worker_threads');
const NeuralModels=require('./neural-models.js');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),js=html.match(/<script>([\s\S]*)<\/script>/)[1];
const plan=new Function(js.slice(js.indexOf('function neuralPairPlan('),js.indexOf('function neuralPlan('))+';return neuralPairPlan')();
const frames=[{id:1},{id:2},{id:3}],segs=[{a:0,b:1},{a:1,b:2},{a:2,b:1},{a:1,b:0}];
assert.equal(plan(segs,frames,256,144,7).pairs.length,2);assert.equal(plan(segs,frames,256,144,7).generated,14);
const high=plan(segs,frames,768,768,31);
assert.equal(high.error,null);assert.equal(high.generated,62);assert(high.cw<768&&high.ch<768);assert(high.bytes<=48*1024*1024);
const many=Array.from({length:12},(_,i)=>({id:i+1})),links=many.map((_,i)=>({a:i,b:(i+1)%many.length}));
for(const count of [7,15,31]){
 const p=plan(links,many,256,256,count);assert.equal(p.error,null);assert.equal(p.generated,count*12);assert(p.bytes<=48*1024*1024);
 if(count===31)assert(p.cw<256&&p.ch<256);else assert.equal(p.cw,256);
}
const packed=new Function(js.slice(js.indexOf('function packRGB('),js.indexOf('function packNeuralFrame('))+';return {packRGB,unpackRGB}')();
const rgba=Uint8ClampedArray.from([13,27,88,255,230,2,45,255]);assert.equal(packed.packRGB(rgba).length,6);assert.deepEqual(packed.unpackRGB(packed.packRGB(rgba)),rgba);
// Exercise the actual selection handler and generation gate with a stubbed DOM.
const buttons=[3,7,15,31].map(n=>({dataset:{neuralSamples:String(n)},setAttribute(k,v){this[k]=v}}));
const qualityButtons=[192,256,384,512,768].map(n=>({dataset:{neuralQuality:String(n)},setAttribute(k,v){this[k]=v}}));
const checkpointButtons=Object.keys(NeuralModels.entries).map(n=>({dataset:{neuralCheckpoint:n},setAttribute(k,v){this[k]=v}}));
const radiusButtons=['standard','wide','extreme','auto'].map(n=>({dataset:{neuralRadius:n},setAttribute(k,v){this[k]=v}}));
const elements=Object.fromEntries(['neuralPlan','useNeural','generateNeural','clearNeural','neuralNote','neuralLab','neuralTemporal','neuralLabStatus','prepareMotion','neuralMotion','neuralMotionStatus','neuralRadiusStatus','neuralCrisp','neuralDetail','neuralFinishStatus','neuralCheckpointStatus','neuralModelSize','neuralModelLink','neuralFile'].map(id=>[id,{}]));
const uiState={exporting:false},ns={checkpoint:'rife49',active:false,radius:'standard',quality:256,samples:7,clips:new Map(),draw:null};
const choose=new Function('NeuralModels','state','neuralState','document','$','window','neuralPlan','findNeuralClip','stop','render','status','resetFeedback','busy','neuralLabProgram',
 js.slice(js.indexOf('function refreshNeuralUI('),js.indexOf('function neuralBracket('))+
 js.slice(js.indexOf('function chooseNeural('),js.indexOf("for(const button of document.querySelectorAll('[data-neural-quality]'))"))+';return {chooseNeural,refreshNeuralUI}')(
 NeuralModels,uiState,ns,{querySelectorAll:s=>s.includes('checkpoint')?checkpointButtons:s.includes('quality')?qualityButtons:s.includes('radius')?radiusButtons:buttons},id=>elements[id],{Worker:true},
 ()=>plan(links,many,ns.quality,ns.quality,ns.samples),()=>null,()=>{},()=>{},()=>{},()=>{},false,true);
for(const n of [15,31]){
 choose.chooseNeural('samples',n);assert.equal(ns.samples,n);assert.equal(elements.generateNeural.disabled,false);
 assert.equal(buttons.find(b=>Number(b.dataset.neuralSamples)===n)['aria-pressed'],'true');
}
choose.chooseNeural('quality',384);assert.equal(ns.quality,384);assert.equal(elements.generateNeural.disabled,false);
for(const mode of ['wide','extreme','auto']){choose.chooseNeural('radius',mode);assert.equal(ns.radius,mode);assert.equal(radiusButtons.find(b=>b.dataset.neuralRadius===mode)['aria-pressed'],'true');assert.equal(elements.generateNeural.disabled,false)}
for(const id of ['rife425lite','rife426','rife49']){choose.chooseNeural('checkpoint',id);assert.equal(ns.checkpoint,id);assert.equal(checkpointButtons.find(b=>b.dataset.neuralCheckpoint===id)['aria-pressed'],'true');assert.equal(elements.neuralModelLink.href,NeuralModels.get(id).url);assert.equal(elements.generateNeural.disabled,false)}
const keyFn=new Function('neuralState','pairKey',js.slice(js.indexOf('function neuralKey('),js.indexOf('function clearNeuralCache('))+';return {neuralKey,findNeuralClip}')(ns,(a,b)=>a.id+'>'+b.id);
const cachePlan={cw:128,ch:128};ns.checkpoint='rife49';const classic=keyFn.neuralKey(frames[0],frames[1],cachePlan);ns.clips.set(classic,{checkpoint:'rife49'});
assert.equal(keyFn.findNeuralClip(frames[1],frames[0],cachePlan).reverse,true);
ns.checkpoint='rife426';assert.equal(keyFn.findNeuralClip(frames[0],frames[1],cachePlan),null);
assert.notEqual(keyFn.neuralKey(frames[0],frames[1],cachePlan),classic);ns.checkpoint='rife49';
console.log('PASS: checkpoint selection and download links, model-specific cache identity, reverse reuse');
uiState.exporting=true;choose.chooseNeural('samples',3);assert.equal(ns.samples,31);choose.refreshNeuralUI();assert.equal(elements.generateNeural.disabled,true);
const atlasFns=new Function(js.slice(js.indexOf('function neuralAtlasLayout('),js.indexOf('function drawNeuralLab('))+';return {neuralAtlasLayout,resizePackedRGB,buildNeuralAtlas}')();
for(const [w,h,count,max] of [[256,256,7,4096],[768,768,31,4096],[432,768,31,2048],[768,432,15,1024]]){
 const l=atlasFns.neuralAtlasLayout(w,h,count,max);assert(l.aw<=max&&l.ah<=max&&l.bytes<=24*1024*1024);
 assert(l.tw<=w&&l.th<=h&&l.cols*l.rows>=count);
}
const small=atlasFns.neuralAtlasLayout(32,32,3,4096);
assert.equal(small.tw,32);assert.equal(small.th,32);
const colors=[[0,0,255],[0,255,0],[255,0,0]],clip={w:32,h:32,frames:colors.map(c=>Uint8Array.from(Array.from({length:32*32},()=>c).flat()))};
const atlas=atlasFns.buildNeuralAtlas(clip,small),cw=small.tw+4,ch=small.th+4;
for(let i=0;i<3;i++)for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
 const j=((Math.floor(i/small.cols)*ch+y)*small.aw+(i%small.cols)*cw+x)*4;
 assert.deepEqual(Array.from(atlas.slice(j,j+4)),[...colors[i],255]);
}
assert.deepEqual(atlasFns.resizePackedRGB(Uint8Array.from([0,10,20,200,210,220]),2,1,1,1),Uint8Array.from([100,110,120]));
console.log('PASS: neural atlas layouts respect texture/byte caps, RGB resize is bilinear, and each tile gutter replicates its own edges.');
const bracket=new Function('clamp',js.slice(js.indexOf('function neuralBracket('),js.indexOf('function drawNeural('))+';return neuralBracket')((x)=>Math.min(1,Math.max(0,x)));
assert.deepEqual(bracket(7,0),{lo:0,hi:1,blend:0});assert.deepEqual(bracket(7,1),{lo:7,hi:8,blend:1});assert.deepEqual(bracket(7,.5),{lo:4,hi:5,blend:0});
const mf=require('./microflow-worker.js'),w=96,h=96;
const field=(x,y)=>Math.max(0,Math.min(255,128+70*Math.sin(x*.43+y*.21)+50*Math.cos(y*.39-x*.27)));
const texture=(dx,dy)=>Uint8Array.from({length:w*h},(_,i)=>field(i%w-dx,Math.floor(i/w)-dy));
const moving=mf.analyze([texture(0,0),texture(6,-3),texture(12,-6)],w,h);
const same=mf.analyze([texture(0,0),texture(0,0)],w,h);
assert(same.data.every(x=>x===128),'static frames must encode zero motion');
assert.equal(moving.count,2);assert.equal(moving.data.byteLength,moving.width*moving.height*4);
const vals=Array.from({length:4},()=>[]);
for(let y=4;y<12;y++)for(let x=4;x<12;x++){
 const j=((y+1)*moving.width+x+1)*4;
 for(let k=0;k<4;k++)vals[k].push((moving.data[j+k]-128)/127*moving.range*(k%2?h:w));
}
const med=vals.map(a=>a.sort((a,b)=>a-b)[a.length>>1]);
for(let k=0;k<4;k++)assert(Math.abs(med[k]-[6,-3,-6,3][k])<.8,med);
const validate=new Function(js.slice(js.indexOf('function validateMotion('),js.indexOf('function drawNeuralLab('))+';return validateMotion')();
const mapped=validate({...moving,data:moving.data.buffer,transport:{...moving.transport,data:moving.transport.data.buffer}},2);assert.equal(mapped.data.length,moving.data.length);
assert.throws(()=>validate({...moving,count:1,data:moving.data.buffer},2));
assert(mf.packIntervals(Array.from({length:32},()=>({f:new Float32Array(512),r:new Float32Array(512)}))).data.byteLength*12<1024*1024);
assert.equal(moving.transport.count,3);
assert.equal(mapped.transport.data.length,moving.transport.data.length);
assert(mf.analyze([texture(0,0),texture(0,0)],w,h).transport.data.every(v=>v===128));
const intervals=Array.from({length:4},()=>({f:Float32Array.from({length:512},(_,i)=>i%2?-.02:.05),r:Float32Array.from({length:512},(_,i)=>i%2?.02:-.05)}));
const transport=mf.composeTransport(intervals);
function atSlice(n,x=8,y=8){
 const j=((Math.floor(n/transport.cols)*18+y+1)*transport.width+(n%transport.cols)*18+x+1)*4;
 return Array.from(transport.data.slice(j,j+4),v=>(v-128)/127*transport.range);
}
for(const [n,expected] of [[0,[0,0,.2,-.08]],[2,[-.1,.04,.1,-.04]],[4,[-.2,.08,0,0]]]){
 const d=atSlice(n);d.forEach((v,i)=>assert(Math.abs(v-expected[i])<.006,JSON.stringify({n,d,expected})));
}
const dense=Array.from({length:32},()=>({f:new Float32Array(512),r:new Float32Array(512)}));
assert((mf.packIntervals(dense).data.byteLength+mf.composeTransport(dense).data.byteLength)*12<4*1024*1024);
console.log('PASS: composed endpoint transport, zero motion, guttered packing and bounded texture-cache budget');

console.log('PASS: real micro-flow estimator recovers 6px/-3px translation in both directions, identical frames are exact zero; packed maps stay compact',med);
const workerSource=fs.readFileSync(path.join(__dirname,'neural-worker.js'),'utf8');
const core=new Function(workerSource.slice(workerSource.indexOf('function padRgb('),workerSource.indexOf('function message('))+';return {padRgb,cropRgb,radiusSize,resizeRgbaArea,autoRadius}')();
const radiusSizeMain=new Function(js.slice(js.indexOf('function neuralRadiusSize('),js.indexOf('function neuralPlan('))+';return neuralRadiusSize')();
for(const [w,h] of [[256,144],[192,108],[768,432],[93,65],[108,192]])for(const mode of ['standard','wide','extreme','auto'])assert.deepEqual(core.radiusSize(w,h,mode),radiusSizeMain(w,h,mode));
assert.deepEqual(core.radiusSize(384,256,'standard'),[384,256]);assert.deepEqual(core.radiusSize(384,256,'wide'),[192,128]);assert.deepEqual(core.radiusSize(384,256,'extreme'),[96,64]);
const extremePlan=plan(links,many,768,432,31,...core.radiusSize(768,432,'extreme'));
assert.equal(extremePlan.iw,192);assert.equal(extremePlan.ih,108);assert(extremePlan.bytes<48*1024*1024);
assert.deepEqual(core.resizeRgbaArea(new Uint8ClampedArray([10,20,30,255,90,100,110,255]),2,1,1,1),new Uint8ClampedArray([50,60,70,255]));
const wideWidth=384,wideHeight=256;
function wideScene(cx,cy){
 const a=new Uint8ClampedArray(wideWidth*wideHeight*4);
 for(let y=0;y<wideHeight;y++)for(let x=0;x<wideWidth;x++){
  const j=(y*wideWidth+x)*4,u=x-cx,v=y-cy,inside=u*u+v*v<36*36;
  a[j]=inside?160+70*Math.sin(u*.18+v*.3):12;a[j+1]=inside?160+70*Math.sin(u*.23-v*.19):12;a[j+2]=inside?220:12;a[j+3]=255;
 }return a;
}
const sceneCenter=wideScene(192,128);
assert.equal(core.autoRadius(sceneCenter,sceneCenter,wideWidth,wideHeight).radius,'standard');
assert.equal(core.autoRadius(wideScene(167,108),wideScene(217,148),wideWidth,wideHeight).radius,'standard');
assert.equal(core.autoRadius(wideScene(120,108),wideScene(264,148),wideWidth,wideHeight).radius,'wide');
assert.equal(core.autoRadius(wideScene(92,108),wideScene(292,148),wideWidth,wideHeight).radius,'extreme');
console.log('PASS: fixed-canvas radius sizes, area resampling, compact cache, and pair-specific automatic radius selection.');
const a=new Uint8ClampedArray([10,20,30,255,80,90,100,255]),p=core.padRgb(a,2,1);
assert.equal(p.W,32);assert.equal(p.H,32);assert(Math.abs(p.data[31*32+31]-80/255)<1e-6);assert.deepEqual(core.cropRgb(p.data,p.W,p.H,2,1),a);
const newer=core.padRgb(a,2,1,64);assert.equal(newer.W,64);assert.equal(newer.H,64);assert.deepEqual(core.cropRgb(newer.data,newer.W,newer.H,2,1),a);
assert.deepEqual(NeuralModels.padded(NeuralModels.get('rife426'),93,65),[128,128]);assert.throws(()=>NeuralModels.get('bogus'));
console.log('PASS: neural pair planning, memory bounds, interpolation brackets, edge-replicated padding and crop.');
if(!process.argv[2]){console.log('Optional real inference skipped: provide the verified RIFE ONNX model file.');process.exit(0)}
const ortPath=require.resolve('onnxruntime-web'),model=fs.readFileSync(process.argv[2]);
const wrapper=`
const {parentPort,workerData}=require('node:worker_threads');
const vm=require('node:vm');global.self=globalThis;
global.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
global.importScripts=(url)=>{if(url==='neural-models.js'){global.NeuralModels=require(workerData.registryPath);return}global.ort=require(workerData.ortPath);Object.defineProperty(global.ort.env.wasm,'wasmPaths',{configurable:true,set(){},get(){return undefined}})};
vm.runInThisContext(workerData.source,{filename:'neural-worker.js'});
parentPort.on('message',data=>global.onmessage({data}));
`;
const worker=new Worker(wrapper,{eval:true,workerData:{ortPath,source:workerSource,registryPath:require.resolve('./neural-models.js')}});let serial=0;
function request(type,payload,transfer,onFrame){return new Promise((resolve,reject)=>{
 const id=++serial;
 const message=d=>{if(d.id!==id)return;if(d.type==='progress'){console.log(d.message);return}if(d.type==='frame'){onFrame?.(d);return}cleanup();if(d.type==='error')reject(Error(d.message));else resolve(d)};
 const error=e=>{cleanup();reject(e)};function cleanup(){worker.off('message',message);worker.off('error',error)}
 worker.on('message',message);worker.on('error',error);worker.postMessage({type,id,...payload},transfer);
})}
(async()=>{
 const checkpoint=process.argv[4]||'rife49',spec=NeuralModels.get(checkpoint);
 // Reject a wrong local model before loading any runtime.
 const invalid=new Uint8Array(spec.bytes).buffer;
 await assert.rejects(request('init',{model:invalid,checkpoint,preference:'wasm'},[invalid]),/size or SHA-256 mismatch/);
 const bytes=Uint8Array.from(model).buffer;
 const ready=await request('init',{model:bytes,checkpoint,preference:'wasm'},[bytes]);assert.equal(ready.provider,'wasm');assert.equal(ready.checkpoint,checkpoint);
 const width=93,height=65,count=Number(process.argv[3]||15);function square(offset){const arr=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){let i=(y*width+x)*4,v=y>=18&&y<42&&x>=offset&&x<offset+24?255:0;arr[i]=arr[i+1]=arr[i+2]=v;arr[i+3]=255}return arr}
 const A=square(6),B=square(45),sourceA=A.slice(),sourceB=B.slice(),generated=[];
 const done=await request('interpolate',{first:A.buffer,second:B.buffer,width,height,count},[A.buffer,B.buffer],d=>generated.push(d));
 assert.equal(done.provider,'wasm');assert.equal(done.checkpoint,checkpoint);assert.equal(generated.length,count);
 for(const [i,d] of generated.entries()){assert.equal(d.checkpoint,checkpoint);assert.equal(d.phase,(i+1)/(count+1));assert.equal(d.pixels.byteLength,width*height*4);assert.equal(d.width,width);assert.equal(d.height,height)}
 const mid=new Uint8ClampedArray(generated[Math.floor(count/2)].pixels);let distance=0;for(let i=0;i<mid.length;i+=4){distance+=Math.abs(mid[i]-(sourceA[i]+sourceB[i])*.5);assert.equal(mid[i+3],255)}
 assert(distance>10000,'neural result unexpectedly equals a dissolve');
 assert.notDeepEqual(new Uint8ClampedArray(generated[0].pixels),new Uint8ClampedArray(generated[count-1].pixels));
 const luma=rgba=>Uint8Array.from({length:width*height},(_,i)=>rgba[4*i]);
 const motionFrames=[sourceA,...generated.map(d=>new Uint8ClampedArray(d.pixels)),sourceB].map(luma);
 // The motion worker requires even dimensions, so crop one row and column for the real-RIFE fixture.
 const mw=width-1,mh=height-1,cropped=motionFrames.map(a=>Uint8Array.from({length:mw*mh},(_,i)=>a[Math.floor(i/mw)*width+i%mw]));
 const actualMotion=mf.analyze(cropped,mw,mh);assert.equal(actualMotion.count,count+1);assert(actualMotion.data.some(v=>v!==128));assert.equal(actualMotion.transport.count,count+2);assert(actualMotion.transport.data.some(v=>v!==128));
 console.log('PASS: motion estimator processed the actual RIFE-generated frames and both originals.');
 // Compare true RIFE midpoint predictions to a known large translated object.
 function predictionMSE(d){
  const p=new Uint8ClampedArray(d.pixels),w=d.width,h=d.height;let err=0;
  for(let y=0;y<wideHeight;y++)for(let x=0;x<wideWidth;x++){
   const sx=Math.max(0,Math.min(w-1,(x+.5)*w/wideWidth-.5)),sy=Math.max(0,Math.min(h-1,(y+.5)*h/wideHeight-.5)),x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),fx=sx-x0,fy=sy-y0;
   for(let k=0;k<3;k++){const u=(p[(y0*w+x0)*4+k]*(1-fx)+p[(y0*w+x1)*4+k]*fx)*(1-fy)+(p[(y1*w+x0)*4+k]*(1-fx)+p[(y1*w+x1)*4+k]*fx)*fy;err+=(u-sceneCenter[(y*wideWidth+x)*4+k])**2}
  }
  return err/(wideWidth*wideHeight*3);
 }
 async function renderWide(shift,radius){
  const a=wideScene(192-shift/2,108),b=wideScene(192+shift/2,148);let frame;
  const result=await request('interpolate',{first:a.buffer,second:b.buffer,width:wideWidth,height:wideHeight,count:1,radius},[a.buffer,b.buffer],d=>{frame=d});
  const [w,h]=core.radiusSize(wideWidth,wideHeight,result.radius);
  assert.equal(frame.width,w);assert.equal(frame.height,h);assert.equal(frame.pixels.byteLength,w*h*4);assert.equal(frame.radius,result.radius);
  return {mse:predictionMSE(frame),radius:frame.radius};
 }
 const a50=await renderWide(50,'standard'),a144=await renderWide(144,'standard'),b144=await renderWide(144,'wide');
 const a200=await renderWide(200,'standard'),b200=await renderWide(200,'extreme'),automatic=await renderWide(200,'auto');
 if(checkpoint==='rife49'){assert(b144.mse<a144.mse*.85,[a144,b144]);assert(b200.mse<a200.mse*.5,[a200,b200])}assert.equal(automatic.radius,'extreme');assert(Math.abs(automatic.mse-b200.mse)<.01);
 console.log('PASS: '+spec.label+' real motion benchmark, midpoint RGB MSE:',{standard50:Math.round(a50.mse),standard144:Math.round(a144.mse),wide144:Math.round(b144.mse),standard200:Math.round(a200.mse),extreme200:Math.round(b200.mse),auto200:Math.round(automatic.mse)});
 console.log('PASS: actual RIFE WebAssembly worker generated '+count+' distinct neural frames, cropped from '+NeuralModels.padded(spec,93,65).join('×')+' to 93×65; midpoint differs from ordinary crossfade by',Math.round(distance),'RGB-channel units.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>worker.terminate());
