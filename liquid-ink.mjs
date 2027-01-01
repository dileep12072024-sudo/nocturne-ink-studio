/* Input bridge. Physics/rendering are isolated from scroll and touch handlers. */
let canvas=document.querySelector('#ink-hero'),bridge=null,worker=null,queue=[],started=false;
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const compact=()=>innerWidth<650,weak=()=>compact()||(navigator.hardwareConcurrency||8)<=4;
const caps=()=>Math.min(devicePixelRatio||1,weak()?1:1.15,Math.max(.65,1450/Math.max(innerWidth,innerHeight)));
let chapters=[],target={x:.72,y:.48,alpha:1,scale:.64},scrollCount=0,touchCount=0,lastScroll=scrollY,pendingScroll=0,drag=null,pendingPointer=null,raf=0;
const keys=['.hero','#work','.skin-intro','.gallery-controls','#process','#booking','.footer'];
function chapterLayout(){
 const mob=compact(),xs=mob?[.50,.87,.12,.88,.14,.88,.50]:[.72,.13,.87,.14,.87,.14,.5],
 ys=mob?[.26,.34,.64,.42,.45,.51,.66]:[.48,.46,.49,.57,.40,.48,.58],
 alphas=[1,.63,.58,.61,.56,.50,.36],scales=[.64,.85,.82,.86,.82,.86,.78];
 chapters=keys.map((sel,i)=>({p:i===0?0:Math.max(0,document.querySelector(sel).getBoundingClientRect().top+scrollY-innerHeight*.31),x:xs[i],y:ys[i],alpha:alphas[i],scale:scales[i]})).sort((a,b)=>a.p-b.p);
 updateTarget();
}
function updateTarget(){
 const y=scrollY;let a=chapters[0],b=chapters.at(-1);if(!a)return;
 for(let i=1;i<chapters.length;i++){if(y<=chapters[i].p){a=chapters[i-1];b=chapters[i];break}if(i===chapters.length-1)a=b}
 const t=clamp((y-a.p)/Math.max(1,b.p-a.p),0,1),e=t*t*(3-2*t);
 for(const k of ['x','y','alpha','scale'])target[k]=a[k]+(b[k]-a[k])*e;
}
function send(m){if(bridge)bridge(m);else{queue.push(m);if(queue.length>18)queue.shift()}}
function stats(s){for(const [k,v] of Object.entries(s))canvas.dataset[k]=String(v)}
function dimensions(){return {w:innerWidth,h:innerHeight,dpr:caps()}}
function flush(){raf=0;if(pendingScroll){updateTarget();send({type:'scene',target:{...target},delta:pendingScroll,scrollCount});pendingScroll=0}if(pendingPointer){send(pendingPointer);pendingPointer=null}}
function schedule(){if(!raf)raf=requestAnimationFrame(flush)}
function resize(){chapterLayout();send({type:'resize',...dimensions()});send({type:'scene',target:{...target},delta:0,scrollCount})}
const blocked=e=>e.target?.closest?.('a,button,input,select,textarea,dialog,.cinema-stage,.immersive-stage,.art-card');
const point=e=>({x:clamp(e.clientX/innerWidth,0,1),y:clamp(e.clientY/innerHeight,0,1)});
document.addEventListener('pointerdown',e=>{if(e.button>0||blocked(e))return;const p=point(e);touchCount++;drag={...p,id:e.pointerId,t:performance.now()};send({type:'gesture',...p,dx:0,dy:-12,amount:.9,radius:5,touchCount})},{passive:true});
document.addEventListener('pointermove',e=>{if(blocked(e))return;const p=point(e);if(drag&&drag.id===e.pointerId){const t=performance.now(),dt=clamp((t-drag.t)/1000,.016,.1);pendingPointer={type:'gesture',...p,dx:clamp((p.x-drag.x)*210/dt,-140,140)*.6,dy:clamp((p.y-drag.y)*210/dt,-140,140)*.6,amount:.72,radius:4.7,touchCount};drag={...drag,...p,t}}else if(e.pointerType==='mouse'){pendingPointer={type:'gesture',...p,dx:1.2,dy:-2.4,amount:.026,radius:2.7,touchCount}}schedule()},{passive:true});
document.addEventListener('pointerup',()=>{drag=null},{passive:true});document.addEventListener('pointercancel',()=>{drag=null},{passive:true});
function keyboard(e){if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key)){e.preventDefault();touchCount++;send({type:'gesture',x:.5,y:.5,dx:e.key==='ArrowLeft'?-90:e.key==='ArrowRight'?90:0,dy:e.key==='ArrowUp'?-90:e.key==='ArrowDown'?90:0,amount:1.2,radius:6,touchCount})}}
canvas.addEventListener('keydown',keyboard);
addEventListener('scroll',()=>{const y=scrollY;if(y!==lastScroll){scrollCount++;pendingScroll+=y-lastScroll;lastScroll=y;schedule()}},{passive:true});
addEventListener('resize',resize,{passive:true});
new ResizeObserver(()=>{chapterLayout();send({type:'scene',target:{...target},delta:0,scrollCount})}).observe(document.querySelector('main'));
addEventListener('nocturne-theme-change',()=>send({type:'theme',theme:document.documentElement.dataset.theme}));
document.addEventListener('visibilitychange',()=>send({type:'visibility',visible:!document.hidden}));
reduced.addEventListener('change',()=>send({type:'reduced',value:reduced.matches}));
chapterLayout();
let fallbackStarted=false,timeout=0;
async function fallback(){
 if(fallbackStarted)return;fallbackStarted=true;clearTimeout(timeout);worker?.terminate();worker=null;bridge=null;
 if(started){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;canvas.addEventListener('keydown',keyboard)}
 const {createInk}=await import('./liquid-core.mjs');const engine=createInk(canvas,{grid:weak()?108:132,compact:weak(),reduced:reduced.matches,theme:document.documentElement.dataset.theme,onStats:stats});
 bridge=m=>engine.message(m);canvas.dataset.engine='main-fallback';
 bridge({type:'resize',...dimensions()});bridge({type:'scene',target:{...target},delta:0,scrollCount});for(const m of queue)bridge(m);queue=[];
}
if(typeof Worker==='function'&&typeof canvas.transferControlToOffscreen==='function'){
 try{
  worker=new Worker(new URL('./liquid-worker.mjs',import.meta.url),{type:'module'});
  timeout=setTimeout(fallback,2200);
  worker.onerror=fallback;
  worker.onmessage=e=>{
   const m=e.data;
   if(m.type==='ready'){
    try{const surface=canvas.transferControlToOffscreen();started=true;worker.postMessage({type:'init',canvas:surface,grid:weak()?128:168,compact:weak(),reduced:reduced.matches,theme:document.documentElement.dataset.theme,target:{...target},...dimensions()},[surface])}catch(err){fallback()}
   }else if(m.type==='started'){clearTimeout(timeout);bridge=m=>worker.postMessage(m);canvas.dataset.engine='offscreen-worker';for(const x of queue)bridge(x);queue=[]}
   else if(m.type==='stats')stats(m.stats);else if(m.type==='failed')fallback();
  };
 }catch(err){fallback()}
}else fallback();
