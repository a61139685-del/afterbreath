/* Analyse a landscape card already cropped to the guide. Only aggregate
   colour votes, stroke coverage and a coarse horizontal envelope survive. */
(()=>{
'use strict';
const {abs,min,max,floor,sqrt}=Math;
function bucket(deg){
 return deg<16||deg>=332?0:deg<43?1:deg<77?2:deg<174?3:deg<234?4:deg<266?5:6;
}
function inspect({width:w,height:h,data:p},samples=[]){
 const histogram=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];
 let cnt=0;
 for(let i=0;i<p.length;i+=16){
  const lo=min(p[i],p[i+1],p[i+2]),hi=max(p[i],p[i+1],p[i+2]);
  if(hi<93||lo<hi*.64)continue;
  for(let c=0;c<3;c++)histogram[c][p[i+c]]++;
  cnt++;
 }
 const no={code:'card'};
 if(cnt<w*h*.135)return no;
 const white=histogram.map(a=>{let s=0;for(let i=0;i<256;i++){s+=a[i];if(s>cnt*.56)return i}return 255});
 if(min(...white)<84||max(...white)>min(...white)*1.43)return no;
 const [R,G,B]=white.map(v=>1/v),tiles=new Uint16Array(12);
 const votes=new Float32Array(7),bands=new Float32Array(12),rows=new Uint16Array(10);
 let vx=0,vy=0,bri=0,paper=0,coloured=0,total=0,coverage=0,x1=0,x2=0,y1=0;
 const x0=floor(w*.09),y0=floor(h*.105);
 for(let y=0;y<h;y++){
  const tile=4*floor(3*y/h);
  for(let x=0;x<w;x++){
   const k=4*(y*w+x),r=p[k]*R,g=p[k+1]*G,b=p[k+2]*B;
   const v=max(r,g,b),lo=min(r,g,b),d=v-lo;
   if(lo>.69&&d<.155*v){
    paper++;tiles[tile+floor(4*x/w)]++;continue;
   }
   if(x<x0||x>=w-x0||y<y0||y>=h-y0||d<.108||d<.202*v||v<.18)continue;
   const ang=((v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
   const hue=bucket(ang);
   let weight=min(1,d*2.25)*min(1,d/v*2.65);
   if(ang>9&&ang<43&&d/v<.44)weight*=.48;
   const a=x/w;vx+=weight*(r-.5*g-.5*b)/d;vy+=weight*.8660254*(g-b)/d;bri+=weight*v;
   votes[hue]+=weight;bands[floor(12*a)]+=weight;rows[floor(10*y/h)]++;
   x1+=a*weight;x2+=a*a*weight;y1+=y/h*weight;
   total+=weight;coloured++;if(weight>.27)coverage++;
  }
 }
 const n=w*h;
 if(paper<n*.64||tiles.filter(v=>v<n/12*.42).length>1||coloured>n*.23)return no;
 const blank={code:'blank'};
 if(total<n*.0014||coverage<n*.0012||rows.filter(v=>v>6).length<2)return blank;
 const best=max(...votes),winner=votes.indexOf(best);
 if(best/total<.66)return {code:'mixed'};
 const mean=x1/total,spread=sqrt(max(0,x2/total-mean*mean));
 if(spread<.022||mean<.2||mean>.8||y1/total<.18||y1/total>.82)return blank;
 const peak=max(...bands);
 let id=winner;const hue=(Math.atan2(vy,vx)*180/Math.PI+360)%360,light=bri/total;
 if(hue>=234&&hue<=245&&light>.77)id=4;
 if(hue>266&&hue<=281&&light<.57)id=5;
 let limit=16; samples.forEach((s,i)=>{if(!s)return;const distance=Math.abs(s.hue-hue),cost=Math.min(distance,360-distance)+Math.abs(s.light-light)*13;if(cost<limit){limit=cost;id=i}});
 return {code:'ink',id,hue,light,density:min(1,total/n*17),bias:2*mean-1,spread:min(1,spread*4.2),
   bands:Array.from(bands,v=>v/peak),seed:bands.reduce((s,v)=>(Math.imul(s,31)+(v/peak*64|0))|0,73+id)};
}
window.inkTest={inspect,bucket};
})();
