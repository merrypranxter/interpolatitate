// Bounded, multiscale similarity registration. Scores are heuristics, not probabilities.
(function(root){
'use strict';
const FA=typeof module!=='undefined'&&module.exports?require('./frame-alignment.js'):root.FrameAlignment;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),angleDiff=(a,b)=>Math.abs(((a-b+540)%360)-180);
const wrapAngle=a=>((a+540)%360)-180;
function features(rgba,w,h){
 if(!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||rgba.length!==w*h*4||!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w>256||h>256)throw Error('Invalid alignment preview');
 const raw=new Float32Array(w*h),lum=new Float32Array(w*h),edge=new Float32Array(w*h),alpha=new Float32Array(w*h);
 for(let i=0,j=0;i<raw.length;i++,j+=4){raw[i]=(.299*rgba[j]+.587*rgba[j+1]+.114*rgba[j+2])/255;alpha[i]=rgba[j+3]/255}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,l=y*w+Math.max(0,x-1),r=y*w+Math.min(w-1,x+1),u=Math.max(0,y-1)*w+x,d=Math.min(h-1,y+1)*w+x;
  lum[i]=(raw[i]*4+raw[l]+raw[r]+raw[u]+raw[d])/8;
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const l=lum[y*w+Math.max(0,x-1)],r=lum[y*w+Math.min(w-1,x+1)],u=lum[Math.max(0,y-1)*w+x],d=lum[Math.min(h-1,y+1)*w+x];
  edge[y*w+x]=Math.hypot(r-l,d-u);
 }
 return {w,h,lum,edge,alpha};
}
function mapping(iw,ih,w,h,fit,t){
 const saved=FA.canonical(t);
 // Original contain placement is not cover-locked until a transform is actually applied.
 const g=FA.geometry(iw,ih,w,h,fit,saved||{...FA.DEFAULT,edge:'matte'});
 return {cx:g.cx,cy:g.cy,bw:g.bw,bh:g.bh,z:g.zoom,c:Math.cos(g.r),s:Math.sin(g.r),edge:g.align.edge,mirrorFallback:g.mirrorFallback};
}
function referenceSamples(ref,m,step){
 const points=[];let total=0,sl=0,sll=0,se=0,see=0;
 for(let y=Math.floor(step/2);y<ref.h;y+=step)for(let x=Math.floor(step/2);x<ref.w;x+=step){
  const dx=x+.5-m.cx,dy=y+.5-m.cy;
  const u=(m.c*dx+m.s*dy)/(m.z*m.bw),v=(-m.s*dx+m.c*dy)/(m.z*m.bh);
  if(Math.abs(u)>.49||Math.abs(v)>.49)continue; // no artificial matte/reflection
  const i=y*ref.w+x,l=ref.lum[i],e=ref.edge[i],weight=.55+Math.min(1.65,e*5);
  points.push({x:x+.5,y:y+.5,l,e,weight});total+=weight;sl+=weight*l;sll+=weight*l*l;se+=weight*e;see+=weight*e*e;
 }
 return {points,total,stdL:Math.sqrt(Math.max(0,sll/Math.max(total,1)-(sl/Math.max(total,1))**2)),stdE:Math.sqrt(Math.max(0,see/Math.max(total,1)-(se/Math.max(total,1))**2))};
}
function correlation(w,sa,sb,saa,sbb,sab){const va=saa-sa*sa/w,vb=sbb-sb*sb/w;return va>1e-7&&vb>1e-7?clamp((sab-sa*sb/w)/Math.sqrt(va*vb),-1,1):0}
function evaluate(src,target,m){
 const {w,h,lum,edge,alpha}=src;
 // Calculate source coordinate affine coefficients once for the candidate.
 const ax=m.c*w/(m.z*m.bw),bx=m.s*w/(m.z*m.bw),ay=-m.s*h/(m.z*m.bh),by=m.c*h/(m.z*m.bh);
 const offsetX=w/2-.5-ax*m.cx-bx*m.cy,offsetY=h/2-.5-ay*m.cx-by*m.cy;
 let n=0,a=0,b=0,aa=0,bb=0,ab=0,g=0,k=0,gg=0,kk=0,gk=0;
 for(const p of target.points){
  const x=ax*p.x+bx*p.y+offsetX,y=ay*p.x+by*p.y+offsetY;
  if(x<.5||x>w-1.5||y<.5||y>h-1.5)continue;
  const x0=Math.floor(x),y0=Math.floor(y),i=y0*w+x0,fx=x-x0,fy=y-y0;
  const p00=(1-fx)*(1-fy),p10=fx*(1-fy),p01=(1-fx)*fy,p11=fx*fy;
  if(alpha[i]*p00+alpha[i+1]*p10+alpha[i+w]*p01+alpha[i+w+1]*p11<.9)continue;
  const f=p.weight,l=lum[i]*p00+lum[i+1]*p10+lum[i+w]*p01+lum[i+w+1]*p11,e=edge[i]*p00+edge[i+1]*p10+edge[i+w]*p01+edge[i+w+1]*p11;
  n+=f;a+=f*p.l;b+=f*l;aa+=f*p.l*p.l;bb+=f*l*l;ab+=f*p.l*l;
  g+=f*p.e;k+=f*e;gg+=f*p.e*p.e;kk+=f*e*e;gk+=f*p.e*e;
 }
 const overlap=n/Math.max(1,target.total);
 if(overlap<.55||n<15)return {score:-2,overlap,luma:0,edges:0};
 const luma=correlation(n,a,b,aa,bb,ab),edges=correlation(n,g,k,gg,kk,gk);
 // Intensity inversion may be artistically intentional; still require actual edge agreement.
 const luminance=luma<0?.7*(-luma):luma;
 return {score:.70*luminance+.30*edges-.40*(1-overlap),overlap,luma,edges};
}
function comparable(a,b,delta){
 return Math.abs(a.x-b.x)<=delta.xy&&Math.abs(a.y-b.y)<=delta.xy&&Math.abs(Math.log(a.z/b.z))<=delta.z&&angleDiff(a.angle,b.angle)<=delta.a;
}
function estimate(input,onProgress=()=>{}){
 const {source,reference,fit,initial,mode='similarity'}=input;
 if(!['contain','cover','stretch'].includes(fit)||!['translation','similarity'].includes(mode)||!source||!reference||![source.iw,source.ih,reference.iw,reference.ih].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid registration geometry');
 const src=features(source.rgba,source.w,source.h),ref=features(reference.rgba,reference.w,reference.h);
 const draft=FA.normalize(initial),mref=mapping(reference.iw,reference.ih,ref.w,ref.h,fit,reference.alignment);
 const levels=[24,40,64,92].map(n=>referenceSamples(ref,mref,Math.max(1,Math.ceil(Math.max(ref.w,ref.h)/n))));
 const fine=levels[3];
 if(fine.points.length<60||fine.stdL<.025&&fine.stdE<.018)return {kind:'none',reason:'Not enough distinct reference structure.'};
 const sourceVar=()=>{let n=0,a=0,b=0;for(let i=0;i<src.lum.length;i++)if(src.alpha[i]>.9){n++;a+=src.lum[i];b+=src.lum[i]**2}return n<64?0:Math.sqrt(Math.max(0,b/n-(a/n)**2))};
 if(sourceVar()<.022)return {kind:'none',reason:'The moving image has too little visible structure.'};
 let evaluated=0;
 function candidate(raw,target){
  const t=FA.normalize({...raw,angle:wrapAngle(raw.angle),edge:draft.edge});
  const m=mapping(source.iw,source.ih,ref.w,ref.h,fit,t);
  // An extreme effective zoom is an unsafe suggestion even if a tiny crop happens to match.
  if(m.z>3.25||m.mirrorFallback)return null;
  const score=evaluate(src,target,m);evaluated++;
  if(score.score<=-2)return null;
  return {...score,transform:t,x:t.x,y:t.y,angle:t.angle,z:m.z};
 }
 const initialMap=mapping(source.iw,source.ih,ref.w,ref.h,fit,draft),baseline=evaluate(src,fine,initialMap);
 function insert(pool,c,limit,delta){
  if(!c)return;
  const near=pool.findIndex(x=>comparable(x,c,delta));
  if(near>=0){if(pool[near].score>=c.score)return;pool.splice(near,1)}
  if(pool.length===limit&&pool[pool.length-1].score>=c.score)return;
  pool.push(c);pool.sort((a,b)=>b.score-a.score);if(pool.length>limit)pool.pop();
 }
 // Coarse search with explicit, diversified hypotheses. Translation mode preserves
 // the requested scale and angle, including the current edge policy.
 const grid=[-.5,-.375,-.25,-.125,0,.125,.25,.375,.5];
 const zooms=mode==='translation'?[draft.zoom]:[.60,.80,1,1.25,1.55,1.95];
 const angles=mode==='translation'?[draft.angle]:Array.from({length:24},(_,i)=>-180+i*15);
 let pool=[],delta={xy:.055,z:.09,a:13};
 onProgress('Comparing coarse image structure…');
 insert(pool,candidate(draft,levels[0]),18,delta);
 for(const z of zooms)for(const a of angles)for(const x of grid)for(const y of grid)insert(pool,candidate({x,y,zoom:z,angle:a},levels[0]),18,delta);
 // Add local hypotheses around the draft, including positions outside the global grid.
 for(const dx of [-.12,0,.12])for(const dy of [-.12,0,.12])for(const dz of mode==='translation'?[0]:[-.16,0,.16])for(const da of mode==='translation'?[0]:[-15,0,15]){
  insert(pool,candidate({...draft,x:draft.x+dx,y:draft.y+dy,zoom:draft.zoom*Math.exp(dz),angle:draft.angle+da},levels[0]),18,delta);
 }
 if(!pool.length)return {kind:'none',reason:'No candidate has enough real image overlap.'};
 // Refine the best separated basins at progressively denser sample grids.
 const stages=[
  {level:1,xy:.065,z:.13,a:15,keep:12,take:14},
  {level:2,xy:.028,z:.06,a:6,keep:9,take:10},
  {level:3,xy:.012,z:.026,a:2.5,keep:8,take:7},
  {level:3,xy:.004,z:.010,a:1,keep:8,take:5}
 ];
 for(const [stageIndex,s] of stages.entries()){
  onProgress('Refining registration '+(stageIndex+1)+' / '+stages.length+'…');
  const next=[],d={xy:s.xy*.55,z:Math.max(.005,s.z*.6),a:Math.max(.5,s.a*.6)};
  // Preserve distinct candidates for the ambiguity diagnostic as we refine winners.
  for(const c of pool)insert(next,candidate(c.transform,levels[s.level]),s.keep,d);
  for(const seed of pool.slice(0,s.take)){
   const t=seed.transform;
   for(const dx of [-s.xy,0,s.xy])for(const dy of [-s.xy,0,s.xy])for(const dz of mode==='translation'?[0]:[-s.z,0,s.z])for(const da of mode==='translation'?[0]:[-s.a,0,s.a]){
    insert(next,candidate({...t,x:t.x+dx,y:t.y+dy,zoom:t.zoom*Math.exp(dz),angle:t.angle+da},levels[s.level]),s.keep,d);
   }
  }
  if(next.length)pool=next;
 }
 const best=pool[0],improvement=best.score-baseline.score;
 const diagnostic={before:baseline.score,after:best.score,overlap:best.overlap,luma:best.luma,edges:best.edges,evaluated,effectiveZoom:best.z};
 if(baseline.score>=.92&&improvement<.025)return {kind:'already',reason:'The current placement already matches strongly.',...diagnostic};
 if(best.score<.56||best.edges<.10||improvement<.035)return {kind:'none',reason:best.score<.56||best.edges<.10?'No reliable shared structure. Try manual alignment.':'No meaningful improvement over the current draft.',...diagnostic};
 const other=pool.find(c=>!comparable(best,c,{xy:.055,z:.09,a:12}));
 const gap=other?best.score-other.score:null;
 const confidence=gap!==null&&gap<.025?'ambiguous':best.score>=.78&&best.overlap>=.75?'strong':'tentative';
 const transform=best.transform.edge==='lock'&&mode==='similarity'?FA.normalize({...best.transform,zoom:Math.max(best.transform.zoom,Math.min(best.z,3))}):best.transform;
 return {kind:'suggestion',transform,confidence,gap,...diagnostic};
}
const api={features,mapping,referenceSamples,evaluate,estimate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AutoAlign=api;
})(typeof globalThis!=='undefined'?globalThis:this);
