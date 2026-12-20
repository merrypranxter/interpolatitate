// Real Node Canvas2D PNG round-trip and the actual project controller in a DOM
// fixture. No browser or downloaded neural model required.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas,loadImage,ImageData}=require('@napi-rs/canvas'),FrameAlignment=require('./frame-alignment.js'),ProjectFile=require('./project-file.js');
const TransitionProfiles=require('./transition-profiles.js');
const js=fs.readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const line=name=>js.slice(js.indexOf('function '+name+'('),js.indexOf('\n',js.indexOf('function '+name+'(')));
const source=js.slice(js.indexOf('const DEFAULT='),js.indexOf('const defs='))+
 js.slice(js.indexOf('const neuralState='),js.indexOf('const status='))+
 ['sizeFor','pairKey','getSegments','total'].map(line).join('\n')+
 js.slice(js.indexOf('function neuralPairPlan('),js.indexOf('function refreshNeuralUI('))+
 js.slice(js.indexOf('// Portable projects.'),js.indexOf('// Local crash recovery.',js.indexOf('// Portable projects.')));
const elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,disabled:false,hidden:false,textContent:'',click(){this.onclick?.()}});return elements.get(id)};
const defaultControls={format:'offline:mp4',resolution:720,fps:24,bitrate:8000000,recDepth:2,recScope:'selected',recResolution:1080,recBleed:.15,recMutation:.3,paintValue:.5,paintSize:.1,paintSoft:.35,paintEdit:false,auditionQuality:256,auditionSamples:7,auditionRadius:'auto'};
for(const [key,v] of Object.entries(defaultControls)){if(typeof v==='boolean')$(key).checked=v;else $(key).value=String(v)}
$('projectCache').checked=true;
const paintCanvas=createCanvas(256,256),pc=paintCanvas.getContext('2d');pc.fillStyle='#808080';pc.fillRect(0,0,256,256);pc.fillStyle='#e0e0e0';pc.fillRect(13,44,51,40);
const alignment={undo:null,frameId:null,referenceId:null};const audition={plan:null,listKey:''};
const noop=()=>{};let statusText='',downloaded,controller;
const context={$,FrameAlignment,ProjectFile,TransitionProfiles,ImageData,makeCanvas:createCanvas,decode:async b=>loadImage(Buffer.from(await b.arrayBuffer())),document:{querySelectorAll:()=>[]},paintCanvas,paintUndoData:null,paintStroke:null,alignment,audition,uid:2,confirm:()=>true,alignmentDirty:()=>false,recoveryProjectChanged:noop,endAlignmentDrag:noop,stop:noop,resetFeedback:noop,yieldUI:()=>Promise.resolve(),resetAuditionBuffers:noop,paintChanged:noop,invalidate:noop,resize:noop,loadAlignmentFrame:noop,syncSliders:noop,syncFeedback:noop,syncMaskControls:noop,renderTimeline:noop,jump:noop,refreshExportFormats:format=>{if(typeof format==='string')$('format').value=format},clamp:(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),status:s=>statusText=s,download:(blob,name)=>downloaded={blob,name},
 setLocked:on=>{controller.state.exporting=on;controller.refreshProjectUI()},
 refreshNeuralUI:()=>{const n=controller.neuralState;if(n.active&&!controller.neuralPlan().pairs.every(({a,b})=>controller.findNeuralClip(a,b)))n.active=false;}
};
controller=new Function(...Object.keys(context),source+'\nreturn {state,neuralState,prepareProject,openProjectFile,stageProject,projectIO,refreshProjectUI,projectControls,projectNeuralSettings,neuralPlan,neuralKey,findNeuralClip};')(...Object.values(context));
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
 const original=snap();await controller.prepareProject();assert(controller.projectIO.prepared,statusText);assert.equal(state.exporting,false);
 $('downloadProject').onclick();assert(downloaded.name.endsWith('.interp'));const file=downloaded.blob;
 const packed=await ProjectFile.open(file);assert.equal(packed.manifest.clips.length,1);assert.equal(packed.manifest.frames[0].name,'B 🔮');assert.equal(packed.manifest.cacheBytes,w*h*9);
 // user changes work, then opens the saved snapshot.
 state.settings.seed=1;state.frames.reverse();state.time=0;neuralState.clips.clear();neuralState.active=false;pc.clearRect(0,0,256,256);
 await controller.openProjectFile(file);assert.match(statusText,/Opened 2 images/);assert.deepEqual(snap(),original);assert(!controller.findNeuralClip(...controller.neuralPlan().pairs.map(({a,b})=>[a,b])[0]).clip.motion);
 const before=snap();
 await controller.openProjectFile(file.slice(0,-1));assert.match(statusText,/truncated/);assert.deepEqual(snap(),before);assert.equal(state.exporting,false);
 const wrongMagic=new Blob(['BADMAGIC',file.slice(8)]);await assert.rejects(ProjectFile.open(wrongMagic),/Not an Interpolatitate/);
 assert.equal(packed.manifest.version,2);assert.equal(packed.manifest.profiles.length,2);assert.deepEqual(ProjectFile.validate({...packed.manifest,version:1}).profiles,[]);assert.throws(()=>ProjectFile.validate({...packed.manifest,profiles:null}),/transition profile/);
 const metadata={...packed.manifest,version:99};assert.throws(()=>ProjectFile.validate(metadata),/Unsupported/);
 assert.throws(()=>ProjectFile.validate({...packed.manifest,frames:[{...packed.manifest.frames[0],w:9999}]}),/width/);
 assert.throws(()=>ProjectFile.validate({...packed.manifest,clips:[{...packed.manifest.clips[0],bytes:1}]}),/length mismatch/);
 await assert.rejects(ProjectFile.pngHeader(packed.images[0],1,1),/dimensions/);
 // Cancellation during encoding, before the first PNG callback returns.
 const task=controller.prepareProject();$('cancelProjectIO').onclick();await task;assert.match(statusText,/cancelled/);assert.deepEqual(snap(),before);assert(!controller.projectIO.prepared);
 // Save without RIFE data, reopen and preserve the source/edit settings.
 $('projectCache').checked=false;await controller.prepareProject();assert(controller.projectIO.prepared,statusText);
 const lite=controller.projectIO.prepared.blob;assert(lite.size<file.size);await controller.openProjectFile(lite);
 const restored=snap();assert.equal(restored.neural.active,false);assert(restored.clips.every(c=>c===null));assert.deepEqual(restored.frames,before.frames);assert.deepEqual(restored.settings,before.settings);assert.equal(restored.paint,before.paint);
 console.log('PASS: actual PNG encoding/decoding, working pixels, alignment, sequence order, generated flag, timing, brush pixels, settings, reversed neural cache and optional omission; bad file and cancellation preserve open project.');
})().catch(e=>{console.error(e);process.exitCode=1});
