// UI-controller test with real Canvas2D pixels and a small DOM fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas'),FrameAlignment=require('./frame-alignment.js');
const html=fs.readFileSync('index.html','utf8'),js=html.match(/<script>([\s\S]*)<\/script>/)[1];
const source=js.slice(js.indexOf('function cover('),js.indexOf('function gray('))+js.slice(js.indexOf('function pairKey('),js.indexOf('function getFlows('))+js.slice(js.indexOf('const alignment={'),js.indexOf('// Batch alignment planner UI.',js.indexOf('const alignment={')));
class Element{
 constructor(value=''){this.value=value;this.textContent='';this.children=[];this.disabled=false;this.classList={contains:()=>true}}
 replaceChildren(){this.children=[];this.value=''}append(o){this.children.push(o);if(this.children.length===1)this.value=o.value}
 click(){this.onclick?.()}
}
const ids=['alignFrame','alignReference','alignView','alignMix','alignMixValue','alignX','alignXValue','alignY','alignYValue','alignZoom','alignZoomValue','alignAngle','alignAngleValue','alignEdge','alignCoverage','alignStatus','alignAutoMode','autoAlignment','cancelAutoAlignment','alignAutoStatus','applyAlignment','resetAlignment','discardAlignment','undoAlignment','openAlignment','align'];
const el=Object.fromEntries(ids.map(id=>[id,new Element()]));el.alignView.value='onion';el.alignMix.value='.5';
const alignmentCanvas=createCanvas(384,384);alignmentCanvas.listeners={};alignmentCanvas.addEventListener=(type,fn)=>alignmentCanvas.listeners[type]=fn;alignmentCanvas.getBoundingClientRect=()=>({width:384,height:384});alignmentCanvas.setPointerCapture=()=>{};alignmentCanvas.hasPointerCapture=()=>false;el.alignCanvas=alignmentCanvas;
function solid(color){const c=createCanvas(96,96),ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,96,96);return c}
const state={frames:[{id:1,name:'first',img:solid('red')},{id:2,name:'second',img:solid('blue')},{id:3,name:'third',img:solid('green')}],selected:0,aspect:1,fit:'cover',exporting:false};
let statusText='',invalidations=0,rendered=0,tab='sequence';
const neuralState={clips:new Map(),draw:{},active:true};
const context={refreshBatchAlignment:()=>{},window:{Worker:true,isSecureContext:true},FrameAlignment,state,neuralState,busy:false,$:id=>el[id],makeCanvas:createCanvas,sizeFor:n=>[n,n],document:{createElement:()=>new Element(),querySelector:()=>({click(){tab='align'}})},status:m=>statusText=m,stop:()=>{},invalidate:()=>invalidations++,renderTimeline:()=>rendered++,jump:()=>{},startOf:i=>i*2,confirm:()=>true};
const ui=new Function(...Object.keys(context),source+';return {alignment,refreshAlignment,selectAlignmentFrame,changeAlignment,commitAlignment,pairKey,coverFrame,drawAlignment}')(...Object.values(context));
ui.refreshAlignment(true);assert.equal(el.alignFrame.value,'1');assert.equal(el.alignReference.value,'2');
const beforeKey=ui.pairKey(state.frames[0],state.frames[1]),unaffected=ui.pairKey(state.frames[1],state.frames[2]);neuralState.clips.set(beforeKey+'|rife49','affected');neuralState.clips.set(unaffected+'|rife49','kept');
assert(Array.from(alignmentCanvas.getContext('2d').getImageData(192,192,1,1).data).every((v,i)=>Math.abs(v-[128,0,128,255][i])<=1));
el.alignView.value='wipe';ui.drawAlignment();const ac=alignmentCanvas.getContext('2d');assert.deepEqual(Array.from(ac.getImageData(30,192,1,1).data),[0,0,255,255]);assert.deepEqual(Array.from(ac.getImageData(350,192,1,1).data),[255,0,0,255]);el.alignView.value='difference';ui.drawAlignment();assert.deepEqual(Array.from(ac.getImageData(192,192,1,1).data),[255,0,255,255]);el.alignView.value='onion';
ui.changeAlignment('x',.2);ui.changeAlignment('angle',25);
assert.equal(state.frames[0].alignment,undefined);assert.equal(ui.pairKey(state.frames[0],state.frames[1]),beforeKey);assert.equal(neuralState.clips.size,2);assert.equal(el.applyAlignment.disabled,false);
el.applyAlignment.click();const f=state.frames[0];assert.equal(f.alignment.x,.2);assert.equal(f.alignment.angle,25);assert.equal(f.alignRev,1);assert.notEqual(ui.pairKey(f,state.frames[1]),beforeKey);
assert.equal(neuralState.clips.size,1);assert.equal(neuralState.clips.get(unaffected+'|rife49'),'kept');assert.equal(invalidations,1);assert.equal(rendered,1);assert.equal(el.applyAlignment.disabled,true);
assert.match(statusText,/1 affected neural pair/);assert(el.undoAlignment.disabled===false);
assert.deepEqual(Array.from(f.img.getContext('2d').getImageData(0,0,1,1).data),[255,0,0,255]);
el.undoAlignment.click();assert.equal(f.alignment,null);assert.equal(f.alignRev,2);assert.equal(el.undoAlignment.disabled,true);assert.equal(neuralState.clips.size,1);
ui.changeAlignment('zoom',.6);el.discardAlignment.click();assert.equal(ui.alignment.draft.zoom,1);assert.equal(f.alignment,null);
ui.selectAlignmentFrame(2);assert.equal(ui.alignment.frameId,2);assert.notEqual(el.alignReference.value,'2');
// Move via touch-like pointer events: position changes stay in the draft.
const e={pointerId:7,button:0,clientX:60,clientY:80,preventDefault(){}};
alignmentCanvas.listeners.pointerdown(e);alignmentCanvas.listeners.pointermove({...e,clientX:156,clientY:128});alignmentCanvas.listeners.pointerup(e);
assert.equal(ui.alignment.draft.x,.25);assert.equal(ui.alignment.draft.y,.125);assert.equal(state.frames[1].alignment,undefined);
el.resetAlignment.click();assert.equal(ui.alignment.draft.x,0);assert.equal(ui.alignment.draft.y,0);
state.exporting=true;ui.refreshAlignment();assert.equal(el.alignX.disabled,true);ui.changeAlignment('x',.5);assert.equal(ui.alignment.draft.x,0);
console.log('PASS: onion skin context, preview-only draft, directional cache invalidation on Apply, immutable original, undo, drag and editor locking');
