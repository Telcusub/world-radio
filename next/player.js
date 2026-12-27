/* World Radio: the player. Keeps a live stream alive, remembers your place in an episode, talks to the lock screen.
   Ported from the first World Radio app, where each rule was learnt on real phones. No drawing here (see ui.js). */
'use strict';
const P={cur:null,queue:[],idx:-1,want:false,tries:0,t:'',k:'idle'};
const au=new Audio();au.preload='none';{const v=+store.get('vol',1);au.volume=v>=0&&v<=1?v:1}
const RATES=[.75,1,1.25,1.5,2];
let hls=null,hlsLib=null,switching=false,pending=false,lastT=-1,stuck=0,rt=0,resumeAfter=false;
let podNow='',podAt=null,podTry=0,podFrom=-1,posT=0,podRate=RATES.includes(store.get('podRate',1))?store.get('podRate',1):1;
const opt=k=>store.get(k,true)!==false;
const changed=()=>bus.emit('player');
const say=(t,k)=>{P.t=t;P.k=k;changed()};
const needHls=()=>hlsLib||(hlsLib=new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='../vendor/hls-1.7.4.min.js';sc.integrity='sha384-p9vgU/7IYJWd3I4STrtqxqR/2cAQlhIX7D/HrTnIMEjjcUox165b7se7sxmm3zDg';sc.onload=()=>ok(window.Hls);sc.onerror=()=>{hlsLib=null;no()};document.head.appendChild(sc)}));
const streamUrl=s=>{let u=urlOf(s);if(isEp(s))return(pods.by.get(s.stationuuid)||s).url;if(WEB&&/^http:/i.test(u))u='https:'+u.slice(5);return u};
/* auto = a reconnect or a resume the app started by itself, not a tap */
async function start(auto){
 const s=P.cur;if(!s)return;const ep=isEp(s);savePos();
 clearTimeout(rt);pending=false;switching=true;lastT=-1;stuck=0;say(ep?'Loading…':'Connecting…','wait');
 if(hls){hls.destroy();hls=null}
 podLoad(ep?s:null);
 const u=streamUrl(s),isH=!ep&&(s.hls==1||/\.m3u8($|\?)/i.test(u));
 try{
  if(isH&&!au.canPlayType('application/vnd.apple.mpegurl')){
   const H=await needHls();if(P.cur!==s)return;
   if(H&&H.isSupported()){hls=new H();hls.on(H.Events.ERROR,(e,d)=>{if(d&&d.fatal)fail()});hls.loadSource(u);hls.attachMedia(au)}else au.src=u;
  }else au.src=u;
  if(ep)au.playbackRate=podRate;
  await au.play();switching=false;if(!P.want&&P.cur===s){if(ep)au.pause();else stop()}
 }catch(err){
  switching=false;if(P.cur!==s||!P.want)return;
  if(err&&err.name==='NotAllowedError'){
   if(document.hidden)park(ep?'Ready. Starts when you come back.':'Signal dropped in the background. Carries on when you come back.');
   else{P.want=false;say(auto?'Tap play to carry on':'Tap play to listen','idle')}}
  else if(!(err&&err.name==='AbortError'))fail();
 }
 media();
}
function fail(){
 if(!P.want||!P.cur||pending)return;savePos();switching=false;P.tries++;
 /* in the background or locked, phones pause the app's timers once the sound stops, so a delayed retry never runs: reconnect straight away */
 if(document.hidden){if(P.tries<=2){start(true);return}park('Signal dropped in the background. Carries on when you come back.');return}
 if(P.tries<=3){pending=true;say(`Signal lost, reconnecting (${P.tries} of 3)…`,'wait');clearTimeout(rt);rt=setTimeout(()=>start(true),1200*P.tries);return}
 if(isEp(P.cur)){stop();say(navigator.onLine===false?'You are offline. Episodes need the internet.':"This episode won't play right now. Try again, or pick another one.",'err');return}
 if(navigator.onLine!==false&&opt('skip')&&P.queue.some(x=>!isEp(x)&&x.stationuuid!==P.cur.stationuuid)){bus.emit('toast',`${nm(P.cur)} is off air. Moving to the next station.`);step(1);return}
 stop();say(navigator.onLine===false?'You are offline. Live radio needs the internet.':'This station is off air right now. Try another one.','err');
}
function stop(){savePos();podLoad(null);P.want=false;pending=false;clearTimeout(rt);switching=true;au.pause();if(hls){hls.destroy();hls=null}au.removeAttribute('src');au.load();switching=false;changed()}
au.addEventListener('playing',()=>{if(isEp(P.cur)){if(!P.want){au.pause();return}say('Playing','live');media()}else{P.tries=0;say('Live','live')}});
au.addEventListener('waiting',()=>{if(P.want&&!pending)say('Buffering…','wait')});
au.addEventListener('error',()=>{if(!switching&&au.getAttribute('src'))fail()});
au.addEventListener('ended',()=>{if(!P.want)return;if(isEp(P.cur)&&!cutShort())podEnd();else fail()});
au.addEventListener('pause',()=>{if(!switching&&!pending&&P.want&&!au.ended&&!au.error){
 savePos();P.want=false;
 if(document.hidden&&opt('resume')){resumeAfter=true;store.set('resumeOnOpen',Date.now());say('Paused by another app. Resumes when you come back.','idle')}
 else say('Paused','idle')}});
