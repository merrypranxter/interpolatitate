/* INTERPOLATITATE — lightweight bidirectional correspondence between cached RIFE frames.
 * This is classical patch matching, not another neural model. All inputs stay on-device. */
'use strict';
const GRID=16,GUTTER=1;
const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function half(a,w,h){
 const W=w>>1,H=h>>1,b=new Float32Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=2*y*w+2*x;b[y*W+x]=(a[i]+a[i+1]+a[i+w]+a[i+w+1])*.25}
 return b;
}
function globalShift(a,b,w,h){
 const r=Math.max(2,Math.round(Math.min(w,h)*.24)),stride=Math.max(2,Math.round(Math.min(w,h)/14));
 let bx=0,by=0,best=Infinity;
 for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
  let sum=0,n=0;
  for(let y=stride;y<h-stride;y+=stride)for(let x=stride;x<w-stride;x+=stride){
   if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
   sum+=Math.min(.35,Math.abs(a[y*w+x]-b[(y+dy)*w+x+dx]));n++;
  }
  if(n<8)continue;
  const score=sum/n+.0011*(Math.abs(dx)+Math.abs(dy));
  if(score<best){best=score;bx=dx;by=dy}
 }
 return [bx,by];
}
function patchCost(a,b,w,h,x,y,dx,dy,step){
 let err=0,n=0;
 for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
  const ax=x+i*step,ay=y+j*step,bx=ax+dx,by=ay+dy;
  if(ax<0||ax>=w||ay<0||ay>=h||bx<0||bx>=w||by<0||by>=h)continue;
  const p=ay*w+ax,q=by*w+bx;
  const d=Math.abs(a[p]-b[q]);
  const ga=a[ay*w+Math.min(w-1,ax+1)]-a[p],gb=b[by*w+Math.min(w-1,bx+1)]-b[q];
  err+=Math.min(.45,d)+.35*Math.min(.30,Math.abs(ga-gb));n++;
 }
 return n>=8?err/n+.025*(25-n)/25:5;
}
function search(a,b,w,h,x,y,px,py,R,step,priorX,priorY){
 let best=Infinity,bx=0,by=0;
 for(let dy=py-R;dy<=py+R;dy++)for(let dx=px-R;dx<=px+R;dx++){
  if(Math.abs(dx)>w*.35||Math.abs(dy)>h*.35)continue;
  const value=patchCost(a,b,w,h,x,y,dx,dy,step)+.0018*(Math.abs(dx-priorX)+Math.abs(dy-priorY))+.0004*(Math.abs(dx)+Math.abs(dy));
  if(value<best){best=value;bx=dx;by=dy}
 }
 return [bx,by];
}
function refine(a,b,w,h,x,y,dx,dy,axis){
 const c=patchCost(a,b,w,h,x,y,dx,dy,2),l=patchCost(a,b,w,h,x,y,dx-(axis===0?1:0),dy-(axis===1?1:0),2),r=patchCost(a,b,w,h,x,y,dx+(axis===0?1:0),dy+(axis===1?1:0),2);
 if(c<.00001)return 0;const denom=l+r-2*c;return denom>.002&&l<2&&r<2?limit(.5*(l-r)/denom,-.5,.5):0;
}
function direction(a,b,w,h){
 const W=w>>1,H=h>>1,aa=half(a,w,h),bb=half(b,w,h),[globalX,globalY]=globalShift(a,b,w,h),gx=Math.round(globalX/2),gy=Math.round(globalY/2);
 const data=new Float32Array(GRID*GRID*2);
 for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
  const u=(x+.5)/GRID,v=(y+.5)/GRID,xc=Math.floor(u*W),yc=Math.floor(v*H);
  const coarse=search(aa,bb,W,H,xc,yc,gx,gy,3,1,gx,gy);
  const xf=Math.floor(u*w),yf=Math.floor(v*h),[dx,dy]=search(a,b,w,h,xf,yf,coarse[0]*2,coarse[1]*2,2,2,globalX,globalY);
  const k=(y*GRID+x)*2;
  data[k]=(dx+refine(a,b,w,h,xf,yf,dx,dy,0))/w;
  data[k+1]=(dy+refine(a,b,w,h,xf,yf,dx,dy,1))/h;
 }
 return data;
}
function flowSample(field,u,v,axis){
 const x=limit(u*GRID-.5,0,GRID-1),y=limit(v*GRID-.5,0,GRID-1),x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(GRID-1,x0+1),y1=Math.min(GRID-1,y0+1),fx=x-x0,fy=y-y0;
 const at=(a,b)=>field[(b*GRID+a)*2+axis];
 return (at(x0,y0)*(1-fx)+at(x1,y0)*fx)*(1-fy)+(at(x0,y1)*(1-fx)+at(x1,y1)*fx)*fy;
}
function consistent(fwd,bwd,w,h){
 const out=new Float32Array(fwd.length);
 for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
  const i=(y*GRID+x)*2,u=(x+.5)/GRID,v=(y+.5)/GRID,dx=fwd[i],dy=fwd[i+1];
  const rx=flowSample(bwd,u+dx,v+dy,0),ry=flowSample(bwd,u+dx,v+dy,1);
  const err=Math.hypot((dx+rx)*w,(dy+ry)*h),mag=Math.hypot(dx*w,dy*h),tol=1.4+.35*mag;
  // Inconsistent or occluded matches revert toward the ordinary dissolve.
  const confidence=Math.exp(-.55*(err/tol)**2);
  out[i]=dx*confidence;out[i+1]=dy*confidence;
 }
 return out;
}
function smooth(field){
 const out=new Float32Array(field.length);
 for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
  const i=(y*GRID+x)*2;
  for(let k=0;k<2;k++){
   const values=[];
   for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++)values.push(field[(limit(y+yy,0,GRID-1)*GRID+limit(x+xx,0,GRID-1))*2+k]);
   values.sort((a,b)=>a-b);out[i+k]=.65*field[i+k]+.35*values[4];
  }
 }
 return out;
}
function bidirectional(a,b,w,h){
 if(a.every((v,i)=>v===b[i]))return {f:new Float32Array(GRID*GRID*2),r:new Float32Array(GRID*GRID*2)};
 const f=direction(a,b,w,h),r=direction(b,a,w,h);
 return {f:smooth(consistent(f,r,w,h)),r:smooth(consistent(r,f,w,h))};
}
function packIntervals(intervals){
 const count=intervals.length,cell=GRID+2*GUTTER,cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols),width=cols*cell,height=rows*cell;
 let range=.008;for(const {f,r} of intervals){for(const values of [f,r])for(const v of values)range=Math.max(range,Math.abs(v))}
 const data=new Uint8Array(width*height*4);data.fill(128);
 const encode=v=>limit(Math.round(128+127*v/range),1,255);
 for(let n=0;n<count;n++){
  const {f,r}=intervals[n],ox=(n%cols)*cell,oy=Math.floor(n/cols)*cell;
  for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
   const i=(limit(y-GUTTER,0,GRID-1)*GRID+limit(x-GUTTER,0,GRID-1))*2,j=((oy+y)*width+ox+x)*4;
   data[j]=encode(f[i]);data[j+1]=encode(f[i+1]);data[j+2]=encode(r[i]);data[j+3]=encode(r[i+1]);
  }
 }
 return {data,width,height,grid:GRID,gutter:GUTTER,cols,rows,range,count};
}
// Follow the estimated inter-sample paths from each virtual slice to both originals.
// These approximate maps carry endpoint detail through many small steps, rather than
// applying an unrelated stationary texture over the whole morph.
function composeTransport(intervals){
 const count=intervals.length+1,cell=GRID+2*GUTTER,cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols),width=cols*cell,height=rows*cell;
 const maps=[];let range=.008;
 function walk(u,v,from,to){
  let x=u,y=v;
  if(to<from){for(let n=from-1;n>=to;n--){
   const r=intervals[n].r,dx=flowSample(r,x,y,0),dy=flowSample(r,x,y,1);x=limit(x+dx,0,1);y=limit(y+dy,0,1);
  }}else{for(let n=from;n<to;n++){
   const f=intervals[n].f,dx=flowSample(f,x,y,0),dy=flowSample(f,x,y,1);x=limit(x+dx,0,1);y=limit(y+dy,0,1);
  }}
  return [x-u,y-v];
 }
 for(let n=0;n<count;n++){
  const a=new Float32Array(GRID*GRID*4);
  for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){
   const u=(x+.5)/GRID,v=(y+.5)/GRID,i=(y*GRID+x)*4;
   const before=walk(u,v,n,0),after=walk(u,v,n,count-1);
   a.set([...before,...after],i);
   for(let k=0;k<4;k++)range=Math.max(range,Math.abs(a[i+k]));
  }maps.push(a);
 }
 const data=new Uint8Array(width*height*4);data.fill(128);
 for(let n=0;n<count;n++){
  const source=maps[n],ox=(n%cols)*cell,oy=Math.floor(n/cols)*cell;
  for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
   const i=(limit(y-GUTTER,0,GRID-1)*GRID+limit(x-GUTTER,0,GRID-1))*4,j=((oy+y)*width+ox+x)*4;
   for(let k=0;k<4;k++)data[j+k]=limit(Math.round(128+127*source[i+k]/range),1,255);
  }
 }
 return {data,width,height,grid:GRID,gutter:GUTTER,cols,rows,range,count};
}
function analyze(frames,w,h,onProgress=()=>{}){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w>96||h>96||w%2||h%2||frames.length<2||frames.length>33)throw Error('Invalid micro-motion input size');
 if(frames.some(a=>a.length!==w*h))throw Error('Invalid micro-motion luma frame');
 const intervals=[];
 let a=Float32Array.from(frames[0],v=>v/255);
 for(let i=1;i<frames.length;i++){const b=Float32Array.from(frames[i],v=>v/255);intervals.push(bidirectional(a,b,w,h));a=b;onProgress(i,frames.length-1)}
 return {...packIntervals(intervals),transport:composeTransport(intervals)};
}
if(typeof self!=='undefined')self.onmessage=e=>{
 const {id,type,frames,width,height}=e.data;
 try{
  if(type!=='motion')throw Error('Unknown motion request');
  const result=analyze(frames.map(b=>new Uint8Array(b)),width,height,(i,n)=>self.postMessage({id,type:'progress',message:'Analyzing inter-sample motion '+i+' / '+n+'…'}));
  self.postMessage({id,type:'done',...result,data:result.data.buffer,transport:{...result.transport,data:result.transport.data.buffer}},[result.data.buffer,result.transport.data.buffer]);
 }catch(e){self.postMessage({id,type:'error',message:e?.message||String(e)})}
};
if(typeof module!=='undefined')module.exports={analyze,bidirectional,packIntervals,composeTransport,GRID,GUTTER};
