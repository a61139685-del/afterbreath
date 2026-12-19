/* The video is the one clock for every state. A lens distorts its coordinates,
   never its colour. A native video path remains available without WebGL. */
(()=>{
'use strict';
const ambient=.82;
const profiles=[
 // speed, width, lateral drift, pulse amplitude, frequency
 [1.72,.77,.105,.19,2.4],
 [1.13,1.05,.075,.21,1.7],
 [1.43,.48,.046,.09,3.2],
 [.79,.82,.157,.08,1.17],
 [.46,1.23,.038,.035,.66],
 [.65,.65,.081,.12,1.25],
 [.94,.68,.118,.095,1.49]
];
const vertex=`
attribute vec2 p;
varying vec2 uv;
void main(){
 gl_Position=vec4(p,0.,1.);
 uv=vec2(.5+.5*p.x,.5-.5*p.y);
}`;
const fragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D film;
uniform vec4 motion;
uniform vec4 detail;
uniform int family;
float sampleFilm(float x,float y){
 vec2 p=vec2(x+.5,y);
 float fade=smoothstep(.0,.042,min(p.x,1.-p.x));
 return texture2D(film,clamp(p,vec2(.0),vec2(1.))).r*fade;
}
void main(){
 float y=uv.y;
 float h=1.-y;
 float x=uv.x-.5;
 float t=motion.x;
 float strength=motion.y;
 float phase=motion.z;
 float weave=motion.w;
 float width=detail.x;
 float wave=detail.y;
 float lean=detail.z;
 float weight=detail.w;
 float sway=0.;
 float rise=0.;
 float second=0.;
 float split=0.;
 float shift=0.;
 float envelope=sin(3.14159265*y);
 float stem=smoothstep(.0,.69,h);
 float q=t-6.8*h+phase;
 if(family==0){
   float surge=pow(.5+.5*sin(q*1.43),3.);
   sway=wave*(.61*sin(q*1.67)+.24*sin(q*2.77+1.2));
   width*=.80+.22*surge;
   split=.05+.17*surge;
   second=.27+.34*surge;
   rise=.035*cos(q);
   shift=.07;
 }else if(family==1){
   float crest=sin(1.52*q+.6*sin(q*.81));
   sway=wave*cos(q);
   width*=.97+.22*crest;
   rise=.042*sin(q*1.52+1.6);
   split=.106*cos(q*.78);
   second=.18+.115*crest;
   shift=.17;
 }else if(family==2){
   width*=.93+.15*cos(q*2.1);
   sway=wave*(sin(q*2.4)+.45*sin(17.*h-t*.76));
   rise=.023*cos(q*1.8);
   split=.125*smoothstep(.18,.94,h);
   second=.38*smoothstep(.26,.75,h);
   shift=.1;
 }else if(family==3){
   sway=wave*(sin(.8*q)+.21*cos(t*.43+7.1*y));
   width*=.99+.1*cos(q);
   rise=.033*sin(q*.86);
 }else if(family==4){
   width*=.94+.09*sin(q*.7);
   sway=wave*sin(q*.6);
   rise=.046*sin(q*.74);
   second=.20+.06*sin(q*.82);
   split=.033;
   shift=-.13;
 }else if(family==5){
   float turn=q*1.65+.36*cos(t*.6);
   float pinch=.5+.5*sin(turn);
   width*=.72+.50*pinch;
   sway=wave*cos(turn);
   rise=.041*sin(turn);
   second=.44*(1.-pinch);
   split=.06*sin(turn);
   shift=-.11;
 }else{
   sway=wave*(sin(q*1.35)+.21*cos(q*.85));
   width*=.9+.10*cos(q);
   second=.68+.14*sin(q*1.35+1.1);
   split=.033*sin(q*.72);
   rise=.017*cos(q*1.35);
   shift=.145;
 }
 float lateral=stem*(sway+.011*sin(q*.72+weave*2.))+h*lean;
 float scale=mix(1.,width,strength);
 float px=(x-lateral*strength)/scale;
 float py=y+envelope*rise*strength;
 float a=sampleFilm(px,py);
 if(second>0.){
   float bx=-(x+strength*(lateral*.82+split*stem))/(scale*.85);
   float by=y+envelope*(shift-.5*rise);
   float b=sampleFilm(bx,by);
   a+=strength*second*(1.-a)*b;
 }
 float v=clamp(a*(1.+strength*weight),0.,1.);
 v*=1.-strength*smoothstep(.425,.5,abs(x));
 gl_FragColor=vec4(vec3(v),1.);
}`;
function programFor(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,depth:false,antialias:false,powerPreference:'low-power'});
 if(!gl)return null;
 const program=gl.createProgram();
 for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,code);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const coord=gl.getAttribLocation(program,'p');
 gl.enableVertexAttribArray(coord);gl.vertexAttribPointer(coord,2,gl.FLOAT,false,0,0);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
 for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
 const u=name=>gl.getUniformLocation(program,name);
 const motion=u('motion'),detail=u('detail'),family=u('family');
 gl.uniform1i(u('film'),0);
 let last=-1;
 return (video,id,t,power,phase,weave,width,wave,lean,gain)=>{
  if(gl.isContextLost())return false;
  const density=Math.min(2,window.devicePixelRatio||1);
  const h=Math.min(1920,Math.round(canvas.clientHeight*density)),w=Math.min(1490,Math.round(canvas.clientWidth*density));
  if(!w||!h)return false;
  if(h!==canvas.height||w!==canvas.width){canvas.height=h;canvas.width=w;gl.viewport(0,0,w,h)}
  if(video.currentTime!==last){
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
   last=video.currentTime;
  }
  gl.uniform1i(family,id);
  gl.uniform4f(motion,t,power,phase,weave);
  gl.uniform4f(detail,width,wave,lean,gain);
  gl.drawArrays(gl.TRIANGLES,0,3);
  return true;
 }
}
const smooth=x=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u)};
// Raster path for projectors and browsers without WebGL. Decode once,
// resample each horizontal line along the same two curved flow paths.
function rasterFor(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)return null;
 const source=document.createElement('canvas'),other=document.createElement('canvas');
 const src=source.getContext('2d',{alpha:false}),echo=other.getContext('2d',{alpha:false});
 const {sin,cos,pow,PI,round,min,max}=Math;
 return (video,id,t,amount,phase,weave,width,wave,lean,gain)=>{
  const density=min(1.5,window.devicePixelRatio||1);
  const height=min(1080,round(canvas.clientHeight*density));
  const w=min(800,round(canvas.clientWidth*density));
  if(!height||!w)return false;
  if(height!==canvas.height||w!==canvas.width){
   for(const layer of [canvas,source,other]){layer.height=height;layer.width=w}
   echo.setTransform(-1,0,0,1,w,0);
  }
  src.drawImage(video,0,0,w,height);
  ctx.fillRect(0,0,w,height);
  const dual=id!==3&&amount>.001;
  if(dual)echo.fillRect(0,0,w,height);
  for(let row=0;row<height;row++){
   const y=(row+.5)/height,h=1-y,q=t-6.8*h+phase;
   const stem=smooth(h/.69),envelope=sin(PI*y);
   let size=width,sway=0,rise=0,second=0,split=0,shift=0;
   if(id===0){
    const surge=pow(.5+.5*sin(q*1.43),3);
    sway=wave*(.61*sin(q*1.67)+.24*sin(q*2.77+1.2));size*=.80+.22*surge;
    split=.05+.17*surge;second=.27+.34*surge;rise=.035*cos(q);shift=.07;
   }else if(id===1){
    const crest=sin(1.52*q+.6*sin(q*.81));
    sway=wave*cos(q);size*=.97+.22*crest;rise=.042*sin(q*1.52+1.6);
    split=.106*cos(q*.78);second=.18+.115*crest;shift=.17;
   }else if(id===2){
    size*=.93+.15*cos(q*2.1);sway=wave*(sin(q*2.4)+.45*sin(17*h-t*.76));
    rise=.023*cos(q*1.8);split=.125*smooth((h-.18)/.76);second=.38*smooth((h-.26)/.49);shift=.1;
   }else if(id===3){
    sway=wave*(sin(.8*q)+.21*cos(t*.43+7.1*y));size*=.99+.1*cos(q);rise=.033*sin(q*.86);
   }else if(id===4){
    size*=.94+.09*sin(q*.7);sway=wave*sin(q*.6);rise=.046*sin(q*.74);
    second=.20+.06*sin(q*.82);split=.033;shift=-.13;
   }else if(id===5){
    const turn=q*1.65+.36*cos(t*.6),pinch=.5+.5*sin(turn);
    size*=.72+.50*pinch;sway=wave*cos(turn);rise=.041*sin(turn);
    second=.44*(1-pinch);split=.06*sin(turn);shift=-.11;
   }else{
    sway=wave*(sin(q*1.35)+.21*cos(q*.85));size*=.9+.1*cos(q);
    second=.68+.14*sin(q*1.35+1.1);split=.033*sin(q*.72);
    rise=.017*cos(q*1.35);shift=.145;
   }
   const lateral=stem*(sway+.011*sin(q*.72+weave*2))+h*lean;
   const scale=1+(size-1)*amount;
   const r=round(max(0,min(height-1,row+envelope*height*rise*amount)));
   ctx.drawImage(source,0,r,w,1,((1-scale)*.5+lateral*amount)*w,row,w*scale,1);
   if(dual&&second>0){
    const ry=round(max(0,min(height-1,row+envelope*height*(shift-.5*rise))));
    echo.globalAlpha=second*amount;
    echo.drawImage(source,0,ry,w,1,((1-scale*.85)*.5+amount*(lateral*.82+split*stem))*w,row,w*scale*.85,1);
   }
  }
  if(dual){
   echo.globalAlpha=1;
   ctx.globalCompositeOperation='screen';ctx.drawImage(other,0,0);
   ctx.globalCompositeOperation='source-over';
  }
  return true;
 };
}

class Flow{
 constructor(video,screen){
  this.video=video;this.screen=screen;this.wrap=video.parentElement;
  video.muted=true;video.defaultPlaybackRate=video.playbackRate=ambient;
  this.rate=ambient;this.profile=null;
  screen.addEventListener('webglcontextlost',e=>{e.preventDefault();this.draw=null;this.wrap.classList.remove('render')});
  screen.addEventListener('webglcontextrestored',()=>{this.draw=undefined});
  this.resume();
 }
 resume(){
  if(this.video.paused&&!document.hidden)this.video.play().catch(()=>{});
 }
 respond(id,ink){
  this.reset();
  if(this.draw===undefined){
   try{this.draw=programFor(this.screen)}catch{this.draw=null}
   if(!this.draw){
    try{this.draw=rasterFor(this.screen)}catch{this.draw=null}
   }
  }
  this.profile={id,phase:((ink.seed>>>0)%1009)*.006227,span:ink.spread-.58,bias:ink.bias,fill:ink.density-.48};
  this.resume();
 }
 frame(seconds){
  if(!this.profile)return;
  const {id,phase,span,bias,fill}=this.profile;
  const [speed,width,drift,pulse,frequency]=profiles[id];
  const amount=smooth(seconds/1.45)*smooth((30-seconds)/2.25);
  const t=seconds*frequency*(1+.11*fill),weave=.7*Math.sin(.43*t+phase);
  const rate=speed*(1+pulse*Math.sin(t+phase)+.13*fill);
  const target=ambient+(rate-ambient)*amount;
  if(Math.abs(target-this.rate)>.035)this.video.playbackRate=this.rate=target;
  if(this.video.readyState<2)return;
  let rendered=false;
  const wide=width*(1+.165*span);
  if(this.draw){
   try{rendered=this.draw(this.video,id,t,amount,phase,weave,wide,drift,bias*.09,fill*.12)}
   catch{this.draw=null}
  }
  this.wrap.classList.toggle('render',rendered);
  if(rendered)this.video.style.transform='';
  else{
   const tilt=(Math.sin(t+phase)*drift+.06*bias)*amount;
   this.video.style.transform='skewX('+(tilt*30)+'deg) scaleX('+(1+amount*(wide-1+.075*Math.cos(t)))+')';
  }
 }
 reset(){
  this.profile=null;this.video.playbackRate=this.rate=ambient;
  this.wrap.classList.remove('render');this.video.style.transform='';
 }
}
window.Mist={Flow,profiles};
})();
