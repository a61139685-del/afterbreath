// Afterbreath. Rising particle sheets, an advected velocity field and a
// volumetric point mask. No recording or video file is used in this renderer.
(()=>{
'use strict';
const {abs,min,max,sin,cos,exp,sqrt,PI}=Math,TAU=PI*2;
const sat=x=>min(1,max(0,x)),smooth=x=>{x=sat(x);return x*x*(3-2*x)},sq=x=>x*x;
const profiles=[
 // name, display swatch, midtones, high lights, lift, intensity, turn at apparition, apex time
 ['Red','Rupture','#ff5154',[1,.055,.078],[1,.74,.49],1.65,.71,.03,17.8],
 ['Orange','Ember','#ff9848',[1,.36,.046],[1,.91,.60],1.48,.56,-.57,17.2],
 ['Yellow','Spine','#ffda53',[1,.78,.066],[1,1,.77],1.57,.47,.35,18.1],
 ['Green','Creep','#49d790',[.06,.94,.45],[.80,1,.66],1.27,.72,-.35,17.5],
 ['Blue','Undertow','#48a8ff',[.045,.46,1],[.67,.94,1],1.16,.46,.76,18.2],
 ['Indigo','Vortex','#7464ff',[.245,.21,1],[.74,.78,1],1.35,.52,-.19,17.4],
 ['Violet','Entwine','#cd7cff',[.76,.17,1],[1,.78,.96],1.43,.42,.17,17.95]
];
function rng(n){return ()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296}}
const arr=n=>new Float32Array(n);
function spectrum(rand){
 const n=128,u=arr(n*n),v=arr(n*n);
 for(let a=0;a<65;a++){
  let w=TAU*rand(),l=rand()*5+3,i=Math.round(cos(w)*l),j=Math.round(sin(w)*l),p=TAU*rand();
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   let k=y*n+x,d=.248*sin(TAU*(x*i+y*j)/n+p)/l;
   u[k]+=j*d;v[k]-=i*d;
  }
 }
 return [u,v];
}
function sample(a,x,y){
 const i=Math.floor(x),j=Math.floor(y),X=i&127,B=(i+1)&127,Y=(j&127)*128,C=((j+1)&127)*128;
 x-=i;y-=j;
 return (a[Y+X]*(1-x)+a[Y+B]*x)*(1-y)+(a[C+X]*(1-x)+a[C+B]*x)*y;
}
// Surface samples in local coordinates. Depth is retained for 3D yaw and pitch.
function sculpt(rand,count,open){
 const pts=arr(count*4);
 for(let i=0;i<count*4;i+=4){
  const y=rand()*2.72-1.32,u=2*rand()-1,x=u*sqrt(max(0,1-sq((y-.05)/1.38)))*(.72+.25*smooth((y+1.08)/1.17)),X=abs(x);
  const g=(a,b,c,d)=>exp(-sq((X-a)/c)-sq((y-b)/d));
  const eye=g(.39,.153+.08*X,.275,.158),well=g(.58,-.43,.23,.32),cheek=g(.61,.05-.30*X,.29,.147),brow=g(.41,.44-.48*sq(X-.37),.366,.11);
  const nose=g(0,.01,.115,.37)+.78*g(.012,-.22,.137,.125),wing=g(.146,-.252,.079,.077),hole=g(.108,-.288,.06,.035);
  const rx=open?.273:.315,ry=open?.31:.077;
  const mouth=sqrt(sq(x/rx)+sq((y+(open?.76:.60)+.05*sq(x/rx)+.022*cos(x*20))/ry));
  const lip=exp(-sq((mouth-1.12)/(open?.216:.52))),chin=g(0,open?-1.135:-.973,.347,.163);
  pts[i]=x;pts[i+1]=y;
  pts[i+2]=.92*sqrt(1-u*u)*(1-.20*sq(y))-.13*smooth((y-.4)*1.14)-.173*eye+.088*brow+.102*cheek-.14*well+.16*nose+.11*wing-.068*hole+.103*chin+.081*lip-.258*smooth((1.07-mouth)*2.4)+.068*g(.10,-.45,.29,.19)-.46+(rand()+rand()-1)*.065;
  pts[i+3]=(.23+.61*brow+.36*cheek+.28*chin+.41*lip+.21*nose+.29*wing+.14*g(0,.73,.71,.32))*smooth((mouth-.73)*3)*smooth(1.17-1.62*eye)*smooth(1-1.1*hole)*smooth(1.15-.94*well)*smooth((1.4-y)*1.45)*smooth((y+1.32)*6);
 }
 return pts;
}
const G=91,R=121,GRID=G*R;
function apparition(c,t,id,phase){
 const peak=profiles[c][8],late=t>21,mid=t>12&&!late;
 let d=t-(mid?peak:late?24.7+.38*sin(c):6.9+.36*c);
 const f=smooth(1-abs(d)/(mid?2.6:2.18)),a=profiles[c][7];
 let x=.24*sin(phase+d),y=7.75+.68*d,angle=mid?a-.27*d:late?1.05+.19*d:-.98+.25*d;
 let roll=.11*sin(c+phase)-.11*d,sz=mid?1.43+.14*d:1.19;
 if(c===0){roll+=.07*sin(6*d);sz+=mid?.17*exp(-sq(d*3)):0}
 if(c===1){y+=.35*d;x+=.37*cos(2*d)}
 if(c===2){angle+=.44*sin(2*d);sz*=.87}
 if(c===3){x+=.53*sin(1.5*d);roll-=.20}
 if(c===4){y-=1.09*d;roll+=.30;sz*=1.08}
 if(c===5){roll+=.68*d;angle+=.31*sin(d*2)}
 if(c===6&&mid){x+=id*.64;y+=id*.25;angle=id*.74+.3*d;sz*=.85}
 return {f,x,y,angle,roll,sz,mid,d};
}
function blur(src,tmp,w,h){
 for(let y=1;y<h-1;y++){
  let i=y*w+1,end=i+w-2;
  for(;i<end;i++)tmp[i]=.25*(src[i-1]+2*src[i]+src[i+1]);
 }
 for(let i=w;i<src.length-w;i++)src[i]=.25*(tmp[i-w]+2*tmp[i]+tmp[i+w]);
}
class Smoke{
 constructor(canvas,c,ink){
  this.c=c;this.ink=ink;this.rand=rng(ink.seed||2321);this.phase=this.rand()*TAU;
  const H=(innerWidth<680||navigator.hardwareConcurrency<5)?672:832,W=H*.75;
  this.h=canvas.height=H;this.w=canvas.width=W;
  this.ctx=canvas.getContext('2d',{alpha:false});this.image=this.ctx.createImageData(W,H);
  this.lum=arr(W*H);this.tmp=arr(W*H);this.dx=arr(GRID*2);this.dy=arr(GRID*2);
  this.n=H===672?98000:212000;this.px=arr(this.n);this.py=arr(this.n).fill(20);this.weight=arr(this.n);this.z=arr(this.n);
  this.pos=0;this.emit=0;this.curl=spectrum(this.rand);this.count=H===672?38500:78000;
  this.masks=[sculpt(this.rand,this.count,false),sculpt(this.rand,this.count,true)];
  this.time=0;this.palette=arr(4096*3);this.paletteFor(0);
 }
 paletteFor(hot){
  const [, , ,low,hi]=profiles[this.c];
  for(let k=0;k<4096;k++){
   const l=1-exp(-k*.00158),highlight=smooth((l-.47)/.53),light=l*(.76+.24*smooth(l*2.7));
   for(let a=0;a<3;a++)this.palette[k*3+a]=255*light*(low[a]+(hi[a]-low[a])*highlight*(.78+hot*.2));
  }
 }
 field(t){
  const {dx,dy,c,phase:p,ink,curl:[A,B]}=this,pr=profiles[c];
  const lift=pr[5]*(1+.12*ink.density),strength=pr[6]*(.94+.17*ink.spread),wind=ink.bias*.29;
  const main=t*lift,signal=.5+.5*sin(5.1*t+p);
  for(let layer=0;layer<2;layer++)for(let j=0;j<R;j++){
   const y=j*.1,r=smooth(y*.53),b=smooth(y*.115),q=layer?1:-1;
   const rise=lift*(1.27-.49*b),width=.82/(y+.67)-.14*b;
   const twist=p+1.35*y-t*1.95,rad=y*.144;
   const arc=sin(twist),rot=cos(twist),strand=q*min(1.1,rad);
   const fieldY=y-main,ay=fieldY*8.75+layer*59,by=fieldY*19.5+40+t,cy=fieldY*48-12*t;
   const wiggle=3*sin(.57*t+p)+37*layer;
   for(let i=0;i<G;i++){
    const k=layer*GRID+j*G+i,x=i*.1-4.5;
    const ax=x*8.75+wiggle,bx=x*19.5-wiggle,cx=x*48+wiggle;
    const m=strength*(.084+.86*r+.19*b);
    let vx=(sample(A,ax,ay)*.68+sample(A,bx,by)*.40+sample(A,cx,cy)*.21)*m;
    let vy=(sample(B,ax,ay)*.68+sample(B,bx,by)*.40+sample(B,cx,cy)*.21)*m;
    vx+=width*x+wind*r;vy+=rise;
    if(c===0){ // shear between opposing jets
     vy+=.89*signal+.33*q*arc;vx+=r*(.50*q*rot+.57*arc*signal);
    }else if(c===1){ // rolling puffs
     const ring=sin(fieldY*2.5+p);
     vx+=r*.64*ring*x/(.49+abs(x));vy+=.66*cos(fieldY*2.5+p)/(1+x*x*2);
    }else if(c===2){ // thin forked spires
     vx+=.86*(strand*(1+.31*arc)-x*.56)+.34*r*sin(4*x+twist*2);
     vy+=.54+.56*cos(5*x+q*p);
    }else if(c===3){ // creeping lateral hooks
     vx+=.82*r*sin(y*1.73-t*1.13+q*.41);vy+=r*.55*cos(3*x+y*1.44-p);
    }else if(c===4){ // cold toroidal eddies, downflow on the outside
     vx+=r*(.52*arc*x-.28*x);
     vy+=r*(.68-.87*min(1.48,x*x*.67)+.51*rot);
    }else if(c===5){ // a gyre around a rising axis
     const d=y-7.6-.84*sin(t*.94),v=1.47/(1+.39*(x*x+d*d));
     vx-=v*d*r;vy+=v*x*r;vx-=x*.25*r;
    }else{ // counter-wound ribbons
     vx+=1.47*(strand*arc-x*.46)+strand*.38*rot;vy+=.30*q*rot;
    }
    dx[k]=vx;dy[k]=vy;
   }
  }
 }
 advance(t,dt,draw){
  const {n,dx,dy,px,py,weight,rand,phase,ink,w,h,lum,c}=this,scale=h/12;
  this.field(t);
  const pulse=.71+.16*sin(3.2*t+phase)+.13*sin(1.21*t)+.07*sin(7.1*t);
  const apex=profiles[c][8],burst=smooth(1-abs(t-apex)/2.4);
  this.emit+=n*dt*.116;
  const radius=(.078+.060*ink.spread)*(1+.23*sin(t*3.17));
  while(this.emit>=1){
   let i=this.pos++%n;
   const x=(rand()+rand()-1);
   this.z[i]=(rand()+rand()-1);px[i]=x*radius+(ink.bands[Math.floor(t*2)%ink.bands.length]-.5)*.068;
   py[i]=rand()*.152;
   weight[i]=pulse*(1-.77*x*x)*(.76+.44*rand())*(1+burst*.38);
   this.emit--;
  }
  const factor=scale*scale/n*(c===0?1.4:c===2?1.15:1);
  for(let i=0;i<n;i++){
   let x=px[i],y=py[i];if(y>=11.98||abs(x)>4.48||y<0)continue;
   let u=x*10+45,v=y*10,I=u|0,J=v|0,k=(i&1)*GRID+J*G+I;
   u-=I;v-=J;
   const z=this.z[i],sp=1+z*.142;let a=(1-v)*(1-u),b=u*(1-v),e=v*(1-u),d=u*v;
   x+=dt*(z*(.185+.071*y)*(i&1?1:-1)+sp*(a*dx[k]+b*dx[k+1]+e*dx[k+G]+d*dx[k+G+1]));
   y+=dt*sp*(a*dy[k]+b*dy[k+1]+e*dy[k+G]+d*dy[k+G+1]);
   px[i]=x;py[i]=y;
   if(!draw)continue;
   u=x*scale+w*.5;v=h-1-y*scale;if(v<0||v>=h-1||u<0||u>=w-1)continue;
   I=u|0;J=v|0;k=J*w+I;u-=I;v-=J;
   let m=weight[i]*factor*(.65+4.29*y);
   lum[k]+=m*(1-u)*(1-v);lum[k+1]+=m*u*(1-v);lum[k+w]+=m*v*(1-u);lum[k+w+1]+=m*u*v;
  }
 }
 face(t,g){
  const {lum,w,h,curl:[A,B],c,phase}=this,scale=h/12;
  const {x,y,angle,roll,sz,mid,f}=g;
  if(!f)return;
  const pts=this.masks[mid?1:0];
  const ca=cos(angle),sa=sin(angle),cb=cos(.31),sb=sin(.31),cr=cos(roll),sr=sin(roll);
  const drift=.065+.55*(1-f),gain=scale*scale*sz*sz/this.count*f*(mid?5:3.7);
  for(let i=0;i<pts.length;i+=4){
   const ax=pts[i]*ca+pts[i+2]*sa,ay=pts[i+1]*cb+sb*(pts[i+2]*ca-pts[i]*sa);
   let X=(ax*cr-ay*sr)*sz+x,Y=(ax*sr+ay*cr)*sz+y;
   let u=sample(A,X*9+phase,Y*9-t*9),v=sample(B,X*9+phase,Y*9-t*9),a=sample(A,X*31,Y*31-t*33),b=sample(B,X*31,Y*31-t*33);
   let d=drift+.105*ax*ax+.125*max(0,ay);
   X+=(u+.39*a)*d;Y+=(v+.39*b)*d;
   const L=X*scale+.5*w,H=h-1-Y*scale;
   if(L<1||L>=w-1||H<1||H>=h-1)continue;
   const j=(H|0)*w+(L|0),m=gain*pts[i+3]*max(.08,1+.58*b+.39*u);
   lum[j]+=m;
  }
 }
 paint(t,reduced){
  const {w,h,c,lum,tmp,ctx,image,phase:p}=this,scale=h/12;
  const pair=c===6&&t>12&&t<21;
  const ghosts=pair?[apparition(c,t,-1,p),apparition(c,t,1,p)]:[apparition(c,t,0,p)];
  for(const g of ghosts)if(g.f>0){
   const {x,y,sz,f}=g;
   for(let j=max(0,h-((y+sz*2)*scale|0));j<min(h,h-((y-sz*2)*scale|0));j++){
    const d=sq(((h-j)/scale-y)*.78/sz);
    for(let i=0;i<w;i++)lum[j*w+i]*=1-.925*f*smooth(1.53-d-sq(((i-w*.5)/scale-x)/sz));
   }
  }
  for(const g of ghosts)this.face(t,g);
  blur(lum,tmp,w,h);blur(lum,tmp,w,h);blur(lum,tmp,w,h);if(h>700)blur(lum,tmp,w,h);
  const q=t-profiles[c][8],impact=smooth(1-abs(q)/2.35);
  let shine=0;
  if(!reduced && impact){
   for(const delta of [-1.68,-1.03,-.39,0,.79,1.48]){
    const z=q-delta*(1+.033*c);shine+=exp(z<0?27*z:-z*(delta===0?4:8))*(delta===0?1.32:.81);
   }
  }
  this.paletteFor(impact);const P=this.palette,out=image.data;
  let contrast=reduced?1+.25*impact:1-.64*impact+shine*impact*2.36;
  let fade=smooth(t/.74)*smooth((30-t)/2.35);
  const xEdge=w*.18;
  for(let j=0;j<h;j++){
   let y=(h-j)/scale,l=smooth(y*3.1)*smooth((12-y)*.39)*fade;
   const light=contrast*(1+.10*cos(2*y-p-t*1.9));
   for(let i=0;i<w;i++){
    const k=j*w+i,d=lum[k],g=d*light*(1.26-i*.50/w);
    const idx=3*min(4095,(g*660)|0);
    const alpha=l*smooth(min(i,w-1-i)/xEdge);
    out[k*4]=P[idx]*alpha;out[k*4+1]=P[idx+1]*alpha;out[k*4+2]=P[idx+2]*alpha;out[k*4+3]=255;
   }
  }
  ctx.putImageData(image,0,0);
 }
 frame(t,reduced){
  const dt=min(.22,t-this.time),steps=min(3,max(1,Math.ceil(dt/.048)));this.lum.fill(0);
  for(let i=1;i<=steps;i++)this.advance(t-dt*(1-i/steps),dt/steps,i===steps);
  this.paint(t,reduced);this.time=t;
 }
}
window.Mist={Smoke,profiles};
})();
