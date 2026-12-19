/* Shared, continuous two-stream field. The card has been reduced to summaries:
   lateral centre, local ink mass and vertical reach, sampled across its width.
   Read them left-to-right and carry them up the plume with a height delay. */
(()=>{
'use strict';
const {sin,cos,PI,min,max,floor}=Math;
const clamp=(v,a=0,b=1)=>min(b,max(a,v));
const smooth=x=>{const k=clamp(x);return k*k*(3-2*k)};
const mix=(a,b,s)=>a+(b-a)*s;
const profiles=[
 // speed, width, drift, pulse, angular frequency
 [1.72,.77,.105,.19,2.40],
 [1.13,1.05,.075,.21,1.70],
 [1.43,.48,.046,.09,3.20],
 [.79,.82,.157,.08,1.17],
 [.46,1.23,.038,.035,.66],
 [.65,.65,.081,.12,1.25],
 [.94,.68,.118,.095,1.49]
];
const divisions=160,fields=['size','bold','slant','packed','bias','level','gaps','agitation','width','density','seed'];
const channels=['path','mass','span'];
function blend(prev,next,amount){
 if(!prev||!next||prev.id!==next.id||!prev.path||!next.path)return next;
 const out={...next};
 for(const name of fields)out[name]=mix(prev[name],next[name],amount);
 for(const name of channels)out[name]=next[name].map((v,i)=>mix(prev[name][i],v,amount));
 return out;
}
// Different writing samples for the hidden keyboard rehearsal controls.
function example(id,index=0){
 const [size,bold,packed,gaps,slant,agitation]=[
  [.12,.09,.16,.04,-.22,.13],
  [.83,.88,.92,.13,.07,.62],
  [.53,.28,.37,.96,.55,.50],
  [.39,.5,.56,.36,-.68,.94]
 ][index%4];
 const path=[],mass=[],span=[];
 for(let k=0;k<20;k++){
  const u=k/20*2*PI;
  path.push((.25+.39*agitation)*sin(u*(index%4+1))+.17*cos(3*u));
  mass.push(clamp(.53+.18*cos(3*u)+(.09+.43*gaps)*sin(5*u)));
  span.push(.59+.21*cos(2*u+index%4));
 }
 return {id,seed:index%4*.63,bias:0,level:0,width:.12+.68*size,density:packed,size,bold,packed,gaps,slant,agitation,path,mass,span};
}
function profile(id,ink){
 const a=ink.path?ink:{...example(id,1),size:.5,bold:.36,slant:0,packed:.44,agitation:.46,gaps:.28,...ink,seed:0};
 const [speed,width,drift,pulse,freq]=profiles[id];
 const {size,bold,slant,packed,bias,level,gaps,agitation,density}=a;
 const pressure=.59*bold+.24*packed+.17*density;
 return {...a,id,pressure,
  phase:a.seed*.42+.55*level+.70*slant+.19*id,
  breadth:width*(.46+.67*size+.31*bold+.175*a.width),
  sway:drift*(.50+.53*agitation+.38*size+.17*gaps),
  inclination:clamp(.22*slant+.19*bias,-.235,.235),
  speed:speed*(.74+.31*size+.27*agitation+.11*packed),
  pulse:pulse*(.6+.94*agitation+.48*gaps),
  tempo:freq*(.61+.72*agitation+.25*packed),
  advance:1.24+.48*freq+1.10*agitation+.47*size
 };
}
function velocity(p,t){
 const rate=p.speed*(1+p.pulse*sin(t+p.phase)+.11*p.gaps*cos(t*.57));
 return clamp(rate,.29,2.35);
}
// A cubic B-spline avoids an abrupt corner where the last band meets the first.
function sample(a,k,f){
 const n=a.length,i=((k%n)+n)%n,g=1-f;
 return (g*g*g*a[(i+n-1)%n]+(4-6*f*f+3*f*f*f)*a[i]+(4-6*g*g+3*g*g*g)*a[(i+1)%n]+f*f*f*a[(i+2)%n])/6;
}
function build(out,p,time,cursor,amount){
 const {id,phase,sway:wave,pressure,gaps,agitation,slant,size}=p;
 for(let i=0;i<=divisions;i++){
  const y=i/divisions,h=1-y;
  const z=cursor-(6.9+3.2*agitation)*h,k=floor(z),f=z-k;
  const path=sample(p.path,k,f),ink=sample(p.mass,k,f),span=sample(p.span,k,f);
  const stem=smooth(h/.65),envelope=sin(PI*y);
  const q=time-(5.3+2.8*agitation)*h+phase+path*.93+.38*(ink-.5);
  let sizeX=p.breadth,wind=0,rise=0,echo=0,split=0,shift=0;
  switch(id){
   case 0:{
    const surge=(.5+.5*sin(q*1.43))**3;
    wind=wave*(.61*sin(q*1.67)+.24*sin(q*2.77+1.2));sizeX*=.81+.22*surge;
    split=.045+.15*surge;echo=.26+.33*surge;rise=.029*cos(q);shift=.07;break;
   }
   case 1:{
    const crest=sin(1.52*q+.6*sin(q*.81));
    wind=wave*cos(q);sizeX*=.97+.19*crest;rise=.031*sin(q*1.52+1.6);
    split=.10*cos(q*.78);echo=.18+.115*crest;shift=.17;break;
   }
   case 2:{
    sizeX*=.95+.13*cos(q*2.1);wind=wave*(sin(q*2.4)+.45*sin(17*h-time*.76));
    rise=.016*cos(q*1.8);split=.125*smooth((h-.18)/.76);echo=.38*smooth((h-.26)/.49);shift=.1;break;
   }
   case 3:{
    wind=wave*(sin(.8*q)+.21*cos(time*.43+7.1*y));sizeX*=.99+.10*cos(q);
    rise=.026*sin(q*.86);shift=.125;break;
   }
   case 4:{
    sizeX*=.94+.09*sin(q*.7);wind=wave*sin(q*.6);rise=.04*sin(q*.74);
    echo=.20+.06*sin(q*.82);split=.033;shift=-.13;break;
   }
   case 5:{
    const turn=q*1.65+.36*cos(time*.6),pinch=.5+.5*sin(turn);
    sizeX*=.72+.50*pinch;wind=wave*cos(turn);rise=.03*sin(turn);
    echo=.44*(1-pinch);split=.06*sin(turn);shift=-.11;break;
   }
   default:{
    wind=wave*(sin(q*1.35)+.21*cos(q*.85));sizeX*=.90+.1*cos(q);
    echo=.66+.14*sin(q*1.35+1.1);split=.033*sin(q*.72);
    rise=.017*cos(q*1.35);shift=.145;
   }
  }
  const mod=1+.31*(ink-.5)+.20*(span-.55);
  const spread=clamp(sizeX*mod,.23,1.38);
  const centre=h*p.inclination+stem*(wind+(.077+.068*agitation)*path+.016*sin(.49*q+time*.32));
  const branch=stem*(split+(.018+.164*gaps)*cos(.76*q+1.35*path));
  const scatter=clamp(.77*echo+.48*gaps+.16*pressure+.17*(1-ink)*agitation,0,.88);
  const lift=rise+.016*(ink-.5)+.014*slant*(span-.5);
  const gain=clamp(.56+.34*pressure+.12*size+.17*ink,.56,1);
  const j=i*8;
  out[j]=.5+amount*clamp(centre,-.30,.30);
  out[j+1]=mix(1,spread,amount);
  out[j+2]=y+amount*envelope*lift;
  out[j+3]=mix(1,gain,amount);
  out[j+4]=.5+amount*clamp(-centre*.74-branch+.45*h*p.inclination,-.33,.33);
  out[j+5]=spread*(.59+.23*pressure+.08*span);
  out[j+6]=y+envelope*(shift-.49*lift);
  out[j+7]=amount*scatter;
 }
 return out;
}
window.InkFlow={profiles,divisions,smooth,blend,example,profile,velocity,build};
})();
