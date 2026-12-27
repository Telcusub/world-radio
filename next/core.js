/* World Radio: stations, lists, podcasts and what this phone remembers. No drawing happens here (see ui.js).
   Saved data uses the same names as the first World Radio app, so favourites and transfer codes work in both. */
'use strict';
const DATA='../data/',WEB=location.protocol==='https:',LIM=40,DAY=864e5,PODS='Podcasts';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('wr.'+k);return v==null?d:JSON.parse(v)??d}catch(e){return d}},set(k,v){try{localStorage.setItem('wr.'+k,JSON.stringify(v))}catch(e){}}};
const fmt=n=>Number(n||0).toLocaleString('en-GB'),cap=t=>t?t.charAt(0).toUpperCase()+t.slice(1):'';
const bus={m:{},on(e,f){(this.m[e]=this.m[e]||[]).push(f)},emit(e,...a){for(const f of this.m[e]||[])f(...a)}};
const norm=t=>String(t||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[\s'’`\-_.·,()]+/g,'');
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);

/* ---------- one station or episode ---------- */
const isEp=s=>!!s&&s.kind==='episode';
const nm=s=>(s.name||'').trim()||'Unnamed station';
const ini=s=>isEp(s)&&s.ini||nm(s).replace(/[^\p{L}\p{N} ]/gu,'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>[...w][0]).join('').toUpperCase()||'FM';
const hue=s=>{let h=7;for(const c of String(isEp(s)?s.show:s.stationuuid||nm(s)))h=(h*31+c.charCodeAt(0))%360;return h};
const lang1=s=>cap((s.language||'').split(',')[0].trim());
let regions=null;try{regions=new Intl.DisplayNames(['en'],{type:'region'})}catch(e){}
const SHORT={US:'US',GB:'UK',AE:'UAE',TZ:'Tanzania',CD:'DR Congo',RU:'Russia'};
const ccName=c=>{c=String(c||'').toUpperCase();if(!/^[A-Z]{2}$/.test(c))return'';try{return SHORT[c]||(regions&&regions.of(c))||c}catch(e){return c}};
const topics=s=>[...new Set((s.tags||'').split(',').map(t=>t.trim()).filter(t=>t&&t.length<20&&!/^\d|^(fm|am|radio|english|swahili|somali|arabic)$/i.test(t)).map(cap))].slice(0,2);
const place=s=>ccName(s.countrycode)||s.country||'Online';
const meta=s=>isEp(s)?[s.show,dayOf(s),lenOf(s)].filter(Boolean).join(' · '):[place(s),...(s.category?[s.category]:topics(s).length?topics(s):[lang1(s)])].filter(Boolean).join(' · ');
const rate=s=>!isEp(s)&&s.bitrate>0?s.bitrate+'k':'';
const slim=s=>({stationuuid:s.stationuuid,name:s.name,aka:s.aka,about:s.about,category:s.category,url:s.url,url_resolved:s.url_resolved,homepage:s.homepage,favicon:s.favicon,tags:s.tags,country:s.country,countrycode:s.countrycode,language:s.language,codec:s.codec,bitrate:s.bitrate,hls:s.hls,geo_long:s.geo_long,...(isEp(s)?{kind:'episode',show:s.show,ini:s.ini,at:s.at,dur:s.dur,art:s.art}:{})});
const urlOf=s=>s.url_resolved||s.url||'',ukey=s=>urlOf(s).replace(/[\/;]+$/,'').replace(/^https?:\/\//i,'').toLowerCase();
const coll=new Intl.Collator(undefined,{sensitivity:'base',numeric:true}),sortKey=s=>nm(s).replace(/^[^\p{L}\p{N}]+/u,'')||nm(s);

/* ---------- saved on this phone ---------- */
const okId=x=>obj(x)&&typeof x.stationuuid==='string'&&x.stationuuid&&typeof x.name==='string';
const stList=k=>{const v=store.get(k,[]);return Array.isArray(v)?v.filter(okId):[]};   // one damaged entry must never stop the app from opening
let favs=stList('favs').filter(x=>!isEp(x)),recent=stList('recent'),podSaved=stList('podSaved').filter(isEp);
let islMine=stList('islMine'),islHide=new Set([].concat(store.get('islHide',[])).filter(x=>typeof x==='string'));
const secureOnly=()=>store.get('secure2',WEB)!==false;
const isFav=s=>!!s&&(isEp(s)?podSaved:favs).some(x=>x.stationuuid===s.stationuuid);
const setFavs=a=>{favs=a;store.set('favs',a);bus.emit('favs')};
function fav(s){
 if(!s)return'';const on=isFav(s);
 if(isEp(s)){podSaved=on?podSaved.filter(x=>x.stationuuid!==s.stationuuid):[slim(s),...podSaved].slice(0,200);store.set('podSaved',podSaved);bus.emit('favs');return on?'Removed from saved episodes':'Episode saved. Find it in Podcasts › Saved.'}
 setFavs(on?favs.filter(f=>f.stationuuid!==s.stationuuid):[...favs,slim(s)]);
 return on?'Removed from favorites':favs.length<=8?`Saved as quick preset ${favs.length}`:'Saved to favorites'}
function addRecent(s){recent=[slim(s),...recent.filter(x=>x.stationuuid!==s.stationuuid)].slice(0,50);store.set('recent',recent);store.set('last',slim(s));bus.emit('recent')}

/* ---------- Radio Browser directory, with its other servers as fallback ---------- */
const MIRRORS=['de1.api.radio-browser.info','de2.api.radio-browser.info','fi1.api.radio-browser.info','nl1.api.radio-browser.info'];
let servers=[...MIRRORS].sort(()=>Math.random()-.5),si=0;
const timed=(u,ms,o)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch(u,{...o,signal:c.signal}).finally(()=>clearTimeout(t))};
async function api(path){
 for(let i=0;i<servers.length;i++){const k=(si+i)%servers.length;
  try{const r=await timed('https://'+servers[k]+'/json/'+path,10000);if(!r.ok)throw r.status;const j=await r.json();si=k;return j}catch(e){}}
 throw new Error('offline')}
async function discover(){try{const j=await(await timed('https://all.api.radio-browser.info/json/servers',4000)).json();
 const n=[...new Set(j.map(x=>x&&x.name).filter(x=>typeof x==='string'&&/^[\w.-]+$/.test(x)))];if(n.length){servers=[...n.sort(()=>Math.random()-.5),...MIRRORS.filter(h=>!n.includes(h))];si=0}}catch(e){}}
const getJson=async f=>{const r=await timed(f,15000,{cache:'no-cache'});if(!r.ok)throw r.status;return r.json()};

/* ---------- lists prepared every day by the GitHub job ---------- */
let extra={add:[],hide:[]},islAuto=null,islAll=[],islErr=false,reg=[],named=[];
const httpsSt=x=>okId(x)&&/^https:\/\//i.test(urlOf(x));
function buildIsl(){
 const hide=new Set([...islHide,...extra.hide]),ids=new Set(),urls=new Set(),out=[];
 const push=s=>{if(!s||hide.has(s.stationuuid)||hide.has(nm(s)))return;const u=ukey(s);if(ids.has(s.stationuuid)||(u&&urls.has(u)))return;ids.add(s.stationuuid);if(u)urls.add(u);out.push(s)};
 extra.add.forEach(push);islMine.forEach(push);(islAuto||[]).forEach(push);
 islAll=out.map(s=>[sortKey(s),s]).sort((a,b)=>coll.compare(a[0],b[0])).map(x=>x[1])}
const inIsl=s=>!!s&&islAll.some(x=>x.stationuuid===s.stationuuid);
function toggleIsl(s){const on=inIsl(s);
 if(on){islMine=islMine.filter(x=>x.stationuuid!==s.stationuuid);islHide.add(s.stationuuid)}else{islHide.delete(s.stationuuid);if(!islMine.some(x=>x.stationuuid===s.stationuuid))islMine=[slim(s),...islMine]}
 store.set('islMine',islMine);store.set('islHide',[...islHide]);buildIsl();bus.emit('lists');return on?'Removed from your Islamic list':'Added to your Islamic list'}
function mineOf(id){const m=store.get('lists',{}),o=obj(m)&&m[id]||{};return{add:(Array.isArray(o.add)?o.add:[]).filter(okId),hide:(Array.isArray(o.hide)?o.hide:[]).filter(x=>typeof x==='string')}}
function saveMine(id,o){let m=store.get('lists',{});if(!obj(m))m={};m[id]=o;store.set('lists',m)}
function namedAll(l){const m=mineOf(l.id),hide=new Set(m.hide),ids=new Set();return[...m.add,...l.stations].filter(x=>!hide.has(x.stationuuid)&&!ids.has(x.stationuuid)&&ids.add(x.stationuuid))}
const catOf=x=>x.category||'Added by you',inNamed=(l,s)=>!!s&&namedAll(l).some(x=>x.stationuuid===s.stationuuid);
function toggleNamed(l,s){const m=mineOf(l.id),id=s.stationuuid,on=inNamed(l,s),own=l.stations.some(x=>x.stationuuid===id);
 m.add=m.add.filter(x=>x.stationuuid!==id);m.hide=m.hide.filter(x=>x!==id);if(on){if(own)m.hide.push(id)}else if(!own)m.add.unshift({...slim(s),category:undefined});
 saveMine(l.id,m);bus.emit('lists');return`${on?'Removed from':'Added to'} ${l.name}`}
async function loadLists(){
 await Promise.all([
  getJson('../islamic-extra.json').then(j=>{extra={add:(Array.isArray(j.add)?j.add:[]).filter(httpsSt),hide:(Array.isArray(j.hide)?j.hide:[]).map(String)}}).catch(()=>{}),
  getJson(DATA+'islamic.json').then(j=>{if(Array.isArray(j.stations))islAuto=j.stations.filter(httpsSt)}).catch(()=>{islErr=true}),
  getJson(DATA+'regional.json').then(j=>{reg=(Array.isArray(j.stations)?j.stations:[]).filter(x=>httpsSt(x)&&/^[A-Z]{2}$/.test(x.countrycode||''))}).catch(()=>{}),
  getJson(DATA+'topics.json').then(j=>{named=(Array.isArray(j.lists)?j.lists:[]).filter(l=>obj(l)&&/^[a-z0-9-]{1,30}$/.test(l.id||'')&&typeof l.name==='string'&&Array.isArray(l.stations)).map(l=>({id:l.id,name:l.name,categories:(Array.isArray(l.categories)?l.categories:[]).filter(x=>typeof x==='string'),stations:l.stations.filter(httpsSt)}))}).catch(()=>{}),
  loadPods()]);
 buildIsl();bus.emit('lists')}
const tech=()=>named[0]||null;

/* ---------- search: the directory first, then our own extra stations ---------- */
const has=(f,v)=>!f||(v||'').toLowerCase().includes(f.toLowerCase());
function localHits(q,n=99){const k=norm(q);if(!k)return[];const ids=new Set(),out=[];
 for(const s of[...favs,...extra.add,...islMine,...named.flatMap(namedAll),...reg,...islAll]){if(ids.has(s.stationuuid)||!norm([s.name,s.aka].join(' ')).includes(k))continue;ids.add(s.stationuuid);out.push(s)}
 const rank=s=>norm(s.name).startsWith(k)?0:1;return out.sort((a,b)=>rank(a)-rank(b)).slice(0,n)}
const epHits=(q,n=6)=>{const k=norm(q);return k.length<2?[]:pods.eps.filter(e=>norm(e.show+' '+e.name).includes(k)).slice(0,n)};
function newSearch(f){
 const s={f:{...f},list:[],done:false,busy:false,wide:false,err:false,off:0},seen=new Set();
 const add=a=>{const got=[];for(const x of a){if(!okId(x)||seen.has(x.stationuuid)||seen.has(ukey(x)))continue;seen.add(x.stationuuid);seen.add(ukey(x));got.push(slim(x))}s.list.push(...got);return got};
 const fits=x=>(s.wide||((!f.cc||x.countrycode===f.cc)&&has(f.lang,x.language)&&has(f.tag,x.tags)))&&(!f.q||norm(x.name+' '+(x.aka||'')).includes(norm(f.q)));
 const ours=()=>{if(s.ours)return;s.ours=true;if(!f.q&&(f.cc||f.lang||f.tag))add(reg.filter(fits));if(f.order==='name'){s.sorted=true;s.list.sort((a,b)=>coll.compare(sortKey(a),sortKey(b)))}};
 if(f.q)add([...extra.add,...islMine,...named.flatMap(namedAll),...reg,...islAll].filter(fits));
 s.more=async()=>{
  if(s.busy||s.done)return;s.busy=true;s.err=false;
  const p=new URLSearchParams({limit:LIM,offset:s.off,hidebroken:'true',order:f.order||'clickcount',reverse:f.order==='name'?'false':'true'});
  if(f.q)p.set('name',f.q);if(!s.wide){if(f.cc)p.set('countrycode',f.cc);if(f.lang)p.set('language',f.lang.toLowerCase());if(f.tag)p.set('tag',f.tag)}if(secureOnly())p.set('is_https','true');
  try{const r=await api('stations/search?'+p);if(!Array.isArray(r))throw 0;
   if(!r.length&&!s.off&&!s.list.length&&f.q&&!s.wide&&(f.cc||f.lang||f.tag)){s.wide=true;s.busy=false;add([...extra.add,...islMine,...named.flatMap(namedAll),...reg,...islAll].filter(fits));return s.more()}   // nothing inside the filters: look everywhere
   s.off+=r.length;if(r.length<LIM)s.done=true;const got=add(r);s.busy=false;if(s.done)ours();else if(!got.length)return s.more()}
  catch(e){s.busy=false;s.err=true;ours()}};
 return s}
/* Home: a mix from the countries in the shortcuts, most listened first */
const HOME=['SO','KE','TZ','GB','US'];
let homeList=stList('home2');
async function loadHome(){
 const per=await Promise.all(HOME.map(async cc=>{let a=[];try{a=await api('stations/search?'+new URLSearchParams({countrycode:cc,limit:8,hidebroken:'true',order:'clickcount',reverse:'true',...(secureOnly()?{is_https:'true'}:{})}))}catch(e){}
  return[...(Array.isArray(a)?a:[]).filter(okId).map(slim),...reg.filter(x=>x.countrycode===cc).slice(0,8)]}));
 const out=[],seen=new Set();for(let i=0;i<8;i++)for(const a of per){const x=a[i];if(x&&!seen.has(ukey(x))&&out.length<24){seen.add(ukey(x));out.push(x)}}
 if(out.length){homeList=out;store.set('home2',out)}bus.emit('home')}
let pool=[];
async function refill(){try{const p=new URLSearchParams({order:'random',limit:'30',hidebroken:'true'});if(secureOnly())p.set('is_https','true');pool=(await api('stations/search?'+p)).filter(okId).map(slim)}catch(e){pool=[]}}

/* ---------- podcasts ---------- */
let pods={eps:[],by:new Map(),shows:[],gen:'',t:0};
let podPos=(()=>{const v=store.get('podPos',{}),o={};if(obj(v))for(const[k,x]of Object.entries(v))if(Array.isArray(x)&&x.length>=4&&x.every(n=>typeof n==='number'&&isFinite(n)))o[k]=x;return o})();   // id: [place, length, when, finished]
const hms=t=>{t=Math.max(0,Math.floor(t||0));const h=Math.floor(t/3600),m=Math.floor(t/60)%60,x=String(t%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
const mins=t=>{const m=Math.max(1,Math.round(t/60)),h=Math.floor(m/60);return h?`${h} h${m%60?` ${m%60} min`:''}`:`${m} min`};
const dayOf=s=>{const d=new Date(s.at||'');return isNaN(d)?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',...(d.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})};
const lenOf=s=>s.dur>0?mins(s.dur):'';
const podIn=s=>{const p=podPos[s.stationuuid];return p&&!p[3]&&p[0]>=20?p:null},podDone=s=>!!(podPos[s.stationuuid]||[])[3];
const podNote=s=>{const p=podIn(s);return p?(p[1]>p[0]?mins(p[1]-p[0])+' left':'Started'):podDone(s)?'Listened':''};
const podPart=s=>{const p=podIn(s);return p&&p[1]?Math.min(100,p[0]/p[1]*100):0};
function podSet(id,p,d,done){podPos[id]=[Math.floor(p),Math.floor(d||0),Date.now(),done?1:0];const k=Object.keys(podPos);
 if(k.length>150)for(const x of k.sort((a,b)=>podPos[a][2]-podPos[b][2]).slice(0,k.length-150))delete podPos[x];store.set('podPos',podPos)}
function setPods(j){
 const id=x=>typeof x==='string'&&/^[\w-]{1,40}$/.test(x),web=x=>typeof x==='string'&&/^https:\/\//i.test(x),eps=[],shows=[];
 if(!obj(j)||!Array.isArray(j.shows))return;
 for(const w of j.shows){if(!obj(w)||!id(w.id)||typeof w.name!=='string'||!Array.isArray(w.episodes))continue;const a=[];
  for(const e of w.episodes){if(!obj(e)||!id(e.id)||typeof e.title!=='string'||!e.title||!web(e.url)||isNaN(new Date(e.at)))continue;
   a.push({stationuuid:`pod-${w.id}-${e.id}`,kind:'episode',name:e.title,show:w.name,ini:typeof w.ini==='string'?w.ini.slice(0,2):'',at:e.at,dur:+e.dur||0,url:e.url,url_resolved:e.url,homepage:web(e.link)?e.link:web(w.homepage)?w.homepage:'',favicon:'',art:web(w.art)?w.art:'',language:'english',category:PODS})}
  if(a.length){shows.push({id:w.id,name:w.name,about:typeof w.about==='string'?w.about:'',ep:a[0],n:a.length});eps.push(...a)}}
 eps.sort((a,b)=>new Date(b.at)-new Date(a.at));pods={eps,by:new Map(eps.map(e=>[e.stationuuid,e])),shows,gen:String(j.generated||''),t:Date.now()}}
async function loadPods(){try{const j=await getJson(DATA+'podcasts.json');if(pods.gen&&obj(j)&&j.generated===pods.gen){pods.t=Date.now();return}setPods(j)}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pods.t&&Date.now()-pods.t>3*36e5)loadLists()});   // the app can stay open for days
/* every episode we know: the daily list, plus older ones you saved or started */
const epAll=()=>{const ids=new Set(pods.by.keys());return[...pods.eps,...[...podSaved,...recent.filter(e=>isEp(e)&&podIn(e))].filter(e=>!ids.has(e.stationuuid)&&ids.add(e.stationuuid))]};
const epStarted=()=>epAll().filter(podIn).sort((a,b)=>podPos[b.stationuuid][2]-podPos[a.stationuuid][2]);
/* the shelf: what you started, then the newest, two at most from one show */
function podPick(){const n={},go=epStarted().slice(0,3),ids=new Set(go.map(e=>e.stationuuid));
 return[...go,...pods.eps.filter(e=>!ids.has(e.stationuuid)&&!podDone(e)&&(n[e.show]=(n[e.show]||0)+1)<=2)].slice(0,14)}

/* ---------- a code that moves everything to another phone or icon ---------- */
const MOVE=['favs','recent','last','islMine','islHide','filters','vol','light','tint','tintVars','waveMove','resume','skip','lists','podPos','podSaved','podRate','look','accent','icon'];
const okSt=x=>okId(x)&&typeof urlOf(x)==='string';
function packUp(){const o={};for(const k of MOVE){const v=store.get(k,null);if(v!=null)o[k]=v}return'WR1:'+btoa(unescape(encodeURIComponent(JSON.stringify(o))))}
function unpack(t){const m=String(t||'').replace(/\s+/g,'').match(/WR1:([A-Za-z0-9+/=]+)/);if(!m)return null;
 try{const o=JSON.parse(decodeURIComponent(escape(atob(m[1]))));return obj(o)?o:null}catch(e){return null}}
function restore(o){
 const list=k=>Array.isArray(o[k])?o[k].filter(okSt).map(slim):[],ids=a=>new Set(a.map(x=>x.stationuuid));
 const cur=stList('favs'),have=ids(cur),add=list('favs').filter(x=>!have.has(x.stationuuid)&&have.add(x.stationuuid));store.set('favs',[...cur,...add]);
 const rb=list('recent'),rid=ids(rb);store.set('recent',[...rb,...stList('recent').filter(x=>!rid.has(x.stationuuid))].slice(0,50));
 if(okSt(o.last))store.set('last',slim(o.last));
 const im=stList('islMine'),iid=ids(im);store.set('islMine',[...list('islMine').filter(x=>!iid.has(x.stationuuid)),...im]);
 if(Array.isArray(o.islHide))store.set('islHide',[...new Set([...[].concat(store.get('islHide',[])),...o.islHide.filter(x=>typeof x==='string')])]);
 for(const k of['filters','tint','tintVars'])if(obj(o[k]))store.set(k,o[k]);
 if(['lime','amber','custom'].includes(o.light))store.set('light',o.light);if(['atlas','warm','pulse'].includes(o.look))store.set('look',o.look);if(okAcc(o.accent))applyAccent(o.accent,document.documentElement.dataset.look,true);if(typeof o.icon==='string'&&/^[a-z]{2,10}$/.test(o.icon))store.set('icon',o.icon);
 if(typeof o.vol==='number'&&o.vol>=0&&o.vol<=1)store.set('vol',o.vol);
 if(obj(o.lists))for(const[id,v]of Object.entries(o.lists)){if(!/^[a-z0-9-]{1,30}$/.test(id)||!obj(v))continue;
  const m=mineOf(id),got=(Array.isArray(v.add)?v.add:[]).filter(okSt).map(slim),h=(Array.isArray(v.hide)?v.hide:[]).filter(x=>typeof x==='string'),mi=ids(m.add);
  saveMine(id,{add:[...m.add,...got.filter(x=>!mi.has(x.stationuuid))],hide:[...new Set([...m.hide,...h])]})}
 if(obj(o.podPos)){for(const[k,x]of Object.entries(o.podPos))if(/^pod-[\w-]{1,90}$/.test(k)&&Array.isArray(x)&&x.length>=4&&x.every(n=>typeof n==='number'&&isFinite(n))&&(!podPos[k]||podPos[k][2]<x[2]))podPos[k]=x.slice(0,4);store.set('podPos',podPos)}
 const ps=new Set(podSaved.map(x=>x.stationuuid));store.set('podSaved',[...podSaved,...list('podSaved').filter(x=>isEp(x)&&typeof x.show==='string'&&!ps.has(x.stationuuid))].slice(0,200));
 if([.75,1,1.25,1.5,2].includes(o.podRate))store.set('podRate',o.podRate);
 for(const k of['waveMove','resume','skip'])if(typeof o[k]==='boolean')store.set(k,o[k]);
 return add.length}
