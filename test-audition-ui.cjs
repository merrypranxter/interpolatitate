// Node UI fixture. Requires @napi-rs/canvas for actual rendered pixel verification.
const assert=require('node:assert/strict'),fs=require('node:fs'),{createCanvas,ImageData}=require('@napi-rs/canvas');
const NeuralAudition=require('./neural-audition.js'),NeuralModels=require('./neural-models.js');
const html=fs.readFileSync('index.html','utf8'),js=html.match(/<script>([\s\S]*)<\/script>/)[1],moduleSource=js.slice(js.indexOf('const audition={'),js.indexOf('// Alignment editor: draft',js.indexOf('const audition={')));
class Element{
 constructor(value=''){this.value=value;this.textContent='';this.dataset={};this.children=[];this.hidden=false;this.disabled=false;this.classList={contains:()=>true,toggle:()=>{}}}
 replaceChildren(){this.children=[];this.value=''}
 append(o){if(!this.children.length)this.value=o.value;this.children.push(o)}
 setAttribute(k,v){this[k]=v}
 querySelector(){return this.button}
 click(){this.onclick?.()}
}
const ids=['auditionPair','auditionQuality','auditionSamples','auditionRadius','auditionView','auditionPlay','auditionScrub','auditionPhase','auditionStatus','auditionGrid','runAudition','cancelAudition','clearAudition','openAudition','audition','neuralFile'];
const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
Object.assign(elements.auditionQuality,{value:'192'});elements.auditionSamples.value='3';elements.auditionView.value='all';elements.auditionRadius.value='auto';
const cards=NeuralAudition.IDS.map(id=>{
 const el=new Element();el.dataset.auditionModel=id;el.button=new Element();el.button.dataset.useAudition=id;
 elements['audition-'+id]=createCanvas(192,192);elements['audition-status-'+id]=new Element();return el;
});
const tabs={audition:new Element(),neural:new Element()};let tab='audition';for(const name of Object.keys(tabs))tabs[name].onclick=()=>{tab=name};
const document={
 createElement:()=>new Element(),
 querySelectorAll(sel){return sel==='[data-audition-model]'?cards:sel==='[data-use-audition]'?cards.map(c=>c.button):[]},
 querySelector(sel){const match=sel.match(/data-audition-model="([^"]+)"/);if(match)return cards.find(c=>c.dataset.auditionModel===match[1]);const t=sel.match(/data-tab="([^"]+)"/);return tabs[t?.[1]]}
};
function solid(color){const c=createCanvas(192,192),ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,192,192);return c}
const state={frames:[{id:1,name:'A',img:solid('red')},{id:2,name:'B',img:solid('blue')},{id:3,name:'C',img:solid('white')}],selected:0,aspect:1,fit:'cover',exporting:false};
const neuralState={checkpoint:'rife49',radius:'standard',quality:512,samples:31,preference:'wasm',clips:new Map([['preserved','original']])};
let opened=0,closed=0,active=0,maxActive=0,fail=true;
const startNeuralWorker=sub=>{sub.worker={};opened++;active++;maxActive=Math.max(maxActive,active)};
function stopNeuralWorker(sub){if(sub.worker){sub.worker=null;closed++;active--}}
async function neuralRequest(sub,type,payload,_transfer,onFrame){
 if(type==='init'){sub.checkpoint=payload.checkpoint;if(fail&&sub.checkpoint==='rife425lite')throw Error('fixture unavailable');return {checkpoint:sub.checkpoint,provider:'wasm'}}
 const radius=payload.radius==='auto'?'wide':payload.radius,[w,h]=NeuralAudition.dimensions(payload.width,payload.height,radius);
 const colors={rife49:[0,255,0],rife425lite:[255,255,0],rife426:[0,255,255]},rgb=colors[sub.checkpoint];
 for(let i=1;i<=payload.count;i++){const rgba=new Uint8ClampedArray(w*h*4);for(let j=0;j<rgba.length;j+=4)rgba.set([...rgb,255],j);onFrame({checkpoint:sub.checkpoint,i,phase:i/(payload.count+1),pixels:rgba.buffer,width:w,height:h,radius,provider:'wasm'})}
 return {checkpoint:sub.checkpoint,width:w,height:h,radius,provider:'wasm'};
}
const context={NeuralAudition,NeuralModels,state,neuralState,document,window:{Worker:true,isSecureContext:true},busy:false,$:id=>elements[id],getSegments:()=>[{a:0,b:1,d:2},{a:1,b:2,d:2}],sizeFor:n=>[n,n],makeCanvas:createCanvas,ImageData,coverFrame:(frame,w,h)=>{const c=createCanvas(w,h);c.getContext('2d').drawImage(frame.img,0,0,w,h);return c},status:()=>{},stop:()=>{},setLocked:on=>{state.exporting=on},startNeuralWorker,stopNeuralWorker,neuralRequest,chooseNeural:(k,v)=>{neuralState[k]=v},requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}};
const ui=new Function(...Object.keys(context),moduleSource+';return {audition,refreshAudition,runAudition,drawAudition,auditionView}')(...Object.values(context));
const pix=id=>Array.from(elements['audition-'+id].getContext('2d').getImageData(96,96,1,1).data);
(async()=>{
 ui.refreshAudition();assert.equal(elements.auditionPair.value,'1>2');
 await ui.runAudition();assert.equal(maxActive,1);assert.equal(opened,closed);assert.equal(ui.audition.results.size,2);assert.match(elements['audition-status-rife425lite'].textContent,/unavailable/);assert.equal(state.exporting,false);
 assert.deepEqual(pix('rife49'),[0,255,0,255]);assert.deepEqual(pix('rife426'),[0,255,255,255]);
 elements.auditionScrub.value='0';elements.auditionScrub.oninput({target:elements.auditionScrub});assert.deepEqual(pix('rife49'),[255,0,0,255]);assert.deepEqual(pix('rife426'),[255,0,0,255]);
 elements.auditionScrub.value='1';elements.auditionScrub.oninput({target:elements.auditionScrub});assert.deepEqual(pix('rife49'),[0,0,255,255]);assert.deepEqual(pix('rife426'),[0,0,255,255]);
 elements.auditionScrub.value='.125';elements.auditionScrub.oninput({target:elements.auditionScrub});assert(pix('rife49')[0]>=126&&pix('rife49')[1]>=126);
 fail=false;await ui.runAudition();assert.equal(opened,4);assert.equal(closed,4);assert.equal(ui.audition.results.size,3);
 elements.auditionView.value='rife426';ui.auditionView();assert.equal(cards[0].hidden,true);assert.equal(cards[2].hidden,false);
 cards[2].button.click();assert.equal(tab,'neural');assert.equal(neuralState.checkpoint,'rife426');assert.equal(neuralState.radius,'auto');assert.equal(neuralState.quality,512);assert.equal(neuralState.samples,31);assert.equal(neuralState.clips.get('preserved'),'original');
 // A new pair or fit clears stale previews and disables applying previous models.
 elements.auditionPair.value='2>3';ui.refreshAudition();assert.equal(ui.audition.results.size,0);assert.equal(cards[2].button.disabled,true);
 state.fit='contain';const before=ui.audition.plan.key;ui.refreshAudition();assert.notEqual(ui.audition.plan.key,before);
 console.log('PASS: audition UI renders precise shared sample and source pixels, retries only missing model, focuses a card, applies checkpoint and Auto without modifying main resolution/sample cache, invalidates stale previews');
})().catch(e=>{console.error(e);process.exitCode=1});