/* another app (call, video, voice note) took the sound: phones don't let a web page restart it from the background, so pick up as soon as you're back */
function comeBack(){if(document.hidden||!resumeAfter||!P.cur||P.want)return;resumeAfter=false;store.set('resumeOnOpen',0);P.want=true;P.tries=0;pending=false;go2(true)}
function park(msg){P.want=false;pending=false;clearTimeout(rt);switching=false;if(opt('resume')){resumeAfter=true;store.set('resumeOnOpen',Date.now())}say(msg,'idle');media()}
document.addEventListener('visibilitychange',comeBack);window.addEventListener('focus',comeBack);window.addEventListener('pageshow',comeBack);
/* a stream can freeze without any error: if the clock stands still for 16 s, reconnect */
setInterval(()=>{if(!P.want||switching||pending)return;const t=au.currentTime;if(!au.paused&&t>lastT+.05){lastT=t;stuck=0;return}if(++stuck>=4){stuck=0;fail()}},4000);
/* carry on: an episode still in the player just continues, everything else is opened again */
function go2(auto){
 if(isEp(P.cur)&&podNow===P.cur.stationuuid&&au.getAttribute('src')&&!au.error&&au.readyState>=1){lastT=-1;stuck=0;const s=P.cur;say('Loading…','wait');au.playbackRate=podRate;au.play().catch(()=>{if(P.want&&P.cur===s)start(auto)});media();return}
 start(auto)}
function halt(){if(!isEp(P.cur))return stop();savePos();P.want=false;pending=false;clearTimeout(rt);au.pause();changed()}
function play(s,q,i){
 if(!s)return;savePos();resumeAfter=false;store.set('resumeOnOpen',0);
 P.cur=s;P.queue=q&&q.length?q.slice():[s];P.idx=i??P.queue.findIndex(x=>x.stationuuid===s.stationuuid);P.want=true;P.tries=0;pending=false;
 addRecent(s);
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s.stationuuid))api('url/'+encodeURIComponent(s.stationuuid)).catch(()=>{});   // count the listen in the directory (its own stations only)
 start()}
/* previous and next change stations, never into an episode */
function step(d){const q=P.queue;if(!P.cur||!q.length)return toggle();let i=P.idx<0?0:P.idx;for(let n=0;n<q.length;n++){i=(i+d+q.length)%q.length;if(!isEp(q[i])&&(q.length===1||q[i].stationuuid!==P.cur.stationuuid))return play(q[i],q,i)}if(!isEp(P.cur))play(P.cur,q,P.idx)}
function toggle(){
 resumeAfter=false;store.set('resumeOnOpen',0);
 if(!P.cur){const a=favs.length?favs:homeList;return a.length?play(a[0],a,0):surprise()}
 if(P.want){halt();say('Paused','idle')}else{P.want=true;P.tries=0;pending=false;go2()}}
async function surprise(){
 if(!pool.length){bus.emit('toast','Spinning the globe…');await refill()}
 if(pool.length){const q=pool;pool=[];play(q[0],q,0);refill()}else bus.emit('toast',"Couldn't reach the station directory. Check your connection.")}

/* ---------- your place in an episode. podNow: the episode loaded in the player; podAt: the place it still has to jump to ---------- */
function podLoad(s){podNow='';podAt=null;podTry=0;au.defaultPlaybackRate=au.playbackRate=s?podRate:1;if(!s)return;const p=podPos[s.stationuuid];podNow=s.stationuuid;if(p&&!p[3]&&p[0]>3)podAt=p[0];else if(p&&p[3]){delete podPos[s.stationuuid];store.set('podPos',podPos)}}
function savePos(){if(!podNow||podAt!=null||!(au.currentTime>0)||au.readyState<1)return;posT=Date.now();const d=isFinite(au.duration)?au.duration:0,t=au.currentTime;podSet(podNow,t,d,d>60&&d-t<15)}
const podWhere=()=>{const s=P.cur;return!isEp(s)?0:podNow===s.stationuuid&&podAt!=null?podAt:podNow===s.stationuuid&&au.readyState>0?au.currentTime:podDone(s)?0:(podPos[s.stationuuid]||[0])[0]};
const podLen=()=>{const s=P.cur;return!isEp(s)?0:podNow===s.stationuuid&&isFinite(au.duration)&&au.duration>0?au.duration:(podPos[s.stationuuid]||[])[1]||s.dur||0};
const cutShort=()=>isFinite(au.duration)&&au.currentTime<au.duration-10;   // the connection closed early: not the real end
function podJump(){if(podAt==null)return;const d=au.duration;if(isFinite(d)&&d>0&&podAt>d-3)podAt=Math.max(0,d-3);try{au.currentTime=podAt}catch(e){}}
au.addEventListener('loadedmetadata',()=>{if(podNow){au.playbackRate=podRate;podJump();bus.emit('tick');podPlace()}});
au.addEventListener('seeking',()=>{lastT=-1;stuck=0});
au.addEventListener('timeupdate',()=>{if(!podNow)return;
 if(podAt!=null){if(au.currentTime>=podAt-2){podAt=null;podFrom=au.currentTime}else{if(!au.seeking&&au.readyState>=2){if(++podTry<5)podJump();else podAt=null}return}}
 if(P.want&&!pending&&au.currentTime>podFrom+5){P.tries=0;podFrom=au.currentTime}   // really playing again
 if(Date.now()-posT>5000&&P.want)savePos();bus.emit('tick')});
