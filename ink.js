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
  if(tail<max(4,w*h*.000025)){
   for(let i=0;i<tail;i++)mask[queue[i]]=0;
  }else{
   for(let i=0;i<tail;i++){const k=queue[i];cols[k%w]++;rows[floor(k/w)]++}
   area+=tail;
  }
 }
 if(area<max(18,w*h*.00014))return null;
 const [x0,x1]=bounds(cols,area),[y0,y1]=bounds(rows,area);
 const W=x1-x0+1,H=y1-y0+1;
 if(W<w*.014||H<h*.025||area>W*H*.82)return null;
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
 if(n<1||perimeter<4.65*sqrt(n)||strokes<W*.53)return null;
 X/=n;Y/=n;
 const cx=(x0+X*W)/w,cy=(y0+Y*H)/h;
 if(cx<.09||cx>.91||cy<.09||cy>.91)return null;
 const cov=XY/n-X*Y,correlation=cov/sqrt(max(.0001,(XX/n-X*X)*(YY/n-Y*Y)));
 if(abs(correlation)>.975)return null;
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
// Compare pixels against the paper on opposite sides of a stroke. This
// suppresses the outside of a small or tilted card, including its shadow.
function inspect({width:w,height:h,data:p},samples=[]){
 const n=w*h,no={code:'card'},blank={code:'blank'};
 const histogram=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];
 let cnt=0;
 for(let y=floor(.1*h);y<.9*h;y+=2)for(let x=floor(.1*w);x<.9*w;x+=2){
  const i=(y*w+x)*4,r=p[i],g=p[i+1],b=p[i+2],hi=max(r,g,b);
  if(hi<61||min(r,g,b)<hi*.61)continue;
  histogram[0][r]++;histogram[1][g]++;histogram[2][b]++;cnt++;
 }
 if(cnt<n*.034)return no;
 const white=histogram.map(a=>{let s=0;for(let i=255;i>=0;i--){s+=a[i];if(s>cnt*.17)return i}return 0});
 if(min(...white)<46||max(...white)>min(...white)*1.56)return no;
 const [R,G,B]=white.map(v=>1/v);
 const paper=new Uint8Array(n),mask=new Uint8Array(n);
 const threshold=max(.065,7/min(...white));
 // Only consider positions with paper beyond them in both directions.
 const left=new Int32Array(h).fill(w),right=new Int32Array(h);
 const top=new Int32Array(w).fill(h),bottom=new Int32Array(w);
 let count=0,centre=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=y*w+x,i=4*k,r=p[i]*R,g=p[i+1]*G,b=p[i+2]*B;
  const hi=max(r,g,b),lo=min(r,g,b);
  if(lo>.64&&hi-lo<max(.11,threshold*1.35)*hi){
   paper[k]=1;count++;
   if(x<left[y])left[y]=x;right[y]=x;
   if(y<top[x])top[x]=y;bottom[x]=y;
   if(x>.28*w&&x<.72*w&&y>.28*h&&y<.72*h)centre++;
  }
 }
 if(count<n*.15||centre<n*.052)return no;
 // A short cross average suppresses sensor noise on pale and dim cards.
 const smooth=i=>p[i]*.5+(p[i-4]+p[i+4]+p[i-w*4]+p[i+w*4])*.125;
 const margin=max(3,floor(.045*h)),scale=h/240;
 const radii=[3,6,10,15,22,29].map(d=>Math.round(d*scale));
 let vx=0,vy=0,bri=0,total=0,gray=0,marked=0;
 const votes=new Float64Array(7);
 for(let y=margin;y<h-margin;y++)for(let x=max(margin,left[y]+4);x<min(w-margin,right[y]-4);x++){
  if(y<top[x]+4||y>bottom[x]-4)continue;
  const k=y*w+x,i=k*4;
  const r=p[i]*R,g=p[i+1]*G,b=p[i+2]*B,v=max(r,g,b),d=v-min(r,g,b);
  if(d<threshold*.76&&v>.90)continue;
  // Require brighter paper to straddle the candidate in at least one axis.
  let stride=0;
  for(let j=0;j<radii.length;j++){
   const a=radii[j],dy=a*w;
   if(x>=a&&x<w-a&&paper[k-a]&&paper[k+a]){stride=a;break}
   if(y>=a&&y<h-a&&paper[k-dy]&&paper[k+dy]){stride=dy;break}
   if(x>=a&&x<w-a&&y>=a&&y<h-a){
    if(paper[k-dy-a]&&paper[k+dy+a]){stride=dy+a;break}
    if(paper[k-dy+a]&&paper[k+dy-a]){stride=dy-a;break}
   }
  }
  if(!stride)continue;
  const a=i-4*stride,c=i+4*stride;
  let rr=2*p[i]/(p[a]+p[c]),gg=2*p[i+1]/(p[a+1]+p[c+1]),bb=2*p[i+2]/(p[a+2]+p[c+2]);
  if(d<.23&&a>=4*w+4&&c<4*n-4*w-4){
   rr=2*smooth(i)/(smooth(a)+smooth(c));
   gg=2*smooth(i+1)/(smooth(a+1)+smooth(c+1));
   bb=2*smooth(i+2)/(smooth(a+2)+smooth(c+2));
  }
  const peak=max(rr,gg,bb),low=min(rr,gg,bb),chroma=peak-low;
  if(peak<.15||chroma<max(threshold,.068*peak)){
   if((rr+gg+bb)<2.65){mask[k]=8;gray++}
   continue;
  }
  if(low>.952||peak>1.36)continue;
  const angle=((peak===rr?(gg-bb):peak===gg?2*chroma+bb-rr:4*chroma+rr-gg)*60/chroma+360)%360;
  const id=bucket(angle);
  const weight=min(1,chroma*chroma*16);
  mask[k]=id+1;marked++;
  vx+=weight*(rr-.5*gg-.5*bb)/chroma;vy+=weight*.8660254*(gg-bb)/chroma;
  bri+=weight*v;votes[id]+=weight;total+=weight;
 }
 if(marked+gray>n*.25)return no;
 const winner=votes.indexOf(max(...votes)),best=votes[winner];
 const neutral=gray>=n*.00015&&best<gray*.24;
 if(!neutral&&best<n*.000025)return blank;
 // Neighbouring hue bins often represent the same pen near a colour boundary.
 if(!neutral&&best/total<.54&&Math.hypot(vx,vy)<.83*total)return {code:'mixed'};
 const hue=(Math.atan2(vy,vx)*180/Math.PI+360)%360;
 const light=neutral?0:bri/total;
 const adjacent=Math.hypot(vx,vy)>.85*total;
 for(let i=0;i<n;i++){
  const delta=abs(mask[i]-1-winner);
  mask[i]=neutral?+(mask[i]===8):+(mask[i]>0&&mask[i]<=7&&(!delta||(adjacent&&(delta===1||delta===6))));
 }
 const shape=measure(mask,w,h);
 if(!shape)return blank;
 if(neutral)return {code:'ink',id:4,neutral:true,hue:0,light,...shape};
 let id=winner;
 if(hue>=234&&hue<=245&&light>.77)id=4;
 if(hue>266&&hue<=281&&light<.57)id=5;
 let limit=16;
 samples.forEach((s,i)=>{if(!s)return;const distance=abs(s.hue-hue),cost=min(distance,360-distance)+abs(s.light-light)*13;if(cost<limit){limit=cost;id=i}});
 return {code:'ink',id,hue,light,...shape};
}
if(typeof window!=='undefined')window.inkTest={inspect,bucket};
else self.onmessage=({data:{image,calibration,generation,time}})=>{
 self.postMessage({result:inspect(image,calibration),generation,time});
};
})();
