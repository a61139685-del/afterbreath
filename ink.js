/* Temporary colour mask -> geometry, never text. All dimensions are measured
   relative to the card guide, with a robust crop to ignore isolated specks. */
(()=>{
'use strict';
const {abs,min,max,floor,sqrt}=Math;
const unit=x=>min(1,max(0,x)),N=20;
function bucket(deg){
 return deg<16||deg>=332?0:deg<43?1:deg<77?2:deg<174?3:deg<234?4:deg<266?5:6;
}
function bounds(count,n){
 const trim=floor(.012*n);
 let a=0,b=count.length-1,i=0,j=0;
 while(a<b&&i+count[a]<=trim)i+=count[a++];
 while(b>a&&j+count[b]<=trim)j+=count[b--];
 return [a,b];
}
function measure(mask,w,h){
 // Component filtering preserves the dots and fine strokes of small script.
 const queue=new Int32Array(mask.length),dx=[-w-1,-w,1-w,-1,1,w-1,w,w+1];
 const cols=new Uint16Array(w),rows=new Uint16Array(h);
 let area=0;
 for(let p=0;p<mask.length;p++){
  if(mask[p]!==1)continue;
  let head=0,tail=1;queue[0]=p;mask[p]=2;
  while(head<tail){
   const k=queue[head++];
   for(let j=0;j<8;j++){
    const neighbor=k+dx[j];
    if(mask[neighbor]===1){mask[neighbor]=2;queue[tail++]=neighbor}
   }
  }
  if(tail<max(4,w*h*.000055)){
   for(let i=0;i<tail;i++)mask[queue[i]]=0;
  }else{
   for(let i=0;i<tail;i++){const k=queue[i];cols[k%w]++;rows[floor(k/w)]++}
   area+=tail;
  }
 }
 if(area<w*h*.00072)return null;
 const [x0,x1]=bounds(cols,area),[y0,y1]=bounds(rows,area);
 const W=x1-x0+1,H=y1-y0+1;
 if(W<w*.031||H<h*.041)return null;
 const sum=new Float32Array(N),sy=new Float32Array(N),syy=new Float32Array(N);
 let n=0,X=0,Y=0,XX=0,XY=0,YY=0,perimeter=0,diag=0,norm=0;
 let breaks=0,quiet=0,channels=0,strokes=0;
 for(let x=x0;x<=x1;x++){
  if(cols[x]===0)quiet++;
  else if(quiet){if(quiet>W*.023)breaks++;channels+=quiet;quiet=0}
  const u=(x-x0+.5)/W,bin=min(N-1,floor(u*N));
  for(let y=y0;y<=y1;y++){
   const k=y*w+x;
   if(!mask[k])continue;
   const v=(y-y0+.5)/H;
   sum[bin]++;sy[bin]+=v;syy[bin]+=v*v;
   X+=u;Y+=v;XX+=u*u;XY+=u*v;YY+=v*v;n++;
   const a=mask[k-1],b=mask[k+1],c=mask[k-w],d=mask[k+w];
   perimeter+=(!a)+(!b)+(!c)+(!d);
   if(!c)strokes++;
   // Local orientation from the tensor of gradients along stroke boundaries.
   const gx=b-a+.5*(mask[k+1-w]+mask[k+1+w]-mask[k-1-w]-mask[k-1+w]);
   const gy=d-c+.5*(mask[k-1+w]+mask[k+1+w]-mask[k-1-w]-mask[k+1-w]);
   diag+=2*gx*gy;norm+=gx*gx+gy*gy;
  }
 }
 if(n<1)return null;
 X/=n;Y/=n;
 const cx=(x0+X*W)/w,cy=(y0+Y*H)/h;
 if(cx<.16||cx>.84||cy<.14||cy>.86)return null;
 const cov=XY/n-X*Y,correlation=cov/sqrt(max(.0001,(XX/n-X*X)*(YY/n-Y*Y)));
 const slant=max(-1,min(1,.82*diag/max(1,norm)-.86*correlation));
 const width=W/w,height=H/h;
 const aligned=height*sqrt(max(.1,1-.92*correlation*correlation));
 const size=unit((.74*aligned+.26*sqrt(width*aligned)-.064)/.51);
 const strokeWidth=2*n/max(1,perimeter);
 const bold=unit((strokeWidth/h-.0035)/.031);
 const packed=unit((n/(W*H)-.028)/.315);
 const gaps=unit(2.3*channels/W+.07*breaks);
 const complexity=unit((strokes/W-1)/4.4);
 const path=[],mass=[],span=[];
 let turns=0,steps=0;
 for(let i=0;i<N;i++){
  const count=sum[i],middle=count?sy[i]/count:.5;
  path.push(count?max(-1,min(1,(Y-middle)*2.4)):0);
  mass.push(unit(count*N/(n*1.68)));
  span.push(count?unit(sqrt(max(0,syy[i]/count-middle*middle))*3.2):0);
  if(i&&sum[i-1]&&count){turns+=abs(path[i]-path[i-1]);steps++}
 }
 const agitation=unit(.58*complexity+.42*unit(turns/max(1,steps)*2.7));
 const seed=path.reduce((s,v,i)=>s+(v+.6*mass[i]+.38*span[i])*Math.sin((i+.5)*.65),0);
 return {width,height,size,bold,packed,gaps,slant,agitation,path,mass,span,
   bias:2*cx-1,level:1-2*cy,density:unit(n/(w*h)*14),spread:unit(width*1.45),seed};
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
 const no={code:'card'},blank={code:'blank'};
 if(cnt<w*h*.135)return no;
 const white=histogram.map(a=>{let s=0;for(let i=0;i<256;i++){s+=a[i];if(s>cnt*.56)return i}return 255});
 if(min(...white)<84||max(...white)>min(...white)*1.43)return no;
 const [R,G,B]=white.map(v=>1/v),tiles=new Uint16Array(12);
 const n=w*h,votes=new Float32Array(7),mask=new Uint8Array(n);
 let vx=0,vy=0,bri=0,paper=0,coloured=0,total=0;
 const x0=max(2,floor(w*.068)),y0=max(2,floor(h*.079));
 for(let y=0;y<h;y++){
  const tile=4*floor(3*y/h);
  for(let x=0;x<w;x++){
   const k=4*(y*w+x),r=p[k]*R,g=p[k+1]*G,b=p[k+2]*B;
   const v=max(r,g,b),lo=min(r,g,b),d=v-lo;
   if(lo>.69&&d<.155*v){paper++;tiles[tile+floor(4*x/w)]++;continue}
   if(x<x0||x>=w-x0||y<y0||y>=h-y0||d<.108||d<.202*v||v<.18)continue;
   const ang=((v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
   const hue=bucket(ang);
   let weight=min(1,d*2.25)*min(1,d/v*2.65);
   if(ang>9&&ang<43&&d/v<.44)weight*=.48;
   vx+=weight*(r-.5*g-.5*b)/d;vy+=weight*.8660254*(g-b)/d;bri+=weight*v;
   votes[hue]+=weight;total+=weight;coloured++;
   if(weight>.26)mask[y*w+x]=hue+1;
  }
 }
 if(paper<n*.64||tiles.filter(v=>v<n/12*.42).length>1||coloured>n*.23)return no;
 if(total<n*.00072)return blank;
 const best=max(...votes),winner=votes.indexOf(best);
 if(best/total<.66)return {code:'mixed'};
 for(let i=0;i<n;i++)mask[i]=mask[i]===winner+1?1:0;
 const shape=measure(mask,w,h);
 if(!shape)return blank;
 let id=winner;const hue=(Math.atan2(vy,vx)*180/Math.PI+360)%360,light=bri/total;
 if(hue>=234&&hue<=245&&light>.77)id=4;
 if(hue>266&&hue<=281&&light<.57)id=5;
 let limit=16;
 samples.forEach((s,i)=>{if(!s)return;const distance=abs(s.hue-hue),cost=min(distance,360-distance)+abs(s.light-light)*13;if(cost<limit){limit=cost;id=i}});
 return {code:'ink',id,hue,light,...shape};
}
window.inkTest={inspect,bucket};
})();
