import {designs} from './ink-designs.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), TAU=2*Math.PI;
const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId=id=>designs.find(d=>d.id===id);
const mul=(a,m)=>a.map(v=>v*m), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), norm=a=>{const n=Math.hypot(...a)||1;return mul(a,1/n)};
const radius=y=>{const t=clamp((y+2.15)/4.3,0,1);return .37+.42*Math.sin(t*Math.PI*.43)+.033*Math.sin(t*Math.PI*2.3)};
function surface(y,a,offset=0){
 const t=clamp((y+2.15)/4.3,0,1),r=radius(y),tendon=.018*Math.cos(a*3+.55)*(1-t)*Math.sin(Math.PI*t),asym=1+.055*Math.cos(a*2+.4)-.035*Math.sin(a*3)+.04*Math.cos(a-1.05)*Math.sin(t*Math.PI);
 return [Math.sin(a)*(r*asym+offset)+.11*Math.sin((t-.5)*2.2),y,Math.cos(a)*(r*(.72+.19*t)+tendon+offset)];
}
function normal(y,a){
 const u=surface(y,a+.002),v=surface(y,a-.002),r=surface(clamp(y+.004,-2.149,2.149),a),s=surface(clamp(y-.004,-2.149,2.149),a);
 const h=u.map((x,i)=>x-v[i]),k=r.map((x,i)=>x-s[i]);
 return norm([h[1]*k[2]-h[2]*k[1],h[2]*k[0]-h[0]*k[2],h[0]*k[1]-h[1]*k[0]]);
}
function rotation(yaw,pitch,roll){
 const c=Math.cos(yaw),s=Math.sin(yaw),b=Math.cos(pitch),a=Math.sin(pitch),C=Math.cos(roll),S=Math.sin(roll);
 return ([x,y,z])=>{let X=c*x+s*z,Z=-s*x+c*z,Y=b*y-a*Z;Z=a*y+b*Z;return[C*X-S*Y,S*X+C*Y,Z]}
}
const compactDevice=innerWidth<650||(navigator.hardwareConcurrency||8)<=4;
const NR=compactDevice?48:64,NY=compactDevice?36:46,mesh=[],vertices=[];
for(let j=0;j<=NY;j++){const y=-2.15+4.3*j/NY;for(let i=0;i<=NR;i++){const a=i*TAU/NR;vertices.push({p:surface(y,a),n:normal(y,a),u:i/NR,v:j/NY})}}
for(let j=0;j<NY;j++)for(let i=0;i<NR;i++){const a=j*(NR+1)+i,b=a+1,c=a+NR+2,d=a+NR+1;mesh.push([a,b,c],[a,c,d])}
const rasters=new WeakMap(),textures=new Map();
const ready=Promise.all(designs.map(async d=>{try{let im=new Image();im.src=d.texture;await im.decode();let c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;let x=c.getContext('2d');x.drawImage(im,0,0);let pixels=x.getImageData(0,0,c.width,c.height).data;let ink=new Uint8Array(c.width*c.height);for(let i=0;i<ink.length;i++)ink[i]=255-pixels[i*4];textures.set(d.id,{w:c.width,h:c.height,ink,height:d.height})}catch(e){console.warn('Placement artwork unavailable',d.id)}}));

