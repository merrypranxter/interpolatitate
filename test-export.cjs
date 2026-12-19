const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const x=require('./offline-export.js');
for(const fps of [24,30,60])for(const cycle of ['once','loop','pingpong'])for(const seconds of [.125,1.003,2,9.99]){
 const p=x.plan(seconds,fps,cycle);assert(Math.abs(p.seconds-seconds)<=1/fps+1e-9);
 assert.equal(p.frame(0).time,0);assert.equal(p.frame(0).timestamp,0);
 let elapsed=0;for(let i=0;i<p.count;i++){const f=p.frame(i);assert.equal(f.timestamp,elapsed);assert(f.duration>0);elapsed+=f.duration}
 assert.equal(elapsed,Math.round(p.seconds*1e6));
 if(cycle==='once')assert(Math.abs(p.frame(p.count-1).time-seconds)<1e-10);else assert(p.frame(p.count-1).time<seconds);
}
assert.throws(()=>x.plan(0,30,'loop'));assert.throws(()=>x.plan(10000,60,'loop'));
const fixture=x.plan(.5,24,'once'),dummy=Array.from({length:fixture.count},(_,i)=>({data:Uint8Array.of(1),timestamp:fixture.frame(i).timestamp,key:i===0}));
assert.throws(()=>x.webm(dummy.slice(1),fixture,64,48),/every frame/);
assert.throws(()=>x.webm(dummy.map((s,i)=>i===3?{...s,timestamp:0}:s),fixture,64,48),/reordered/);
assert.throws(()=>x.mp4(dummy,fixture,64,48,null),/configuration/);
console.log('PASS: fixed frame timing, full original endpoints for once, no duplicate for cycles, integer timestamps and incomplete/reordered frame rejection');
if(!process.argv.includes('--media'))process.exit(0);
// Exercise the container writers with real baseline H264 and VP8 packets from FFmpeg,
// and independently decode and inspect the resulting files using FFprobe/FFmpeg.
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'interpolatitate-mux-'));
const run=(cmd,args)=>execFileSync(cmd,args,{maxBuffer:12*1024*1024});
const probe=(f,...args)=>JSON.parse(run('ffprobe',['-v','error',...args,'-of','json',f]));
(async()=>{try{
 const fps=24,duration=2.5,p=x.plan(duration,fps,'once');
 for(const kind of ['mp4','webm']){
  const source=path.join(dir,'source.'+kind),output=path.join(dir,'output.'+kind);
  run('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=96x64:rate=24','-t',String(duration),'-an','-threads','1',...(kind==='mp4'?['-c:v','libx264','-profile:v','baseline','-bf','0']:['-c:v','libvpx']),'-g','48','-pix_fmt','yuv420p','-y',source]);
  const s=probe(source,'-show_packets','-show_streams','-show_data','-select_streams','v:0');
  function hexDump(text){return Uint8Array.from((text||'').split('\n').flatMap(l=>{const m=l.match(/^\s*[a-f0-9]+:\s+((?:[a-f0-9]{2,4} )*[a-f0-9]{2,4})/i);return m?(m[1].replace(/ /g,'').match(/../g)||[]).map(x=>parseInt(x,16)):[]}))}
  const packets=s.packets.map((packet,i)=>({data:hexDump(packet.data),timestamp:p.frame(i).timestamp,key:packet.flags.includes('K')}));
  assert.equal(packets.length,p.count);for(let i=0;i<packets.length;i++)assert.equal(packets[i].data.length,Number(s.packets[i].size));
  const blob=kind==='mp4'?x.mp4(packets,p,96,64,hexDump(s.streams[0].extradata)):x.webm(packets,p,96,64);
  fs.writeFileSync(output,Buffer.from(await blob.arrayBuffer()));
  const measured=probe(output,'-count_frames','-show_streams','-show_format');const v=measured.streams[0];
  assert.equal(v.codec_name,kind==='mp4'?'h264':'vp8');assert.equal(Number(v.nb_read_frames),p.count);assert.equal(v.width,96);assert.equal(v.height,64);
  assert(Math.abs(Number(measured.format.duration)-p.seconds)<.003,JSON.stringify(measured.format));
  const hash=file=>run('ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','yuv420p','-']).toString('base64');
  assert.equal(hash(source),hash(output),'Muxed frames must decode identically to the originals');
  console.log('PASS: '+kind+' real codec packets muxed, decoded '+p.count+' frames, correct duration, identical decoded pixels');
 }
}finally{fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
