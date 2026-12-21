(()=>{
'use strict';
const $=id=>document.getElementById(id),cam=$('camera'),view=$('view'),button=$('start');
const capture=view.getContext('2d',{willReadFrequently:true}),flow=new Mist.Flow($('smoke'),$('lens'));
let mode='home',attempt=0,stream=null,cameras=[],device='',scanner,token,previous,last,seen;
let rearm=false,emptySince=null,calibration=[],calibrating=false,lock=null,frame,prior=0,elapsed=0;
const live=new URLSearchParams(window.location?.search||'').get('live')==='1';
const demos=new Uint8Array(7);
let reading=false,worker=null,busy=false,generation=0,hits=0;
const recent=[],W=640,H=384;
view.width=W;view.height=H;
// Never queue camera frames. Older devices skip a sample while the last
// image is being analysed, leaving the animation thread free.
function stopWorker(){
 worker?.terminate();worker=null;busy=false;
}
function startWorker(){
 if(typeof Worker==='undefined')return;
 try{
  const current=new Worker('ink.js?v=9');worker=current;
  current.onmessage=({data})=>{
   if(current!==worker)return;
   busy=false;
   if(data.generation===generation&&mode==='scan'&&!document.hidden)accept(data.result,data.time);
  };
  current.onerror=current.onmessageerror=()=>{if(worker===current)stopWorker()};
 }catch{stopWorker()}
}
const names={home:'開啟相機辨識',pending:'取消相機請求',scan:'關閉相機',play:'重新辨識',error:'重試相機'};
function progress(ratio){
 $('progress').setAttribute('stroke-dashoffset',String(1-Math.max(0,Math.min(1,ratio))));
}
function clearSample(){
 generation++;hits=0;recent.length=0;previous=null;emptySince=null;token=null;progress(0);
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
 attempt++;clearInterval(scanner);stopWorker();
 if(stream)stream.getTracks().forEach(track=>{track.onended=null;track.stop()});
 stream=null;cam.srcObject=null;capture.clearRect(0,0,W,H);
}
function home(error=false){
 cancelAnimationFrame(frame);reading=false;flow.reset();clearCamera();setMode(error?'error':'home');
 if(lock){lock.release().catch(()=>{});lock=null}
}
async function start(selected=device){
 cancelAnimationFrame(frame);reading=false;flow.reset();clearCamera();setMode('pending');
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
  setMode('scan');startWorker();scanner=setInterval(scan,100);wake();
  try{
   const list=await navigator.mediaDevices.enumerateDevices();
   if(key===attempt)cameras=list.filter(v=>v.kind==='videoinput'&&v.deviceId).map(v=>v.deviceId);
  }catch{}
 }catch{if(key===attempt)home(true)}
}
function scan(){
 if(mode!=='scan'||document.hidden||busy||cam.readyState<2||!cam.videoWidth||!cam.videoHeight)return;
 const now=performance.now(),w=cam.videoWidth,h=cam.videoHeight;
 if(token===cam.currentTime)return;
 token=cam.currentTime;
 const scale=Math.min(w/W,h/H)*.78;
 capture.drawImage(cam,(w-W*scale)/2,(h-H*scale)/2,W*scale,H*scale,0,0,W,H);
 const image=capture.getImageData(0,0,W,H);
 if(worker){
  busy=true;
  try{
   worker.postMessage({image,calibration,generation,time:now},[image.data.buffer]);
   return;
  }catch{stopWorker()}
 }
 accept(inkTest.inspect(image,calibration),now);
}
function accept(result,now){
 if(rearm&&!calibrating){
  if(result.code!=='ink'){emptySince??=now;if(now-emptySince>=450)rearm=false}else emptySince=null;
  if(rearm)return;
 }
 if(result.code!=='ink'||(calibrating&&result.neutral)){
  if(previous&&now-last<=350)return;
  previous=null;hits=0;recent.length=0;progress(0);
  document.body.removeAttribute('data-lock');return;
 }
 const changed=!previous||now-last>350||
  Math.abs(previous.bias-result.bias)>.38||Math.abs(previous.level-result.level)>.44||
  Math.abs(previous.size-result.size)>.32;
 if(changed){seen=now;hits=0;recent.length=0}
 // Vote over recent frames to avoid restarting when a pen lands on a
 // colour boundary. A momentary miss cannot complete the scan by itself.
 recent.push(result.id);
 if(recent.length>5)recent.shift();
 let id=result.id;
 if(!changed){
  const counts=new Uint8Array(7);
  for(const c of recent)counts[c]++;
  id=previous.id;
  for(const c of recent)if(counts[c]>counts[id])id=c;
 }
 previous=InkFlow.blend(changed?null:previous,{...result,id},.50);
 last=now;hits++;
 const fraction=Math.min(1,(now-seen)/750,(hits-1)/4);
 document.body.setAttribute('data-lock','');progress(live&&!calibrating?1:fraction);
 if(calibrating)return;
 // Start responding on the second consistent reading. Keep the clock moving
 // through the automatic handoff to the 30-second exhibition sequence.
 if(!changed){
  flow.respond(previous.id,previous,true);
  if(!reading){reading=true;prior=0;frame=requestAnimationFrame(animate)}
 }
 if(!live&&fraction===1)play(previous.id,previous,true);
}
function animate(ms){
 if(mode!=='play'&&mode!=='scan')return;
 if(!document.hidden){
  if(prior&&ms-prior<1000/48){frame=requestAnimationFrame(animate);return}
  const dt=prior?(ms-prior)/1000:0;prior=ms;
  if(mode==='scan'){
   const valid=!!previous&&!calibrating&&ms-last<380;
   flow.tick(dt,valid?(live?1:.84):0);
   if(!valid&&flow.level<.015){flow.reset();reading=false;prior=0;return}
  }else{
   elapsed+=dt;
   if(elapsed>=30){finish();return}
   flow.tick(dt,InkFlow.smooth((30-elapsed)/2.75));progress(1-elapsed/30);
  }
 }else prior=0;
 frame=requestAnimationFrame(animate);
}
function play(id,ink,automatic=false){
 if(mode==='pending')return;
 cancelAnimationFrame(frame);
 if(stream)stream.getVideoTracks().forEach(track=>track.enabled=false);
 capture.clearRect(0,0,W,H);setMode('play');
 rearm=automatic;
 flow.respond(id,ink,automatic&&reading);reading=false;elapsed=prior=0;wake();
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
  }else play(id,InkFlow.example(id,demos[id]++));
 }
});
document.addEventListener('visibilitychange',()=>{
 prior=0;clearSample();if(!document.hidden){flow.resume();wake()}
});
window.addEventListener('pageshow',()=>flow.resume());
window.addEventListener('pagehide',()=>home());
})();
