const assert=require('node:assert/strict'),x=require('./offline-export.js');
let mode='normal',opened=0,closed=0,liveFrames=0,maxQueue=0,rendered=[],lastEncoder;
class Frame{
 constructor(canvas,config){assert.equal(canvas.drawn,rendered.length-1);this.timestamp=config.timestamp;this.duration=config.duration;assert(this.duration>0);liveFrames++}
 close(){assert(!this.closed);this.closed=true;liveFrames--}
}
class Encoder{
 static async isConfigSupported(config){return {supported:config.codec==='vp8'}}
 constructor(callbacks){this.callbacks=callbacks;this.state='unconfigured';this.encodeQueueSize=0;this.jobs=[];this.timers=[];opened++;lastEncoder=this}
 configure(){this.state='configured'}
 encode(frame,options){
  assert.equal(this.state,'configured');this.encodeQueueSize++;maxQueue=Math.max(maxQueue,this.encodeQueueSize);
  const timing=frame.timestamp,idx=this.jobs.length;
  const job=new Promise(resolve=>{
   const timer=setTimeout(()=>{if(this.state==='closed'){resolve();return}this.encodeQueueSize--;
    if(mode!=='drop'||idx!==1)this.callbacks.output({timestamp:mode==='reorder'&&idx===1?0:timing,byteLength:4,type:options.keyFrame?'key':'delta',copyTo(dest){dest.fill(4)}},{});
    resolve()
   },12+idx*2);
   this.timers.push({timer,resolve});
  });this.jobs.push(job)
 }
 async flush(){await Promise.all(this.jobs);if(this.state==='closed')throw Error('closed')}
 close(){assert.notEqual(this.state,'closed');this.state='closed';closed++;for(const {timer,resolve} of this.timers){clearTimeout(timer);resolve()}}
}
global.VideoFrame=Frame;global.VideoEncoder=Encoder;
(async()=>{
 assert(await x.supported('webm',64,64,30,8000000));assert(!await x.supported('mp4',64,64,30,8000000));
 const p=x.plan(.5,30,'once'),canvas={width:64,height:64,drawn:-1};
 async function go(job={cancelled:false},cancelAt=-1){
  rendered=[];return x.encode({canvas,p,kind:'webm',bitrate:8000000,job,render(t,i){
   canvas.drawn=i;rendered.push(t);if(i===2){const end=Date.now()+95;while(Date.now()<end){}}
   if(i===cancelAt){job.cancelled=true;setTimeout(()=>job.abort?.(),0)}
  },progress(){}});
 }
 const blob=await go();
 assert.equal(blob.type,'video/webm');assert(blob.size>0);assert.equal(rendered.length,p.count);assert.equal(rendered[0],0);assert.equal(rendered.at(-1),p.duration);assert(maxQueue<=3);assert.equal(liveFrames,0);assert.equal(opened,closed);
 console.log('PASS: slow rendering does not skip submitted timestamps; backpressure caps pending queue; every VideoFrame is closed');
 mode='drop';await assert.rejects(go(),/dropped|every frame/);assert.equal(opened,closed);
 mode='reorder';await assert.rejects(go(),/dropped or reordered/);assert.equal(opened,closed);
 mode='normal';const job={cancelled:false};await assert.rejects(go(job,2),/Cancelled|closed/);assert.equal(job.abort,null);assert.equal(lastEncoder.state,'closed');assert.equal(opened,closed);assert.equal(liveFrames,0);
 console.log('PASS: encoder drop/reorder and cancellation reject incomplete output and close the encoder');
})().catch(e=>{console.error(e);process.exitCode=1});
