'use strict';
importScripts('frame-alignment.js','auto-align.js');
self.onmessage=e=>{
 const {id,type,source,reference,fit,initial,mode}=e.data;
 try{
  if(type!=='align')throw Error('Unknown alignment request');
  const result=AutoAlign.estimate({source:{...source,rgba:new Uint8ClampedArray(source.pixels)},reference:{...reference,rgba:new Uint8ClampedArray(reference.pixels)},fit,initial,mode},message=>self.postMessage({id,type:'progress',message}));
  self.postMessage({id,type:'done',...result});
 }catch(error){self.postMessage({id,type:'error',message:error?.message||String(error)})}
};
