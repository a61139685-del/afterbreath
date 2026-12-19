(()=>{
'use strict';
const $=id=>document.getElementById(id),{Smoke,profiles}=Mist;
let mode='home',stream,attempt=0,camIds=[],camId='',scanToken,scanner,previous,seen,last,emptySince,rearm=false,restore=false;
let gentle=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cam=$('camera'),modal=$('modal'),stage=$('stage'),view=$('view'),capture=view.getContext('2d',{willReadFrequently:true});
const symbol=(btn,name)=>btn.querySelector('use').setAttribute('href','#'+name);
const button=(id,fn)=>$(id).addEventListener('click',fn);
const selectMode=next=>{
 mode=document.body.dataset.mode=next;
 $('home').hidden=next!=='home';$('reader').hidden=next!=='scan';stage.hidden=next!=='play';
};
let toastTimer,hideTimer,raf,engine,lock,session=0;
function toast(text){
 $('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('toast').hidden=true,2900);
}
function dialog(id,title){
 previous=null;
 for(const key of ['description','picker','error'])$(key).hidden=key!==id;
 $('dialogTitle').textContent=title;
 if(!modal.open)modal.showModal();
}
function gentleMode(){
 $('gentle').setAttribute('aria-checked',String(gentle));
}
gentleMode();
button('gentle',()=>{gentle=!gentle;gentleMode()});
button('close',()=>modal.close());
button('about',()=>dialog('description','關於《殘息》'));
modal.addEventListener('click',e=>{
 const r=modal.getBoundingClientRect();
 if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close();
});
const picker=()=>dialog('picker',mode==='scan'?'選擇筆色':'選一種煙霧預覽');
['preview','fallback','manual'].forEach(id=>button(id,picker));
profiles.forEach(([name,title,color],i)=>{
 for(const id of ['swatches','picker']){
  const el=document.createElement('button');
  el.style.setProperty('--tone',color);
  el.setAttribute('aria-label','預覽'+name+'色煙霧 · '+title);el.title=name+' · '+title;
  el.append(document.createElement('i'));
  if(id==='picker')el.append(name+' · '+title);else el.className='swatch';
  el.onclick=()=>play(i,{seed:(Math.random()*2147483647)|0,spread:.6,bias:0,density:.66,bands:[.4,.57,.28,.7,.3]},false);
  $(id).append(el);
 }
});
function stopCamera(){
 attempt++;clearInterval(scanner);scanToken=null;
 if(stream)stream.getTracks().forEach(tr=>tr.stop());
 stream=null;cam.srcObject=null;capture.clearRect(0,0,400,240);
}
function home(){
 session++;cancelAnimationFrame(raf);engine=null;stopCamera();
 if(modal.open)modal.close();
 selectMode('home');$('start').disabled=false;
 if(lock){lock.release().catch(()=>{});lock=null}
}
button('brand',home);button('backHome',home);
function fail(message){
 home();$('reason').textContent=message;dialog('error','鏡頭暫時無法使用');
}
async function wake(){
 if(!navigator.wakeLock||lock||mode==='home'||document.hidden)return;
 try{const current=await navigator.wakeLock.request('screen');
 if(mode==='home'){current.release();return}
 lock=current;current.onrelease=()=>{if(lock===current)lock=null};
 }catch{}
}
const clearProgress=()=>{
 previous=null;$('progress').style.width='0%';$('reader').style.removeProperty('--accent');
};
async function start(device=''){
 stopCamera();const request=attempt;
 if(modal.open)modal.close();
 selectMode('scan');$('idle').hidden=false;clearProgress();$('note').textContent='請允許使用鏡頭';
 $('switch').hidden=true;rearm=false;emptySince=null;wake();
 if(!navigator.mediaDevices?.getUserMedia)return fail('請在瀏覽器中開啟 HTTPS 網址，或手動選色體驗。');
 try{
  const options={width:{ideal:1280},height:{ideal:720},...(device?{deviceId:{exact:device}}:{facingMode:{ideal:'user'}})};
  const media=await navigator.mediaDevices.getUserMedia({video:options,audio:false});
  if(request!==attempt){media.getTracks().forEach(t=>t.stop());return}
  stream=media;cam.srcObject=media;
  const track=media.getVideoTracks()[0];
  track.onended=()=>{if(request===attempt)fail('鏡頭已中斷，請確認連線後重試。')};
  const settings=track.getSettings();camId=settings.deviceId;view.classList.toggle('mirror',settings.facingMode!=='environment');
  await cam.play();
  if(request!==attempt)return;
  $('idle').hidden=true;scanner=setInterval(scan,100);
  try{
   const devices=await navigator.mediaDevices.enumerateDevices();
   if(request===attempt){camIds=devices.filter(d=>d.kind==='videoinput'&&d.deviceId).map(d=>d.deviceId);$('switch').hidden=camIds.length<2}
  }catch{}
 }catch(e){
  if(request!==attempt)return;
  const reasons={NotAllowedError:'請在瀏覽器的網站設定允許鏡頭權限，再按重試。也可以手動選色。',NotFoundError:'找不到鏡頭，請接上鏡頭或手動選色。',NotReadableError:'鏡頭可能正由其他程式使用，請關閉後重試。'};
  fail(reasons[e.name]||'請檢查鏡頭連線，或改用手動選色。');
 }
}
button('start',()=>start());button('again',()=>start());
button('switch',()=>start(camIds[(camIds.indexOf(camId)+1)%camIds.length]));
function scan(){
 if(mode!=='scan'||document.hidden||modal.open||cam.readyState<2||!cam.videoWidth){previous=null;return}
 const now=performance.now(),w=cam.videoWidth,h=cam.videoHeight;
 const token=cam.getVideoPlaybackQuality?.().totalVideoFrames||cam.currentTime;
 if(token===scanToken)return;
 scanToken=token;
 const scale=Math.min(w/400,h/240)*.78;
 capture.drawImage(cam,(w-400*scale)/2,(h-240*scale)/2,400*scale,240*scale,0,0,400,240);
 const result=inkTest.inspect(capture.getImageData(0,0,400,240));
 const note=$('note');
 if(rearm){
  if(result.code!=='ink'){emptySince??=now;if(now-emptySince>560)rearm=false}else emptySince=null;
  if(rearm){note.textContent='請先移開上一張小卡';return}
 }
 if(result.code!=='ink'){
  clearProgress();
  note.textContent={card:'請讓白色小卡填滿框線',blank:'請將彩色筆跡移到中央',mixed:'偵測到多種顏色，請只使用一種筆色'}[result.code];
  return;
 }
 if(!previous||previous.id!==result.id||now-last>360||Math.abs(previous.bias-result.bias)>.23){
  seen=now;
 }
 previous=result;last=now;
 const [name,,color]=profiles[result.id],fraction=Math.min(1,(now-seen)/1300);
 $('reader').style.setProperty('--accent',color);
 $('progress').style.width=(fraction*100)+'%';
 note.textContent=name+'色　·　請保持不動';
 if(fraction===1)play(result.id,result,true);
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
 rearm=auto;emptySince=null;clearProgress();
 if(stream)stream.getVideoTracks().forEach(tr=>tr.enabled=false);
 capture.clearRect(0,0,400,240);$('toast').hidden=true;
 $('reveal').style.setProperty('--tone',profiles[id][2]);
 $('reveal').querySelector('span').textContent=profiles[id][0]+' · '+profiles[id][1];
 selectMode('play');wake();stage.classList.remove('awake');if(!auto)awake();
 engine=new Smoke($('film'),id,ink);
 let prev=0,t=0;
 function frame(ms){
  if(key!==session)return;
  if(!document.hidden){
   t+=prev?Math.min(.25,(ms-prev)/1000):0;prev=ms;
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
  $('note').textContent='等待下一張小卡';selectMode('scan');emptySince=null;
  cam.play().catch(()=>{if(mode==='scan')fail('鏡頭已暫停，請重新啟動。')});
 }else home();
}
button('end',finish);
async function full(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{toast('這個瀏覽器不支援全螢幕，請使用瀏覽器的全螢幕功能')}
}
button('full',full);
document.addEventListener('fullscreenchange',()=>{
 const on=!!document.fullscreenElement;
 symbol($('full'),on?'shrink':'expand');$('full').setAttribute('aria-label',on?'退出全螢幕':'全螢幕');
});
document.addEventListener('keydown',e=>{
 if(modal.open||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
 if(e.key==='Escape'){if(mode==='play')finish();else home()}
 else if(e.key.toLowerCase()==='f')full();
 else if(e.key.toLowerCase()==='r'&&mode==='play')finish();
 else if(e.key.toLowerCase()==='c'&&mode==='home')start();
 else if(/^[1-7]$/.test(e.key)&&mode!=='play')$('swatches').children[Number(e.key)-1].click();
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
   let x=w*(.22+.90*a)+Math.sin(t*.00022+b*7)*14,y=h*((b+2-t*.000016*(.14+d))%1+1)%h;
   const radius=.27+1.07*c**4;
   dc.fillStyle='rgba(229,217,213,'+(.12+.51*c*c)*(.76+.24*Math.sin(d*10+t*.001))+')';
   dc.beginPath();dc.arc(x,y,radius,0,Math.PI*2);dc.fill();
  }
 }
}
drift(0);if(!still)setInterval(()=>drift(performance.now()),55);
})();
