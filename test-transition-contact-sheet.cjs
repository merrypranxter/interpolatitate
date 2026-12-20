const assert=require('node:assert/strict'),fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas');
const P=require('./transition-profiles.js'),S=require('./transition-contact-sheet.js'),FrameAlignment=require('./frame-alignment.js');
const js=fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const defaults=new Function(js.slice(js.indexOf('const DEFAULT='),js.indexOf('const MDEFAULT='))+'return DEFAULT')();
const segment={key:'1>2',a:0,b:1,offset:3,d:2};
for(const n of S.COUNTS){const p=S.plan(segment,n);assert.equal(p.length,n);assert.equal(p[0].t,0);assert.equal(p.at(-1).t,1);assert.equal(p.at(-1).time,5);assert.equal(p[(n-1)/2].time,4);for(const [w,h] of [[216,216],[122,216],[216,122]]){const l=S.layout(n,w,h);for(let i=0;i<n;i++){const {x,y}=l.cell(i);assert(x>=0&&x+w<l.width&&y+h+l.caption<l.height)}assert(l.width*l.height<2e6)}}
assert.throws(()=>S.plan(segment,20),/5, 9 or 13/);assert.throws(()=>S.plan({...segment,d:0},5),/valid transition/);
assert.equal(S.label(S.plan(segment,5)[1]),'25% · +0.50s');
// Exercise real controller and render dispatch using a Node canvas and GPU stubs.
// The image capture and combined PNG composite are actual canvas pixels.
const frames=[{id:1,name:'A',duration:2,img:{}},{id:2,name:'B',duration:4,img:{}},{id:3,name:'C',duration:3,img:{}}];
const state={frames,profiles:new Map(),settings:{...defaults},curve:'smooth',cycle:'loop',aspect:.5625,fit:'cover',feedback:{amount:.8},mask:{type:'off'},time:2.5,exporting:false,playing:true};
const neuralState={active:false,checkpoint:'rife49',lab:false,motion:0,crisp:0,detail:0,temporal:0,draw:null};
let transitionChoices=P.choices([{a:0,b:1,d:2},{a:1,b:2,d:4},{a:2,b:0,d:3}],frames);
let transitionKey='1>2',out=createCanvas(406,720),calls=[],feedbackCalls=0,locks=[],yieldHook=null,failDraw=false,downloaded=null;
const els=new Map();function element(){return {value:'',disabled:false,hidden:false,textContent:'',children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},setAttribute(){}}}
function $(id){if(!els.has(id))els.set(id,element());return els.get(id)}
$('contactSheetCount').value='5';
const src=js.slice(js.indexOf('function getSegments('),js.indexOf('function renderPair('))+js.slice(js.indexOf('// Transition contact sheet UI.'),js.indexOf('// Portable projects.'));
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),sizeFor=n=>[Math.round(n*state.aspect/2)*2,n];
function output(a,b,t,engine){if(failDraw)throw Error('synthetic GPU failure');calls.push({a:a.id,b:b.id,t,engine});const ctx=out.getContext('2d');ctx.fillStyle='rgb('+Math.round(255*t)+','+(a.id*50)+','+(b.id*60)+')';ctx.fillRect(0,0,out.width,out.height)}
const clip={frames:[1,2,3],motion:{}},gl={NO_ERROR:0,isContextLost:()=>false,getError:()=>0,viewport(){}};
const context={state,neuralState,transitionChoices,transitionKey,out,FrameAlignment,TransitionProfiles:P,TransitionContactSheet:S,NeuralModels:{get:()=>({label:'RIFE test'})},neuralLabProgram:{},gl,paintVersion:0,fbProgram:{},fbValid:false,recording:null,currentPair:null,busy:false,$,clamp,sizeFor,makeCanvas:createCanvas,document:{createElement:element},feedbackKey:()=>'',applyFeedback(){feedbackCalls++},resetFeedback(){},refreshNeuralUI(){},refreshFeedbackAvailability(){},status(){},stop(){state.playing=false},jump(t){state.time=t},resize(n){[out.width,out.height]=sizeFor(n)},setLocked(on,kind){state.exporting=on;locks.push([on,kind]);ui.refreshContactSheet()},yieldUI:async()=>{yieldHook?.()},findNeuralClip:(a,b)=>({clip,key:a.id+'>'+b.id,reverse:false}),drawNeural:(a,b,t)=>output(a,b,t,'rife'),drawNeuralLab:(a,b,t,c,s)=>output(a,b,t,'lab:'+s.chaos),renderPair:(a,b,t,s,curve)=>output(a,b,ui.curve(t,curve),s.engine),download:(b,n)=>downloaded={b,n}};
const ui=new Function(...Object.keys(context),src+'\nreturn {refreshContactSheet,generateContactSheet,render,curve,contactSheet,cancelContactSheet,select:key=>{transitionKey=key},setPaint:()=>paintVersion++};')(...Object.values(context));
const pixel=c=>[...c.getContext('2d').getImageData(4,4,1,1).data];
(async()=>{
 P.set(state.profiles,'1>2',{curve:'in',engine:'fourier'});
 ui.refreshContactSheet();assert(!$('contactSheetRender').disabled);
 await $('contactSheetRender').onclick();assert.equal(state.exporting,false);assert.equal(state.time,2.5);assert.equal(out.width,406);assert.equal(out.height,720);assert.equal(state.playing,false);
 assert.equal(ui.contactSheet.result.samples.length,5);assert.equal($('contactSheetGrid').children.length,5);assert.deepEqual(calls.slice(0,5).map(x=>[x.a,x.b,x.t,x.engine]),[[1,2,0,'fourier'],[1,2,.0625,'fourier'],[1,2,.25,'fourier'],[1,2,.5625,'fourier'],[1,2,1,'fourier']]);
 assert.equal(feedbackCalls,1,'only restoring normal playback may use feedback');
 assert.deepEqual(pixel(ui.contactSheet.result.samples[2].canvas),[64,50,120,255]);
 const combined=S.compose(createCanvas,ui.contactSheet.result),layout=S.layout(5,ui.contactSheet.result.w,ui.contactSheet.result.h),cell=layout.cell(2);
 assert.deepEqual([...combined.getContext('2d').getImageData(cell.x+4,cell.y+4,1,1).data],[64,50,120,255]);assert(combined.toBuffer('image/png').length>200);
 $('contactSheetGrid').children[3].onclick();assert.equal(state.time,1.5);
 // Paint or profile changes invalidate the sheet and release thumbnail buffers.
 const old=ui.contactSheet.result.samples[0].canvas;ui.setPaint();ui.refreshContactSheet();assert.equal(ui.contactSheet.result,null);assert.equal(old.width,1);assert($('contactSheetSave').disabled);
 ui.select('2>3');neuralState.active=true;calls=[];await ui.generateContactSheet();assert(calls.slice(0,5).every(c=>c.engine==='rife'&&c.a===2&&c.b===3));assert.equal(calls[4].t,1);
 neuralState.lab=true;ui.refreshContactSheet();assert.equal(ui.contactSheet.result,null);calls=[];await ui.generateContactSheet();assert(calls.slice(0,5).every(c=>c.engine.startsWith('lab:')));
 // Changing count drops stale results. Cancellation commits no partial sheet.
 $('contactSheetCount').value='9';$('contactSheetCount').onchange();assert.equal(ui.contactSheet.result,null);yieldHook=()=>ui.cancelContactSheet();const last=state.time;await ui.generateContactSheet();assert.equal(ui.contactSheet.result,null);assert.equal(state.time,last);assert.equal(state.exporting,false);assert.match($('contactSheetStatus').textContent,/cancelled/i);yieldHook=null;
 // Inspection render errors are strict; no silent downgrade of the neural settings.
 failDraw=true;assert.throws(()=>ui.render(2.5,{inspect:true,segment:{a:1,b:2,t:.5}}),/synthetic GPU failure/);assert.equal(neuralState.lab,true);assert.equal(neuralState.active,true);
 await ui.generateContactSheet();assert.equal(ui.contactSheet.result,null);assert.equal(state.exporting,false);assert.match($('contactSheetStatus').textContent,/Could not render/);failDraw=false;
 ui.select('1>2');neuralState.active=false;await ui.generateContactSheet();assert.equal(ui.contactSheet.result.samples.length,9);$('contactSheetClear').onclick();assert.equal(ui.contactSheet.result,null);
 assert(locks.some(([on,kind])=>on&&kind==='contactSheet'));console.log('PASS: exact directed samples/endpoints, eased and local engine dispatch, RIFE/Lab inspection, real thumbnail pixels and PNG composition, feedback excluded, stale/cancel/error handling and playhead/resolution restoration.');
})().catch(e=>{console.error(e);process.exitCode=1});
