// Optional browser integration test. Requires Playwright, Chromium and FFprobe.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'interpolatitate-browser-'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file://'+path.resolve('index.html'));
 await page.waitForFunction(()=>!formatProbe);
 await page.locator('#demo').click();
 await page.locator('#cycle').selectOption('once');
 await page.locator('#duration').evaluate(e=>{e.value='.25';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))});
 await page.locator('#allDuration').click();
 await page.locator('[data-tab=export]').click();
 await page.locator('#resolution').selectOption('720');
 await page.locator('#fps').selectOption('24');
 await page.waitForFunction(()=>!formatProbe);
 const choices=await page.locator('#format option').evaluateAll(a=>a.map(e=>e.value));
 console.log('Browser encoder choices:',choices);
 const offline=choices.filter(v=>v.startsWith('offline:'));
 assert(offline.length,'Browser does not support offline codecs');
 const initial=await page.locator('#canvas').evaluate(c=>({width:c.width,height:c.height}));
 const expect=await page.evaluate(()=>({count:OfflineExport.plan(total(),24,state.cycle).count,duration:total()}));
 for(const format of offline){
 await page.locator('#format').selectOption(format);
 // Instrument every render timestamp and inject jank longer than a 24fps frame.
 await page.evaluate(()=>{window.times=[];const original=window.OfflineExport.encode;if(!window.originalEncode)window.originalEncode=original;window.OfflineExport.encode=cfg=>window.originalEncode({...cfg,render(t,i){window.times.push(t);cfg.render(t,i);if(i===2){const until=performance.now()+180;while(performance.now()<until){}}}})});
 const saved=page.waitForEvent('download',{timeout:120000});
 await page.locator('#renderVideo').click();
 const d=await saved,file=path.join(dir,d.suggestedFilename());await d.saveAs(file);
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file]));
 const v=info.streams[0];assert.equal(Number(v.nb_read_frames),expect.count);
 assert(Math.abs(Number(info.format.duration)-expect.count/24)<.003);
 const times=await page.evaluate(()=>window.times);
 assert.equal(times.length,expect.count);assert.equal(times[0],0);assert(Math.abs(times.at(-1)-expect.duration)<1e-9);
 const dims=await page.locator('#canvas').evaluate(c=>({width:c.width,height:c.height}));assert.deepEqual(dims,initial);
 console.log('PASS: app '+format+' downloaded '+expect.count+' frames with correct timing despite forced render stall; preview restored.');
 }
 // Cancellation during the encoding pass: no completed file, settings unlocked and preview restored.
 await page.locator('#format').selectOption(offline[0]);
 let extraDownloads=0;page.on('download',()=>extraDownloads++);
 await page.evaluate(()=>{window.OfflineExport.encode=cfg=>window.originalEncode({...cfg,render(t,i){cfg.render(t,i);if(i===1){document.querySelector('#cancelExport').click()}}})});
 await page.locator('#renderVideo').click();
 await page.waitForFunction(()=>!state.exporting,null,{timeout:30000});
 assert.equal(extraDownloads,0);assert.match(await page.locator('#status').innerText(),/cancel/i);
 assert(!(await page.locator('#renderVideo').isDisabled()));
 assert.deepEqual(errors,[]);
 console.log('PASS: cancel releases encoder and restores the UI without saving a partial file.');
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
