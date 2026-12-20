/* RIFE multi-checkpoint inference worker. Licensed upstream weights are fetched on demand;
   no image or image-derived tensor is sent to a network service. */
'use strict';
importScripts('neural-models.js');
const CDN='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
let session=null,modelBytes=null,modelSpec=null,provider='wasm',runtime=null,running=false;
function padRgb(rgba,w,h,alignment=32){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||rgba.length!==w*h*4)throw Error('Invalid input dimensions');
 if(![32,64].includes(alignment))throw Error('Invalid model alignment');
 const W=Math.ceil(w/alignment)*alignment,H=Math.ceil(h/alignment)*alignment,N=W*H,data=new Float32Array(N*3);
 for(let y=0;y<H;y++){const row=Math.min(h-1,y)*w;for(let x=0;x<W;x++){
  const i=(row+Math.min(w-1,x))*4,j=y*W+x;
  data[j]=rgba[i]/255;data[N+j]=rgba[i+1]/255;data[2*N+j]=rgba[i+2]/255;
 }}
 return {data,W,H};
}
function cropRgb(data,W,H,w,h){
 if(data.length!==3*W*H||w>W||h>H)throw Error('Unexpected model output size');
 const rgba=new Uint8ClampedArray(w*h*4),N=W*H;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*W+x,j=(y*w+x)*4;
  for(let c=0;c<3;c++){const v=data[c*N+i];if(!Number.isFinite(v))throw Error('Model produced non-finite pixels');rgba[j+c]=Math.round(Math.max(0,Math.min(1,v))*255)}
  rgba[j+3]=255;
 }
 return rgba;
}
// This model has only RGB and timestep inputs; "radius" is a real input-scale strategy,
// not a fictional internal IFNet scale parameter. Retain the full original canvas extent.
function radiusSize(w,h,radius){
 const target=radius==='extreme'?.25:radius==='wide'?.5:1;
 const scale=Math.min(1,Math.max(target,32/Math.min(w,h)));
 return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
function resizeRgbaArea(src,w,h,W,H){
 if(src.length!==w*h*4||W>w||H>h||W<1||H<1)throw Error('Invalid coarse neural dimensions');
 if(w===W&&h===H)return src;
 const out=new Uint8ClampedArray(W*H*4);
 for(let y=0;y<H;y++){
  const y0=y*h/H,y1=(y+1)*h/H;
  for(let x=0;x<W;x++){
   const x0=x*w/W,x1=(x+1)*w/W;let r=0,g=0,b=0,area=0;
   for(let yy=Math.floor(y0);yy<Math.ceil(y1);yy++){
    const wy=Math.min(y1,yy+1)-Math.max(y0,yy);
    for(let xx=Math.floor(x0);xx<Math.ceil(x1);xx++){
     const wx=Math.min(x1,xx+1)-Math.max(x0,xx),weight=wx*wy;
     if(weight<=0||xx>=w||yy>=h)continue;
     const i=(yy*w+xx)*4;r+=src[i]*weight;g+=src[i+1]*weight;b+=src[i+2]*weight;area+=weight;
    }
   }
   const j=(y*W+x)*4;out[j]=r/area;out[j+1]=g/area;out[j+2]=b/area;out[j+3]=255;
  }
 }
 return out;
}
function autoRadius(a,b,w,h){
 // Compare tiny whole-frame previews; avoid treating plain backgrounds as evidence of motion.
 const scale=Math.min(1,64/Math.max(w,h)),W=Math.min(w,Math.max(8,Math.round(w*scale))),H=Math.min(h,Math.max(8,Math.round(h*scale)));
 const A=resizeRgbaArea(a,w,h,W,H),B=resizeRgbaArea(b,w,h,W,H),g0=new Float32Array(W*H),g1=new Float32Array(W*H);
 let diff=0;
 for(let i=0,j=0;i<g0.length;i++,j+=4){
  g0[i]=(.299*A[j]+.587*A[j+1]+.114*A[j+2])/255;g1[i]=(.299*B[j]+.587*B[j+1]+.114*B[j+2])/255;
  diff+=(Math.abs(A[j]-B[j])+Math.abs(A[j+1]-B[j+1])+Math.abs(A[j+2]-B[j+2]))/(255*3);
 }
 diff/=g0.length;
 if(diff<.018)return {radius:'standard',reason:'closely matching images'};
 function score(dx,dy){
  const x0=Math.max(0,-dx),x1=Math.min(W,W-dx),y0=Math.max(0,-dy),y1=Math.min(H,H-dy);
  let sa=0,sb=0,saa=0,sbb=0,sab=0,n=0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const u=g0[y*W+x],v=g1[(y+dy)*W+x+dx];sa+=u;sb+=v;saa+=u*u;sbb+=v*v;sab+=u*v;n++;
  }
  if(n<W*H*.37)return {score:-2,corr:0};
  const va=saa-sa*sa/n,vb=sbb-sb*sb/n;
  if(va/n<.0004||vb/n<.0004)return {score:-2,corr:0};
  const corr=(sab-sa*sb/n)/Math.sqrt(va*vb);
  return {score:corr-.12*(1-n/(W*H))-.016*(Math.abs(dx)/W+Math.abs(dy)/H),corr};
 }
 const zero=score(0,0);let best={...zero,dx:0,dy:0};
 const rx=Math.floor(W*.55),ry=Math.floor(H*.45);
 for(let dy=-ry;dy<=ry;dy+=2)for(let dx=-rx;dx<=rx;dx+=2){
  const s=score(dx,dy);if(s.score>best.score)best={...s,dx,dy};
 }
 const ox=best.dx,oy=best.dy;
 for(let dy=oy-2;dy<=oy+2;dy++)for(let dx=ox-2;dx<=ox+2;dx++){
  if(Math.abs(dx)>rx||Math.abs(dy)>ry)continue;
  const s=score(dx,dy);if(s.score>best.score)best={...s,dx,dy};
 }
 const distance=Math.hypot(best.dx*w/W,best.dy*h/H);
 if(best.corr>.60&&best.score>zero.score+.07){
  return {radius:distance>160?'extreme':distance>96?'wide':'standard',reason:'estimated global shift '+Math.round(distance)+' px'};
 }
 // No confident registration: large structural differences get a cautious wide pass.
 return {radius:zero.corr>.72||diff<.035?'standard':'wide',reason:zero.corr>.72||diff<.035?'similar structure':'different structure; uncertain alignment'};
}
function message(id,type,payload={},transfer=[]){self.postMessage({id,type,...payload},transfer)}
async function verified(bytes){
 if(bytes.byteLength!==modelSpec.bytes)return false;
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')===modelSpec.sha;
}
async function loadWeights(id,provided){
 const {url:MODEL_URL,bytes:MODEL_BYTES,sha,label}=modelSpec,CACHE='interpolatitate-'+modelSpec.id+'-'+sha.slice(0,12);
 if(provided){message(id,'progress',{message:'Checking your local '+label+' model file…'});if(!await verified(provided))throw Error('The local file does not match '+label+' (size or SHA-256 mismatch).');return new Uint8Array(provided)}
 let cache=null;try{cache=await caches.open(CACHE)}catch{}
 if(cache){try{const cached=await cache.match(MODEL_URL);if(cached){const bytes=await cached.arrayBuffer();if(await verified(bytes)){message(id,'progress',{message:'Using cached, verified '+label+' weights.'});return new Uint8Array(bytes)}await cache.delete(MODEL_URL)}}catch{}}
 message(id,'progress',{message:'Downloading '+label+' weights ('+(MODEL_BYTES/1e6).toFixed(1)+' MB)…'});
 const res=await fetch(MODEL_URL,{mode:'cors',credentials:'omit'});if(!res.ok)throw Error('Model download failed (HTTP '+res.status+'). Try again or select the model file.');
 let bytes;
 if(res.body&&res.body.getReader){
  const reader=res.body.getReader(),chunks=[];let received=0,last=0;
  while(true){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>MODEL_BYTES+1024)throw Error('Unexpected model download size');chunks.push(value);if(received-last>=262144){last=received;message(id,'progress',{message:'Downloading model '+Math.min(100,Math.round(received/MODEL_BYTES*100))+'%…'})}}
  bytes=new Uint8Array(received);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
 }else bytes=new Uint8Array(await res.arrayBuffer());
 message(id,'progress',{message:'Verifying model checksum…'});
 if(!await verified(bytes))throw Error('Model download failed its size or checksum verification.');
 if(cache)try{await cache.put(MODEL_URL,new Response(bytes,{headers:{'content-type':'application/octet-stream'}}))}catch{}
 return bytes;
}
async function makeSession(preference,id){
 const gpu=preference!=='wasm'&&!!self.navigator?.gpu;
 if(!runtime){
  message(id,'progress',{message:'Loading ONNX runtime (first use may download additional files)…'});
  importScripts(CDN+(gpu?'ort.webgpu.min.js':'ort.min.js'));
  runtime=self.ort;if(!runtime)throw Error('ONNX Runtime Web did not load.');
  runtime.env.wasm.wasmPaths=CDN;runtime.env.wasm.numThreads=1;runtime.env.wasm.proxy=false;
 }
 if(gpu){
  try{message(id,'progress',{message:'Initializing WebGPU neural engine…'});session=await runtime.InferenceSession.create(modelBytes,{executionProviders:['webgpu','wasm'],graphOptimizationLevel:'all'});provider='webgpu/wasm';return}
  catch(e){message(id,'progress',{message:'WebGPU unavailable; trying WebAssembly…'})}
 }
 message(id,'progress',{message:'Initializing single-thread WebAssembly engine…'});
 session=await runtime.InferenceSession.create(modelBytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});provider='wasm';
}
async function init(id,local,preference,checkpoint='rife49'){
 if(session){await session.release();session=null}modelBytes=null;
 modelSpec=NeuralModels.get(checkpoint);
 modelBytes=await loadWeights(id,local);await makeSession(preference,id);
 if(session.inputNames.length!==3||!['img0','img1','timestep'].every(n=>session.inputNames.includes(n))||!session.outputNames.includes(modelSpec.output)){await session.release();session=null;throw Error('Unsupported '+modelSpec.label+' input/output signature')}
 message(id,'ready',{provider,checkpoint:modelSpec.id});
}
async function infer(t0,t1,phase,W,H,w,h){
 const tm=new runtime.Tensor('float32',new Float32Array([phase]),modelSpec.time);let results;
 try{
  results=await session.run({img0:t0,img1:t1,timestep:tm});
  const out=results[modelSpec.output];if(!out||out.dims.length!==4||out.dims[0]!==1||out.dims[1]!==3||out.dims[2]!==H||out.dims[3]!==W)throw Error('Unexpected RIFE output tensor shape');
  const data=await out.getData();return cropRgb(data,W,H,w,h);
 }finally{tm.dispose?.();if(results)for(const v of Object.values(results))v.dispose?.()}
}
async function interpolate(id,first,second,w,h,count,radius='standard'){
 if(!session)throw Error('Neural engine is not loaded.');
 if(!Number.isInteger(count)||count<1||count>31||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>768||h>768||!['standard','wide','extreme','auto'].includes(radius))throw Error('Invalid neural generation request.');
 const firstRGBA=new Uint8ClampedArray(first),secondRGBA=new Uint8ClampedArray(second);
 if(firstRGBA.length!==w*h*4||secondRGBA.length!==w*h*4)throw Error('Invalid neural image bytes');
 const resolved=radius==='auto'?autoRadius(firstRGBA,secondRGBA,w,h):{radius,reason:'manual radius'};
 const [iw,ih]=radiusSize(w,h,resolved.radius);
 message(id,'progress',{message:modelSpec.label+' · '+resolved.radius+' · '+iw+'×'+ih+' model input'+(radius==='auto'?' · '+resolved.reason:'')});
 const a=padRgb(resizeRgbaArea(firstRGBA,w,h,iw,ih),iw,ih,modelSpec.pad),b=padRgb(resizeRgbaArea(secondRGBA,w,h,iw,ih),iw,ih,modelSpec.pad),W=a.W,H=a.H;
 const t0=new runtime.Tensor('float32',a.data,[1,3,H,W]),t1=new runtime.Tensor('float32',b.data,[1,3,H,W]);
 try{
  for(let i=1;i<=count;i++){
   const phase=i/(count+1);let rgba;
   try{rgba=await infer(t0,t1,phase,W,H,iw,ih)}
   catch(e){if(provider==='wasm')throw e;message(id,'progress',{message:'WebGPU inference failed; retrying on WebAssembly…'});try{await session.release()}catch{}await makeSession('wasm',id);rgba=await infer(t0,t1,phase,W,H,iw,ih)}
   message(id,'frame',{i,phase,width:iw,height:ih,pixels:rgba.buffer,provider,checkpoint:modelSpec.id,radius:resolved.radius,reason:resolved.reason},[rgba.buffer]);
  }
  message(id,'done',{provider,checkpoint:modelSpec.id,radius:resolved.radius,width:iw,height:ih,reason:resolved.reason});
 }finally{t0.dispose?.();t1.dispose?.()}
}
self.onmessage=async e=>{
 const {id,type}=e.data;if(running){message(id,'error',{message:'Neural worker is busy.'});return}running=true;
 try{if(type==='init')await init(id,e.data.model,e.data.preference,e.data.checkpoint);else if(type==='interpolate')await interpolate(id,e.data.first,e.data.second,e.data.width,e.data.height,e.data.count,e.data.radius);else throw Error('Unsupported worker request')}
 catch(error){message(id,'error',{message:error?.message||String(error)})}finally{running=false}
};
