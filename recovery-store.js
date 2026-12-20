// One local checkpoint; separate immutable blobs make settings-only updates cheap.
// Compare-and-swap inside a single IndexedDB transaction prevents competing tabs
// from silently replacing each other's latest recovery. Failed commits roll back.
(function(root){
'use strict';
const DB='interpolatitate-recovery-v1',LATEST='latest';
const conflict=()=>Object.assign(Error('Another tab changed the recovery checkpoint.'),{name:'RecoveryConflict'});
const assetsOf=r=>new Set(r?[...(Array.isArray(r.imageIds)?r.imageIds:[]),r.paintId,...(Array.isArray(r.clipIds)?r.clipIds:[])].filter(id=>typeof id==='string'&&id):[]);
function create(indexedDB,name=DB){
 let opening=null;
 function database(){
  if(opening)return opening;
  opening=new Promise((resolve,reject)=>{
   if(!indexedDB){reject(Error('Local recovery storage is unavailable.'));return}
   let req;try{req=indexedDB.open(name,1)}catch(e){reject(e);return}
   let abandoned=false;
   req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('checkpoint'))db.createObjectStore('checkpoint');if(!db.objectStoreNames.contains('assets'))db.createObjectStore('assets')};
   req.onblocked=()=>{abandoned=true;reject(Error('Recovery storage is blocked by another tab.'))};
   req.onerror=()=>reject(req.error||Error('Could not open recovery storage.'));
   req.onsuccess=()=>{const db=req.result;if(abandoned){db.close();return}db.onversionchange=()=>{db.close();opening=null};resolve(db)};
  }).catch(e=>{opening=null;throw e});
  return opening;
 }
 // Set transaction handlers before scheduling requests; all dependent requests
 // are made synchronously in IndexedDB callbacks, not across awaited tasks.
 async function tx(mode,work){
  const db=await database();
  return new Promise((resolve,reject)=>{
   let t;try{t=db.transaction(['checkpoint','assets'],mode)}catch(e){reject(e);return}
   let result,reason;
   const abort=e=>{reason=e;try{t.abort()}catch{reject(e)}};
   t.oncomplete=()=>resolve(result);
   t.onerror=e=>{reason=reason||e.target?.error||t.error};
   t.onabort=()=>reject(reason||t.error||Error('Recovery storage transaction aborted.'));
   const request=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){abort(e)}};r.onerror=()=>{reason=reason||r.error}};
   try{work(t.objectStore('checkpoint'),t.objectStore('assets'),request,v=>{result=v})}catch(e){abort(e)}
  });
 }
 const peek=()=>tx('readonly',(meta,assets,req,done)=>req(meta.get(LATEST),r=>done(r||null)));
 const read=expected=>tx('readonly',(meta,assets,req,done)=>{
  req(meta.get(LATEST),r=>{
   if(!r||r.revision!==expected)throw conflict();
   const blobs=new Map();for(const id of assetsOf(r))req(assets.get(id),blob=>{if(!blob||typeof blob.size!=='number')throw Error('Recovery checkpoint is missing an asset.');blobs.set(id,blob)});
   done({record:r,blobs});
  });
 });
 const commit=(expected,record,additions)=>tx('readwrite',(meta,assets,req,done)=>{
  req(meta.get(LATEST),old=>{
   if((old?.revision??null)!==expected)throw conflict();
   const previous=assetsOf(old),next=assetsOf(record);
   for(const id of previous)if(!next.has(id))assets.delete(id);
   for(const id of next){
    if(previous.has(id))continue;
    const blob=additions.get(id);if(!blob||typeof blob.size!=='number'||!blob.size)throw Error('Missing new recovery asset.');
    assets.put(blob,id);
   }
   meta.put(record,LATEST);done(record);
  });
 });
 const discard=expected=>tx('readwrite',(meta,assets,req,done)=>req(meta.get(LATEST),old=>{
  if((old?.revision??null)!==expected)throw conflict();
  for(const id of assetsOf(old))assets.delete(id);meta.delete(LATEST);done(true);
 }));
 return {peek,read,commit,discard};
}
const api={create,assetsOf};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RecoveryStore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