const mottle=new Float32Array(128*128);for(let j=0;j<128;j++)for(let i=0;i<128;i++)mottle[j*128+i]=Math.sin(i/127*67+j/127*37)*1.7+Math.cos(j/127*49-i/127*29)*1.2;
function rasterFor(ctx,w,h,moving){const scale=Math.min(1,(moving?(compactDevice?440:630):800)/w,(moving?(compactDevice?470:560):690)/h),rw=Math.max(1,Math.round(w*scale)),rh=Math.max(1,Math.round(h*scale));let r=rasters.get(ctx);if(!r||r.w!==rw||r.h!==rh){const c=document.createElement('canvas');c.width=rw;c.height=rh;const q=c.getContext('2d',{alpha:true});r={c,q,w:rw,h:rh,buf:q.createImageData(rw,rh),depth:new Float32Array(rw*rh)};rasters.set(ctx,r)}return r}
function renderSurface(ctx,width,height,proj,rot,light,rimLight,texture,inkProgress,moving){
 const r=rasterFor(ctx,width,height,moving),W=r.w,H=r.h,buf=r.buf.data,zbuf=r.depth;buf.fill(0);zbuf.fill(-100);
 const sx=W/width,sy=H/height;
 const half=norm([light[0],light[1],light[2]+1]);
 const vs=vertices.map(v=>{const q=proj(v.p),n=rot(v.n),d=Math.max(0,dot(n,light)),rim=Math.max(0,dot(n,rimLight)),spec=Math.pow(Math.max(0,dot(n,half)),34)*.14,shade=.27+d*.72+rim*.105;
 const base=[190+4*Math.cos(v.u*TAU*3),139+3*Math.cos(v.u*TAU*2),107];return {x:q[0]*sx,y:q[1]*sy,z:q[2],n:n[2],u:v.u,v:v.v,r:base[0]*shade+12*d+spec*110,g:base[1]*shade+7*d+spec*95,b:base[2]*shade+4*d+spec*83}});
 let faces=0;
 for(const tri of mesh){const a=vs[tri[0]],b=vs[tri[1]],c=vs[tri[2]];if(a.n+b.n+c.n<-.10)continue;
 const xa=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),xb=Math.min(W-1,Math.ceil(Math.max(a.x,b.x,c.x))),ya=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),yb=Math.min(H-1,Math.ceil(Math.max(a.y,b.y,c.y)));
 const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(det)<.00001)continue;faces++;
 const ia=(b.y-c.y)/det,ja=(c.x-b.x)/det,ib=(c.y-a.y)/det,jb=(a.x-c.x)/det;
 for(let y=ya;y<=yb;y++){let A=ia*(xa+.5-c.x)+ja*(y+.5-c.y),B=ib*(xa+.5-c.x)+jb*(y+.5-c.y);
 for(let x=xa;x<=xb;x++,A+=ia,B+=ib){const C=1-A-B;if(A<-.0001||B<-.0001||C<-.0001)continue;const z=A*a.z+B*b.z+C*c.z,i=y*W+x;if(z<zbuf[i])continue;zbuf[i]=z;const u=A*a.u+B*b.u+C*c.u,v=A*a.v+B*b.v+C*c.v;
 // Deterministic dermal microtexture is evaluated in material coordinates.
 const U=(u*1750)|0,V=(v*1450)|0;let hash=Math.imul(U^0x9e3779b9,0x85ebca6b)^Math.imul(V,0xc2b2ae35);hash^=hash>>>16;const noise=((hash&255)/255-.5)*4.5;const mottling=mottle[((v*127)|0)*128+((u*127)|0)]||0;const pore=(hash&127)<2?-6:0;const k=i*4;
 let density=0;if(texture){const angle=(u<=.5?u:u-1)*TAU,tx=.5+angle/2.38,ty=.5+(.5-v)/texture.height;if(tx>=0&&tx<1&&ty>=0&&ty<1){let idx=Math.min(texture.h-1,(ty*texture.h)|0)*texture.w+Math.min(texture.w-1,(tx*texture.w)|0);let brush=clamp((inkProgress-(ty*.90+tx*.10))*12,0,1);density=texture.ink[idx]/255*.90*brush}}
 const inkFactor=1-density*.88;buf[k]=(A*a.r+B*b.r+C*c.r+noise+mottling+pore)*inkFactor;buf[k+1]=(A*a.g+B*b.g+C*c.g+noise+mottling*.63+pore*.8)*inkFactor;buf[k+2]=(A*a.b+B*b.b+C*c.b+noise+mottling*.43+pore*.65)*inkFactor;buf[k+3]=255;
 }
 }
 }
 r.q.putImageData(r.buf,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=moving?'low':'high';ctx.drawImage(r.c,0,0,width,height);return faces;
}
function cssColor(r,g,b){return 'rgb('+Math.round(clamp(r,0,255))+','+Math.round(clamp(g,0,255))+','+Math.round(clamp(b,0,255))+')'}
export function drawModel(ctx,width,height,opts){
 const {yaw,pitch,roll,zoom,design,lightX,lightY,hero=false,inkProgress=1,moving=false}=opts;
 const compact=width/height<1.2,scale=Math.min(height*(hero?(compact?.39:.49):.282),width*(hero?(compact?.43:.48):.36))*zoom;
 const cx=hero?(compact?width*.57:width*.735):(compact?width*.5:width*.61),cy=hero?(compact?height*.32:height*.52):height*.49;
 const rot=rotation(yaw,pitch,roll),distance=6,focal=scale*distance;
 const proj=p=>{const v=rot(p),s=focal/(distance-v[2]);return [cx+v[0]*s,cy-v[1]*s,v[2],s]};
 const light=norm([-.50+lightX*.5,.73+lightY*.22,1.10]),warmRim=norm([.98,.15,-.25]);
 ctx.clearRect(0,0,width,height);
 // Contact and ambient shading. No simulated glow, only a restrained studio key.
 let bg=ctx.createRadialGradient(cx,cy,width*.045,cx,cy,Math.max(width,height)*.74);const lightMode=document.documentElement.dataset.theme==='light';bg.addColorStop(0,lightMode?'#d9d9d9':'#292929');bg.addColorStop(.45,lightMode?'#f3f3f3':'#191919');bg.addColorStop(1,lightMode?'#fff':'#0c0c0c');ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
 ctx.save();ctx.translate(cx+scale*.18,cy+scale*2.23);ctx.scale(1,.21);let g=ctx.createRadialGradient(0,0,0,0,0,scale*2);g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(-scale*2,-scale*2,scale*4,scale*4);ctx.restore();
 const faces=renderSurface(ctx,width,height,proj,rot,light,warmRim,textures.get(design?.id),inkProgress,moving);
 return faces;
}
class View {
 constructor(canvas,{hero=false,thumbnail=false,design=designs[0]}={}){
  this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.hero=hero;this.thumb=thumbnail;this.design=design;this.yaw=hero&&!prefersReduced?.045:hero?-.28:0;this.pitch=.07;this.roll=hero?-.36:(canvas.clientWidth/canvas.clientHeight<1.2?-.15:-.40);this.ty=hero?-.28:this.yaw;this.tp=this.pitch;this.tr=this.roll;this.zoom=hero&&!prefersReduced?.95:1;this.tzoom=1;this.lx=0;this.ly=0;this.tlx=0;this.tly=0;this.active=false;this.visible=true;this.drag=null;this.raf=0;this.last=0;this.frames=0;this.inkProgress=1;
  this.resize();if(!thumbnail){new ResizeObserver(()=>this.resize()).observe(canvas);new IntersectionObserver(es=>{this.visible=es[0].isIntersecting;if(this.visible)this.request();else if(this.raf){cancelAnimationFrame(this.raf);this.raf=0}},{rootMargin:'80px'}).observe(canvas);this.bind()}
 }
 resize(){const r=this.canvas.getBoundingClientRect();if(!r.width||!r.height)return;const dpr=Math.min(devicePixelRatio||1,compactDevice?1.05:this.hero?1.3:1.35);this.canvas.width=Math.round(r.width*dpr);this.canvas.height=Math.round(r.height*dpr);this.w=this.canvas.width;this.h=this.canvas.height;this.request()}
 request(){if(!this.raf&&this.visible&&this.w)this.raf=requestAnimationFrame(t=>this.frame(t))}
 frame(t){this.raf=0;if(!this.visible||!this.w)return;const dt=Math.min(.05,(t-this.last)/1000||.016);this.last=t;const k=prefersReduced?1:1-Math.exp(-dt*12);this.yaw+=(this.ty-this.yaw)*k;this.pitch+=(this.tp-this.pitch)*k;this.roll+=(this.tr-this.roll)*k;this.zoom+=(this.tzoom-this.zoom)*k;this.inkProgress=Math.min(1,this.inkProgress+dt*.79);this.lx+=(this.tlx-this.lx)*k;this.ly+=(this.tly-this.ly)*k;
  const moving=!!this.drag||Math.abs(this.ty-this.yaw)+Math.abs(this.tp-this.pitch)+Math.abs(this.tr-this.roll)+Math.abs(this.tzoom-this.zoom)+Math.abs(this.tlx-this.lx)+Math.abs(this.tly-this.ly)>.025||this.inkProgress<1;
  const faces=drawModel(this.ctx,this.w,this.h,{yaw:this.yaw,pitch:this.pitch,roll:this.roll,zoom:this.zoom,design:this.design,lightX:this.lx,lightY:this.ly,hero:this.hero,inkProgress:this.inkProgress,moving});this.frames++;this.canvas.dataset.renderedFaces=faces;this.canvas.dataset.yaw=this.yaw.toFixed(3);this.canvas.dataset.inkProgress=this.inkProgress.toFixed(3);
  if(Math.abs(this.ty-this.yaw)+Math.abs(this.tp-this.pitch)+Math.abs(this.tr-this.roll)+Math.abs(this.tzoom-this.zoom)+Math.abs(this.tlx-this.lx)+Math.abs(this.tly-this.ly)>.003||this.inkProgress<1)this.request()
 }
 setDesign(d){if(this.design?.id!==d.id&&!this.hero&&!prefersReduced)this.inkProgress=0;this.design=d;this.ty=Math.round(this.ty/TAU)*TAU;this.request()}
 bind(){
  const c=this.canvas;
  c.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;this.drag={x:e.clientX,y:e.clientY,yaw:this.ty,pitch:this.tp,prevX:e.clientX,vel:0,stamp:performance.now(),pointer:e.pointerId,mode:null};c.classList.add('gripping');c.setPointerCapture(e.pointerId);this.tzoom=1.035;this.request()});
  c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();this.tlx=(e.clientX-r.left)/r.width-.5;this.tly=(e.clientY-r.top)/r.height-.5;if(this.drag){const d=this.drag,dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.mode&&Math.hypot(dx,dy)>7)d.mode=Math.abs(dx)>Math.abs(dy)?'turn':'vertical';if(d.mode==='turn'||e.pointerType==='mouse'){this.ty=d.yaw+dx/Math.min(r.width,700)*TAU*.76;this.tp=clamp(d.pitch+dy/r.height*.50,-.36,.36);const now=performance.now();d.vel=(e.clientX-d.prevX)/Math.max(12,now-d.stamp);d.stamp=now;d.prevX=e.clientX}}else if(this.hero&&!prefersReduced){this.tp=.07+this.tly*.15;this.ty=-.28+this.tlx*.4}this.request()});
  const end=e=>{if(!this.drag)return;const d=this.drag;this.drag=null;c.classList.remove('gripping');this.tzoom=1;if(e.type==='pointerup'&&d.mode==='turn'){this.ty+=clamp(d.vel*0.14,-.26,.26);if(navigator.vibrate&&e.pointerType==='touch'){try{navigator.vibrate(7)}catch{}}}this.request()};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);
  c.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home'){this.ty=0;this.tp=.07}else if(e.key==='ArrowLeft')this.ty-=.22;else if(e.key==='ArrowRight')this.ty+=.22;else this.tp=clamp(this.tp+(e.key==='ArrowUp'?.10:-.10),-.36,.36);this.request()}});
 }
}
const stage=document.querySelector('#immersive-stage'),canvas=document.querySelector('#skin-canvas'),hero=document.querySelector('#hero-skin');
const heroView=hero?new View(hero,{hero:true,design:designs[1]}):null,studio=new View(canvas,{design:designs[0]});let selected=0;
function select(index){selected=(index+designs.length)%designs.length;const d=designs[selected];studio.setDesign(d);document.querySelector('#immersive-title').textContent=d.title;document.querySelector('#immersive-style').textContent=d.style;document.querySelector('#immersive-count').textContent=String(selected+1).padStart(2,'0')+' / '+String(designs.length).padStart(2,'0');document.querySelectorAll('.design-option').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)))}
const swatches=document.querySelector('#design-options');
designs.forEach((d,i)=>{const b=document.createElement('button');b.className='design-option';b.type='button';b.textContent=d.title;b.setAttribute('aria-pressed',String(i===0));b.addEventListener('click',()=>select(i));swatches.append(b)});
document.querySelector('#immersive-prev').onclick=()=>select(selected-1);document.querySelector('#immersive-next').onclick=()=>select(selected+1);
document.querySelector('#immersive-detail').onclick=()=>window.nocturneOpenPiece?.(designs[selected].id);
document.querySelector('#skin-reset').onclick=()=>{studio.ty=Math.round(studio.ty/TAU)*TAU;studio.tp=.07;studio.request()};
document.querySelector('#skin-light').addEventListener('input',e=>{studio.tlx=Number(e.target.value)/100;studio.request()});
document.querySelector('#skin-zoom').addEventListener('input',e=>{studio.tzoom=Number(e.target.value)/100;studio.request()});
select(0);ready.then(()=>{studio.request();if(heroView)heroView.request()});window.addEventListener('nocturne-theme-change',()=>{studio.request();if(heroView)heroView.request()});
if(!prefersReduced){let queued=false;addEventListener('scroll',()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;let sy=scrollY,h=hero?.clientHeight||0;if(heroView&&sy<h+50&&!heroView.drag){heroView.tr=-.36-Math.min(.18,sy/h*.2);heroView.tp=.07+sy/h*.15;heroView.request()}let r=stage.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight&&!studio.drag){studio.tr=(stage.clientWidth/stage.clientHeight<1.2?-.15:-.40)+clamp((innerHeight*.5-r.top-r.height*.5)/innerHeight,-.45,.45)*.18;studio.request()}})},{passive:true})}
window.addEventListener('nocturne-open-piece',e=>{const i=designs.findIndex(d=>d.id===e.detail?.id);if(i>=0)select(i)});
