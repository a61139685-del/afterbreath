/* The muted film keeps playing in the background. Both renderers consume
   the same rising field of positions, widths, source heights and opacity. */
(()=>{
'use strict';
const {profile,velocity,divisions,build,smooth,blend}=InkFlow;
const {min,max,round,floor}=Math,ambient=.82;
const vertex=`
attribute vec2 p;
attribute vec4 sampleAt;
attribute vec2 intensity;
varying vec4 layer;
varying vec2 gain;
void main(){
 gl_Position=vec4(p,0.,1.);
 layer=sampleAt;
 gain=intensity;
}`;
const fragment=`
precision mediump float;
varying vec4 layer;
varying vec2 gain;
uniform sampler2D film;
float smoke(vec2 p){
 float fade=smoothstep(0.,.035,min(p.x,1.-p.x));
 return texture2D(film,clamp(p,vec2(0.),vec2(1.))).r*fade;
}
void main(){
 float a=smoke(layer.xy)*gain.x;
 float b=smoke(layer.zw)*gain.y;
 gl_FragColor=vec4(vec3(a+(1.-a)*b),1.);
}`;
function mesh(rows,vertices){
 let n=0;
 for(let i=0;i<=divisions;i++){
  const k=i*8;
  for(let side=0;side<=1;side++){
   vertices[n++]=2*side-1;
   vertices[n++]=1-2*i/divisions;
   vertices[n++]=.5+(side-rows[k])/rows[k+1];
   vertices[n++]=rows[k+2];
   vertices[n++]=.5-(side-rows[k+4])/rows[k+5];
   vertices[n++]=rows[k+6];
   vertices[n++]=rows[k+3];
   vertices[n++]=rows[k+7];
  }
 }
 return vertices;
}
function programFor(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,depth:false,antialias:false,powerPreference:'low-power'});
 if(!gl)return null;
 const program=gl.createProgram();
 for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,code);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const vertices=new Float32Array((divisions+1)*16);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
 for(const [name,count,offset] of [['p',2,0],['sampleAt',4,8],['intensity',2,24]]){
  const loc=gl.getAttribLocation(program,name);
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,count,gl.FLOAT,false,32,offset);
 }
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
 for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
 gl.uniform1i(gl.getUniformLocation(program,'film'),0);
 let last=-1;
 return (video,rows)=>{
  if(gl.isContextLost())return false;
  const density=min(2,window.devicePixelRatio||1);
  const h=min(1920,round(canvas.clientHeight*density)),w=min(1490,round(canvas.clientWidth*density));
  if(!w||!h)return false;
  if(h!==canvas.height||w!==canvas.width){canvas.height=h;canvas.width=w;gl.viewport(0,0,w,h)}
  if(video.currentTime!==last){
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
   last=video.currentTime;
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,mesh(rows,vertices));
  gl.drawArrays(gl.TRIANGLE_STRIP,0,2*(divisions+1));
  return true;
 };
}
function rasterFor(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)return null;
 const source=document.createElement('canvas'),other=document.createElement('canvas');
 const src=source.getContext('2d',{alpha:false}),echo=other.getContext('2d',{alpha:false});
 const section=new Float32Array(8);
 return (video,rows)=>{
  const density=min(1.5,window.devicePixelRatio||1);
  const h=min(1080,round(canvas.clientHeight*density)),w=min(800,round(canvas.clientWidth*density));
  if(!h||!w)return false;
  if(h!==canvas.height||w!==canvas.width){
   for(const layer of [canvas,source,other]){layer.height=h;layer.width=w}
   echo.setTransform(-1,0,0,1,w,0);
  }
  src.drawImage(video,0,0,w,h);
  ctx.fillRect(0,0,w,h);echo.fillRect(0,0,w,h);
  for(let y=0;y<h;y++){
   const r=(y+.5)/h*divisions,k=floor(r)*8,frac=r-floor(r);
   for(let s=0;s<8;s++)section[s]=rows[k+s]*(1-frac)+rows[k+s+8]*frac;
   const a=min(h-1,max(0,section[2]*h-.5));
   ctx.globalAlpha=section[3];
   ctx.drawImage(source,0,a,w,1,(section[0]-.5*section[1])*w,y,w*section[1],1);
   if(section[7]>.003){
    const b=min(h-1,max(0,section[6]*h-.5));
    echo.globalAlpha=section[7];
    echo.drawImage(source,0,b,w,1,(1-section[4]-.5*section[5])*w,y,w*section[5],1);
   }
  }
  echo.globalAlpha=ctx.globalAlpha=1;
  ctx.globalCompositeOperation='screen';ctx.drawImage(other,0,0);
  ctx.globalCompositeOperation='source-over';
  return true;
 };
}
class Flow{
 constructor(video,screen){
  this.video=video;this.screen=screen;this.wrap=video.parentElement;
  video.muted=true;video.defaultPlaybackRate=video.playbackRate=ambient;
  this.rate=ambient;this.profile=null;
  this.rows=new Float32Array((divisions+1)*8);
  screen.addEventListener('webglcontextlost',e=>{e.preventDefault();this.draw=null;this.wrap.classList.remove('render')});
  screen.addEventListener('webglcontextrestored',()=>{this.draw=undefined});
  this.resume();
 }
 resume(){
  if(this.video.paused&&!document.hidden)this.video.play().catch(()=>{});
 }
 respond(id,ink,continueReading=false){
  if(this.draw===undefined){
   try{this.draw=programFor(this.screen)}catch{this.draw=null}
   if(!this.draw){try{this.draw=rasterFor(this.screen)}catch{this.draw=null}}
  }
  if(!continueReading||!this.profile){
   this.clock=0;this.cursor=0;this.level=0;this.current=ink;
  }
  this.input=ink;this.profile=profile(id,ink);
  this.resume();
 }
 // The second clock is integrated, so changing letter size during a reading
 // modifies speed without teleporting the sampled handwriting along the stream.
 tick(delta,target){
  if(!this.profile)return;
  const dt=min(.12,max(.001,delta));
  this.current=blend(this.current,this.input,1-Math.exp(-dt/.16));
  const p=profile(this.profile.id,this.current);
  this.clock+=dt*p.tempo;this.cursor+=dt*p.advance;
  this.level+= (target-this.level)*(1-Math.exp(-dt/(target > this.level ? .22 : .32)));
  const amount=smooth(this.level);
  const speed=ambient+(velocity(p,this.clock)-ambient)*amount;
  if(Math.abs(speed-this.rate)>.024)this.video.playbackRate=this.rate=speed;
  if(this.video.readyState<2)return;
  let rendered=false;
  if(this.draw){
   const rows=build(this.rows,p,this.clock,this.cursor,amount);
   try{rendered=this.draw(this.video,rows)}catch{this.draw=null}
  }
  this.wrap.classList.toggle('render',rendered);
  if(rendered)this.video.style.transform='';
  else{
   const tilt=(Math.sin(this.clock+p.phase)*p.sway+p.inclination)*amount;
   this.video.style.transform='skewX('+(tilt*30)+'deg) scaleX('+(1+amount*(p.breadth-1+.075*Math.cos(this.clock)))+')';
  }
 }
 reset(){
  this.profile=this.current=this.input=null;this.level=0;
  this.video.playbackRate=this.rate=ambient;
  this.wrap.classList.remove('render');this.video.style.transform='';
 }
}
window.Mist={Flow,mesh};
})();
