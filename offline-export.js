// Fixed-timeline WebCodecs export. Encoded packets, not raw video frames, are retained.
// Both small muxers accept only one ordered sample per requested frame and one decoder configuration.
(function(root){
'use strict';
const MAX_BYTES=192*1024*1024, MAX_FRAMES=18000, TIMESCALE=60000;
function plan(duration,fps,cycle){
 if(!Number.isFinite(duration)||duration<=0||![24,30,60].includes(fps))throw Error('Invalid export timing');
 const count=Math.max(2,Math.ceil(duration*fps-1e-8));
 if(count>MAX_FRAMES)throw Error('Too many frames for a single export. Split the sequence.');
 return {count,fps,duration,seconds:count/fps,frame(i){
  if(!Number.isInteger(i)||i<0||i>=count)throw Error('Invalid frame index');
  const timestamp=Math.round(i*1000000/fps),end=Math.round((i+1)*1000000/fps);
  // Once includes the final original. Cycles omit their duplicate terminal keyframe.
  return {time:duration*i/(cycle==='once'?count-1:count),timestamp,duration:end-timestamp};
 }};
}
const bytes=(...v)=>Uint8Array.from(v),zeros=n=>new Uint8Array(n);
const str=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
function cat(...parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.byteLength,0));let i=0;for(const p of parts){out.set(p,i);i+=p.byteLength}return out}
function uint(v,n=4){if(!Number.isSafeInteger(v)||v<0||v>=2**(n*8))throw Error('Container integer out of range');const a=zeros(n);for(let i=n-1;i>=0;i--){a[i]=v%256;v=Math.floor(v/256)}return a}
const u16=v=>uint(v,2),u32=v=>uint(v,4);
function box(type,...p){return cat(u32(8+p.reduce((n,a)=>n+a.length,0)),str(type),...p)}
const full=(type,version,flags,...p)=>box(type,bytes(version),uint(flags,3),...p);
const matrix=()=>cat(u32(0x10000),zeros(4),zeros(4),zeros(4),u32(0x10000),zeros(4),zeros(4),zeros(4),u32(0x40000000));
function validate(samples,p,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width>65535||height>65535)throw Error('Invalid video dimensions');
 if(samples.length!==p.count||!samples[0]?.key)throw Error('Encoder did not return every frame or the first keyframe. No incomplete file was saved.');
 let size=0;
 samples.forEach((s,i)=>{if(s.timestamp!==p.frame(i).timestamp||!(s.data instanceof Uint8Array)||!s.data.length)throw Error('Unexpected, reordered or missing encoded frame '+(i+1));size+=s.data.length});
 if(size>MAX_BYTES)throw Error('Encoded video exceeds the local memory limit. Lower bitrate or split the sequence.');
 return size;
}
function mp4(samples,p,width,height,description){
 const size=validate(samples,p,width,height);
 if(!(description instanceof Uint8Array)||description.length<7||description[0]!==1)throw Error('The AVC encoder did not supply an MP4 decoder configuration');
 const step=TIMESCALE/p.fps,duration=step*p.count;
 const ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
 // Single contiguous video chunk; all samples use constant duration and decode in presentation order.
 const mvhd=full('mvhd',0,0,zeros(8),u32(TIMESCALE),u32(duration),u32(0x10000),u16(0x100),zeros(10),matrix(),zeros(24),u32(2));
 const tkhd=full('tkhd',0,7,zeros(8),u32(1),zeros(4),u32(duration),zeros(8),zeros(8),matrix(),u32(width*65536),u32(height*65536));
 const mdhd=full('mdhd',0,0,zeros(8),u32(TIMESCALE),u32(duration),u16(0x55c4),zeros(2));
 const hdlr=full('hdlr',0,0,zeros(4),str('vide'),zeros(12),str('VideoHandler\0'));
 const vmhd=full('vmhd',0,1,zeros(8));
 const dinf=box('dinf',full('dref',0,0,u32(1),full('url ',0,1)));
 const avc1=box('avc1',zeros(6),u16(1),zeros(16),u16(width),u16(height),u32(0x480000),u32(0x480000),zeros(4),u16(1),zeros(32),u16(24),u16(65535),box('avcC',description));
 const stsd=full('stsd',0,0,u32(1),avc1);
 const stts=full('stts',0,0,u32(1),u32(p.count),u32(step));
 const stsc=full('stsc',0,0,u32(1),u32(1),u32(p.count),u32(1));
 const stsz=full('stsz',0,0,u32(0),u32(p.count),cat(...samples.map(s=>u32(s.data.length))));
 const keys=samples.flatMap((s,i)=>s.key?[u32(i+1)]:[]);
 const stss=full('stss',0,0,u32(keys.length),cat(...keys));
 const makeMoov=offset=>box('moov',mvhd,box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',vmhd,dinf,box('stbl',stsd,stts,stsc,stsz,full('stco',0,0,u32(1),u32(offset)),stss)))));
 // Fast-start metadata before media data. Blob references packet buffers without concatenating the media.
 const moov=makeMoov(ftyp.length+makeMoov(0).length+8);
 return new Blob([ftyp,moov,u32(size+8),str('mdat'),...samples.map(s=>s.data)],{type:'video/mp4'});
}
// EBML primitives for a seekable, video-only VP8 WebM.
const id=v=>Uint8Array.from(v.match(/../g),x=>parseInt(x,16));
function vint(n){for(let k=1;k<=4;k++)if(n<2**(7*k)-1){const b=uint(n,k);b[0]|=1<<(8-k);return b}throw Error('WebM element too large')}
function eb(tag,...p){const n=p.reduce((a,b)=>a+b.length,0);return cat(id(tag),vint(n),...p)}
function num(tag,value,n){if(!n){n=1;while(value>=2**(8*n))n++}return eb(tag,uint(value,n))}
function float(tag,value){const a=zeros(8);new DataView(a.buffer).setFloat64(0,value);return eb(tag,a)}
function text(tag,value){return eb(tag,str(value))}
function webm(samples,p,width,height){
 validate(samples,p,width,height);
 const header=eb('1a45dfa3',num('4286',1),num('42f7',1),num('42f2',4),num('42f3',4),text('4282','webm'),num('4287',4),num('4285',2));
 const info=eb('1549a966',num('2ad7b1',1000000),float('4489',p.seconds*1000),text('4d80','Interpolatitate'),text('5741','Interpolatitate'));
 const tracks=eb('1654ae6b',eb('ae',num('d7',1),num('73c5',1),num('83',1),num('9c',0),text('86','V_VP8'),num('23e383',Math.round(1e9/p.fps)),eb('e0',num('b0',width),num('ba',height))));
 let groups=[],group=null;
 for(const s of samples){
  const ms=Math.round(s.timestamp/1000);
  if(!group||s.key){group={ms,blocks:[]};groups.push(group)}
  const offset=ms-group.ms;if(offset>32767)throw Error('Encoder did not return periodic keyframes');
  // Track number 1, signed relative cluster time, keyframe flag.
  const h=cat(bytes(0x81),u16(offset),bytes(s.key?0x80:0));
  group.blocks.push([id('a3'),vint(h.length+s.data.length),h,s.data]);
 }
 const clusterParts=groups.map(g=>{
  const time=num('e7',g.ms),parts=g.blocks.flat(),size=time.length+parts.reduce((a,b)=>a+b.length,0);
  return [id('1f43b675'),vint(size),time,...parts];
 });
 const sizes=clusterParts.map(parts=>parts.reduce((a,b)=>a+b.length,0));
 // Fixed-width seek positions keep the SeekHead length independent of actual offsets.
 const seek=(tag,pos)=>eb('4dbb',eb('53ab',id(tag)),num('53ac',pos,4));
 const seekHead=(i,t,c)=>eb('114d9b74',seek('1549a966',i),seek('1654ae6b',t),seek('1c53bb6b',c));
 const shLen=seekHead(0,0,0).length;
 let pos=shLen+info.length+tracks.length;
 const cues=groups.map((g,i)=>{const c=eb('bb',num('b3',g.ms),eb('b7',num('f7',1),num('f1',pos,4)));pos+=sizes[i];return c});
 const cueBox=eb('1c53bb6b',...cues),head=seekHead(shLen,shLen+info.length,pos),segSize=pos+cueBox.length;
 return new Blob([header,id('18538067'),vint(segSize),head,info,tracks,...clusterParts.flat(),cueBox],{type:'video/webm'});
}
function config(kind,width,height,fps,bitrate){
 const base={width,height,framerate:fps,bitrate,latencyMode:'quality'};
 return kind==='mp4'?{...base,codec:'avc1.42002a',avc:{format:'avc'}}:{...base,codec:'vp8'};
}
async function chooseConfig(kind,width,height,fps,bitrate){
 if(typeof root.VideoEncoder!=='function'||typeof root.VideoFrame!=='function')return null;
 const base=config(kind,width,height,fps,bitrate),candidates=kind==='mp4'?[base,{...base,codec:'avc1.42e02a'}]:[base];
 for(const candidate of candidates){try{if((await root.VideoEncoder.isConfigSupported(candidate)).supported)return candidate}catch{}}
 return null;
}
async function supported(kind,width,height,fps,bitrate){return !!await chooseConfig(kind,width,height,fps,bitrate)}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function encode({canvas,p,kind,bitrate,job,render,progress}){
 const selected=await chooseConfig(kind,canvas.width,canvas.height,p.fps,bitrate);
 if(!selected)throw Error('Offline '+kind.toUpperCase()+' is not supported at these settings. Try a smaller resolution or another export format.');
 if(p.seconds*bitrate/8>MAX_BYTES)throw Error('Estimated output exceeds the 192 MiB memory budget. Lower bitrate or split the sequence.');
 const width=canvas.width,height=canvas.height,samples=[];let description=null,failed=null,size=0,encoder;
 function check(){if(job.cancelled)throw Error('Cancelled');if(failed)throw failed}
 function cancel(){if(encoder&&encoder.state!=='closed')encoder.close()}
 try{
  check();
  encoder=new root.VideoEncoder({output(chunk,meta){
   if(failed||job.cancelled)return;
   try{
    const expected=p.frame(samples.length);
    if(chunk.timestamp!==expected.timestamp)throw Error('Encoder dropped or reordered a frame. Try another format or lower resolution.');
    if(size+chunk.byteLength>MAX_BYTES)throw Error('Encoded output exceeds the 192 MiB memory budget.');
    const d=meta?.decoderConfig?.description;
    if(kind==='mp4'&&d){const a=ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):new Uint8Array(d);
     if(description&&(a.length!==description.length||a.some((v,i)=>v!==description[i])))throw Error('Encoder changed its AVC configuration mid-clip');
     description=a.slice();
    }
    const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);size+=data.length;samples.push({data,timestamp:chunk.timestamp,key:chunk.type==='key'});
   }catch(e){failed=e}
  },error(e){failed=e}});
  job.abort=cancel;
  encoder.configure(selected);
  let last=0;
  for(let i=0;i<p.count;i++){
   check();
   // Bound pending raw frames and give the encoder and Cancel button time to run.
   const waitStart=Date.now();
   while(encoder.encodeQueueSize>=3){await delay(8);check();if(Date.now()-waitStart>30000)throw Error('Video encoder stopped responding')}
   const timing=p.frame(i);render(timing.time,i);check();
   const frame=new root.VideoFrame(canvas,{timestamp:timing.timestamp,duration:timing.duration,alpha:'discard'});
   try{encoder.encode(frame,{keyFrame:i%(p.fps*2)===0})}finally{frame.close()}
   if(Date.now()-last>=150||i===p.count-1){last=Date.now();progress(i+1,p.count)}
   await delay(0);
  }
  check();progress(p.count,p.count,true);
  let flushTimer;try{await Promise.race([encoder.flush(),new Promise((_,reject)=>{flushTimer=setTimeout(()=>reject(Error('Video encoder did not finish. Try a smaller resolution.')),60000)})])}finally{clearTimeout(flushTimer)}check();
  return kind==='mp4'?mp4(samples,p,width,height,description):webm(samples,p,width,height);
 }finally{job.abort=null;if(encoder&&encoder.state!=='closed')encoder.close()}
}
const api={plan,mp4,webm,config,supported,encode,MAX_BYTES,MAX_FRAMES};
if(typeof module!=='undefined')module.exports=api;else root.OfflineExport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
