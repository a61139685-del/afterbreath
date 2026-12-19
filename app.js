(()=>{
'use strict';
const $=id=>document.getElementById(id),cam=$('camera'),view=$('view'),button=$('start');
const capture=view.getContext('2d',{willReadFrequently:true}),flow=new Mist.Flow($('smoke'),$('lens'));
let mode='home',attempt=0,stream=null,cameras=[],device='',scanner,token,previous,last,seen;
let rearm=false,emptySince=null,calibration=[],calibrating=false,lock=null,frame,prior=0,elapsed=0;
const names={home:'開啟相機辨識',pending:'取消相機請求',scan:'關閉相機',play:'重新辨識',error:'重試相機'};
function progress(ratio){
 $('progress').setAttribute('stroke-dashoffset',String(1-Math.max(0,Math.min(1,ratio))));
}
function clearSample(){
 previous=null;emptySince=null;token=null;progress(0);
 document.body.removeAttribute('data-lock');
}
function setMode(next){
 clearSample();mode=document.body.dataset.mode=next;
 button.setAttribute('aria-label',names[next]);
 calibrating=false;document.body.removeAttribute('data-calibrate');
}
async function wake(){
 if(!navigator.wakeLock||lock||document.hidden||!['scan','play'].includes(mode))return;
 try{
  const next=await navigator.wakeLock.request('screen');
  if(lock||!['scan','play'].includes(mode)){next.release();return}
  lock=next;next.onrelease=()=>{if(lock===next)lock=null};
 }catch{}
}
function clearCamera(){
 attempt++;clearInterval(scanner);
 if(stream)stream.getTracks().forEach(track=>{track.onended=null;track.stop()});
 stream=null;cam.srcObject=null;capture.clearRect(0,0,400,240);
}
function home(error=false){
 cancelAnimationFrame(frame);flow.reset();clearCamera();setMode(error?'error':'home');
 if(lock){lock.release().catch(()=>{});lock=null}
}
async function start(selected=device){
 clearCamera();setMode('pending');
 const key=attempt;
 rearm=false;
 if(!navigator.mediaDevices?.getUserMedia)return home(true);
 try{
  const video={width:{ideal:1280},height:{ideal:720},...(selected?{deviceId:{ideal:selected}}:{facingMode:{ideal:'user'}})};
  const media=await navigator.mediaDevices.getUserMedia({video,audio:false});
  if(key!==attempt){media.getTracks().forEach(t=>t.stop());return}
  stream=media;cam.srcObject=media;
  const track=media.getVideoTracks()[0],settings=track.getSettings();
  track.onended=()=>{if(key===attempt)home(true)};
  if(device&&device!==settings.deviceId)calibration=[];
  device=settings.deviceId||'';
  view.classList.toggle('mirror',settings.facingMode!=='environment');
  await cam.play();
  if(key!==attempt)return;
  setMode('scan');scanner=setInterval(scan,100);wake();
  try{
   const list=await navigator.mediaDevices.enumerateDevices();
   if(key===attempt)cameras=list.filter(v=>v.kind==='videoinput'&&v.deviceId).map(v=>v.deviceId);
  }catch{}
 }catch{if(key===attempt)home(true)}
}
function scan(){
 if(mode!=='scan'||document.hidden||cam.readyState<2||!cam.videoWidth)return;
 const now=performance.now(),w=cam.videoWidth,h=cam.videoHeight;
 if(token===cam.currentTime)return;
 token=cam.currentTime;
 const scale=Math.min(w/400,h/240)*.78;
 capture.drawImage(cam,(w-400*scale)/2,(h-240*scale)/2,400*scale,240*scale,0,0,400,240);
 const result=inkTest.inspect(capture.getImageData(0,0,400,240),calibration);
 if(rearm&&!calibrating){
  if(result.code!=='ink'){emptySince??=now;if(now-emptySince>650)rearm=false}else emptySince=null;
  if(rearm)return;
 }
 if(result.code!=='ink'){
  previous=null;progress(0);document.body.removeAttribute('data-lock');return;
 }
 if(!previous||previous.id!==result.id||now-last>360||Math.abs(previous.bias-result.bias)>.23)seen=now;
 previous=result;last=now;
 const fraction=Math.min(1,(now-seen)/1300);
 document.body.setAttribute('data-lock','');progress(fraction);
 if(fraction===1&&!calibrating)play(result.id,result,true);
}
function animate(ms){
 if(mode!=='play')return;
 if(!document.hidden){
  if(prior&&ms-prior<1000/48){frame=requestAnimationFrame(animate);return}
  if(prior)elapsed+=(ms-prior)/1000;
  prior=ms;
  if(elapsed>=30){finish();return}
  flow.frame(elapsed);progress(1-elapsed/30);
 }else prior=0;
 frame=requestAnimationFrame(animate);
}
function play(id,ink,automatic=false){
 if(mode==='pending')return;
 cancelAnimationFrame(frame);
 if(stream)stream.getVideoTracks().forEach(track=>track.enabled=false);
 capture.clearRect(0,0,400,240);setMode('play');
 rearm=automatic;
 flow.respond(id,ink);elapsed=prior=0;wake();
 frame=requestAnimationFrame(animate);
}
function finish(rescan=false){
 cancelAnimationFrame(frame);flow.reset();
 if(stream){
  stream.getVideoTracks().forEach(t=>t.enabled=true);
  if(rescan)rearm=false;
  setMode('scan');
  cam.play().catch(()=>{if(mode==='scan')home(true)});
 }else if(rescan)return start();
 else home();
}
function action(){
 flow.resume();
 if(mode==='scan'||mode==='pending')home();
 else if(mode==='play')return finish(true);
 else return start();
}
button.addEventListener('click',action);
document.addEventListener('pointerdown',()=>flow.resume(),{passive:true});
document.addEventListener('keydown',e=>{
 if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 const key=e.key.toLowerCase();flow.resume();
 if(key==='escape')home();
 else if(key==='f'){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else if(document.fullscreenEnabled)document.documentElement.requestFullscreen().catch(()=>{});
 }else if(key==='r'&&mode==='play')finish();
 else if(key==='c'){
  if(mode==='scan'&&cameras.length>1)start(cameras[(cameras.indexOf(device)+1)%cameras.length]);
  else if(mode!=='scan'&&mode!=='pending')action();
 }else if(key==='k'&&mode==='scan'){
  calibrating=!calibrating;clearSample();document.body.toggleAttribute('data-calibrate',calibrating);
 }else if(/^[1-7]$/.test(key)){
  const id=Number(key)-1;
  if(calibrating){
   if(!previous||performance.now()-last>440||last-seen<500)return;
   calibration[id]={hue:previous.hue,light:previous.light};rearm=true;setMode('scan');
  }else play(id,{seed:Math.random()*2147483647|0,bias:0,spread:.58,density:.48});
 }
});
document.addEventListener('visibilitychange',()=>{
 prior=0;clearSample();if(!document.hidden){flow.resume();wake()}
});
window.addEventListener('pageshow',()=>flow.resume());
window.addEventListener('pagehide',()=>home());
})();
