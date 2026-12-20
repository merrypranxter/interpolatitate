// Actual alignment and batch controllers with real Node Canvas2D pixels.
// Deterministic worker messages exercise all review/commit paths; a separate run
// executes the actual image registration math on synthetic shifted pictures.
const assert=require('node:assert/strict'),fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas');
const FA=require('./frame-alignment.js'),BA=require('./batch-alignment.js'),AA=require('./auto-align.js');
const js=fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const source=js.slice(js.indexOf('function cover('),js.indexOf('function gray('))+js.slice(js.indexOf('const alignment={'),js.indexOf('// Transition profiles UI.'));
const elements={};
class El{constructor(){this.value='';this.disabled=false;this.checked=false;this.hidden=false;this.textContent='';this.style={};this.options=[];this.classList={contains:()=>false}}append(o){this.options.push(o)}replaceChildren(){this.options=[]}addEventListener(){}}
const get=id=>{if(!elements[id])elements[id]=id.endsWith('Canvas')?createCanvas(288,288):new El();return elements[id]};
// Browser pointer handlers are installed on the single-image canvas only.
get('alignCanvas').addEventListener=()=>{};
get('alignView').value='onion';get('alignMix').value='.5';get('batchStrategy').value='chain';get('batchMode').value='similarity';get('batchView').value='after';
function picture(seed,dx=0,dy=0){
 const c=createCanvas(224,224),ctx=c.getContext('2d'),im=ctx.createImageData(224,224);
 let s=seed;const rand=()=>((s=Math.imul(s,1664525)+1013904223|0)>>>0)/4294967296;
 const blobs=Array.from({length:30},()=>({x:rand()-.5,y:rand()-.5,sx:.018+rand()*.12,sy:.018+rand()*.12,a:rand()*1.7-.85}));
 for(let y=0;y<224;y++)for(let x=0;x<224;x++){const u=(x+.5)/224-.5-dx,v=(y+.5)/224-.5-dy,i=(y*224+x)*4;const value=128+150*blobs.reduce((n,b)=>n+b.a*Math.exp(-((u-b.x)**2/b.sx**2+(v-b.y)**2/b.sy**2)),0);im.data[i]=im.data[i+1]=im.data[i+2]=value;im.data[i+3]=255}
 ctx.putImageData(im,0,0);return c;
}
const frames=[1,2,3,4,5,6].map((id,i)=>({id,name:'Image '+id,img:picture(210,.025*i,-.018*i),alignment:{...FA.DEFAULT,edge:'matte'},duration:1}));
const state={frames,selected:2,exporting:false,aspect:1,fit:'cover',time:.75};
const neuralState={clips:new Map(),draw:null};let ui,pending=null,real=false,calls=[],invalidations=0,statusText='',allow=true;
const context={$:get,FrameAlignment:FA,BatchAlignment:BA,window:{Worker:true,isSecureContext:true},state,neuralState,busy:false,makeCanvas:createCanvas,sizeFor:n=>[n,n],document:{createElement:()=>new El()},stop(){},yieldUI:()=>Promise.resolve(),confirm:()=>allow,status:m=>statusText=m,
 invalidate:()=>invalidations++,renderTimeline:()=>ui.refreshAlignment(),jump:t=>{state.time=t},startOf:i=>i,
 setLocked(on){state.exporting=on;ui.refreshAlignment()},
 startNeuralWorker(job,script){assert.equal(script,'auto-align-worker.js');job.worker={}},
 stopNeuralWorker(job){if(pending&&job.cancelled){pending.reject(Error('Cancelled'));pending=null}},
 neuralRequest(job,type,payload,transfer){assert.equal(type,'align');assert.equal(transfer.length,2);calls.push(payload);
  if(real)return Promise.resolve(AA.estimate({...payload,source:{...payload.source,rgba:new Uint8ClampedArray(payload.source.pixels)},reference:{...payload.reference,rgba:new Uint8ClampedArray(payload.reference.pixels)}}));
  return new Promise((resolve,reject)=>pending={resolve,reject});
 }
};
ui=new Function(...Object.keys(context),source+';return {alignment,batchAlignment,refreshAlignment,scanBatchAlignment,refreshBatchAlignment,batchSignature,drawBatchAlignment};')(...Object.values(context));
const suggestion=(x,confidence='strong')=>({kind:'suggestion',transform:{...FA.DEFAULT,edge:'matte',x},confidence,before:.2,after:.9,overlap:.9});
async function answer(result){let limit=0;while(!pending&&limit++<20)await new Promise(r=>setImmediate(r));assert(pending,'expected pending worker');const p=pending;pending=null;p.resolve(result);await new Promise(r=>setImmediate(r))}
(async()=>{
 ui.refreshAlignment();const batch=ui.batchAlignment;assert.equal(batch.anchorId,3);
 // Forward and backward from the anchor. A tentative first step gates the next.
 let task=ui.scanBatchAlignment();await answer(suggestion(.10,'tentative'));await answer(suggestion(.20));assert.equal(calls[1].reference.alignment.x,.10);
 await answer({kind:'none',reason:'No reliable structure'});await answer(suggestion(-.1));await answer(suggestion(-.2));await task;
 assert.deepEqual(batch.entries.map(e=>e.id),[4,5,6,2,1]);assert.deepEqual([...batch.selected],[2,1]);assert(frames.every(f=>f.alignment.x===0));assert.equal(invalidations,0);
 get('batchReview').value='5';get('batchReview').onchange({target:get('batchReview')});assert.equal(get('batchInclude').disabled,true);assert.match(get('batchDetail').textContent,/requires Image 4/);
 get('batchReview').value='4';get('batchReview').onchange({target:get('batchReview')});get('batchInclude').onchange({target:{checked:true}});
 get('batchReview').value='5';get('batchReview').onchange({target:get('batchReview')});get('batchInclude').onchange({target:{checked:true}});
 assert.deepEqual([...batch.selected],[2,1,4,5]);ui.drawBatchAlignment();
 // Deselecting a dependency automatically deselects its dependent transform.
 get('batchReview').value='4';get('batchReview').onchange({target:get('batchReview')});get('batchInclude').onchange({target:{checked:false}});assert(!batch.selected.has(5));
 neuralState.clips.set('1@0>2@0|model','affected');neuralState.clips.set('3@0>6@0|model','independent');neuralState.clips.set('4@0>5@0|model','other branch');
 get('applyBatchAlignment').onclick();assert.equal(frames[0].alignment.x,-.2);assert.equal(frames[1].alignment.x,-.1);assert.equal(frames[2].alignment.x,0);assert.equal(frames[3].alignment.x,0);assert.equal(invalidations,1);
 assert.equal(neuralState.clips.size,2);assert.equal(neuralState.clips.get('3@0>6@0|model'),'independent');assert.match(statusText,/2 keyframe placements|2 keyframe placement/);
 get('undoBatchAlignment').onclick();assert(frames.every(f=>f.alignment.x===0));assert.equal(invalidations,2);assert.equal(batch.undo,null);
 // Partial cancellation keeps completed suggestions; no changes until Apply.
 task=ui.scanBatchAlignment();await answer(suggestion(.12));get('cancelBatchAlignment').onclick();await task;assert.equal(batch.entries.length,1);assert.match(get('batchStatus').textContent,/cancelled/i);assert(frames.every(f=>f.alignment.x===0));
 // Reordering invalidates the review and disables apply.
 state.frames.reverse();ui.refreshAlignment();assert.equal(batch.entries.length,0);assert.match(get('batchStatus').textContent,/changed/);state.frames.reverse();ui.refreshAlignment();
 // An actual registration run using synthetic translated images and a fixed anchor.
 real=true;calls=[];get('batchStrategy').value='anchor';get('batchMode').value='translation';await ui.scanBatchAlignment();
 assert.equal(batch.entries.length,5);assert(batch.entries.filter(e=>e.kind==='suggestion').length>=3,JSON.stringify(batch.entries));
 for(const e of batch.entries.filter(e=>e.kind==='suggestion')){const expected=(3-e.id)*.025;assert(Math.abs(e.transform.x-expected)<.035,JSON.stringify(e));assert.equal(e.refId,3);assert.equal(e.dependency,null)}
 assert(frames.every(f=>f.alignment.x===0));
 console.log('PASS: actual batch controller with real canvas previews, chain dependencies, selected atomic apply/undo, independent neural cache preservation, cancellation, stale result discard, and fixed-anchor synthetic registration.');
})().catch(e=>{console.error(e);process.exitCode=1});
