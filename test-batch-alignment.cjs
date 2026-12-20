// Pure dependency planning and validation.
const assert=require('node:assert/strict'),BA=require('./batch-alignment.js'),FA=require('./frame-alignment.js');
const frames=[1,2,3,4,5].map(id=>({id,alignment:null}));
assert.deepEqual(BA.plan(frames,3,'anchor'),[{id:1,refId:3},{id:2,refId:3},{id:4,refId:3},{id:5,refId:3}]);
assert.deepEqual(BA.plan(frames,3,'chain'),[{id:4,refId:3},{id:5,refId:4},{id:2,refId:3},{id:1,refId:2}]);
const make=(id,refId,dep,confidence)=>BA.result({id,refId},frames.find(f=>f.id===id),frames.find(f=>f.id===refId),null,dep,{kind:'suggestion',transform:{...FA.DEFAULT,x:.12},confidence});
const entries=[make(4,3,null,'tentative'),make(5,4,4,'strong'),make(2,3,null,'strong'),make(1,2,2,'strong')];
let selected=BA.strongOnly(entries);assert.deepEqual([...selected],[2,1]);assert(!BA.allowed(entries[1],selected));
selected=BA.toggle(entries,selected,5,true);assert(!selected.has(5));
selected=BA.toggle(entries,selected,4,true);selected=BA.toggle(entries,selected,5,true);assert.equal(BA.approved(entries,selected).length,4);
selected=BA.toggle(entries,selected,4,false);assert(!selected.has(5));assert.equal(BA.approved(entries,selected).length,2);
assert.equal(BA.approved(entries,new Set([5,1])).length,0);
const sig=BA.signature(frames,'cover',1);assert.notEqual(sig,BA.signature([...frames].reverse(),'cover',1));assert.notEqual(sig,BA.signature(frames,'contain',1));frames[0].alignRev=1;assert.notEqual(sig,BA.signature(frames,'cover',1));
assert.throws(()=>BA.result({id:1,refId:2},frames[0],frames[1],null,null,{kind:'suggestion',transform:{...FA.DEFAULT,x:9}}),/bounds/);
assert.equal(BA.result({id:1,refId:2},frames[0],frames[1],null,null,{kind:'suggestion',transform:FA.DEFAULT}).kind,'already');
console.log('PASS: anchor and outward chain plans, transitive acceptance rules, stale order/geometry detection, invalid-transform rejection.');
