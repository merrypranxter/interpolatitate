// Seeded mathematical score and atomic batch application tests.
const assert=require('node:assert/strict'),P=require('./transition-profiles.js'),C=require('./transition-choreography.js');
const frames=Array.from({length:12},(_,i)=>({id:i+101,duration:i%3===0?2:1})),forward=frames.slice(0,-1).map((f,i)=>({a:i,b:i+1,d:f.duration}));
const loop=P.choices([...forward,{a:11,b:0,d:frames[11].duration}],frames),once=P.choices(forward,frames);
const pingpong=P.choices([...forward,...forward.slice().reverse().map(s=>({a:s.b,b:s.a,d:s.d}))],frames);
const settings={style:'fracture',seed:78,mode:'hybrid',scope:'replace',intensity:.85,edge:'locked',cycle:'loop'};
for(const [name,curve] of [['loop',loop],['once',once],['pingpong',pingpong]])for(const style of Object.keys(C.STYLES))for(const mode of C.MODES){
 const options={...settings,cycle:name,style,mode};
 const a=C.plan(curve,new Map(),options),b=C.plan(curve,new Map(),options);
 assert.deepEqual(a,b);assert.equal(a.changed,curve.length);assert.equal(a.map.size,curve.length);
 assert.equal(P.validateManifest(P.serialize(a.map,frames),frames.length).length,curve.length);
 if(mode==='global')assert.equal(a.math,0);
 if(mode==='math')assert.equal(a.math,curve.length);
 if(mode==='hybrid'){assert(a.math>0);assert(a.math<curve.length)}
 assert(a.entries.every(e=>e.energy>=0&&e.energy<=.85));
}
const original=C.plan(loop,new Map(),settings),alt=C.plan(loop,new Map(),{...settings,seed:79});
assert.notDeepEqual(original.map,alt.map);assert.deepEqual(original,C.plan(loop,new Map(),settings));
const clean=C.plan(loop,new Map(),{...settings,intensity:0}),more=C.plan(loop,new Map(),{...settings,intensity:1});
assert(clean.entries.every(e=>e.energy===0));assert(more.entries.some(e=>e.energy>.65));
assert(once.length>4);const arc=C.plan(once,new Map(),{...settings,cycle:'once',style:'fracture',mode:'math'});
assert(arc.entries[Math.floor(arc.entries.length/2)].energy>arc.entries[0].energy);
assert(arc.entries[Math.floor(arc.entries.length/2)].energy>arc.entries.at(-1).energy);
// A longer link moves the sampled pressure at surrounding positions in time.
const stretched=P.choices(forward.map((s,i)=>({...s,d:i===0?10:s.d})),frames);
assert.notDeepEqual(C.plan(once,new Map(),settings).entries.map(e=>e.energy),C.plan(stretched,new Map(),settings).entries.map(e=>e.energy));
// No profile depends on runtime IDs or global mutable settings.
const changedFrames=frames.map((f,i)=>({...f,id:700+i})),changedLinks=P.choices([...forward,{a:11,b:0,d:frames[11].duration}],changedFrames);
assert.deepEqual(P.serialize(original.map,frames),P.serialize(C.plan(changedLinks,new Map(),settings).map,changedFrames));
const edited=new Map(),dormant=P.key(frames[0],frames[4]);P.set(edited,loop[0].key,{curve:'out'});P.set(edited,dormant,{engine:'vortex'});
const kept=C.plan(loop,edited,{...settings,scope:'empty'});assert.equal(kept.kept,1);assert.deepEqual(kept.map.get(loop[0].key),edited.get(loop[0].key));assert.deepEqual(kept.map.get(dormant),edited.get(dormant));assert.equal(edited.size,2);
const replacement=C.plan(loop,edited,settings);assert.notDeepEqual(replacement.map.get(loop[0].key),edited.get(loop[0].key));assert.deepEqual(replacement.map.get(dormant),edited.get(dormant));assert.equal(edited.size,2);
// Rejection is atomic: no partial writes, even when many dormant links occupy the cap.
const full=new Map();for(let i=0;i<P.MAX_PROFILES;i++)P.set(full,'unused'+i+'>other',{curve:'in'});
assert.throws(()=>C.plan(loop,full,settings),/limit/);assert.equal(full.size,P.MAX_PROFILES);assert(!full.has(loop[0].key));
for(const key of Object.keys(C.PRESETS)){const profile=C.preset(key,1,13,'mirror');if(key==='neural'){assert.deepEqual(profile,{engine:null,curve:null,effects:null});continue}
 assert.equal(profile.effects.edge,'mirror');assert.equal(P.validateManifest([{from:0,to:1,...profile}],2).length,1);
}
for(const value of [NaN,0,1000000,1.2])assert.throws(()=>C.plan(loop,new Map(),{...settings,seed:value}),/Seed/);
assert.throws(()=>C.plan(loop,new Map(),{...settings,intensity:NaN}),/Invalid choreography/);
console.log('PASS: repeatable seeded motifs, duration-weighted arcs, all styles and engine policies, directed loop/ping-pong links, bounded presets, dormant/hand-edited preservation, stable remapping and atomic limit rejection.');
