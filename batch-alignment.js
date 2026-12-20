// Sequence-level registration planning and dependency-safe review.
// The anchor is never modified; the chain is composed outward from it.
(function(root){
'use strict';
const FA=typeof module!=='undefined'&&module.exports?require('./frame-alignment.js'):root.FrameAlignment;
function signature(frames,fit,aspect){return JSON.stringify([fit,aspect,frames.map(f=>[FA.token(f),FA.canonical(f.alignment)])])}
function plan(frames,anchorId,strategy){
 if(!['anchor','chain'].includes(strategy))throw Error('Invalid batch alignment strategy.');
 const anchor=frames.findIndex(f=>f.id===anchorId);if(anchor<0)throw Error('Choose a valid anchor.');
 const steps=[];
 if(strategy==='anchor'){frames.forEach((f,i)=>{if(i!==anchor)steps.push({id:f.id,refId:anchorId})})}
 else{
  for(let i=anchor+1;i<frames.length;i++)steps.push({id:frames[i].id,refId:frames[i-1].id});
  for(let i=anchor-1;i>=0;i--)steps.push({id:frames[i].id,refId:frames[i+1].id});
 }
 return steps;
}
function result(step,frame,reference,refPlacement,dependency,raw){
 const base={...step,before:FA.canonical(frame.alignment),referencePlacement:FA.canonical(refPlacement),dependency:dependency??null};
 if(raw.kind!=='suggestion')return {...base,kind:raw.kind==='already'?'already':raw.kind==='error'?'error':'none',reason:String(raw.reason||'No useful suggestion.'),beforeScore:raw.before,afterScore:raw.after,overlap:raw.overlap};
 const t=raw.transform,initial=FA.normalize(frame.alignment);
 if(!t||![t.x,t.y,t.zoom,t.angle].every(Number.isFinite)||t.edge!==initial.edge)throw Error('Invalid batch transform.');
 const normal=FA.normalize(t);if(['x','y','zoom','angle'].some(k=>normal[k]!==t[k]))throw Error('Batch transform exceeds alignment bounds.');
 if(FA.same(normal,frame.alignment))return {...base,kind:'already',reason:'Current placement already matches.'};
 return {...base,kind:'suggestion',transform:normal,confidence:raw.confidence==='strong'?'strong':raw.confidence==='ambiguous'?'ambiguous':'tentative',beforeScore:raw.before,afterScore:raw.after,overlap:raw.overlap};
}
function allowed(entry,selected){return entry?.kind==='suggestion'&&(entry.dependency===null||selected.has(entry.dependency))}
function strongOnly(entries){
 const selected=new Set();
 // Entries are in dependency/topological order, not display/timeline order.
 for(const e of entries)if(e.confidence==='strong'&&allowed(e,selected))selected.add(e.id);
 return selected;
}
function toggle(entries,selected,id,on){
 const next=new Set(selected),entry=entries.find(e=>e.id===id);
 if(on){if(allowed(entry,next))next.add(id);return next}
 next.delete(id);for(const e of entries)if(next.has(e.id)&&!allowed(e,next))next.delete(e.id);return next;
}
function approved(entries,selected){
 const accepted=new Set(),out=[];
 for(const e of entries){if(selected.has(e.id)&&allowed(e,accepted)){accepted.add(e.id);out.push(e)}}
 return out;
}
const api={signature,plan,result,allowed,strongOnly,toggle,approved};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BatchAlignment=api;
})(typeof globalThis!=='undefined'?globalThis:this);
