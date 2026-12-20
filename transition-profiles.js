// Directed per-pair overrides. Frame IDs stay stable across timeline reordering;
// portable projects store indexes instead of session-specific IDs.
(function(root){
'use strict';
const MAX_PROFILES=512,CURVES=['smooth','linear','in','out','steps'],ENGINES=['flow','mosaic','vortex','crossfade','rank','voronoi','fourier'];
const EFFECTS={edge:['locked','mirror','raw'],strength:[0,3],blend:[0,1],curl:[0,2],chaos:[0,2],stretch:[0,2],drift:[0,2],blocks:[0,1],chromatic:[0,1],spectral:[0,1],seed:[1,999,true],rankLocality:[0,1],plateDensity:[4,32,true],plateSpin:[-2,2],frequencyMix:[0,1],frequencyDetail:[0,1.5]};
const key=(a,b)=>a.id+'>'+b.id;
const empty=()=>({curve:null,engine:null,effects:null});
const get=(map,a,b)=>map?.get(key(a,b))||empty();
const snapshotEffects=s=>Object.fromEntries(Object.keys(EFFECTS).map(k=>[k,s[k]]));
function resolve(map,a,b,settings,curve,neural){
 const p=get(map,a,b);
 return {settings:p.engine||p.effects?{...settings,...p.effects,engine:p.engine||settings.engine}:settings,curve:p.curve||curve,neural:!!neural&&!p.engine&&a!==b};
}
function set(map,k,patch){
 const p={...empty(),...map.get(k),...patch};
 if(!p.curve&&!p.engine&&!p.effects){map.delete(k);return}
 if(map.size>=MAX_PROFILES&&!map.has(k))throw Error('Transition override limit reached. Reset unused profiles first.');
 map.set(k,{...p,effects:p.effects?{...p.effects}:null});
}
function prune(map,id){for(const k of map.keys())if(k.split('>').includes(String(id)))map.delete(k)}
function choices(segments,frames){let offset=0;return segments.map((s,index)=>{const v={...s,index,offset,key:key(frames[s.a],frames[s.b])};offset+=s.d;return v})}
function serialize(map,frames){
 const ids=new Map(frames.map((f,i)=>[String(f.id),i])),out=[];
 for(const [k,p] of map||[]){const [a,b]=k.split('>');if(ids.has(a)&&ids.has(b))out.push({from:ids.get(a),to:ids.get(b),...p,effects:p.effects?{...p.effects}:null})}
 return out;
}
function validateManifest(raw,count){
 const fail=()=>{throw Error('Invalid transition profile')};
 if(!Array.isArray(raw)||raw.length>MAX_PROFILES)fail();
 const seen=new Set();
 return raw.map(p=>{
  if(!p||!Number.isInteger(p.from)||!Number.isInteger(p.to)||p.from<0||p.to<0||p.from>=count||p.to>=count||p.from===p.to)fail();
  const k=p.from+'>'+p.to;if(seen.has(k))fail();seen.add(k);
  if(p.curve!==null&&!CURVES.includes(p.curve)||p.engine!==null&&!ENGINES.includes(p.engine))fail();
  let effects=null;if(p.effects!==null){
   if(!p.effects||typeof p.effects!=='object'||Array.isArray(p.effects))fail();effects={};
   for(const [k,r] of Object.entries(EFFECTS)){const v=p.effects[k];if(typeof r[0]==='number'?typeof v!=='number'||!Number.isFinite(v)||v<r[0]||v>r[1]||(r[2]&&!Number.isInteger(v)):!r.includes(v))fail();effects[k]=v}
  }
  if(!p.curve&&!p.engine&&!effects)fail();
  return {from:p.from,to:p.to,curve:p.curve,engine:p.engine,effects};
 });
}
function deserialize(data,frames){const map=new Map();for(const {from,to,...p} of validateManifest(data||[],frames.length))set(map,key(frames[from],frames[to]),p);return map}
const api={MAX_PROFILES,CURVES,ENGINES,EFFECTS,key,get,set,resolve,snapshotEffects,prune,choices,serialize,validateManifest,deserialize};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TransitionProfiles=api;
})(typeof globalThis!=='undefined'?globalThis:this);
