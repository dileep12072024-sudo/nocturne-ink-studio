// Continuous depth, independent from normal page scrolling. Only decorative
// layers move; form controls, navigation and the actual 3D input surfaces stay stable.
const mq=matchMedia('(prefers-reduced-motion: reduce)'),clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const specs=[
 ['.hero-kicker','.hero',-34,4],['.hero h1 span:first-child','.hero',-90,11],['.hero h1 span:nth-child(2)','.hero',-58,8],['.hero-copy','.hero',-40,5],['.hero-inner .button','.hero',-19,2],['.hero-footer','.hero',-14,2],
 ['.intro-heading>div','.intro-heading',-30,5],['.intro-heading>p','.intro-heading',15,-4],['.skin-intro h2','.skin-intro',-34,6],['.skin-intro .caps','.skin-intro',-14,3],['.skin-intro p:not(.caps)','.skin-intro',14,-4],
 ['.cinema-floor','.cinema-stage',28,8],['.cinema-stage .immersive-top','.cinema-stage',-12,3],['.cinema-stage .immersive-bottom>div:first-child','.cinema-stage',-18,5],
 ['.immersive-stage .immersive-top','.immersive-stage',-12,3],['.immersive-stage .immersive-bottom>div:first-child','.immersive-stage',-16,5],['.immersive-caption>span','.immersive',12,3],
 ['.art-photo img','.art-photo',-30,10,'image'],['.art-caption h3','.art-card',-18,4],['.art-caption span','.art-card',10,-3],['.reference-credit','.art-card',8,-2],
 ['.process-heading>div','.process-heading',-32,6],['.process-heading>p','.process-heading',15,-4],['.process-grid article h3','.process-grid',-16,4],['.process-grid .step-index','.process-grid',-8,2],['.process-grid article p','.process-grid',12,-3],
 ['.booking-intro h2','.booking-intro',-32,6],['.booking-intro .caps','.booking-intro',-13,3],['.booking-intro p','.booking-intro',14,-3],['.footer-brand','.footer',-12,3],['.footer-left p','.footer',6,-2]
];
let layers=[],raf=0,last=0,sy=scrollY,goalY=scrollY,px=0,py=0,tx=0,ty=0,dirty=true;
const responsive=()=>innerWidth<650?.58:1;
function discover(){
 const old=new Map(layers.map(l=>[l.el,l]));
 layers=[];
 for(const [selector,anchorSelector,depth,lateral,kind] of specs){
  document.querySelectorAll(selector).forEach((el,index)=>{
   const anchor=el.closest(anchorSelector)||el.parentElement;
   if(!anchor||el.closest('dialog')||old.has(el)&&layers.some(l=>l.el===el))return;
   el.classList.add('depth-layer');if(kind==='image')el.classList.add('depth-photo');
   const prev=old.get(el);
   layers.push({el,anchor,depth:depth*(kind==='image'?1+index*.13:1),lateral,kind,y:prev?.y||0,x:prev?.x||0,center:0,extent:0});
  });
 }
 dirty=true;request();
}
function measure(){
 const positions=new Map();
 for(const l of layers){
  if(!positions.has(l.anchor)){
   const r=l.anchor.getBoundingClientRect();positions.set(l.anchor,{center:r.top+scrollY+r.height*.5,extent:r.height});
  }
  Object.assign(l,positions.get(l.anchor));
 }
 dirty=false;
}
function request(){if(!raf&&!document.hidden)raf=requestAnimationFrame(frame)}
function frame(t){
 raf=0;if(dirty)measure();
 const dt=clamp((t-last)/1000||.016,.001,.05);last=t;
 const k=mq.matches?1:1-Math.exp(-dt*9);
 sy+=(goalY-sy)*k;px+=(tx-px)*k;py+=(ty-py)*k;
 const s=mq.matches?0:responsive(),H=innerHeight;let active=0,changed=false;
 for(const l of layers){
  const delta=sy+H*.5-l.center,visible=Math.abs(delta)<H*.8+l.extent*.5;
  if(!visible)continue;
  const normal=clamp(delta/(H*.5+l.extent*.5),-1,1);
  // Hero remains aligned at entry; foreground layers travel at different speeds on exit.
  const progress=l.anchor.classList.contains('hero')?clamp(sy/(H*.90),0,1):normal;
  const x=s*l.lateral*px, y=s*(l.depth*progress+l.lateral*.5*py);
  const nx=l.x+(x-l.x)*k,ny=l.y+(y-l.y)*k;
  if(Math.abs(nx-l.x)>.055||Math.abs(ny-l.y)>.055||!l.el.style.getPropertyValue('--depth-y')){
   l.x=nx;l.y=ny;
   l.el.style.setProperty('--depth-x',nx.toFixed(2)+'px');l.el.style.setProperty('--depth-y',ny.toFixed(2)+'px');
   changed=true;
  }
  active++;
 }
 if(document.body.dataset.parallaxLayers!==String(layers.length))document.body.dataset.parallaxLayers=String(layers.length);if(document.body.dataset.parallaxVisible!==String(active))document.body.dataset.parallaxVisible=String(active);
 if(changed||Math.abs(goalY-sy)>.2||Math.abs(tx-px)+Math.abs(ty-py)>.003)request();
}
addEventListener('scroll',()=>{goalY=scrollY;request()},{passive:true});
addEventListener('resize',()=>{dirty=true;goalY=scrollY;request()},{passive:true});
addEventListener('pointermove',e=>{
 if(e.target.closest('button,a,input,select,textarea,dialog,.immersive-stage,.cinema-stage'))return;
 tx=clamp((e.clientX/innerWidth-.5)*2,-1,1);ty=clamp((e.clientY/innerHeight-.5)*2,-1,1);request()
},{passive:true});
document.addEventListener('pointerleave',()=>{tx=ty=0;request()});
document.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse'){tx=ty=0;request()}},{passive:true});
document.addEventListener('pointercancel',()=>{tx=ty=0;request()},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else {last=0;dirty=true;request()}});
mq.addEventListener('change',request);
new MutationObserver(discover).observe(document.querySelector('#gallery'),{childList:true});
new ResizeObserver(()=>{dirty=true;request()}).observe(document.querySelector('main'));
document.fonts?.ready.then(()=>{dirty=true;request()});
discover();
