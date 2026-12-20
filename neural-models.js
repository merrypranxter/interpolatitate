// Verified, independently pinned model variants. Shared by UI and inference worker.
(function(root){
'use strict';
const entries={
 rife49:{
  id:'rife49',label:'RIFE 4.9',tag:'Classic',note:'Original engine, including the familiar digital morph behavior.',
  bytes:21458882,sha:'76e4cef9ab42fa7dd4e8f6e4aba47462051e3faa969e4bca6479784fbab0ac6f',
  url:'https://huggingface.co/edgetools/rife/resolve/main/rife49.onnx',pad:32,time:[1],output:'output'
 },
 rife425lite:{
  id:'rife425lite',label:'RIFE 4.25 Lite',tag:'Newer lite',note:'A newer lightweight architecture for a different motion interpretation. It struggled on our large-displacement synthetic test; try it on nearby shapes.',
  bytes:22677513,sha:'702802d0862ab78f2d72133c6bc3768e7e89b81756f7cd51d1055a2fe3d06577',
  url:'https://huggingface.co/t9749/rife-4.25-lite-onnx/resolve/8d1488a82e19fd2f2ca5b3ee1d1bfacd6787b9df/rife_v425lite.onnx',pad:64,time:[1,1,1,1],output:'frame'
 },
 rife426:{
  id:'rife426',label:'RIFE 4.26',tag:'Newer motion',note:'A newer non-ensemble model. Wide and Extreme helped it recover large synthetic movements; compare with Classic.',
  bytes:22788426,sha:'2f316891a1df9a79673fafc3bb79acf299143ad86a33ef51e43545daf23816d7',
  url:'https://huggingface.co/loginex/lanterna-studio-models/resolve/c7966387daf542339f84da3873b6db73a2ec1c31/rife-4.26.onnx',pad:64,time:[1],output:'output'
 }
};
for(const model of Object.values(entries)){Object.freeze(model.time);Object.freeze(model)}
Object.freeze(entries);
function get(id){if(!Object.hasOwn(entries,id))throw Error('Unknown neural checkpoint');return entries[id]}
function padded(model,w,h){return [Math.ceil(w/model.pad)*model.pad,Math.ceil(h/model.pad)*model.pad]}
const api=Object.freeze({entries,get,padded,defaultId:'rife49'});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NeuralModels=api;
})(typeof globalThis!=='undefined'?globalThis:this);
