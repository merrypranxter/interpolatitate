// Insert a rendered frame into the underlying forward sequence at the exact
// elapsed time of its source link, even if it was sampled on a ping-pong return.
(function(root){
'use strict';
const P=typeof module!=='undefined'&&module.exports?require('./transition-profiles.js'):root.TransitionProfiles;
const MIN_DURATION=.0625,MAX_FRAMES=128,MAX_PIXELS=32*1024*1024;
function geometry(frames,cycle,segment){
 const n=frames.length;
 if(n<2||!segment||!Number.isInteger(segment.a)||!Number.isInteger(segment.b)||segment.a<0||segment.b<0||segment.a>=n||segment.b>=n)throw Error('Import at least two images and scrub inside a transition.');
 const {a,b,t}=segment;if(!Number.isFinite(t)||t<=0||t>=1)throw Error('Choose an in-between, not an existing keyframe.');
 const reverse=cycle==='pingpong'&&a===b+1,forward=b===a+1||(cycle==='loop'&&a===n-1&&b===0);
 if(!forward&&!reverse)throw Error('This link is no longer in the sequence.');
 const leftIndex=reverse?b:a,rightIndex=reverse?a:b,d=frames[leftIndex].duration,phase=reverse?1-t:t;
 if(!Number.isFinite(d)||d<=0)throw Error('Invalid transition duration.');
 if(d<2*MIN_DURATION)throw Error('Leave at least 1/16 second on either side of the new frame.');
 const leftDuration=d*phase,rightDuration=d-leftDuration;
 if(leftDuration<MIN_DURATION-1e-10||rightDuration<MIN_DURATION-1e-10)throw Error('Leave at least 1/16 second on either side of the new frame.');
 // Clamp numerical boundary noise so the portable project validator accepts both links.
 let left=Math.min(d-MIN_DURATION,Math.max(MIN_DURATION,leftDuration)),right=d-left;
 if(right<MIN_DURATION){right=MIN_DURATION;left=d-right}
 return {leftIndex,rightIndex,insertIndex:leftIndex+1,leftId:frames[leftIndex].id,rightId:frames[rightIndex].id,duration:d,left,right,reverse,phase};
}
function plan(frames,cycle,segment,w,h){
 const g=geometry(frames,cycle,segment);
 if(frames.length>=MAX_FRAMES)throw Error('Project limit: 128 keyframes. Remove an image or split the sequence.');
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||Math.max(w,h)>1600)throw Error('Choose a capture resolution up to 1600 pixels.');
 const pixels=frames.reduce((sum,f)=>{const x=f.img?.naturalWidth||f.img?.width,y=f.img?.naturalHeight||f.img?.height;return sum+x*y},w*h);
 if(!Number.isFinite(pixels)||pixels>MAX_PIXELS)throw Error('Decoded image memory would exceed 32 megapixels. Choose a lower resolution or split the sequence.');
 return {...g,w,h,pixels};
}
function insert(frames,profiles,g,newFrame,inherit=true){
 const a=frames[g.leftIndex],b=frames[g.rightIndex];
 if(!a||!b||a.id!==g.leftId||b.id!==g.rightId||a.duration!==g.duration||frames.some(f=>f.id===newFrame.id))throw Error('Sequence changed before the new keyframe could be inserted.');
 const created={...newFrame,duration:g.right,generated:true,alignment:null},next=frames.slice(),map=new Map(profiles);
 next[g.leftIndex]={...a,duration:g.left};next.splice(g.insertIndex,0,created);
 if(inherit)for(const [from,to] of [[a,b],[b,a]]){
  const profile=profiles.get(P.key(from,to));if(!profile)continue;
  P.set(map,P.key(from,created),profile);P.set(map,P.key(created,to),profile);
 }
 return {frames:next,profiles:map,created,selected:g.insertIndex,transitionKey:P.key(created,g.reverse?a:b)};
}
function undoSignature(frames,cycle,profileRevision){
 return JSON.stringify([cycle,profileRevision,frames.map(f=>[f.id,f.duration,f.alignRev||0,f.alignment||null])]);
}
const api={MIN_DURATION,MAX_FRAMES,MAX_PIXELS,geometry,plan,insert,undoSignature};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FrameHarvest=api;
})(typeof globalThis!=='undefined'?globalThis:this);
