// Per-keyframe, resolution-independent placement. Source pixels remain untouched.
(function(root){
'use strict';
const DEFAULT=Object.freeze({x:0,y:0,zoom:1,angle:0,edge:'lock'}),EDGES=['lock','mirror','matte'],MAX_TILES=256;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function normalize(t){
 const v=t||DEFAULT,finite=(x,f)=>Number.isFinite(x)?x:f;
 return {x:clamp(finite(v.x,0),-.75,.75),y:clamp(finite(v.y,0),-.75,.75),zoom:clamp(finite(v.zoom,1),.5,3),angle:clamp(finite(v.angle,0),-180,180),edge:EDGES.includes(v.edge)?v.edge:'lock'};
}
// Neutral default placement is null: even old contain/stretched frames remain pixel-identical.
function canonical(t){
 const v=normalize(t);
 return v.x===0&&v.y===0&&v.zoom===1&&v.angle===0&&v.edge==='lock'?null:v;
}
function same(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}
function geometry(iw,ih,w,h,fit,t){
 if(![iw,ih,w,h].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid alignment dimensions');
 const align=normalize(t);
 let bw=w,bh=h;if(fit!=='stretch'){const s=fit==='contain'?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih);bw=iw*s;bh=ih*s}
 const cx=w*(.5+align.x),cy=h*(.5+align.y),r=align.angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
 // Inverse-map the four destination corners into the rotated image's local coordinates.
 const corners=[[0,0],[w,0],[0,h],[w,h]].map(([x,y])=>{const dx=x-cx,dy=y-cy;return [c*dx+s*dy,-s*dx+c*dy]});
 const maxX=Math.max(...corners.map(p=>Math.abs(p[0]))),maxY=Math.max(...corners.map(p=>Math.abs(p[1])));
 const coverZoom=Math.max(2*maxX/bw,2*maxY/bh);
 // Tiny safety margin only when cover lock needs to raise the user-requested zoom.
 let zoom=align.edge==='lock'?Math.max(align.zoom,coverZoom>align.zoom+1e-8?coverZoom*1.001:coverZoom):align.zoom;
 const tiles=z=>{
  const xs=corners.map(p=>p[0]/z),ys=corners.map(p=>p[1]/z);
  return {x0:Math.floor(Math.min(...xs)/bw+.5),x1:Math.floor(Math.max(...xs)/bw+.5),y0:Math.floor(Math.min(...ys)/bh+.5),y1:Math.floor(Math.max(...ys)/bh+.5)};
 };
 let tileRange=tiles(zoom),mirrorFallback=false;
 if(align.edge==='mirror'&&(tileRange.x1-tileRange.x0+1)*(tileRange.y1-tileRange.y0+1)>MAX_TILES){
  // Pathologically thin inputs could require thousands of copies. Fail to safe full cover.
  mirrorFallback=true;zoom=Math.max(align.zoom,coverZoom*1.001);tileRange=tiles(zoom);
 }
 return {align,bw,bh,cx,cy,r,zoom,coverZoom,tileRange,mirrorFallback,corners};
}
function draw(ctx,img,w,h,fit,t,makeCanvas){
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,g=geometry(iw,ih,w,h,fit,t);
 ctx.save();try{
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  ctx.fillStyle='#090810';ctx.fillRect(0,0,w,h);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.translate(g.cx,g.cy);ctx.rotate(g.r);ctx.scale(g.zoom,g.zoom);
  const {bw,bh,tileRange:{x0,x1,y0,y1}}=g;
  if(g.align.edge==='mirror'&&!g.mirrorFallback){
   // Compose one periodic mirrored texture and fill once. Drawing each rotated tile
   // individually produces antialiased dark hairlines, even for opaque solid colors.
   const maxSide=Math.max(iw,ih),target=Math.min(maxSide,1024,Math.max(1,Math.ceil(Math.max(bw,bh)*g.zoom)));
   const cellW=Math.max(1,Math.round(iw*target/maxSide)),cellH=Math.max(1,Math.round(ih*target/maxSide));
   const create=makeCanvas||((ww,hh)=>{const tile=ctx.canvas.ownerDocument.createElement('canvas');tile.width=ww;tile.height=hh;return tile});
   const tile=create(2*cellW,2*cellH),tc=tile.getContext('2d');
   tc.imageSmoothingEnabled=true;tc.imageSmoothingQuality='high';
   for(let y=0;y<2;y++)for(let x=0;x<2;x++){tc.save();tc.translate((x?2:0)*cellW,(y?2:0)*cellH);tc.scale(x?-1:1,y?-1:1);tc.drawImage(img,0,0,cellW,cellH);tc.restore()}
   const pat=ctx.createPattern(tile,'repeat');if(!pat)throw Error('Mirror fill texture unavailable');
   ctx.save();try{ctx.translate(-bw/2,-bh/2);ctx.scale(bw/cellW,bh/cellH);ctx.fillStyle=pat;
   // Fill beyond the visible inverse-mapped bounds; no independently rasterized seams.
   const minX=x0*cellW-2,maxX=(x1+1)*cellW+2,minY=y0*cellH-2,maxY=(y1+1)*cellH+2;
   ctx.fillRect(minX,minY,maxX-minX,maxY-minY)}finally{ctx.restore()}
  }else ctx.drawImage(img,-bw/2,-bh/2,bw,bh);
 }finally{ctx.restore()}
 return g;
}
function token(frame){return String(frame.id)+'@'+String(frame.alignRev||0)}
function involves(key,id){return String(key).split('|',1)[0].split('>').some(t=>t.split('@',1)[0]===String(id))}
function prune(map,id){let count=0;for(const key of map.keys())if(involves(key,id)){map.delete(key);count++}return count}
const api={DEFAULT,MAX_TILES,normalize,canonical,same,geometry,draw,token,involves,prune};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FrameAlignment=api;
})(typeof globalThis!=='undefined'?globalThis:this);
