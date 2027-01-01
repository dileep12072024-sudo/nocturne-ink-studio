// Shared liquid engine. Canvas drawing and physics can run entirely in a worker.
export function createInk(canvas,{grid=150,compact=false,reduced=false,theme='dark',onStats=()=>{}}={}){
const ctx=canvas.getContext('2d',{alpha:true});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const W=grid,H=grid,L=W*H,dt=1/30,ratio=W/210;
let u=new Float32Array(L),v=new Float32Array(L),d=new Float32Array(L);
let U=new Float32Array(L),V=new Float32Array(L),D=new Float32Array(L),p=new Float32Array(L),P=new Float32Array(L),div=new Float32Array(L),curl=new Float32Array(L);
const off=typeof OffscreenCanvas==='function'?new OffscreenCanvas(W,H):Object.assign(document.createElement('canvas'),{width:W,height:H});
const oc=off.getContext('2d',{alpha:true}),pixels=oc.createImageData(W,H);
let touchCount=0,scrollCount=0,width=1,height=1,box={x:0,y:0,w:1,h:1},visible=true,raf=0,last=0,acc=0,time=0,scrollV=0,frames=0,whiteInk=theme!=='light';
let scene={x:.72,y:.48,alpha:1,scale:.64},target={...scene};
const edgeMap=new Float32Array(L),scrollMap=new Float32Array(L);
for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=i+j*W;edgeMap[k]=clamp(Math.min(i,j,W-1-i,H-1-j)/(12*ratio),0,1);scrollMap[k]=Math.exp(-((i-W*.5)**2+(j-H*.5)**2)/(W*W*.13))}
const xs=new Float32Array(W),xc=new Float32Array(W),ys=new Float32Array(H),yc=new Float32Array(H),ux=new Float32Array(H),vy=new Float32Array(W);
const absorption=new Uint8Array(4097);for(let i=0;i<=4096;i++)absorption[i]=Math.round(255*(1-Math.exp(-i/819.2*3.15)));
let emitters=[];
const tracers=Array.from({length:compact?72:120},(_,i)=>({seed:i*2.399963229728653,life:0,x:0,y:0,trail:[]}));
function resetTrace(p){
 const f=emitters[Math.floor(Math.abs(Math.sin(p.seed*7.13+time*.13)*127.1))%Math.max(1,emitters.length)]||{x:W*.7,y:H*.4};
 const q=p.seed*1.7+time*.67;
 p.x=clamp(f.x+Math.sin(q)*W*.037,3,W-4);
 p.y=clamp(f.y+Math.cos(q*1.73)*H*.032,3,H-4);
 p.age=0;p.life=1.5+1.7*(.5+.5*Math.sin(p.seed*4.13+time));p.trail=[];
}
function traceStep(){
 for(const q of tracers){
  if(q.life<=0||q.age>=q.life||q.x<3||q.x>W-4||q.y<3||q.y>H-4)resetTrace(q);
  const dx=sample(u,q.x,q.y),dy=sample(v,q.x,q.y);
  const ax=q.x+dx*dt*.5,ay=q.y+dy*dt*.5;
  q.x+=sample(u,ax,ay)*dt;q.y+=sample(v,ax,ay)*dt;q.age+=dt;
  q.trail.push([q.x,q.y]);if(q.trail.length>28)q.trail.shift();
 }
}

