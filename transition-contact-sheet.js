// Exact, evenly spaced elapsed-time samples of a directed link.
// A sheet holds only small rendered RGBA canvases, not full-resolution frames.
(function(root){
'use strict';
const COUNTS=[5,9,13],RENDER_LONG=384,THUMB_LONG=216;
function plan(segment,count){
 if(!COUNTS.includes(count))throw Error('Choose 5, 9 or 13 frames.');
 if(!segment||!Number.isFinite(segment.offset)||segment.offset<0||!Number.isFinite(segment.d)||segment.d<=0)throw Error('Select a valid transition.');
 return Array.from({length:count},(_,i)=>{const t=i/(count-1);return {t,time:segment.offset+segment.d*t,elapsed:segment.d*t}});
}
function label(sample){return Math.round(sample.t*100)+'% · +'+sample.elapsed.toFixed(2)+'s'}
function layout(count,w,h){
 if(!COUNTS.includes(count)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||Math.max(w,h)>THUMB_LONG)throw Error('Invalid contact sheet dimensions.');
 const cols=Math.min(4,count===9?3:count===5?3:4),rows=Math.ceil(count/cols),pad=12,title=62,caption=25;
 const width=pad+cols*(w+pad),height=title+rows*(h+caption+pad);
 return {cols,rows,pad,title,caption,width,height,cell(i){return {x:pad+(i%cols)*(w+pad),y:title+Math.floor(i/cols)*(h+caption+pad)}}};
}
function fitText(ctx,value,max){
 const chars=Array.from(String(value));let out=chars.join('');
 if(ctx.measureText(out).width<=max)return out;
 let lo=0,hi=chars.length;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(ctx.measureText(chars.slice(0,mid).join('')+'…').width<=max)lo=mid;else hi=mid-1}
 return chars.slice(0,lo).join('')+'…';
}
function compose(makeCanvas,result){
 const {samples,w,h,title,description}=result,l=layout(samples.length,w,h),c=makeCanvas(l.width,l.height),ctx=c.getContext('2d');
 ctx.fillStyle='#100e19';ctx.fillRect(0,0,c.width,c.height);
 ctx.fillStyle='#f3f0fa';ctx.font='bold 17px sans-serif';ctx.fillText(fitText(ctx,title,c.width-2*l.pad),l.pad,23);
 ctx.fillStyle='#b6acc9';ctx.font='12px sans-serif';ctx.fillText(fitText(ctx,description,c.width-2*l.pad),l.pad,43);
 for(const [i,s] of samples.entries()){
  const {x,y}=l.cell(i);ctx.drawImage(s.canvas,x,y,w,h);
  ctx.fillStyle='#e6e0ee';ctx.font='12px sans-serif';ctx.fillText(label(s),x,y+h+17,w);
 }
 return c;
}
const api={COUNTS,RENDER_LONG,THUMB_LONG,plan,label,layout,compose};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TransitionContactSheet=api;
})(typeof globalThis!=='undefined'?globalThis:this);
