(()=>{
'use strict';
// Keep the score independent of the smoke's changing speed and 30 s resets.
const music=document.getElementById('music');
let enabled=true;
function resume(){
 if(!enabled||!music.paused||document.hidden)return;
 // If autoplay is blocked, retry synchronously on the next user gesture.
 music.play().catch(()=>{});
}
function onKey(event){
 if(event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
 if(event.key.toLowerCase()==='m'){
  enabled=music.paused;
  if(!enabled){music.pause();return}
 }
 resume();
}
document.addEventListener('click',resume,true);
document.addEventListener('keydown',onKey,true);
document.addEventListener('visibilitychange',resume);
window.addEventListener('pageshow',resume);
window.addEventListener('pagehide',()=>music.pause());
resume();
})();
