(()=>{
'use strict';
const $=id=>document.getElementById(id),{Smoke,profiles}=Mist;
const cam=$('camera'),modal=$('modal'),stage=$('stage'),view=$('view'),capture=view.getContext('2d',{willReadFrequently:true});
const symbol=(btn,name)=>btn.querySelector('use').setAttribute('href','#'+name);
const button=(id,fn)=>$(id).addEventListener('click',fn);
let mode='home',stream,attempt=0,camIds=[],camId='',scanToken,scanner,previous,seen,last,emptySince,rearm=false,restore=false;
let gentle=true,calibrating=false,recent=null,calibration=[],hideTimer,raf,engine,lock,session=0;
function selectMode(next){
 mode=document.body.dataset.mode=next;
 $('home').hidden=next!=='home';$('reader').hidden=next!=='scan';stage.hidden=next!=='play';
}
button('gentle',()=>{
 gentle=!gentle;$('gentle').setAttribute('aria-checked',String(gentle));symbol($('gentle'),gentle?'soft':'bolt');
});
button('close',()=>modal.close());
modal.addEventListener('click',e=>{
 const r=modal.getBoundingClientRect();
 if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close();
});
function showPicker(error=false){
 previous=null;$('error').hidden=!error;
 if(!modal.open)modal.showModal();
}
button('manual',()=>showPicker());
function tune(on){
 calibrating=on;recent=null;previous=null;
 $('reference').hidden=!on;$('tune').setAttribute('aria-pressed',String(on));
}
button('tune',()=>tune(!calibrating));
profiles.forEach(([name,title,color],i)=>{
 for(const id of ['swatches','picker','reference']){
  const el=document.createElement('button');
  el.style.setProperty('--tone',color);
  el.setAttribute('aria-label',(id==='reference'?'Calibrate ':'Preview ')+name);
  el.append(document.createElement('i'));el.className='swatch';
  if(id==='reference'){
   el.onclick=()=>{
    if(!recent||performance.now()-last>440)return;
    calibration[i]={hue:recent.hue,light:recent.light};
    tune(false);rearm=true;emptySince=null;indicator('tick',color);
   };
  }else{
   el.onpointerenter=()=>document.body.style.setProperty('--pigment',color);
   el.onclick=()=>play(i,{seed:(Math.random()*2147483647)|0,spread:.6,bias:0,density:.66,bands:[.4,.57,.28,.7,.3]},false);
  }
  $(id).append(el);
 }
});
function stopCamera(){
 attempt++;clearInterval(scanner);scanToken=null;
 if(stream)stream.getTracks().forEach(tr=>tr.stop());
 stream=null;cam.srcObject=null;capture.clearRect(0,0,400,240);
}
function home(){
 session++;cancelAnimationFrame(raf);engine=null;stopCamera();tune(false);
 if(modal.open)modal.close();
 selectMode('home');
 if(lock){lock.release().catch(()=>{});lock=null}
}
button('brand',home);button('backHome',home);
function fail(){home();showPicker(true)}
async function wake(){
 if(!navigator.wakeLock||lock||mode==='home'||document.hidden)return;
 try{const current=await navigator.wakeLock.request('screen');
 if(mode==='home'){current.release();return}
 lock=current;current.onrelease=()=>{if(lock===current)lock=null};
 }catch{}
}
function indicator(icon,tone='#e6e2df',fraction=0){
 $('reader').style.setProperty('--accent',tone);
 $('note').classList.toggle('ink',icon==='ink');
 if(icon!=='ink')symbol($('note'),icon);
 $('progress').style.width=(fraction*100)+'%';
}
async function start(device=''){
 stopCamera();const request=attempt;
 if(modal.open)modal.close();
 selectMode('scan');tune(false);$('idle').hidden=false;indicator('cam');
 $('switch').hidden=true;rearm=false;emptySince=null;wake();
 if(!navigator.mediaDevices?.getUserMedia)return fail();
 try{
  const options={width:{ideal:1280},height:{ideal:720},...(device?{deviceId:{exact:device}}:{facingMode:{ideal:'user'}})};
  const media=await navigator.mediaDevices.getUserMedia({video:options,audio:false});
  if(request!==attempt){media.getTracks().forEach(t=>t.stop());return}
  stream=media;cam.srcObject=media;
  const track=media.getVideoTracks()[0];
  track.onended=()=>{if(request===attempt)fail()};
  const settings=track.getSettings();camId=settings.deviceId;view.classList.toggle('mirror',settings.facingMode!=='environment');
  await cam.play();if(request!==attempt)return;
  $('idle').hidden=true;scanner=setInterval(scan,100);
  try{
   const devices=await navigator.mediaDevices.enumerateDevices();
   if(request===attempt){camIds=devices.filter(d=>d.kind==='videoinput'&&d.deviceId).map(d=>d.deviceId);$('switch').hidden=camIds.length<2}
  }catch{}
 }catch{if(request===attempt)fail()}
}
for(const id of ['start','card','again'])button(id,()=>start());
button('switch',()=>{calibration=[];start(camIds[(camIds.indexOf(camId)+1)%camIds.length])});
function scan(){
 if(mode!=='scan'||document.hidden||modal.open||cam.readyState<2||!cam.videoWidth){previous=null;return}
 const now=performance.now(),w=cam.videoWidth,h=cam.videoHeight;
 const token=cam.currentTime;
 if(token===scanToken)return;
 scanToken=token;
 const scale=Math.min(w/400,h/240)*.78;
 capture.drawImage(cam,(w-400*scale)/2,(h-240*scale)/2,400*scale,240*scale,0,0,400,240);
 const result=inkTest.inspect(capture.getImageData(0,0,400,240),calibration);
 if(rearm&&!calibrating){
  if(result.code!=='ink'){emptySince??=now;if(now-emptySince>650)rearm=false}else emptySince=null;
  if(rearm){indicator('outside');return}
 }
 if(result.code!=='ink'){
  previous=recent=null;
  indicator(result.code==='mixed'?'palette':result.code==='blank'?'drop':'expand');return;
 }
 if(!previous||previous.id!==result.id||now-last>360||Math.abs(previous.bias-result.bias)>.23)seen=now;
 recent=previous=result;last=now;
 const fraction=Math.min(1,(now-seen)/1300);
 indicator('ink',profiles[result.id][2],calibrating?0:fraction);
 if(fraction===1&&!calibrating)play(result.id,result,true);
}
function awake(){
 stage.classList.add('awake');clearTimeout(hideTimer);hideTimer=setTimeout(()=>stage.classList.remove('awake'),1950);
}
stage.addEventListener('pointermove',awake);
stage.addEventListener('pointerdown',awake);
function play(id,ink,auto){
 if(mode==='play')return;
 restore=mode==='scan'&&!!stream;
 if(modal.open)modal.close();
 const key=++session;
 rearm=auto;emptySince=null;tune(false);indicator('cam');
 if(stream)stream.getVideoTracks().forEach(tr=>tr.enabled=false);
 capture.clearRect(0,0,400,240);
 selectMode('play');wake();stage.classList.remove('awake');if(!auto)awake();
 engine=new Smoke($('film'),id,ink);
 let prev=0,t=0;
 function frame(ms){
  if(key!==session)return;
  if(!document.hidden){
   if(prev&&ms-prev<30){raf=requestAnimationFrame(frame);return}
   t+=prev?(ms-prev)/1000:0;prev=ms;
   if(t>=30){finish();return}
   engine.frame(t,gentle);
  }else prev=0;
  raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
}
function finish(){
 session++;cancelAnimationFrame(raf);engine=null;
 if(restore&&stream){
  stream.getVideoTracks().forEach(tr=>tr.enabled=true);
  selectMode('scan');emptySince=null;cam.play().catch(()=>{if(mode==='scan')fail()});
 }else home();
}
button('end',finish);
async function full(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{$('full').hidden=true}
}
button('full',full);
$('full').hidden=!document.fullscreenEnabled;
document.addEventListener('fullscreenchange',()=>symbol($('full'),document.fullscreenElement?'shrink':'expand'));
document.addEventListener('keydown',e=>{
 if(modal.open||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
 if(e.key==='Escape'){if(mode==='play')finish();else home()}
 else if(e.key.toLowerCase()==='f')full();
 else if(e.key.toLowerCase()==='r'&&mode==='play')finish();
 else if(e.key.toLowerCase()==='c'&&mode==='home')start();
 else if(e.key.toLowerCase()==='k'&&mode==='scan')tune(!calibrating);
 else if(/^[1-7]$/.test(e.key)&&mode!=='play')$(calibrating?'reference':'swatches').children[Number(e.key)-1].click();
});
document.addEventListener('visibilitychange',()=>{previous=null;if(!document.hidden)wake()});
window.addEventListener('pagehide',home);
// Sparse drifting ash on the title screen
const dust=$('dust'),dc=dust.getContext('2d'),ash=Array.from({length:295},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
function fit(){dust.width=innerWidth;dust.height=innerHeight}
fit();window.addEventListener('resize',fit);
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
function drift(t){
 if(mode!=='play'&&!document.hidden){
  const w=dust.width,h=dust.height;
  dc.clearRect(0,0,w,h);
  for(const [a,b,c,d] of ash){
   let x=w*(.11+.97*a)+Math.sin(t*.00022+b*7)*14,y=h*((b+2-t*.000016*(.14+d))%1+1)%h;
   const radius=.27+1.07*c**4;
   dc.fillStyle='rgba(229,217,213,'+(.09+.42*c*c)*(.76+.24*Math.sin(d*10+t*.001))+')';
   dc.beginPath();dc.arc(x,y,radius,0,Math.PI*2);dc.fill();
  }
 }
}
drift(0);if(!still)setInterval(()=>drift(performance.now()),55);
})();