window.addEventListener('pagehide',savePos);document.addEventListener('visibilitychange',()=>{if(document.hidden)savePos()});
function podSeek(t){const s=P.cur;if(!isEp(s))return;const d=podLen();t=Math.max(0,d?Math.min(t,d-1):t);
 if(podNow===s.stationuuid&&au.readyState>=1){podAt=null;try{au.currentTime=t}catch(e){}podFrom=t}else if(podNow===s.stationuuid)podAt=t;
 podSet(s.stationuuid,t,d,false);bus.emit('tick',t);podPlace(t)}
const podSkip=n=>podSeek(podWhere()+n);
function setRate(r){if(!RATES.includes(r))return;podRate=r;store.set('podRate',r);if(podNow)au.defaultPlaybackRate=au.playbackRate=r;podPlace();changed()}
function podPlace(t){try{if(!('mediaSession'in navigator)||!navigator.mediaSession.setPositionState)return;if(!isEp(P.cur)){navigator.mediaSession.setPositionState();return}
 const d=podLen();if(d>0)navigator.mediaSession.setPositionState({duration:d,playbackRate:podRate,position:Math.min(d,Math.max(0,t??podWhere()))})}catch(e){}}
/* the end: on to the next one you haven't heard */
function podEnd(){const s=P.cur;podSet(s.stationuuid,0,podLen(),true);podNow='';
 const some=P.queue.some(x=>isEp(x)&&x.stationuuid!==s.stationuuid),q=some?P.queue:podPick(),i=q.findIndex(x=>x.stationuuid===s.stationuuid),n=[...q.slice(i+1),...q.slice(0,Math.max(0,i))].find(x=>isEp(x)&&!podDone(x));
 if(n){play(n,q,q.indexOf(n));return}
 stop();say('That was the last new episode','idle')}

/* ---------- lock screen and headphones ---------- */
let lockFor='';
function lockKeys(){const ep=isEp(P.cur),m=ep?'ep':'st';if(lockFor===m||!('mediaSession'in navigator))return;lockFor=m;const h=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
 h('play',()=>{if(!P.want)toggle()});h('pause',()=>{if(P.want)toggle()});h('stop',()=>{if(P.want)toggle()});
 h('nexttrack',ep?null:()=>step(1));h('previoustrack',ep?null:()=>step(-1));h('seekbackward',ep?d=>podSkip(-(d&&d.seekOffset||15)):null);h('seekforward',ep?d=>podSkip(d&&d.seekOffset||30):null);h('seekto',ep?d=>{if(d&&isFinite(d.seekTime))podSeek(d.seekTime)}:null)}
function media(){
 if(!('mediaSession'in navigator)||!P.cur)return;const s=P.cur,icon={src:new URL(`icons/${store.get('icon','signal')}-512.png`,location.href).href,sizes:'512x512',type:'image/png'},pic=isEp(s)?s.art:s.favicon;
 try{navigator.mediaSession.metadata=new MediaMetadata({title:nm(s),artist:isEp(s)?s.show:[place(s),lang1(s)].filter(Boolean).join(' · ')||'Live radio',album:'World Radio',artwork:/^https:/i.test(pic||'')?[{src:pic,sizes:'512x512'}]:[icon]})}catch(e){}
 lockKeys();podPlace()}
bus.on('player',()=>{try{if('mediaSession'in navigator)navigator.mediaSession.playbackState=P.want?'playing':'paused'}catch(e){}});

/* ---------- sleep timer ---------- */
let sleepM=0,sleepEnd=0;
function setSleep(m){sleepM=m;sleepEnd=m?Date.now()+m*60000:0;bus.emit('sleep')}
setInterval(()=>{if(!sleepEnd)return;if(Date.now()>=sleepEnd){sleepM=0;sleepEnd=0;resumeAfter=false;store.set('resumeOnOpen',0);if(P.want){halt();say('Sleep timer: good night','idle')}bus.emit('toast','Sleep timer ended')}bus.emit('sleep')},1000);
const sleepLeft=()=>sleepEnd?Math.max(1,Math.ceil((sleepEnd-Date.now())/60000)):0;