function idx(x,y){return x+y*W}
function sample(a,x,y){
 x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);const i=x|0,j=y|0,f=x-i,g=y-j,k=i+j*W;
 return (a[k]*(1-f)+a[k+1]*f)*(1-g)+(a[k+W]*(1-f)+a[k+W+1]*f)*g
}
function splat(x,y,dx,dy,amount,r=3.5){
 r*=ratio;dx*=ratio;dy*=ratio;const rr=r*r,xa=Math.max(2,Math.floor(x-r*2.4)),xb=Math.min(W-3,Math.ceil(x+r*2.4)),ya=Math.max(2,Math.floor(y-r*2.4)),yb=Math.min(H-3,Math.ceil(y+r*2.4));
 for(let j=ya;j<=yb;j++)for(let i=xa;i<=xb;i++){let q=((i-x)**2+(j-y)**2)/rr;if(q>5.8)continue;let f=Math.exp(-q*1.8),k=idx(i,j);u[k]+=dx*f;v[k]+=dy*f;d[k]=Math.min(5,d[k]+amount*f)}
}
function advect(src,dst,velx,vely,decay){
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){let k=idx(i,j);dst[k]=sample(src,i-velx[k]*dt,j-vely[k]*dt)*decay}
}
function tick(ambient=true){
 time+=dt;
 const t=time;
 // Independent, wandering plumes: each has a different direction, pulse and
 // lifespan. Opposing jets stretch a shared pigment sheet into filaments.
 if(ambient){
  const cx=clamp(scene.x,.16,.84),cy=clamp(scene.y,.23,.74);
  const drift=Math.sin(t*.22+.8)+.37*Math.sin(t*.41);
  emitters=[];
  for(let j=0;j<7;j++){
   const q=j*2.399963229728653,phase=.5+.5*Math.sin(t*(.29+j*.033)+q*1.2);
   const pulse=Math.pow(phase,.68);
   // Jets discharge at a loose diagonal sequence rather than on a ring.
   // Near-edge sources leave long ribbons through adjoining negative space.
   const edge=j>=4,spread=(j-1.5)*.085;
   let x=edge?(.12+((j-4)*.38))+.07*Math.sin(t*.25+q):cx+spread+.062*Math.sin(t*.34+q);
   let y=edge?(.18+(j%2)*.61)+.065*Math.sin(t*.31+q):cy+(j-1.5)*.095+.070*Math.sin(t*.27+q*.65);
   x=clamp(x,.065,.935)*W;y=clamp(y,.075,.925)*H;
   const direction=j%2===0?1:-1;
   const dx=(edge?15:32)*direction+(17+3*j)*Math.sin(t*.22+q*.77)+drift*8;
   const dy=(edge?19:13)*direction+22*Math.cos(t*.19+q*1.15)+scrollV*.28;
   emitters.push({x,y});
   if(pulse>.08){
    splat(x,y,dx*pulse,dy*pulse,(edge?.093:.235)*pulse,1.8+1.8*phase);
    // Thin, offset wisps are dragged into the same current.
    if(!edge)splat(x+Math.sin(q+t*.6)*W*.017,y+Math.cos(q+t*.34)*H*.015,dx*.8,dy*.85,.052*pulse,1.15);
   }
  }
  // Alternating shear produces stretched, folded edges, not a global spin.
  const wind=14*Math.sin(t*.18)+9*Math.sin(t*.43+1.3);
  for(let i=0;i<W;i++){xs[i]=Math.sin(i/W*5.1-t*.17);xc[i]=Math.cos(i/W*5.1-t*.17);vy[i]=12*Math.sin(i/W*8.7-t*.29)}
  for(let j=0;j<H;j++){ys[j]=Math.sin(j/H*4.4);yc[j]=Math.cos(j/H*4.4);ux[j]=wind+14*Math.sin(j/H*7.1+t*.21)}
  for(let j=2;j<H-2;j++){
   const cs=Math.cos(j/H*4.2+t*.34),sn=Math.sin(j/H*4.2+t*.34),row=j*W;
   for(let i=2;i<W-2;i++){const k=row+i;
    u[k]+=dt*ratio*(ux[j]+9*(xs[i]*yc[j]+xc[i]*ys[j]))*.7;
    // The secondary shear keeps the current irregular without a global vortex.
    v[k]+=dt*ratio*(vy[i]+9*(cs*xc[i]-sn*xs[i]))*.66;
   }
  }
 }
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){
  const k=idx(i,j);curl[k]=.5*(v[k+1]-v[k-1]-u[k+W]+u[k-W]);
 }
 // Vorticity confinement restores small swirling edges lost to numerical damping.
 for(let j=2;j<H-2;j++)for(let i=2;i<W-2;i++){
  const k=idx(i,j),dx=Math.abs(curl[k+1])-Math.abs(curl[k-1]),dy=Math.abs(curl[k+W])-Math.abs(curl[k-W]),n=Math.sqrt(dx*dx+dy*dy)+.001,f=clamp(curl[k],-24,24)*dt*6;
  u[k]+=dy/n*f;v[k]-=dx/n*f;
  // Scroll is a gentle vertical body force, not a translation of the picture.
  v[k]+=scrollV*.016*scrollMap[k]*ratio;u[k]*=.997;v[k]*=.997;
 }
 scrollV*=.85;
 advect(u,U,u,v,.988);advect(v,V,u,v,.988);[u,U]=[U,u];[v,V]=[V,v];
 p.fill(0);P.fill(0);
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){const k=idx(i,j);div[k]=-.5*(u[k+1]-u[k-1]+v[k+W]-v[k-W])}
 for(let k=0;k<(compact?6:7);k++){for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){const a=idx(i,j);P[a]=(div[a]+p[a+1]+p[a-1]+p[a+W]+p[a-W])*.25}[p,P]=[P,p]}
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){const k=idx(i,j);u[k]-=.5*(p[k+1]-p[k-1]);v[k]-=.5*(p[k+W]-p[k-W]);}
 advect(d,D,u,v,.991);[d,D]=[D,d];
 // Pigment diffuses a little into neighboring fluid; near the edges it fades
 // instead of wrapping, staying naturally contained in the canvas.
 for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){let k=idx(i,j),edge=edgeMap[k];d[k]*=.98+.02*edge;D[k]=d[k]*.96+(d[k-1]+d[k+1]+d[k-W]+d[k+W])*.01}
 [d,D]=[D,d];traceStep();frames++;
}
function paint(){
 const k=reduced?1:.14;
 for(const p of ['x','y','alpha','scale'])scene[p]+=(target[p]-scene[p])*k;
 box={x:-width*.035,y:-height*.035,w:width*1.07,h:height*1.07};
 const data=pixels.data,ink=whiteInk?247:8;
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const k=idx(i,j),pigment=d[k],edge=edgeMap[k];
  // Nonlinear absorption approximates diluted ink in water.
  const a=absorption[Math.min(4096,(pigment*819.2)|0)];
  const q=k*4;data[q]=data[q+1]=data[q+2]=ink;data[q+3]=Math.floor(a*edge*.95)
 }
 oc.putImageData(pixels,0,0);ctx.clearRect(0,0,width,height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='low';ctx.globalAlpha=scene.alpha;ctx.drawImage(off,box.x,box.y,box.w,box.h);
 // Material-aligned fine strands: these are Lagrangian traces of the same
 // liquid velocity field. They add brush-like detail to the dissolved wash.
 ctx.save();ctx.translate(box.x,box.y);ctx.scale(box.w/W,box.h/H);ctx.lineCap='round';ctx.lineJoin='round';
 for(const q of tracers){
  if(q.trail.length<3)continue;const age=clamp(q.age/q.life,0,1),fade=Math.sin(Math.PI*age);
  const a=.24*fade*(.5+.5*Math.sin(q.seed*7.1)**2);
  ctx.strokeStyle=whiteInk?'rgba(245,245,245,'+a+')':'rgba(8,8,8,'+a+')';ctx.lineWidth=ratio*(.19+.24*(.5+.5*Math.sin(q.seed*3.7)));
  ctx.beginPath();ctx.moveTo(q.trail[0][0],q.trail[0][1]);for(let i=1;i<q.trail.length;i++)ctx.lineTo(q.trail[i][0],q.trail[i][1]);ctx.stroke();
 }
 ctx.restore();ctx.globalAlpha=1;
 // Cut clean negative space around content. The flow is continuous in the solver, even when it passes behind an opaque card.
 

 if(frames%15===0||reduced)onStats({fluidFrames:frames,touchCount,scrollCount,sceneX:scene.x.toFixed(3),sceneY:scene.y.toFixed(3),inkTheme:whiteInk?'white':'black',grid:W});
}
let timer=0,previous=0,nextAt=0,workMs=0;
function request(){if(!timer&&visible&&!reduced&&width>1)timer=setTimeout(loop,Math.max(0,nextAt-performance.now()))}
function loop(){timer=0;if(!visible||reduced)return;const begin=performance.now();tick(true);paint();workMs=workMs*.92+(performance.now()-begin)*.08;
 // Never chase missed frames with a CPU-heavy catch-up loop. Forward motion
 // may slow modestly on weak devices, but input and page scroll remain responsive.
 nextAt=begin+Math.max(1000/30,workMs*1.5);request();}
