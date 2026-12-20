// Small, isolated audition cache. No full-sequence frames or settings are modified.
(function(root){
'use strict';
const MAX_BYTES=16*1024*1024, IDS=['rife49','rife425lite','rife426'];
function pairs(segments,frames){
 const seen=new Set(),result=[];
 for(const s of segments){
  const a=frames[s.a],b=frames[s.b];if(!a||!b||a===b)continue;
  const id=String(a.id)+'>'+String(b.id);if(seen.has(id))continue;seen.add(id);
  result.push({id,a,b,from:s.a,to:s.b,d:s.d});
 }
 return result;
}
function plan(pair,{w,h,count,radius,aspect,fit}){
 if(!pair||!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||Math.max(w,h)>384||![3,7].includes(count)||!['standard','wide','extreme','auto'].includes(radius))throw Error('Invalid audition settings');
 const bytes=w*h*4*count*IDS.length;
 if(bytes>MAX_BYTES)throw Error('Audition preview exceeds the local cache budget.');
 return {key:JSON.stringify([pair.id,pair.a.alignRev||0,pair.b.alignRev||0,w,h,count,radius,aspect,fit]),pair,w,h,count,radius,bytes};
}
function dimensions(w,h,radius){
 const target=radius==='extreme'?.25:radius==='wide'?.5:1;
 const scale=Math.min(1,Math.max(target,32/Math.min(w,h)));
 return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
function collector(checkpoint,p){
 if(!IDS.includes(checkpoint))throw Error('Unknown audition checkpoint');
 const frames=[];let actual=null;
 return {
  add(d){
   const [w,h]=dimensions(p.w,p.h,d.radius);
   if(d.checkpoint!==checkpoint||d.i!==frames.length+1||d.i>p.count||d.phase!==d.i/(p.count+1)||!['standard','wide','extreme'].includes(d.radius)||(p.radius!=='auto'&&p.radius!==d.radius)||d.width!==w||d.height!==h||!(d.pixels instanceof ArrayBuffer)||d.pixels.byteLength!==w*h*4)throw Error('Unexpected audition frame');
   if(!actual)actual={w,h,radius:d.radius,reason:d.reason||'',provider:d.provider};
   if(actual.w!==w||actual.h!==h||actual.radius!==d.radius)throw Error('Inconsistent audition frame dimensions');
   frames.push(new Uint8ClampedArray(d.pixels));
  },
  finish(d){
   if(d.checkpoint!==checkpoint||frames.length!==p.count||!actual||d.width!==actual.w||d.height!==actual.h||d.radius!==actual.radius)throw Error('Incomplete audition preview');
   return {checkpoint,...actual,provider:d.provider,frames};
  }
 };
}
function bracket(count,t){
 if(!Number.isInteger(count)||count<1||!Number.isFinite(t))throw Error('No audition samples');
 const pos=Math.max(0,Math.min(1,t))*(count+1),lo=Math.min(count,Math.floor(pos));
 return {lo,hi:lo+1,mix:pos-lo};
}
// Only one inference job at a time. A model failure does not wipe successful peers.
async function run({ids=IDS,results,job,load,onStart=()=>{},onResult=()=>{},onFailure=()=>{}}){
 for(const id of ids){
  if(job.cancelled)break;if(results.has(id))continue;
  onStart(id);
  try{
   const clip=await load(id);
   if(job.cancelled)break;
   if(clip.checkpoint!==id)throw Error('Incorrect audition model');
   results.set(id,clip);onResult(id,clip);
  }catch(e){if(job.cancelled)break;onFailure(id,e)}
 }
 return {cancelled:job.cancelled,completed:results.size};
}
const api={MAX_BYTES,IDS:Object.freeze(IDS),pairs,plan,dimensions,collector,bracket,run};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NeuralAudition=api;
})(typeof globalThis!=='undefined'?globalThis:this);
