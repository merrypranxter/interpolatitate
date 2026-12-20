// A seeded score over elapsed sequence time. Low and high energy regions share
// a family of effects rather than choosing disconnected random slider values.
(function(root){
'use strict';
const P=typeof module!=='undefined'&&module.exports?require('./transition-profiles.js'):root.TransitionProfiles;
const TAU=Math.PI*2,clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v)),mix=(a,b,t)=>a+(b-a)*t;
const CLEAN={strength:1,blend:.5,curl:0,chaos:0,stretch:0,drift:0,blocks:0,chromatic:0,spectral:0,seed:1,rankLocality:.25,plateDensity:12,plateSpin:.8,frequencyMix:1,frequencyDetail:.65};
const PRESETS={
 continuity:{label:'Continuity',engine:'flow',curve:'smooth',effects:{strength:1.12,blend:.38,stretch:.12}},
 liquid:{label:'Liquid plastic',engine:'vortex',curve:'smooth',effects:{strength:1.65,blend:.42,curl:1.23,stretch:.86,drift:.34,chaos:.21,chromatic:.12}},
 slip:{label:'Codec slippage',engine:'flow',curve:'out',effects:{strength:2.1,blend:.22,chaos:1.32,stretch:1.4,drift:1.5,blocks:.26,chromatic:.17,spectral:.26}},
 plates:{label:'Fracture plates',engine:'voronoi',curve:'in',effects:{strength:1.8,blend:.24,plateDensity:13,plateSpin:1.55,blocks:.83,drift:.9,chaos:.52}},
 mosaic:{label:'Packet collapse',engine:'mosaic',curve:'steps',effects:{strength:2.3,blend:.12,blocks:1,chaos:1.12,drift:1.1,chromatic:.43,spectral:.24}},
 rank:{label:'Luminance migration',engine:'rank',curve:'linear',effects:{strength:1.48,blend:.62,rankLocality:.1,stretch:.35,chaos:.2,chromatic:.1}},
 spectrum:{label:'Spectral apparition',engine:'fourier',curve:'smooth',effects:{strength:1.1,blend:.62,frequencyMix:1,frequencyDetail:.82,spectral:.68,chromatic:.53,curl:.32}},
 ghost:{label:'Ghost dissolve',engine:'crossfade',curve:'smooth',effects:{blend:.78}},
 neural:{label:'Pure inheritance',engine:null,curve:null,effects:null}
};
// Broad troughs/crests determined by time, not image count. A bounded periodic
// harmonic carries the same motifs around loop/ping-pong closure.
const STYLES={
 melt:{label:'Viscous tide',quiet:['continuity','liquid'],peak:['liquid','slip','liquid'],shape:(t,p)=>.18+.72*(.5-.5*Math.cos(TAU*t+p))},
 pulse:{label:'Pulse / release',quiet:['continuity','rank'],peak:['plates','spectrum','liquid'],shape:(t,p)=>.14+.82*Math.pow(.5-.5*Math.cos(TAU*2*t+p),.8)},
 fracture:{label:'Fault-line crescendo',quiet:['continuity','rank'],peak:['plates','mosaic','slip'],shape:(t,p)=>.12+.88*Math.pow(.5-.5*Math.cos(TAU*t+p),1.35)},
 dream:{label:'Chromatic sleepwalk',quiet:['ghost','continuity','rank'],peak:['spectrum','liquid','spectrum'],shape:(t,p)=>.16+.72*Math.pow(.5-.5*Math.cos(TAU*t+p),.6)},
};
const MODES=['hybrid','global','math'],SCOPES=['replace','empty'];
// Small deterministic PRNG; deliberately independent of frame IDs and Math.random.
function random(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function seedValue(v){if(!Number.isInteger(v)||v<1||v>999999)throw Error('Seed must be a whole number from 1–999999.');return v}
function effectSeed(seed){return 1+Math.floor(random(seed)()*999)}
function preset(id,amount=1,seed=13,edge='locked'){
 if(!Object.hasOwn(PRESETS,id))throw Error('Unknown transition preset.');const spec=PRESETS[id];
 if(!spec.effects)return {curve:null,engine:null,effects:null};
 amount=clamp(amount);const effects={edge};
 if(!P.EFFECTS.edge.includes(edge))effects.edge='locked';
 for(const [key,range] of Object.entries(P.EFFECTS)){
  if(key==='edge')continue;
  const v=key==='seed'?effectSeed(seed):mix(CLEAN[key],spec.effects[key]??CLEAN[key],amount);
  effects[key]=range[2]?Math.round(v):Number(clamp(v,range[0],range[1]).toFixed(4));
 }
 return {curve:spec.curve,engine:spec.engine,effects};
}
function plan(choices,profiles,{style='melt',mode='hybrid',scope='replace',intensity=.7,seed=13,edge='locked',cycle='loop'}={}){
 seedValue(seed);
 if(!Object.hasOwn(STYLES,style)||!MODES.includes(mode)||!SCOPES.includes(scope)||!Number.isFinite(intensity)||intensity<0||intensity>1)throw Error('Invalid choreography settings.');
 if(!choices.length)throw Error('Import at least two images first.');
 if(!choices.every(s=>Number.isFinite(s.d)&&s.d>0&&Number.isFinite(s.offset)&&s.offset>=0&&typeof s.key==='string')||new Set(choices.map(s=>s.key)).size!==choices.length)throw Error('Invalid transition sequence.');
 const total=choices.at(-1).offset+choices.at(-1).d,r=random(seed),motif=STYLES[style];
 // Once always opens and closes in a trough. Cycles use a seeded phase.
 const phase=cycle==='once'?0:(r()-.5)*TAU*.72,phase2=r()*TAU,variant=r(),seedSalt=Math.floor(r()*999999);
 const map=new Map(profiles),entries=[];let kept=0;
 for(const s of choices){
  const t=(s.offset+s.d*.5)/total,coherent=.07*Math.sin(TAU*3*t+phase2)*(cycle==='once'?Math.sin(Math.PI*t):1);
  const energy=clamp(motif.shape(t,phase)+coherent),pressure=clamp(energy*intensity);
  // Adjacent links share the same slow motif selector; large directional changes
  // are reserved for crests. The same seed gives the same result after reopening.
  const bank=energy>.53?motif.peak:motif.quiet,selector=(.5+.5*Math.sin(TAU*t+phase2+variant*.8));
  const id=bank[Math.min(bank.length-1,Math.floor(selector*bank.length))];
  const localSeed=1+((seedSalt+Math.floor((.5+.5*Math.sin(TAU*2*t+phase2))*9973))%999999);
  const profile=preset(id,pressure,localSeed,edge);
  if(mode==='global'||(mode==='hybrid'&&energy<.54))profile.engine=null;
  // Preserve smooth timing on quieter links; stepped timing is for large crests.
  if(energy<.4)profile.curve='smooth';else if(energy<.68&&profile.curve==='steps')profile.curve='out';
  if(scope==='empty'&&map.has(s.key)){kept++;entries.push({key:s.key,preset:id,energy:pressure,kept:true});continue}
  P.set(map,s.key,profile);entries.push({key:s.key,preset:id,energy:pressure,kept:false});
 }
 return {map,entries,kept,changed:entries.length-kept,math:choices.filter(s=>map.get(s.key)?.engine).length};
}
const api={PRESETS,STYLES,MODES,SCOPES,random,preset,plan,seedValue};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TransitionChoreography=api;
})(typeof globalThis!=='undefined'?globalThis:this);
