const assert=require('node:assert/strict'),A=require('./frame-alignment.js'),fs=require('node:fs');
assert.equal(A.canonical(null),null);assert.equal(A.canonical(A.DEFAULT),null);assert(A.same(null,A.DEFAULT));
assert.equal(A.normalize({x:100,zoom:-1,edge:'nonsense'}).x,.75);assert.equal(A.normalize({x:100,zoom:-1,edge:'nonsense'}).zoom,.5);
assert.equal(A.canonical({...A.DEFAULT,edge:'mirror'}).edge,'mirror');
for(const [iw,ih,w,h,fit] of [[1920,1080,108,192,'cover'],[800,1000,192,108,'contain'],[32,32,256,256,'stretch'],[1,1600,256,256,'contain']]){
 for(const angle of [-179,-90,-28,0,37,90,180])for(const [x,y,zoom] of [[0,0,1],[.3,-.4,.55],[-.75,.75,2.5]]){
  const g=A.geometry(iw,ih,w,h,fit,{x,y,zoom,angle,edge:'lock'});
  for(const [u,v] of g.corners){assert(Math.abs(u)<=g.bw*g.zoom/2+1e-6);assert(Math.abs(v)<=g.bh*g.zoom/2+1e-6)}
  assert(g.zoom>=zoom-1e-9);
  const mirror=A.geometry(iw,ih,w,h,fit,{x,y,zoom,angle,edge:'mirror'});
  if(mirror.mirrorFallback){assert(mirror.zoom>=mirror.coverZoom)}
  else{
   assert.equal(mirror.zoom,zoom);const {x0,x1,y0,y1}=mirror.tileRange;
   for(const [u,v] of mirror.corners){assert(u/zoom>=mirror.bw*(x0-.5)-1e-6&&u/zoom<=mirror.bw*(x1+.5)+1e-6);assert(v/zoom>=mirror.bh*(y0-.5)-1e-6&&v/zoom<=mirror.bh*(y1+.5)+1e-6)}
  }
 }
}
const t={x:.16,y:-.3,zoom:.8,angle:23,edge:'lock'},small=A.geometry(120,80,108,192,'cover',t),large=A.geometry(120,80,432,768,'cover',t);assert(Math.abs(large.zoom-small.zoom)<1e-9);assert.equal(large.cx,small.cx*4);assert.equal(large.cy,small.cy*4);
const map=new Map([['1@0>2@0|a',1],['2@0>3@1|a',2],['3@1>4@0|a',3],['21@0>12@2|a',4],['4@0>1@0|a',5]]);
assert.equal(A.prune(map,1),2);assert.deepEqual([...map.values()],[2,3,4]);assert.equal(A.token({id:4,alignRev:8}),'4@8');
console.log('PASS: output-relative transforms, coverage at every corner under rotation/pan, mirror bounds and tile guard, cache invalidation limited to exact frame IDs');
if(!process.argv.includes('--pixels'))process.exit(0);
const {createCanvas}=require('@napi-rs/canvas');
const source=createCanvas(64,48),s=source.getContext('2d');s.fillStyle='#f02040';s.fillRect(0,0,64,48);
const out=createCanvas(108,192),ctx=out.getContext('2d');
function pixels(){return ctx.getImageData(0,0,out.width,out.height).data}
for(const angle of [-40,0,32,110])for(const edge of ['lock','mirror']){
 A.draw(ctx,source,out.width,out.height,'contain',{x:.28,y:-.23,zoom:.6,angle,edge},createCanvas);
 const p=pixels();let bad=0,min=255;for(let i=0;i<p.length;i+=4){min=Math.min(min,p[i]);if(p[i]<230)bad++}
 console.log('coverage',edge,angle,'dark/seam pixels',bad,'min red',min);
 if(edge==='lock')assert.equal(bad,0,'cover lock exposed a dark matte pixel');else assert.equal(bad,0,'mirror fill exposed a dark seam');
}
A.draw(ctx,source,108,192,'contain',{x:.2,y:.1,zoom:.5,angle:0,edge:'matte'},createCanvas);assert.deepEqual(Array.from(pixels().slice(0,4)),[9,8,16,255]);
// Bright asymmetric image verifies direction of movement and mirror reflection.
const asym=createCanvas(32,32),ac=asym.getContext('2d');ac.fillStyle='blue';ac.fillRect(0,0,16,32);ac.fillStyle='red';ac.fillRect(16,0,16,32);
const c=createCanvas(96,96),cc=c.getContext('2d');A.draw(cc,asym,96,96,'stretch',{x:0,y:0,zoom:.5,angle:0,edge:'mirror'},createCanvas);
function color(x,y){return Array.from(cc.getImageData(x,y,1,1).data.slice(0,3))}
assert.deepEqual(color(36,48),[0,0,255]);assert.deepEqual(color(60,48),[255,0,0]);assert.deepEqual(color(12,48),[0,0,255]);assert.deepEqual(color(84,48),[255,0,0]);
// Run the actual app's source helper, proving unchanged frames follow the original fit.
const html=fs.readFileSync('index.html','utf8'),js=html.match(/<script>([\s\S]*)<\/script>/)[1];
const helpers=new Function('state','FrameAlignment','makeCanvas',js.slice(js.indexOf('function cover('),js.indexOf('function gray('))+';return {cover,coverFrame}')({fit:'contain'},A,createCanvas);
const a=helpers.cover(source,108,192),b=helpers.coverFrame({img:source},108,192);
assert.deepEqual(a.getContext('2d').getImageData(0,0,108,192).data,b.getContext('2d').getImageData(0,0,108,192).data);
console.log('PASS: actual Canvas2D coverage and matte, reflected boundary pixels, untouched source normalization remains identical');
