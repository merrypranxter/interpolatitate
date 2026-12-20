// Real Chromium project download and reopen, using actual PNG pixels and synthetic
// packed neural samples so persistence is independently tested without model inference.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'interp-project-'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('file://'+path.resolve('index.html'));await page.waitForFunction(()=>!formatProbe);
  await page.locator('#demo').click();
  const snapshot=await page.evaluate(()=>{
   state.cycle='once';$('cycle').value='once';state.aspect=.5625;$('aspect').value='.5625';state.fit='contain';$('fit').value='contain';state.curve='steps';$('curve').value='steps';
   state.frames.reverse();state.frames[0].duration=1.25;state.frames[1].duration=3.5;state.frames[0].alignment=Object.freeze({x:.12,y:-.07,angle:16,zoom:.92,edge:'mirror'});state.frames[0].alignRev=9;
   alignment.serial=9;state.frames[1].generated=true;state.selected=1;state.time=1.75;
   state.settings={...DEFAULT,engine:'fourier',frequencyMix:.45,drift:.25,seed:456};state.mask={...MDEFAULT,type:'painted',clock:'braid',amount:.75};state.feedback={...FDEFAULT,mode:'displace',amount:.12};
   const paint=paintCanvas.getContext('2d');paint.fillStyle='rgb(245,245,245)';paint.fillRect(21,19,65,31);paintChanged();
   neuralState.quality=192;neuralState.samples=3;neuralState.checkpoint='rife425lite';neuralState.radius='wide';neuralState.lab=false;neuralState.motion=.7;neuralState.crisp=0;neuralState.detail=.5;
   const p=neuralPlan(),[iw,ih]=neuralRadiusSize(p.w,p.h,'wide');
   for(const [i,{a,b}] of p.pairs.entries()){
    const factor=Math.min(1,p.cw/iw,p.ch/ih),w=Math.max(1,Math.floor(iw*factor)),h=Math.max(1,Math.floor(ih*factor));
    // Store reversed to exercise directional restore, and each sample's actual bytes.
    const frames=Array.from({length:3},(_,j)=>new Uint8Array(w*h*3).map((_,n)=>(n+i*17+j*51)%256));
    neuralState.clips.set(neuralKey(b,a,p),{frames,w,h,modelW:iw,modelH:ih,radius:'wide',checkpoint:neuralState.checkpoint});
   }
   neuralState.active=true;
   $('resolution').value='720';$('fps').value='24';$('bitrate').value='8000000';$('paintSize').value='.1';$('recDepth').value='2';
   invalidate();resize();loadAlignmentFrame(state.frames[state.selected].id);renderTimeline();jump(state.time);
   const bytes=a=>Array.from(a);
   window.projectSnapshot=()=>({frames:state.frames.map(f=>{const c=makeCanvas(f.img.naturalWidth||f.img.width,f.img.naturalHeight||f.img.height);c.getContext('2d').drawImage(f.img,0,0);return {name:f.name,duration:f.duration,alignment:FrameAlignment.canonical(f.alignment),generated:!!f.generated,png:c.toDataURL()}}),aspect:state.aspect,fit:state.fit,cycle:state.cycle,curve:state.curve,selected:state.selected,time:state.time,settings:state.settings,mask:state.mask,feedback:state.feedback,neural:projectNeuralSettings(),controls:projectControls(),paint:paintCanvas.toDataURL(),clips:neuralPlan().pairs.map(({a,b})=>{const v=findNeuralClip(a,b);return v?{reverse:v.reverse,w:v.clip.w,h:v.clip.h,frames:v.clip.frames.map(bytes)}:null})});
   return projectSnapshot();
  });
  assert.equal(snapshot.neural.active,true);assert.equal(snapshot.clips.length,2);
  await page.locator('#saveProject').click();
  await page.waitForFunction(()=>!!projectIO.prepared||!state.exporting,null,{timeout:60000});
  assert(await page.locator('#downloadProject').isVisible(),await page.locator('#projectStatus').innerText());
  const event=page.waitForEvent('download');await page.locator('#downloadProject').click();const d=await event,filename=path.join(dir,d.suggestedFilename());await d.saveAs(filename);
  assert(filename.endsWith('.interp'));assert(fs.statSync(filename).size>100000);
  await page.locator('#newProject').click();assert.equal(await page.evaluate(()=>state.frames.length),0);
  await page.locator('#projectFile').setInputFiles(filename);
  await page.waitForFunction(()=>!state.exporting,null,{timeout:60000});
  assert.deepEqual(await page.evaluate(()=>projectSnapshot()),snapshot);
  assert(await page.locator('[data-neural-checkpoint=rife425lite]').getAttribute('aria-pressed')==='true');
  console.log('PASS: real browser PNGs, order, recursive flag, alignments, mask pixels, controls, playback position, exact reversed neural RGB samples, neural playback and downloaded file round-trip.');
  // Bad or truncated projects must not replace the current sequence.
  const truncated=path.join(dir,'truncated.interp');fs.writeFileSync(truncated,fs.readFileSync(filename).subarray(0,-5));
  await page.locator('#projectFile').setInputFiles(truncated);await page.waitForFunction(()=>!state.exporting);
  assert.match(await page.locator('#projectStatus').innerText(),/truncated|unexpected extra/i);assert.deepEqual(await page.evaluate(()=>projectSnapshot()),snapshot);
  // Cancelling while PNG encoding is underway preserves the current sequence.
  await page.evaluate(()=>{const original=imagePNG;imagePNG=async img=>{await new Promise(r=>setTimeout(r,500));return original(img)}});
  await page.locator('#saveProject').click();await page.locator('#cancelProjectIO').click();await page.waitForFunction(()=>!state.exporting);
  assert.match(await page.locator('#projectStatus').innerText(),/cancel/i);assert.deepEqual(await page.evaluate(()=>projectSnapshot()),snapshot);
  // Optional lightweight project: settings and originals kept, generated cache omitted.
  await page.locator('#projectCache').uncheck();await page.locator('#saveProject').click();
  await page.waitForFunction(()=>!!projectIO.prepared||!state.exporting,null,{timeout:60000});
  assert(await page.locator('#downloadProject').isVisible(),await page.locator('#projectStatus').innerText());
  const second=page.waitForEvent('download');await page.locator('#downloadProject').click();const lite=await second,litePath=path.join(dir,'light.interp');await lite.saveAs(litePath);
  assert(fs.statSync(litePath).size<fs.statSync(filename).size);
  await page.locator('#projectFile').setInputFiles(litePath);await page.waitForFunction(()=>!state.exporting,null,{timeout:60000});
  const reopened=await page.evaluate(()=>projectSnapshot());assert.equal(reopened.neural.active,false);assert(reopened.clips.every(c=>c===null));assert.deepEqual(reopened.frames,snapshot.frames);assert.deepEqual(reopened.settings,snapshot.settings);assert.equal(reopened.paint,snapshot.paint);
  assert.deepEqual(errors,[]);console.log('PASS: truncated file rejection is transactional, cancellation preserves work, and optional cache-free projects reopen safely.');
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
