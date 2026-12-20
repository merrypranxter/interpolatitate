// Asynchronous, serial transaction fixture for the IndexedDB API used by the
// actual store. Real browser integration is separate; this deterministically
// injects quota aborts and conflicting tab writes.
const assert=require('node:assert/strict'),RecoveryStore=require('./recovery-store.js');
function memoryIDB(){
 const stores=new Map(),queue=[];let running=false,quota=Infinity,writes=0;
 function advance(){if(running||!queue.length)return;running=true;queue.shift()()}
 const db={objectStoreNames:{contains:n=>stores.has(n)},createObjectStore:n=>stores.set(n,new Map()),close(){},transaction(names,mode){
  let active=true,pending=[],snap,started=false,scheduled=false;
  const t={error:null,objectStore(name){return{
   get:k=>request(()=>snap.get(name).get(k)),
   put:(v,k)=>request(()=>{if(mode==='readonly')throw Error('readonly');snap.get(name).set(k,v);if(name==='assets'){writes++;const total=[...snap.get(name).values()].reduce((n,b)=>n+b.size,0);if(total>quota)throw Object.assign(Error('Quota reached'),{name:'QuotaExceededError'})}return k}),
   delete:k=>request(()=>snap.get(name).delete(k))
  }},abort(){if(!active)return;active=false;setImmediate(()=>{t.onabort?.({target:t});running=false;advance()})}};
  function schedule(){if(!started||scheduled||!active)return;scheduled=true;setImmediate(run)}
  function request(fn){const r={};pending.push({fn,r});schedule();return r}
  function run(){
   scheduled=false;if(!active)return;
   if(!pending.length){active=false;if(mode==='readwrite')for(const [name,data] of snap)stores.set(name,data);t.oncomplete?.({target:t});running=false;advance();return}
   const {fn,r}=pending.shift();
   try{r.result=fn();r.onsuccess?.({target:r})}
   catch(e){r.error=e;t.error=e;r.onerror?.({target:r});t.onerror?.({target:r});t.abort()}
   schedule();
  }
  queue.push(()=>{snap=new Map(names.map(n=>[n,new Map(stores.get(n))]));started=true;schedule()});advance();return t
 }};
 return {open(){const r={result:db};setImmediate(()=>{if(!stores.size)r.onupgradeneeded?.();r.onsuccess?.()});return r},setQuota:n=>quota=n,get writes(){return writes},get assetCount(){return stores.get('assets')?.size||0}};
}
async function run(){
 const idb=memoryIDB(),a=RecoveryStore.create(idb),b=RecoveryStore.create(idb);assert.equal(await a.peek(),null);
 const blob=n=>new Blob([new Uint8Array(n)]);
 const r1={revision:'one',at:1,manifest:{},imageIds:['image'],paintId:'paint',clipIds:['neural']};
 await a.commit(null,r1,new Map([['image',blob(10)],['paint',blob(4)],['neural',blob(25)]]));
 assert.equal(idb.assetCount,3);assert.equal(idb.writes,3);
 const r2={...r1,revision:'two',manifest:{parameter:1}};await a.commit('one',r2,new Map());assert.equal(idb.writes,3,'settings-only commit should reuse all blobs');
 await assert.rejects(b.commit('one',{...r1,revision:'stale'},new Map()),{name:'RecoveryConflict'});
 await assert.rejects(b.discard('one'),{name:'RecoveryConflict'});
 assert.equal((await b.peek()).revision,'two');const read=await b.read('two');assert.equal(read.blobs.get('neural').size,25);
 idb.setQuota(45);
 await assert.rejects(a.commit('two',{...r2,revision:'big',imageIds:['image2']},new Map([['image2',blob(50)]])),{name:'QuotaExceededError'});
 assert.equal((await a.peek()).revision,'two');assert.equal((await a.read('two')).blobs.get('image').size,10);assert.equal(idb.assetCount,3);
 const lite={...r2,revision:'lite',clipIds:[]};await a.commit('two',lite,new Map());assert.equal(idb.assetCount,2);
 await assert.rejects(a.commit('lite',{...lite,revision:'bad',imageIds:['missing']},new Map()),/Missing new recovery asset/);assert.equal((await a.peek()).revision,'lite');
 await b.discard('lite');assert.equal(await a.peek(),null);assert.equal(idb.assetCount,0);
 console.log('PASS: transactional checkpoint, immutable asset reuse, cross-tab conflicts, quota rollback, cache-free retry, missing asset rejection and removal');
}
module.exports={memoryIDB};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
