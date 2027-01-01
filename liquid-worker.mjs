import {createInk} from './liquid-core.mjs';
let core;
self.postMessage({type:'ready'});
self.onmessage=e=>{
 const m=e.data;
 try{
  if(m.type==='init'){
   core=createInk(m.canvas,{grid:m.grid,compact:m.compact,reduced:m.reduced,theme:m.theme,onStats:stats=>self.postMessage({type:'stats',stats})});
   core.message({type:'resize',w:m.w,h:m.h,dpr:m.dpr});
   core.message({type:'scene',target:m.target,scrollCount:0,delta:0});
   self.postMessage({type:'started'});
  }else core?.message(m);
 }catch(err){self.postMessage({type:'failed',message:String(err)})}
};
