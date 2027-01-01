import {designs} from './ink-designs.mjs';

const $=s=>document.querySelector(s), stage=$('#cinema-stage'),world=$('#cinema-world'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cache=new Map(), cards=[];let items=[], index=0, pos=0, goal=0, velocity=0, px=0,py=0,mx=0,my=0,depth=0,td=0,raf=0,last=0,drag=null,visible=true;
function sync(){
 const old=items[index]?.id;items=window.nocturneArtwork?.()||[];index=Math.max(0,items.findIndex(a=>a.id===old));pos=goal=index;velocity=0;world.replaceChildren();cards.length=0;
 items.forEach((a,i)=>{let p=document.createElement('div');p.className='cinema-panel';let img=new Image();img.alt=a.title+' — tattoo reference';img.draggable=false;img.src=a.image;let edge=document.createElement('div');edge.className='cinema-edge';p.append(img,edge);world.append(p);cards.push(p)});
 update();request();
}
function update(){let a=items[index];$('#cinema-title').textContent=a?.title||'The collection';$('#cinema-style').textContent=a?.style||'';$('#cinema-count').textContent=items.length?String(index+1).padStart(2,'0')+' / '+String(items.length).padStart(2,'0'):'00 / 00';$('#cinema-prev').disabled=$('#cinema-next').disabled=items.length<2;$('#cinema-open').disabled=!a}
function step(delta){if(items.length<2)return;index=(index+delta+items.length)%items.length;goal+=delta;update();request()}
function select(){let a=items[index];if(!a)return;if(designs.some(x=>x.id===a.id)){window.dispatchEvent(new CustomEvent('nocturne-open-piece',{detail:{id:a.id}}));$('#immersive-stage').scrollIntoView({behavior:reduce?'instant':'smooth',block:'center'})}else window.nocturneOpenPiece?.(a.id)}
$('#cinema-prev').onclick=()=>step(-1);$('#cinema-next').onclick=()=>step(1);$('#cinema-open').onclick=select;
function request(){if(!raf&&visible)raf=requestAnimationFrame(frame)}
function frame(t){
 raf=0;const dt=clamp((t-last)/1000||.016,.001,.034);last=t;
 // Critically damped spring. During a drag the finger owns the target.
 const k=reduce?1:1-Math.exp(-dt*(drag?25:9)),kp=reduce?1:1-Math.exp(-dt*6);
 pos+=(goal-pos)*k;px+=(mx-px)*kp;py+=(my-py)*kp;depth+=(td-depth)*kp;
 world.style.transform='translateZ('+(-depth*38)+'px) rotateY('+(px*5.5)+'deg) rotateX('+(py*4+depth*3)+'deg)';
 const w=stage.clientWidth, mobile=w<560, unit=w*(mobile?.52:.34);
 cards.forEach((p,i)=>{
 let d=i-pos,n=items.length;if(n>1)d-=Math.round(d/n)*n;
 const a=Math.abs(d), z=-Math.pow(a,1.14)*(mobile?110:196), x=d*unit;
 const tilt=-d*29+px*3;p.style.transform='translate(-50%,-50%) translate3d('+x+'px,'+(a*12+depth*8)+'px,'+z+'px) rotateY('+tilt+'deg) rotateZ('+(-d*1.6)+'deg)';p.style.opacity=String(clamp(1-(a-1)*2.4,0,1));p.style.filter='brightness('+clamp(1-a*.24,.52,1)+')';p.style.zIndex=String(100-Math.round(a*20));p.classList.toggle('front',a<.42)
 });
 if(Math.abs(pos-goal)+Math.abs(px-mx)+Math.abs(py-my)+Math.abs(depth-td)>.001)request()
}
stage.addEventListener('pointerdown',e=>{if(e.target.closest('button')||e.button>0)return;drag={x:e.clientX,y:e.clientY,start:goal,t:performance.now(),dx:0};stage.setPointerCapture(e.pointerId);stage.classList.add('held');request()});
stage.addEventListener('pointermove',e=>{const r=stage.getBoundingClientRect();mx=reduce?0:clamp((e.clientX-r.left)/r.width-.5,-.5,.5)*2;my=reduce?0:clamp(.5-(e.clientY-r.top)/r.height,-.5,.5)*2;if(drag){let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dx=dx;if(Math.abs(dx)>Math.abs(dy))goal=drag.start-clamp(dx/(r.width*.53),-1.1,1.1)}request()});
function release(e){if(!drag)return;let d=drag;drag=null;stage.classList.remove('held');const dx=e.clientX-d.x,dy=e.clientY-d.y;if(e.type==='pointerup'&&Math.abs(dx)>30&&Math.abs(dx)>Math.abs(dy)){goal=d.start+(dx<0?1:-1);index=((Math.round(goal)%items.length)+items.length)%items.length;update();if(e.pointerType==='touch'&&navigator.vibrate)navigator.vibrate(8)}else{goal=d.start;if(e.type==='pointerup'&&Math.hypot(dx,dy)<8)select()}request()}
stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);stage.addEventListener('pointerleave',()=>{mx=my=0;request()});
stage.addEventListener('keydown',e=>{if(e.target!==stage)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}else if(e.key==='Enter'){e.preventDefault();select()}});
new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)request();else if(raf){cancelAnimationFrame(raf);raf=0}},{rootMargin:'100px'}).observe(stage);
function scroll(){const r=stage.getBoundingClientRect();td=reduce?0:clamp((innerHeight*.5-r.top-r.height*.5)/innerHeight,-1,1);request();const h=$('.hero');if(scrollY<h.offsetHeight+40)h.style.setProperty('--cinema-parallax',Math.min(80,scrollY*.10)+'px');}
addEventListener('scroll',scroll,{passive:true});new ResizeObserver(request).observe(stage);window.addEventListener('nocturne-art-change',sync);sync();scroll();
