// Portable versioned binary container. All image data is local, length-checked and
// kept in Blob slices instead of base64 strings or one enormous JSON allocation.
(function(root){
'use strict';
const TransitionProfiles=typeof module!=='undefined'&&module.exports?require('./transition-profiles.js'):root.TransitionProfiles;
const MAGIC='ITATE001',HEADER=12,PAINT=256*256*4,MAX_MANIFEST=1024*1024,MAX_BYTES=192*1024*1024,MAX_PIXELS=32*1024*1024,MAX_CACHE=48*1024*1024,MAX_FRAMES=128;
const fail=m=>{throw Error(m)};
const object=(x,label)=>x&&typeof x==='object'&&!Array.isArray(x)?x:fail('Invalid '+label);
const num=(x,lo,hi,label,int=false)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi&&(!int||Number.isInteger(x))?x:fail('Invalid '+label);
const pick=(x,values,label)=>values.includes(x)?x:fail('Invalid '+label);
const bool=(x,label)=>typeof x==='boolean'?x:fail('Invalid '+label);
const shapes={
 settings:{engine:['flow','mosaic','vortex','crossfade','rank','voronoi','fourier'],edge:['locked','mirror','raw'],strength:[0,3],blend:[0,1],curl:[0,2],chaos:[0,2],stretch:[0,2],drift:[0,2],blocks:[0,1],chromatic:[0,1],spectral:[0,1],seed:[1,999,true],rankLocality:[0,1],plateDensity:[4,32,true],plateSpin:[-2,2],frequencyMix:[0,1],frequencyDetail:[0,1.5]},
 feedback:{mode:['smear','displace','light','dark'],amount:[0,.98],advection:[0,2],twist:[-2,2],expansion:[-2,2],split:[0,2],anchor:'bool'},
 mask:{type:['off','bands','rings','doors','wedges','hilbert','sierpinski','voronoi','luma','painted'],clock:['gate','stagger','opposed','braid','ratchet'],amount:[0,1],density:[2,48,true],depth:[1,5,true],angle:[-180,180],offset:[0,1],feather:[0,1],invert:'bool'},
 neural:{checkpoint:['rife49','rife425lite','rife426'],active:'bool',lab:'bool',temporal:[0,.35],motion:[0,1.5],crisp:[0,1],detail:[0,1.5],radius:['standard','wide','extreme','auto'],quality:{choices:[192,256,384,512,768]},samples:{choices:[3,7,15,31]},preference:['auto','wasm']},
 placement:{x:[-.75,.75],y:[-.75,.75],zoom:[.5,3],angle:[-180,180],edge:['lock','mirror','matte']},
 controls:{format:['','offline:mp4','offline:webm','video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'],resolution:{choices:[720,1080,1440]},fps:{choices:[24,30,60]},bitrate:{choices:[8000000,16000000,24000000]},recDepth:{choices:[1,2]},recScope:['all','selected'],recResolution:{choices:[720,1080]},recBleed:[0,.85],recMutation:[0,1],paintValue:{choices:[0,.5,1]},paintSize:[.01,.25],paintSoft:[0,1],paintEdit:'bool',auditionQuality:{choices:[192,256,384]},auditionSamples:{choices:[3,7]},auditionRadius:['standard','wide','extreme','auto']}
};
function fields(value,name){const src=object(value,name),out={};for(const [key,rule] of Object.entries(shapes[name])){const v=src[key],label=name+'.'+key;out[key]=rule==='bool'?bool(v,label):rule.choices?pick(v,rule.choices,label):typeof rule[0]==='number'?num(v,rule[0],rule[1],label,rule[2]):pick(v,rule,label)}return out}
function validate(raw){
 const m=object(raw,'manifest');if(m.version!==1&&m.version!==2)fail('Unsupported project version. Open with a newer version of Interpolatitate.');
 if(!Array.isArray(m.frames)||m.frames.length<1||m.frames.length>MAX_FRAMES)fail('Projects must contain 1–'+MAX_FRAMES+' keyframes.');
 let pixels=0,total=0,cacheBytes=0;const frames=m.frames.map((f,i)=>{
  object(f,'keyframe');const name=typeof f.name==='string'&&f.name.length<=1024?f.name:fail('Invalid keyframe name');
  const w=num(f.w,1,1600,'image width',true),h=num(f.h,1,1600,'image height',true),bytes=num(f.bytes,33,MAX_BYTES,'PNG byte count',true);
  pixels+=w*h;total+=bytes;return {name,w,h,bytes,duration:num(f.duration,.0625,10,'keyframe duration'),generated:bool(f.generated,'generated flag'),alignment:f.alignment===null?null:fields(f.alignment,'placement')};
 });
 if(pixels>MAX_PIXELS)fail('Project exceeds 32 megapixels of decoded images. Split into smaller sequences.');
 const settings=fields(m.settings,'settings'),mask=fields(m.mask,'mask'),feedback=fields(m.feedback,'feedback'),neural=fields(m.neural,'neural'),controls=fields(m.controls,'controls');
 const aspect=pick(m.aspect,[1,.5625,1.7777778,.75,1.3333333],'aspect ratio'),fit=pick(m.fit,['cover','contain','stretch'],'image fit'),cycle=pick(m.cycle,['loop','once','pingpong'],'cycle'),curve=pick(m.curve,['smooth','linear','in','out','steps'],'timing curve');
 const selected=num(m.selected,0,frames.length-1,'selected frame',true),time=num(m.time,0,frames.length*20,'playhead');
 if(m.paintBytes!==PAINT)fail('Invalid painted-clock data');total+=PAINT;
 if(!Array.isArray(m.clips)||m.clips.length>frames.length)fail('Invalid neural cache');
 const pairs=new Set(),clips=m.clips.map(c=>{
  object(c,'neural pair');
  const from=num(c.from,0,frames.length-1,'neural start',true),to=num(c.to,0,frames.length-1,'neural end',true),pair=[Math.min(from,to),Math.max(from,to)].join(':');
  if(from===to||pairs.has(pair)||!(Math.abs(from-to)===1||cycle==='loop'&&Math.abs(from-to)===frames.length-1))fail('Invalid or duplicate neural pair');pairs.add(pair);
  const w=num(c.w,1,768,'cache width',true),h=num(c.h,1,768,'cache height',true),modelW=num(c.modelW,w,768,'model width',true),modelH=num(c.modelH,h,768,'model height',true);
  const radius=pick(c.radius,['standard','wide','extreme'],'resolved motion radius');
  if(neural.radius!=='auto'&&neural.radius!==radius)fail('Neural cache radius mismatch');
  const bytes=w*h*3*neural.samples;if(c.bytes!==bytes)fail('Neural cache length mismatch');cacheBytes+=bytes;total+=bytes;
  return {from,to,w,h,modelW,modelH,radius,bytes};
 });
 if(cacheBytes>MAX_CACHE)fail('Neural cache exceeds 48 MiB.');
 if(total>MAX_BYTES-HEADER)fail('Project exceeds 192 MiB. Save without cached neural samples or split the sequence.');
 const profiles=m.version===2?TransitionProfiles.validateManifest(m.profiles,frames.length):[];
 return {version:m.version,frames,profiles,settings,mask,feedback,neural,controls,aspect,fit,cycle,curve,selected,time,paintBytes:PAINT,clips,payloadBytes:total,pixels,cacheBytes};
}
async function pngHeader(blob,w,h){
 const data=new Uint8Array(await blob.slice(0,33).arrayBuffer()),d=new DataView(data.buffer);
 if(data.length!==33||![137,80,78,71,13,10,26,10].every((b,i)=>data[i]===b)||d.getUint32(8)!==13||String.fromCharCode(...data.slice(12,16))!=='IHDR'||d.getUint32(16)!==w||d.getUint32(20)!==h)fail('Invalid PNG or image dimensions do not match the project.');
 // Restrict to ordinary 8-bit canvas-produced PNG (RGB, RGBA, grayscale or indexed).
 if(data[24]!==8||![0,2,3,4,6].includes(data[25])||data[26]!==0||data[27]!==0||data[28]>1)fail('Unsupported PNG encoding.');
}
async function encode(manifest,images,paint,clips){
 const m=validate(manifest);
 if(images.length!==m.frames.length||clips.length!==m.clips.length||paint.byteLength!==PAINT)fail('Missing project assets.');
 for(let i=0;i<clips.length;i++)if(!Array.isArray(clips[i])||clips[i].length!==m.neural.samples||clips[i].some(b=>b.byteLength!==m.clips[i].w*m.clips[i].h*3))fail('Incomplete neural samples.');
 return packBlobs(m,images,new Blob([paint]),clips.map(parts=>new Blob(parts)));
}
async function packBlobs(manifest,images,paint,clips){
 const m=validate(manifest);
 if(images.length!==m.frames.length||clips.length!==m.clips.length||paint.size!==PAINT)fail('Missing project assets.');
 for(let i=0;i<images.length;i++){if(images[i].size!==m.frames[i].bytes)fail('Image length mismatch.');await pngHeader(images[i],m.frames[i].w,m.frames[i].h)}
 for(let i=0;i<clips.length;i++)if(clips[i].size!==m.clips[i].bytes)fail('Incomplete neural samples.');
 // Internal derived sizes are not serialized.
 const {payloadBytes,pixels,cacheBytes,...clean}=m,meta=new TextEncoder().encode(JSON.stringify(clean)),prefix=new Uint8Array(HEADER);
 if(!meta.length||meta.length>MAX_MANIFEST||HEADER+meta.length+payloadBytes>MAX_BYTES)fail('Project exceeds file size limit.');
 prefix.set(new TextEncoder().encode(MAGIC));new DataView(prefix.buffer).setUint32(8,meta.length,true);
 return new Blob([prefix,meta,...images,paint,...clips],{type:'application/octet-stream'});
}

async function open(file){
 if(!file||file.size<HEADER||file.size>MAX_BYTES)fail('Invalid project size (maximum 192 MiB).');
 const b=new Uint8Array(await file.slice(0,HEADER).arrayBuffer());
 if(new TextDecoder().decode(b.slice(0,8))!==MAGIC)fail('Not an Interpolatitate project (.interp).');
 const n=new DataView(b.buffer).getUint32(8,true);if(n<2||n>MAX_MANIFEST||HEADER+n>file.size)fail('Invalid project header.');
 let raw;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.slice(HEADER,HEADER+n).arrayBuffer()))}catch{fail('Project manifest is unreadable.')}
 const m=validate(raw);if(HEADER+n+m.payloadBytes!==file.size)fail('Project is truncated or has unexpected extra data.');
 let offset=HEADER+n;const take=bytes=>{const v=file.slice(offset,offset+bytes);offset+=bytes;return v};
 const images=[];for(const f of m.frames){const blob=take(f.bytes);await pngHeader(blob,f.w,f.h);images.push(blob.slice(0,blob.size,'image/png'))}
 const paint=take(PAINT),clips=m.clips.map(c=>take(c.bytes));
 return {manifest:m,images,paint,clips};
}
const api={MAGIC,PAINT,MAX_BYTES,MAX_PIXELS,MAX_CACHE,MAX_FRAMES,validate,encode,packBlobs,open,pngHeader,shapes};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ProjectFile=api;
})(typeof globalThis!=='undefined'?globalThis:this);
