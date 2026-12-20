// Isolated UI controller regression without a canvas/browser dependency.
const assert=require('node:assert/strict'),fs=require('node:fs'),FrameAlignment=require('./frame-alignment.js');
const js=fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const source=js.slice(js.indexOf('const alignment={'),js.indexOf('// Batch alignment planner UI.',js.indexOf('const alignment={')));
const el={};
function element(){return {value:'',disabled:false,textContent:'',style:{},classList:{contains:()=>false},append(){},replaceChildren(){},addEventListener(){},getContext(){return {drawImage(){},fillRect(){},getImageData(){return {data:new Uint8ClampedArray(96*96*4)}}}}}}
const $=id=>el[id]??=element();$('alignView').value='moving';$('alignMix').value='.5';$('alignAutoMode').value='similarity';
const state={frames:[{id:1,name:'One',img:{width:96,height:96}},{id:2,name:'Two',img:{width:96,height:96}}],selected:0,exporting:false,aspect:1,fit:'cover'};
let pending,jobRef,termination=0,locks=[],ui;
const context={refreshBatchAlignment:()=>{},FrameAlignment,window:{Worker:true,isSecureContext:true},state,busy:false,$,makeCanvas:()=>element(),sizeFor:()=>[96,96],document:{createElement:element},stop(){},coverFrame:()=>element(),
 setLocked(on,kind){state.exporting=on;locks.push([on,kind]);ui.refreshAlignment()},
 startNeuralWorker(job,script){assert.equal(script,'auto-align-worker.js');jobRef=job},
 neuralRequest(job,type,payload,transfer){assert.equal(job,jobRef);assert.equal(type,'align');assert.equal(payload.mode,'similarity');assert.equal(transfer.length,2);return new Promise((resolve,reject)=>pending={resolve,reject})},
 stopNeuralWorker(job){termination++;if(job.cancelled&&pending)pending.reject(Error('Cancelled'))}
};
ui=new Function(...Object.keys(context),source+';return {alignment,refreshAlignment,runAutoAlignment,alignmentDirty};')(...Object.values(context));
(async()=>{
 ui.refreshAlignment();assert.equal($('autoAlignment').disabled,false);const original=ui.alignment.draft;
 let task=ui.runAutoAlignment();assert.equal(state.exporting,true);assert.equal($('autoAlignment').disabled,true);assert.equal($('cancelAutoAlignment').disabled,false);
 const transform={...FrameAlignment.DEFAULT,x:.12,y:-.08,zoom:1.2,angle:22};
 pending.resolve({kind:'suggestion',transform,confidence:'strong',before:.2,after:.9,overlap:.91});await task;
 assert.deepEqual(ui.alignment.draft,transform);assert.equal(state.frames[0].alignment,undefined);assert.equal(ui.alignmentDirty(),true);assert.equal($('applyAlignment').disabled,false);assert.match($('alignAutoStatus').textContent,/Strong match/);assert.equal(state.exporting,false);
 // Rejected and cancelled searches preserve the previous draft exactly.
 task=ui.runAutoAlignment();pending.resolve({kind:'none',reason:'No reliable shared structure.'});await task;assert.deepEqual(ui.alignment.draft,transform);
 task=ui.runAutoAlignment();$('cancelAutoAlignment').onclick();await task;assert.deepEqual(ui.alignment.draft,transform);assert.match($('alignAutoStatus').textContent,/cancelled/);assert.equal(state.exporting,false);
 task=ui.runAutoAlignment();state.fit='contain';pending.resolve({kind:'suggestion',transform:{...transform,x:.3},confidence:'strong'});await task;assert.deepEqual(ui.alignment.draft,transform);assert.match($('alignAutoStatus').textContent,/changed/);
 $('discardAlignment').onclick();assert.deepEqual(ui.alignment.draft,original);assert.equal(ui.alignmentDirty(),false);
 assert.equal(locks.length,8);assert(termination>=4);
 console.log('PASS: automatic registration UI draft-only, no-match, cancellation, stale response, discard and lock lifecycle');
})().catch(e=>{console.error(e);process.exitCode=1});
