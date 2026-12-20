// Real canvas + actual recovery and project controllers against the transaction fixture.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas,loadImage,ImageData}=require('@napi-rs/canvas'),FrameAlignment=require('./frame-alignment.js'),ProjectFile=require('./project-file.js');
const RecoveryStore=require('./recovery-store.js'),{memoryIDB}=require('./test-recovery-store.cjs'),idb=memoryIDB();
const TransitionProfiles=require('./transition-profiles.js');
const js=fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const line=name=>js.slice(js.indexOf('function '+name+'('),js.indexOf('\n',js.indexOf('function '+name+'(')));
const source=js.slice(js.indexOf('const DEFAULT='),js.indexOf('const defs='))+
 js.slice(js.indexOf('const neuralState='),js.indexOf('const status='))+
 ['sizeFor','pairKey','getSegments','total'].map(line).join('\n')+
 js.slice(js.indexOf('function neuralPairPlan('),js.indexOf('function refreshNeuralUI('))+
 js.slice(js.indexOf('// Portable projects.'),js.indexOf('initPaint();resize();syncSliders();',js.indexOf('// Local crash recovery.')));
const elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,disabled:false,hidden:false,textContent:'',click(){this.onclick?.()}});return elements.get(id)};
const defaultControls={format:'offline:mp4',resolution:720,fps:24,bitrate:8000000,recDepth:2,recScope:'selected',recResolution:1080,recBleed:.15,recMutation:.3,paintValue:.5,paintSize:.1,paintSoft:.35,paintEdit:false,auditionQuality:256,auditionSamples:7,auditionRadius:'auto'};
for(const [key,v] of Object.entries(defaultControls)){if(typeof v==='boolean')$(key).checked=v;else $(key).value=String(v)}
$('projectCache').checked=true;
const paintCanvas=createCanvas(256,256),pc=paintCanvas.getContext('2d');pc.fillStyle='#808080';pc.fillRect(0,0,256,256);pc.fillStyle='#e0e0e0';pc.fillRect(13,44,51,40);
const alignment={undo:null,frameId:null,referenceId:null};const audition={plan:null,listKey:''};
const noop=()=>{};let statusText='',downloaded,controller,confirmAllowed=true;const prefs=new Map();
const context={$,FrameAlignment,ProjectFile,TransitionProfiles,RecoveryStore,ImageData,window:{indexedDB:idb},localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},paintVersion:1,makeCanvas:createCanvas,decode:async b=>loadImage(Buffer.from(await b.arrayBuffer())),document:{querySelectorAll:()=>[]},paintCanvas,paintUndoData:null,paintStroke:null,alignment,audition,uid:2,confirm:()=>confirmAllowed,alignmentDirty:()=>false,endAlignmentDrag:noop,stop:noop,resetFeedback:noop,yieldUI:()=>Promise.resolve(),resetAuditionBuffers:noop,paintChanged:noop,invalidate:noop,resize:noop,loadAlignmentFrame:noop,syncSliders:noop,syncFeedback:noop,syncMaskControls:noop,renderTimeline:noop,jump:noop,refreshExportFormats:format=>{if(typeof format==='string')$('format').value=format},clamp:(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),status:s=>statusText=s,download:(blob,name)=>downloaded={blob,name},
 setLocked:on=>{controller.state.exporting=on;controller.refreshProjectUI()},
 refreshNeuralUI:()=>{const n=controller.neuralState;if(n.active&&!controller.neuralPlan().pairs.every(({a,b})=>controller.findNeuralClip(a,b)))n.active=false;}
};
controller=new Function(...Object.keys(context),source+'\nreturn {state,neuralState,prepareProject,openProjectFile,stageProject,projectIO,refreshProjectUI,projectControls,projectNeuralSettings,neuralPlan,neuralKey,findNeuralClip,recovery,recoveryPoll,initRecovery,restoreLocalRecovery,discardLocalRecovery,recoveryProjectChanged,checkpointBeforePlayback};')(...Object.values(context));
const {state,neuralState}=controller;
function picture(color,w,h){const c=createCanvas(w,h),ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,w,h);ctx.fillStyle='#c0ffee';ctx.fillRect(11,23,30,19);return c}
state.aspect=.5625;state.fit='contain';state.cycle='once';state.curve='steps';state.selected=1;state.time=.8;
state.frames=[{id:2,name:'B 🔮',img:picture('#f0a',80,64),duration:1.25,alignment:{x:.16,y:-.12,zoom:.88,angle:24,edge:'mirror'},alignRev:7,generated:true},{id:1,name:'A',img:picture('#053',64,88),duration:2.5}];
TransitionProfiles.set(state.profiles,TransitionProfiles.key(...state.frames),{curve:'out',engine:'voronoi',effects:{...TransitionProfiles.snapshotEffects(state.settings),chaos:1.3}});
TransitionProfiles.set(state.profiles,TransitionProfiles.key(...state.frames.slice().reverse()),{curve:'in'});
state.settings.engine='fourier';state.settings.seed=997;state.mask.type='painted';state.mask.clock='braid';state.feedback.mode='displace';state.feedback.amount=.9;
neuralState.checkpoint='rife426';neuralState.samples=3;neuralState.quality=192;neuralState.radius='wide';neuralState.lab=true;neuralState.active=true;neuralState.detail=.5;
const p=controller.neuralPlan(),{a,b}=p.pairs[0],w=p.iw,h=p.ih;
const samples=Array.from({length:3},(_,j)=>Uint8Array.from({length:w*h*3},(_,i)=>(i*7+j*19)%256));
neuralState.clips.set(controller.neuralKey(b,a,p),{w,h,modelW:w,modelH:h,frames:samples,radius:'wide',checkpoint:neuralState.checkpoint,motion:{transient:true}});
function pixelData(img){const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,c=createCanvas(w,h);c.getContext('2d').drawImage(img,0,0,w,h);return Buffer.from(c.getContext('2d').getImageData(0,0,w,h).data)}
function snap(){return {profiles:TransitionProfiles.serialize(state.profiles,state.frames),frames:state.frames.map(f=>({name:f.name,duration:f.duration,alignment:FrameAlignment.canonical(f.alignment),generated:!!f.generated,pixels:pixelData(f.img)})),aspect:state.aspect,fit:state.fit,cycle:state.cycle,curve:state.curve,selected:state.selected,time:state.time,settings:{...state.settings},mask:{...state.mask},feedback:{...state.feedback},neural:controller.projectNeuralSettings(),controls:controller.projectControls(),paint:paintCanvas.toDataURL(),clips:controller.neuralPlan().pairs.map(({a,b})=>{const v=controller.findNeuralClip(a,b);return v?{reverse:v.reverse,frames:v.clip.frames.map(s=>Buffer.from(s))}:null})}}
(async()=>{
 await controller.initRecovery();const r=controller.recovery;assert(r.ready);assert(!r.pending);
 // First poll marks work dirty but doesn't encode on the first slider event.
 await controller.recoveryPoll();assert.equal(await r.store.peek(),null);
 r.changedAt=Date.now()-3000;await controller.recoveryPoll();assert(r.latest,$('recoveryStatus').textContent);
 const first=r.latest,initialWrites=idb.writes,original=snap();
 assert.equal(first.manifest.clips.length,1);assert.equal(first.imageIds.length,2);assert.equal(initialWrites,4);
 state.settings.seed=22;await controller.recoveryPoll(true,false);const second=r.latest;
 assert.notEqual(second.revision,first.revision);assert.deepEqual(second.imageIds,first.imageIds);assert.equal(second.paintId,first.paintId);assert.deepEqual(second.clipIds,first.clipIds);assert.equal(idb.writes,initialWrites);
 const expected=snap();
 // Starting another session never silently overwrites the previous checkpoint.
 controller.recoveryProjectChanged();state.frames=[];neuralState.clips.clear();neuralState.active=false;state.time=0;
 await controller.initRecovery();assert(r.pending);await controller.recoveryPoll(true,false);assert.equal((await r.store.peek()).revision,second.revision);
 await controller.restoreLocalRecovery();assert(!r.pending,$('recoveryStatus').textContent);assert.deepEqual(snap(),expected);assert.equal(r.latest.revision,second.revision);
 state.settings.seed=23;await controller.recoveryPoll(true,false);assert.equal(idb.writes,initialWrites,'restored assets should also be reused');
 // Failure with a fresh cache must roll back then retry source/settings only.
 const old=r.latest;const oldCache=await r.store.read(old.revision);
 const baseSize=[...old.imageIds,old.paintId].reduce((n,id)=>n+oldCache.blobs.get(id).size,0);
 const pair=controller.neuralPlan().pairs[0],found=controller.findNeuralClip(pair.a,pair.b);
 found.clip.frames=found.clip.frames.map(a=>a.slice());idb.setQuota(baseSize+1);
 await controller.recoveryPoll(true,false);assert.equal(r.latest.manifest.clips.length,0,$('recoveryStatus').textContent);assert.match($('recoveryStatus').textContent,/samples omitted/);
 assert.equal(r.latest.manifest.settings.seed,23);
 const writes=idb.writes;state.settings.seed=24;await controller.recoveryPoll(false,true);r.changedAt=Date.now()-3000;await controller.recoveryPoll(false,true);assert.equal(r.latest.manifest.settings.seed,24);assert.equal(idb.writes,writes,'do not retry rejected cache on every knob edit');
 // A competing tab writes between checkpoints.
 const other=RecoveryStore.create(idb),otherRecord={...r.latest,revision:'another-tab'};
 await other.commit(r.latest.revision,otherRecord,new Map());state.settings.seed=25;await controller.recoveryPoll(true,false);
 assert(r.pending);assert.equal(r.latest.revision,'another-tab');assert.match($('recoveryStatus').textContent,/Another tab/);
 // User declines replacing live work: prior checkpoint retained, auto remains blocked.
 confirmAllowed=false;const before=snap();await controller.restoreLocalRecovery();assert.deepEqual(snap(),before);assert(r.pending);assert.equal((await other.peek()).revision,'another-tab');
 confirmAllowed=true;await controller.discardLocalRecovery();assert.equal(await other.peek(),null);assert(!r.pending);assert(r.enabled);
 // Deferred encoding must not publish an outdated snapshot when a heavy job starts.
 idb.setQuota(Infinity);const inFlight=controller.recoveryPoll(true,false);state.exporting=true;await inFlight;state.exporting=false;assert.equal(await other.peek(),null);assert.match($('recoveryStatus').textContent,/deferred/);
 await controller.recoveryPoll(true,false);assert(r.latest);assert.equal(r.latest.manifest.settings.seed,25);
 state.settings.seed=26;const playback=controller.checkpointBeforePlayback();state.playing=true;await playback;assert.equal(r.latest.manifest.settings.seed,26);const playingRevision=r.latest.revision;state.time=.99;await controller.recoveryPoll();assert.equal(r.latest.revision,playingRevision);state.playing=false;
 await controller.discardLocalRecovery();assert.equal(await other.peek(),null);assert.equal(r.enabled,false);assert.equal(prefs.get('interpolatitate-recovery-enabled'),'0');await controller.recoveryPoll();assert.equal(await other.peek(),null);
 console.log('PASS: debounced automatic snapshot, settings-only reuse, real image and reversed neural sample recovery, pause/restore/discard, quota fallback without repeated cache writes, cross-tab guard, declined restore and heavy-job defer');
})().catch(e=>{console.error(e);process.exitCode=1});
