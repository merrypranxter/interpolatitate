const assert=require('node:assert/strict'),P=require('./transition-profiles.js'),H=require('./frame-harvest.js');
const frames=[{id:1,name:'A',duration:4,img:{width:720,height:720}},{id:2,name:'B',duration:2,img:{width:720,height:720}},{id:3,name:'C',duration:3,img:{width:720,height:720}}];
const map=new Map();P.set(map,'1>2',{curve:'out',engine:'rank'});P.set(map,'2>1',{curve:'in',engine:'fourier'});P.set(map,'3>1',{curve:'steps'});P.set(map,'1>3',{engine:'voronoi'});
const length=(f,cycle)=>cycle==='loop'?f.reduce((n,x)=>n+x.duration,0):f.slice(0,-1).reduce((n,x)=>n+x.duration,0)*(cycle==='pingpong'?2:1);
for(const [cycle,seg,expected,left,right,key] of [
 ['once',{a:0,b:1,t:.25},[1,4,2,3],1,3,'4>2'],
 ['loop',{a:2,b:0,t:.4},[1,2,3,4],1.2,1.8,'4>1'],
 ['pingpong',{a:1,b:0,t:.25},[1,4,2,3],3,1,'4>1'],
 ['pingpong',{a:0,b:1,t:.25},[1,4,2,3],1,3,'4>2']
]){
 const g=H.plan(frames,cycle,seg,720,720),before=length(frames,cycle),inserted=H.insert(frames,map,g,{id:4,img:{width:720,height:720}});
 assert.equal(inserted.transitionKey,key);assert.deepEqual(inserted.frames.map(f=>f.id),expected);assert.equal(inserted.created.generated,true);assert.equal(inserted.created.alignment,null);
 assert(Math.abs(g.left-left)<1e-9);assert(Math.abs(g.right-right)<1e-9);assert(Math.abs(length(inserted.frames,cycle)-before)<1e-9);
 const a=frames[g.leftIndex],b=frames[g.rightIndex];assert.deepEqual(inserted.profiles.get(a.id+'>4'),map.get(P.key(a,b)));assert.deepEqual(inserted.profiles.get('4>'+a.id),map.get(P.key(b,a)));
 assert.deepEqual(inserted.profiles.get(P.key(a,b)),map.get(P.key(a,b)));assert.equal(map.size,4);assert.equal(frames.length,3);assert.equal(frames[0].duration,4);
 assert(P.validateManifest(P.serialize(inserted.profiles,inserted.frames),inserted.frames.length).length>map.size);
}
const g=H.plan(frames,'loop',{a:0,b:1,t:.5},720,720),noProfile=H.insert(frames,map,g,{id:4},false);assert.deepEqual(noProfile.profiles,map);assert(!noProfile.profiles.has('1>4'));
const full=new Map(map);for(let i=0;full.size<P.MAX_PROFILES;i++)P.set(full,'spare'+i+'>other',{curve:'in'});
assert.throws(()=>H.insert(frames,full,g,{id:4}),/limit/);assert.equal(full.size,P.MAX_PROFILES);assert.equal(frames.length,3);
assert.throws(()=>H.plan(frames,'once',{a:2,b:0,t:.5},720,720),/no longer/);assert.throws(()=>H.plan(frames,'loop',{a:0,b:1,t:0},720,720),/in-between/);
assert.throws(()=>H.plan(frames,'loop',{a:0,b:1,t:.0001},720,720),/1\/16/);
const tiny=[{...frames[0],duration:.125},frames[1]];assert.equal(H.plan(tiny,'once',{a:0,b:1,t:.5},720,720).right,.0625);
assert.throws(()=>H.plan(tiny.map(f=>({...f,duration:.12499999999})),'once',{a:0,b:1,t:.5},720,720),/1\/16/);
assert.throws(()=>H.plan([...frames,{id:5,img:{width:8000,height:8000}}],'loop',{a:0,b:1,t:.5},720,720),/32 megapixels/);
assert.throws(()=>H.plan(Array.from({length:128},()=>frames[0]),'loop',{a:0,b:1,t:.5},720,720),/128/);
assert.throws(()=>H.insert(frames,map,g,{id:2}),/Sequence changed/);
const sig=H.undoSignature(frames,'loop',4);assert.notEqual(H.undoSignature(frames,'once',4),sig);assert.notEqual(H.undoSignature(frames,'loop',5),sig);assert.notEqual(H.undoSignature(frames.slice().reverse(),'loop',4),sig);assert.notEqual(H.undoSignature([{...frames[0],alignRev:1},...frames.slice(1)],'loop',4),sig);
console.log('PASS: exact forward/loop closure/ping-pong return duration conservation, directed child profiles, dormant retention, minimum times, memory and profile caps, atomic staging and stale undo signature.');
