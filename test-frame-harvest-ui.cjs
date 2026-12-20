const assert=require('node:assert/strict'),fs=require('node:fs'),{createCanvas}=require('@napi-rs/canvas'),P=require('./transition-profiles.js'),H=require('./frame-harvest.js');
const js=fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const start=js.indexOf('// Frame harvest UI:'),end=js.indexOf('// Portable projects.'),core=js.slice(js.indexOf('function getSegments('),js.indexOf('function curve('));
const state={frames:[{id:1,name:'A',duration:4,img:createCanvas(64,64)},{id:2,name:'B',duration:2,img:createCanvas(64,64)},{id:3,name:'C',duration:3,img:createCanvas(64,64)}],profiles:new Map(),profileRevision:0,selected:0,time:1,cycle:'loop',playing:true,exporting:false,aspect:1};
const original=state.frames,oldMap=state.profiles;P.set(oldMap,'1>2',{curve:'out',engine:'rank'});P.set(oldMap,'2>1',{curve:'in',engine:'voronoi'});
const neuralState={active:true,draw:{},clips:new Map([['old',{data:true}]])},out=createCanvas(720,720),elements=new Map(),calls=[];
const $=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',disabled:false});return elements.get(id)};
$('harvestSource').value='1080';$('harvestProfiles').value='inherit';
let fail=false;
const fill=(color)=>{const c=out.getContext('2d');c.fillStyle=color;c.fillRect(0,0,out.width,out.height)};
const context={state,neuralState,out,FrameHarvest:H,TransitionProfiles:P,uid:3,harvestUndo:null,transitionKey:'1>2',busy:false,currentPair:null,gl:null,$,sizeFor:n=>[n,n],makeCanvas:createCanvas,cover:(img,w,h)=>{const c=createCanvas(w,h);c.getContext('2d').drawImage(img,0,0,w,h);return c},status:s=>calls.push(['status',s]),stop(){state.playing=false;ui.refreshHarvest()},resize(n){out.width=n;out.height=n},render(t,opts){calls.push(['render',t,opts]);if(opts?.inspect){if(fail)throw Error('bad capture');fill('#f08131')}else fill('#314159')},resetFeedback(){},invalidate(){},renderTimeline(){// Mock global neural availability logic.
 if(state.frames.length!==3)neuralState.active=false;ui.refreshHarvest();
},refreshTransport(){ui.refreshHarvest()},jump(t){state.time=t;ui.refreshHarvest()}};
const ui=new Function(...Object.keys(context),core+js.slice(start,end)+'\nreturn {refreshHarvest,harvestPlayhead,restoreHarvest,get undo(){return harvestUndo},get uid(){return uid},get key(){return transitionKey}};')(...Object.values(context));
const px=c=>[...c.getContext('2d').getImageData(4,4,1,1).data];
ui.refreshHarvest();assert(!$('harvestFrame').disabled);$('harvestFrame').onclick();
assert.equal(state.frames.length,4);assert.equal(state.frames[1].generated,true);assert.deepEqual(px(state.frames[1].img),[240,129,49,255]);assert.equal(state.frames[1].img.width,1080);assert.equal(state.frames[0].duration,1);assert.equal(state.frames[1].duration,3);assert.equal(state.time,1);assert.equal(state.selected,1);assert.equal(ui.key,'4>2');assert.equal(out.width,720);assert(!state.playing);assert(!neuralState.active);assert.equal(neuralState.clips.size,1);
const first=calls.find(x=>x[0]==='render'&&x[2]?.inspect);assert.equal(first[2].segment.t,.25);assert.equal(first[2].segment.a,0);assert(!$('undoHarvest').disabled);assert.match($('harvestStatus').textContent,/Generate missing neural/);
$('undoHarvest').onclick();assert.equal(state.frames,original);assert.equal(state.profiles,oldMap);assert.equal(state.selected,0);assert.equal(neuralState.active,true);assert.equal(ui.uid,4);
// Capture the actually visible frame without rendering it again, including trails.
fill('#20c090');$('harvestSource').value='visible';state.time=6.75;state.cycle='loop';$('harvestProfiles').value='global';const inspected=calls.filter(x=>x[0]==='render'&&x[2]?.inspect).length;
$('harvestFrame').onclick();assert.deepEqual(state.frames.map(f=>f.id),[1,2,3,5]);assert.deepEqual(px(state.frames.at(-1).img),[32,192,144,255]);assert.equal(ui.key,'5>1');assert.equal(calls.filter(x=>x[0]==='render'&&x[2]?.inspect).length,inspected);assert(!state.profiles.has('3>5'));
$('undoHarvest').onclick();assert.equal(state.frames,original);
// Failed GPU/render capture leaves the old array, profiles, UID and time intact.
$('harvestSource').value='720';state.time=1;fail=true;const uid=ui.uid;$('harvestFrame').onclick();assert.equal(ui.uid,uid);assert.equal(state.frames,original);assert.equal(state.profiles,oldMap);assert.equal(state.time,1);assert.match($('harvestStatus').textContent,/Sequence unchanged/);fail=false;
// Reverse harvest at time 8.75 (return B→A at 25% through four seconds).
state.cycle='pingpong';state.time=9; // forward duration 6; C→B 2; B→A 1 elapsed.
$('harvestProfiles').value='inherit';$('harvestFrame').onclick();assert.equal(state.selected,1);assert.equal(state.frames[0].duration,3);assert.equal(state.frames[1].duration,1);assert.equal(ui.key,ui.uid+'>1');
state.profileRevision++;ui.refreshHarvest();assert($('undoHarvest').disabled);assert.equal(ui.undo,null);$('undoHarvest').onclick();assert.equal(state.frames.length,4);
state.time=0;ui.refreshHarvest();assert($('harvestFrame').disabled);state.time=.9;state.exporting=true;ui.refreshHarvest();assert($('harvestFrame').disabled);const prior=state.frames;$('harvestFrame').onclick();assert.equal(state.frames,prior);
console.log('PASS: actual harvest controller, rendered and visible RGBA capture, exact insertion and profile policy, neural cache preservation, undo, capture failure, return links, stale and locked UI.');