function message(m){
 if(m.type==='resize'){width=Math.max(1,Math.round(m.w*m.dpr));height=Math.max(1,Math.round(m.h*m.dpr));canvas.width=width;canvas.height=height;paint();request();}
 else if(m.type==='scene'){target=m.target;scrollCount=m.scrollCount;scrollV=clamp(scrollV+(m.delta||0)*1.5,-100,100);if(Math.abs(scrollV)>5&&!reduced)splat(W*clamp(scene.x,.12,.88),H*.55,scrollV*.24,scrollV*.63,.13,4);if(reduced)paint();else request();}
 else if(m.type==='gesture'){touchCount=m.touchCount;splat(clamp((m.x+.035)/1.07,0,1)*W,clamp((m.y+.035)/1.07,0,1)*H,m.dx,m.dy,m.amount,m.radius);if(reduced){tick(false);paint()}else request();}
 else if(m.type==='theme'){whiteInk=m.theme!=='light';paint();request();}
 else if(m.type==='visibility'){visible=m.visible;if(!visible){clearTimeout(timer);timer=0;}else{nextAt=performance.now();request();}}
 else if(m.type==='reduced'){reduced=m.value;if(reduced){clearTimeout(timer);timer=0;paint()}else request()}
}
// Pre-condition the dye with a handful of coherent initial strokes so the
// landing frame already looks like a living ink wash, not a loading animation.
for(let j=0;j<72;j++){let f=j/71;
 const x=W*(.22+.66*f),y=H*(.76-.5*f+.12*Math.sin(f*6.2)+.028*Math.sin(f*22));
 splat(x,y,22+15*Math.sin(f*7),-14+13*Math.cos(f*12),.26,1.4+1.4*Math.sin(f*Math.PI));
 if(j%2===0)splat(x+W*.019,y+H*.036,17,-11,.10,1.2)}
for(let i=0;i<6;i++)tick(true);
return {message,tick,paint,stats:()=>({frames,workMs,grid:W,finite:d.every(Number.isFinite)})};
}
