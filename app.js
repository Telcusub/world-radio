{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('wr.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('wr.'+k,JSON.stringify(v))}catch(e){}}};
const fmt=n=>Number(n||0).toLocaleString();
const cap=t=>t?t.charAt(0).toUpperCase()+t.slice(1):'';
const I={
 play:'<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>',
 pause:'<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z" fill="currentColor"/></svg>',
 star:'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3.3l2.7 5.5 6 .9-4.4 4.2 1.1 6L12 17l-5.4 2.9 1.1-6-4.4-4.2 6-.9z" fill="var(--fill,none)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
};
const LIM=40,WEB=location.protocol==='https:';
const LON=Object.fromEntries('US-98 CA-106 MX-102 GT-90 CU-79 JM-77 DO-70 CO-74 VE-66 EC-78 PE-76 BO-64 BR-52 PY-58 UY-56 AR-64 CL-71 GB-2 IE-8 IS-19 FR2 DE10 ES-4 PT-8 IT12 NL5 BE4 LU6 CH8 AT14 PL19 CZ15 SK19 HU19 RO25 MD28 BG25 GR22 AL20 MK21 RS21 ME19 BA18 HR15 SI15 UA31 BY28 LT24 LV25 EE25 FI26 SE16 NO9 DK10 RU60 TR35 CY33 GE43 AM45 AZ48 IL35 PS35 LB36 JO36 SY38 IQ44 IR53 KW48 SA45 BH50 QA51 AE54 OM57 YE48 EG30 LY17 TN9 DZ3 MA-7 MR-11 SN-14 GM-15 ML-4 BF-2 GH-1 CI-5 LR-9 SL-12 GN-11 NG8 NE8 TD19 CM12 CF21 CD24 CG15 GA11 AO18 SD30 SS31 ET40 ER39 DJ43 SO46 KE38 UG32 RW30 BI30 TZ35 MW34 MZ35 ZM28 ZW30 BW24 NA18 ZA24 MG47 MU57 PK69 AF66 IN79 LK81 NP84 BD90 MM96 TH101 LA103 KH105 VN108 MY102 SG104 ID118 PH122 CN104 HK114 TW121 KR128 JP138 MN104 KZ67 UZ64 TM59 KG75 TJ71 AU134 NZ174 FJ178 PG145'.split(' ').map(p=>{const m=p.match(/^([A-Z]{2})(-?\d+)$/);return[m[1],+m[2]]}));
const CHIPS=[['Top worldwide',{}],['Somalia',{cc:'SO'}],['Kenya',{cc:'KE'}],['Tanzania',{cc:'TZ'}],['United States',{cc:'US'}],['United Kingdom',{cc:'GB'}],['All countries…',{open:'cc'}],['News',{tag:'news'}],['Talk',{tag:'talk'}],['Quran',{tag:'quran'}],['Pop',{tag:'pop'}],['Hip hop',{tag:'hip hop'}],['Afrobeats',{tag:'afrobeat'}],['Jazz',{tag:'jazz'}],['Classical',{tag:'classical'}],['Lo-fi',{tag:'lofi'}],['Sports',{tag:'sport'}],['All genres…',{open:'tag'}],['Somali',{lang:'somali'}],['Swahili',{lang:'swahili'}],['Arabic',{lang:'arabic'}],['All languages…',{open:'lang'}]];

const sv=store.get('filters',{});
const S={tab:'explore',q:sv.q||'',cc:sv.cc||'',lang:sv.lang||'',tag:sv.tag||'',order:sv.order||'clickcount',secure:sv.secure??WEB,
 list:[],seen:new Set(),offset:0,busy:false,done:false,gen:0,cur:null,queue:[],idx:-1,want:false,tries:0};
/* a saved list, minus anything damaged: one bad entry must never stop the app from opening */
const stList=k=>{const v=store.get(k,[]);return Array.isArray(v)?v.filter(x=>x&&typeof x==='object'&&typeof x.stationuuid==='string'&&typeof x.name==='string'):[]};
let favs=stList('favs'),recent=stList('recent'),pool=[],favSet=new Set(favs.map(f=>f.stationuuid));
let tapeOn=false;   // the display shows the cassette (an episode is in the player) instead of the radio
const isEp=s=>!!s&&s.kind==='episode';
const setFavs=a=>{favs=a;favSet=new Set(a.map(f=>f.stationuuid));store.set('favs',a);$('#fc').textContent=a.length||''};

/* Sunni Islamic collection: gathered from the directory's tags and names, Shia/Ahmadi-marked and Iranian stations left out */
const ISL_TAGS=['quran','quraan',"qur'an",'koran','coran','kuran','islam','muslim','sunna','nasheed','hadith','dawah','dakwah','salaf','tafsir','religious','religion','قرآن','القرآن','اسلام','إسلام','السلفية','دعوة'];
const ISL_NAMES=['quran','quraan','koran','coran','islam','sunna','nasheed','iqra','salaf','sheikh','shaykh','tafsir','mustaqim','eman','iman','huda','hidaya','furqan','tawheed','masjid','mosque','adhan','قرآن','القرآن','السلفية','الحديث','الإيمان','الايمان','الشيخ','تلاوة','تفسير','السنة','دعوة','التوحيد','الهدى','الفرقان'];
const ISL_CC=['YE','SO','SA'];
const ISL_Q=[...ISL_TAGS.map(v=>['tag',v]),...ISL_NAMES.map(v=>['name',v]),...ISL_CC.map(v=>['countrycode',v])];
const ISL_RX=new RegExp(["qur'?a+n","koran","coran","kuran","islam(?!abad)","muslim","\\bsunn(?:ah?|i)\\b","nasheed","hadith","dawah","dakwah","\\biqra",
 "salaf","tafs[ie]e?r","tilawa","\\badhan\\b","\\baza?an\\b","ruqy","fatwa","\\bsh[ae]i?y?kh\\b","\\bal[\\s-]?[ie]man\\b","mustaqim","hidaya","\\bal[\\s-]?huda\\b","furqan","tawh?ee?d|tawhid","\\bmasjid","\\bmosque",
 "قرآن","القران","اسلام","إسلام","اسلامی","السلف","دار الحديث","السنة النبوية","أهل السنة","اهل السنة","الإيمان","الايمان","الشيخ","تلاوة","تلاوات","تفسير","دعوة","التوحيد","فتاوى","مصحف","الأذان","رقية","ابن القيم","ابن باز","ابن عثيمين","الألباني","الهدى","الفرقان"].join('|'),'i');
const SHIA_RX=/shi'?a\b|shia|shiite|shi'ite|ahl.?(?:ul|e|al).?ba[iy]t|hussain|husain|hussein|husayn|hossein|karbala|ashura|noha|nauha|marsiya|zahra|imam.?(?:ali|reza|riza|husain|mahdi)|mahdi|ahmadi|al.?kawthar|ja'?fari|twelver|عاشوراء|الحسين|كربلاء|أهل البيت|اهل البيت|شيعة|الكوثر/i;
let islCat='',islCC='',islFrom='',islAuto=null,islAll=null,islView=[],islBusy=false,islErr=false,extra={add:[],hide:[]};
let islMine=stList('islMine'),islHide=new Set([].concat(store.get('islHide',[])).filter(x=>typeof x==='string'));
const norm=t=>String(t||'').toLowerCase().replace(/[\s'’`\-_.·,()]+/g,'');

/* ---------- directory API (Radio Browser, with mirror fallback) ---------- */
const MIRRORS=['de1.api.radio-browser.info','de2.api.radio-browser.info','fi1.api.radio-browser.info','nl1.api.radio-browser.info'];
let servers=[...MIRRORS].sort(()=>Math.random()-.5),si=0;
const timed=(u,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch(u,{signal:c.signal}).finally(()=>clearTimeout(t))};
async function api(path){
 for(let i=0;i<servers.length;i++){const k=(si+i)%servers.length;
  try{const r=await timed('https://'+servers[k]+'/json/'+path,10000);if(!r.ok)throw r.status;si=k;return await r.json()}catch(e){}}
 throw new Error('offline');
}
async function discover(){try{const r=await timed('https://all.api.radio-browser.info/json/servers',4000);const j=await r.json();
 const n=[...new Set(j.map(x=>x&&x.name).filter(x=>typeof x==='string'&&/^[\w.-]+$/.test(x)))];if(n.length){servers=[...n.sort(()=>Math.random()-.5),...MIRRORS.filter(h=>!n.includes(h))];si=0}}catch(e){}}

/* ---------- helpers ---------- */
const nm=s=>(s.name||'').trim()||'Unnamed station';
const ini=s=>isEp(s)&&s.ini||nm(s).replace(/[^\p{L}\p{N} ]/gu,'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>[...w][0]).join('').toUpperCase()||'FM';
const hue=s=>{let h=7;for(const c of String(isEp(s)?s.show:s.stationuuid||nm(s)))h=(h*31+c.charCodeAt(0))%360;return h};
const logoIn=s=>(/^https?:\/\//i.test(s.favicon||'')?`<img src="${esc(s.favicon)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'')+`<i>${esc(ini(s))}</i>`;
const lang1=s=>(s.language||'').split(',')[0].trim();
const tagsOf=s=>(s.tags||'').split(',').map(t=>t.trim()).filter(t=>t&&t.length<30).slice(0,3);
const quality=s=>[s.bitrate>0?s.bitrate+' kbps':'',s.codec&&s.codec!=='UNKNOWN'?s.codec:''].filter(Boolean).join(' ');
const info=s=>isEp(s)?[s.show,dayOf(s),lenOf(s)].filter(Boolean).join(' · '):[s.countrycode||s.country,cap(lang1(s)),quality(s)].filter(Boolean).join(' · ');
const isFav=s=>!!s&&(isEp(s)?podSaved.some(x=>x.stationuuid===s.stationuuid):favSet.has(s.stationuuid));
const slim=s=>({stationuuid:s.stationuuid,name:s.name,aka:s.aka,about:s.about,category:s.category,url:s.url,url_resolved:s.url_resolved,homepage:s.homepage,favicon:s.favicon,tags:s.tags,country:s.country,countrycode:s.countrycode,language:s.language,codec:s.codec,bitrate:s.bitrate,hls:s.hls,geo_long:s.geo_long,...(isEp(s)?{kind:'episode',show:s.show,ini:s.ini,at:s.at,dur:s.dur}:{})});
const rows=()=>S.tab==='explore'?S.list:S.tab==='islamic'?islView:S.tab==='favs'?(namedOn()?namedView:favs):recent;
let tt=0,tAct=null;const toast=(t,act)=>{const el=$('#toast');el.textContent=t;tAct=act||null;
 if(act){const b=document.createElement('button');b.type='button';b.className='tact';b.textContent=act.label;el.append(b)}
 el.classList.toggle('act',!!act);el.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>{el.classList.remove('show','act');tAct=null},act?7000:2800)};
const count=t=>{$('#count').textContent=t};
const setStatus=(t,k)=>{for(const el of[$('#nStatus'),$('#dStatus')]){el.className='sig '+k;el.querySelector('.t').textContent=t}$('#lamp').classList.toggle('on',k==='live');podStatus(t,k);waveMode=k==='live'?'live':k==='wait'?'tune':'idle';waveKick()};

/* ---------- list rendering ---------- */
const sub2=s=>isEp(s)?podNote(s):s.about||(S.tab==='islamic'&&s.category?[s.category,...tagsOf(s)].join(' · '):tagsOf(s).join(', '));
const row=(s,i)=>`<li class="st${isEp(s)?' ep':''}${S.cur&&S.cur.stationuuid===s.stationuuid?' on':''}" data-u="${esc(s.stationuuid)}"><button class="hit" data-i="${i}"><span class="logo" style="--h:hsl(${hue(s)} 46% 40%)">${logoIn(s)}</span><span class="tx"><b>${esc(nm(s))}</b><small>${esc(info(s))}</small>${sub2(s)?`<small class="tg">${esc(sub2(s))}</small>`:''}</span></button>${isEp(s)?podBar(s):''}<button class="star${isFav(s)?' is':''}" data-f="${i}" aria-label="${starTip(s,isFav(s))}">${I.star}</button></li>`;
const starTip=(s,on)=>isEp(s)?(on?'Remove from saved episodes':'Save this episode'):`${on?'Remove from':'Add to'} favorites`;
let regions=null;try{regions=new Intl.DisplayNames(['en'],{type:'region'})}catch(e){}
const ccName=c=>{const o=[...$('#cc').options].find(x=>x.value===c&&x.textContent!==c);return o?o.textContent.replace(/\s*\([\d,.\s]+\)$/,''):(regions&&regions.of(c))||c};
const filt=()=>[S.cc&&ccName(S.cc),S.lang&&cap(S.lang),S.tag&&cap(S.tag)].filter(Boolean);
function describe(){const p=[...(S.q?[`“${S.q}”`]:[]),...filt()];return p.length?' for '+p.join(', '):''}
function countExplore(){
 if(S.busy&&!S.list.length)return count('Tuning in…');
 if(S.wide&&S.list.length)return count(`Nothing called “${S.q}” in ${filt().join(', ')}, so here ${S.list.length===1?'is 1 station':`are ${fmt(S.list.length)} stations`} from everywhere${S.done?'':'. More load as you scroll'}`);
 if(!S.list.length){$('#count').innerHTML='No stations match that. <button class="lnk" id="clear" type="button">Clear search and filters</button>';return}
 count(`${fmt(S.list.length)} station${S.list.length===1?'':'s'}${describe()}${S.done?'':', more load as you scroll'}`);
}
function render(){
 const r=rows(),pc=S.tab==='favs'&&podTab();$('#list').innerHTML=pc?podList(r):r.map(row).join('');podStrip();$('#count').classList.toggle('vh',!$('#pods').hidden);$('#more').hidden=S.tab!=='explore'||S.done||!r.length;
 if(S.tab==='islamic')islMeta();
 else if(pc){const n=new Set(r.map(e=>e.show)).size;count(`${fmt(r.length)} podcast episode${r.length===1?'':'s'} from ${fmt(n)} show${n===1?'':'s'}, newest first`)}
 else if(S.tab==='favs'&&namedOn()){const l=namedOn(),n=namedAll(l).length;$('#count').textContent=n?`${namedCat?`${fmt(r.length)} of `:''}${fmt(n)} English station${n===1?'':'s'} in ${l.name}`:`${l.name} is empty. Open a station, tap INFO, then “Add to ${l.name}”.`}
 else if(S.tab==='favs')count(r.length?`${r.length} favorite station${r.length>1?'s':''}`:'No favorites yet. Tap the star on any station to keep it here.');
 else if(S.tab==='recent')count(r.length?'Recently played on this device':'Stations you play will show up here.');
 else countExplore();
}
function islMeta(){
 const r=islView,all=islAll||[],q=$('#iq').value.trim(),on=r.length>0&&r.every(isFav);
 $('#starAll').textContent=on?'Unstar all':'Star all';$('#starAll').hidden=!r.length;
 if(!islAuto)return count(islErr?"Couldn't reach the radio directory. Check your connection, then open this tab again.":'Gathering Sunni Islamic stations…');
 else if(!r.length){if(q)$('#count').innerHTML=`No Islamic station matches “${esc(q)}”. <button class="lnk" id="allq" type="button">Search all stations</button>`;else count('No Islamic stations match that filter.')}
 else{const nc=new Set(all.map(x=>x.countrycode||'--')).size;count(`${q||islCat||islCC?`${fmt(r.length)} of `:''}${fmt(all.length)} Sunni Islamic stations from ${fmt(nc)} countries, A to Z · ${fmt(r.filter(isFav).length)} starred`)}
}
async function load(reset,wide){
 if(reset){S.gen++;S.list=[];S.seen=new Set();S.offset=0;S.done=false;S.busy=false;S.wide=!!wide;S.regDone=!!S.q;$('#more').textContent='Load more stations';if(S.tab==='explore'){$('#list').innerHTML='';$('#more').hidden=true}
  if(S.q){const q=norm(S.q);for(const s of[...extra.add,...islMine,...named.flatMap(l=>l.stations)]){if(S.seen.has(s.stationuuid)||!norm([s.name,s.aka].join(' ')).includes(q)||(S.cc&&!S.wide&&s.countrycode!==S.cc))continue;S.seen.add(s.stationuuid);S.seen.add((s.url_resolved||s.url||'').replace(/\/+$/,''));S.seen.add(ukey(s));S.list.push(s)}
   for(const s of reg){if(!regFit(s)||regSeen(s))continue;S.seen.add(s.stationuuid);S.seen.add(ukey(s));S.list.push(s)}
   if(S.list.length&&S.tab==='explore')$('#list').innerHTML=S.list.map(row).join('')}}
 if(S.busy||S.done)return;
 const g=S.gen;S.busy=true;if(S.tab==='explore'&&!S.list.length)count('Tuning in…');
 const p=new URLSearchParams({limit:LIM,offset:S.offset,hidebroken:'true',order:S.order,reverse:S.order==='name'?'false':'true'});
 if(S.q)p.set('name',S.q);if(!S.wide){if(S.cc)p.set('countrycode',S.cc);if(S.lang)p.set('language',S.lang);if(S.tag)p.set('tag',S.tag)}if(S.secure)p.set('is_https','true');
 try{
  const r=await api('stations/search?'+p);if(g!==S.gen)return;
  if(!r.length&&!S.offset&&!S.list.length&&S.q&&!S.wide&&(S.cc||S.lang||S.tag)){S.busy=false;return load(true,true)}
  S.offset+=r.length;if(r.length<LIM)S.done=true;
  const add=r.filter(s=>{const k=(s.url_resolved||s.url||'').replace(/\/+$/,'');if(!s.stationuuid||S.seen.has(s.stationuuid)||S.seen.has(k)||S.seen.has(ukey(s)))return false;S.seen.add(s.stationuuid);S.seen.add(k);S.seen.add(ukey(s));return true}).map(slim);
  const at=S.list.length;S.list.push(...add);S.busy=false;
  if(S.tab==='explore')$('#list').insertAdjacentHTML('beforeend',add.map((s,j)=>row(s,at+j)).join(''));
  if(S.done)regAdd();
  if(S.tab==='explore'){$('#more').hidden=S.done||!S.list.length;countExplore()}
  if(!add.length&&!S.done)load(false);
 }catch(e){if(g!==S.gen)return;S.busy=false;regAdd();$('#more').textContent='Try again';if(S.tab==='explore'){count(S.list.length?`${fmt(S.list.length)} station${S.list.length===1?'':'s'}${describe()}. The main radio directory isn't reachable right now, so some may be missing.`:"Couldn't reach the radio directory. Check your connection, then search again.");$('#more').hidden=!S.list.length}}
}
const coll=new Intl.Collator(undefined,{sensitivity:'base',numeric:true});
const sortKey=s=>nm(s).replace(/^[^\p{L}\p{N}]+/u,'')||nm(s);
function filterIsl(){const q=norm($('#iq').value),a=islAll||[];
 islView=a.filter(s=>(!q||norm([s.name,s.aka,s.about,s.country,s.language,s.tags,s.category].join(' ')).includes(q))&&(!islCat||(s.category||'Islamic talk')===islCat)&&(!islCC||(s.countrycode||'--')===islCC))}
const CATS=['Quran','Lectures & dawah','Nasheed','Mosque live','Islamic talk'];
function islControls(){const a=islAll||[],cc=new Map(),cat=new Map();
 for(const s of a){const k=s.countrycode||'--';const o=cc.get(k)||{n:0,name:k==='--'?'Online (Quran reciters)':(s.country||k)};o.n++;cc.set(k,o);const c=s.category||'Islamic talk';cat.set(c,(cat.get(c)||0)+1)}
 $('#icats').innerHTML=[['',`All (${fmt(a.length)})`],...CATS.filter(c=>cat.get(c)).map(c=>[c,`${c} (${fmt(cat.get(c))})`])].map(([v,l])=>`<button class="chip${v===islCat?' on':''}" type="button" data-v="${esc(v)}">${esc(l)}</button>`).join('');
 const el=$('#icc');el.innerHTML='<option value="">All countries</option>'+[...cc].sort((x,y)=>x[1].name.localeCompare(y[1].name)).map(([k,o])=>`<option value="${esc(k)}">${esc(o.name)} (${fmt(o.n)})</option>`).join('');
 if(islCC&&!cc.has(islCC))islCC='';el.value=islCC}
function buildIsl(){
 if(!islAuto&&!extra.add.length&&!islMine.length){islAll=null;islView=[];return}
 const hide=new Set([...islHide,...extra.hide]),ids=new Set(),urls=new Set(),out=[];
 const push=s=>{if(!s||!s.stationuuid||hide.has(s.stationuuid)||hide.has(nm(s)))return;const u=(s.url_resolved||s.url||'').replace(/\/+$/,'');
  if(ids.has(s.stationuuid)||(u&&urls.has(u)))return;ids.add(s.stationuuid);if(u)urls.add(u);out.push(s)};
 extra.add.forEach(push);islMine.forEach(push);(islAuto||[]).forEach(push);
 islAll=out.map(s=>[sortKey(s),s]).sort((a,b)=>coll.compare(a[0],b[0])).map(x=>x[1]);islControls();filterIsl();
}
const inIsl=s=>!!s&&(islAll||[]).some(x=>x.stationuuid===s.stationuuid);
/* Favourite lists with a name of their own (Favs tab), e.g. "Tech & AI": the stations come from data/topics.json, found and
   test-played daily by tools/topics.py; what you add or remove yourself is kept on this phone */
let named=[],namedId=store.get('favList',''),namedCat='',namedView=[];
const okList=l=>l&&typeof l.id==='string'&&/^[a-z0-9-]{1,30}$/.test(l.id)&&typeof l.name==='string'&&Array.isArray(l.stations);
const goodSt=x=>x&&typeof x==='object'&&typeof x.stationuuid==='string'&&typeof x.name==='string'&&/^https:\/\//i.test(x.url_resolved||x.url||'');
function mineOf(id){const m=store.get('lists',{}),o=m&&typeof m==='object'&&m[id]||{};return{add:(Array.isArray(o.add)?o.add:[]).filter(x=>x&&typeof x==='object'&&typeof x.stationuuid==='string'&&typeof x.name==='string'),hide:(Array.isArray(o.hide)?o.hide:[]).filter(x=>typeof x==='string')}}
function saveMine(id,o){let m=store.get('lists',{});if(!m||typeof m!=='object'||Array.isArray(m))m={};m[id]=o;store.set('lists',m)}
const namedOn=()=>named.find(l=>l.id===namedId)||null;
function namedAll(l){const m=mineOf(l.id),hide=new Set(m.hide),ids=new Set();return[...m.add,...l.stations].filter(x=>!hide.has(x.stationuuid)&&!ids.has(x.stationuuid)&&ids.add(x.stationuuid))}
function namedUI(){
 const l=namedOn(),all=l?namedAll(l):[],eps=l?podsOf(l):[],cats=l?[...(eps.length?[PODS]:[]),...[...new Set([...(l.categories||[]),...all.map(x=>x.category||'Added by you')])].filter(c=>all.some(x=>(x.category||'Added by you')===c))]:[];
 if(!cats.includes(namedCat))namedCat='';namedView=namedCat===PODS?podOrder(eps):all.filter(x=>!namedCat||(x.category||'Added by you')===namedCat);
 const chip=(on,at,v,t)=>`<button class="chip${on?' on':''}" type="button" aria-pressed="${on}" data-${at}="${esc(v)}">${esc(t)}</button>`;
 $('#flists').innerHTML=chip(!l,'l','','My favorites')+named.map(x=>chip(l===x,'l',x.id,`${x.name} (${fmt(namedAll(x).length)})`)).join('');
 $('#fcats').hidden=cats.length<2;$('#fcats').innerHTML=cats.length<2?'':chip(!namedCat,'c','','All')+cats.map(c=>chip(namedCat===c,'c',c,`${c} (${fmt(c===PODS?eps.length:all.filter(x=>(x.category||'Added by you')===c).length)})`)).join('');
 $('#favLists').hidden=S.tab!=='favs'||!named.length;
}
const namedShow=()=>{namedUI();if(S.tab==='favs')render()};
function setNamed(j){named=(j&&Array.isArray(j.lists)?j.lists:[]).filter(okList).map(l=>({id:l.id,name:l.name,categories:(Array.isArray(l.categories)?l.categories:[]).filter(x=>typeof x==='string'),stations:l.stations.filter(goodSt)}));namedShow();if(S.cur)paint()}
async function loadNamed(){try{const r=await fetch('data/topics.json',{cache:'no-cache'});if(r.ok)setNamed(await r.json())}catch(e){}}
/* Tanzanian and Somali stations the directory lacks, found and test-played every day by tools/regional.py */
let reg=[];
async function loadRegional(){try{const r=await fetch('data/regional.json',{cache:'no-cache'});if(!r.ok)return;const j=await r.json();
 reg=(Array.isArray(j.stations)?j.stations:[]).filter(x=>x&&typeof x.stationuuid==='string'&&typeof x.name==='string'&&/^https:\/\//i.test(x.url_resolved||x.url||'')&&/^[A-Z]{2}$/.test(x.countrycode||''))}catch(e){}}
const ukey=s=>(s.url_resolved||s.url||'').replace(/[\/;]+$/,'').replace(/^https?:\/\//i,'').toLowerCase();
const has=(f,v)=>!f||(v||'').toLowerCase().includes(f.toLowerCase());
const regFit=s=>(S.wide||!S.cc||s.countrycode===S.cc)&&(S.wide||has(S.lang,s.language))&&(S.wide||has(S.tag,s.tags))&&(!S.q||norm(s.name).includes(norm(S.q)));
const regSeen=s=>S.seen.has(s.stationuuid)||S.seen.has(ukey(s));
function regAdd(){
 if(S.regDone||!(S.cc||S.lang||S.tag))return;S.regDone=true;
 const add=reg.filter(s=>regFit(s)&&!regSeen(s));if(!add.length)return;
 for(const s of add){S.seen.add(s.stationuuid);S.seen.add(ukey(s))}
 const at=S.list.length;S.list.push(...add);
 if(S.order==='name'){S.list.sort((a,b)=>coll.compare(sortKey(a),sortKey(b)));if(S.tab==='explore')$('#list').innerHTML=S.list.map(row).join('')}
 else if(S.tab==='explore')$('#list').insertAdjacentHTML('beforeend',add.map((s,j)=>row(s,at+j)).join(''));
}
async function loadExtra(){try{const r=await fetch('islamic-extra.json',{cache:'no-cache'});if(!r.ok)return;const j=await r.json();
 extra={add:(Array.isArray(j.add)?j.add:[]).filter(x=>x&&typeof x.stationuuid==='string'&&/^https:\/\//i.test(x.url||'')),hide:(Array.isArray(j.hide)?j.hide:[]).map(String)};
 buildIsl();if(S.tab==='islamic')render();paint()}catch(e){}}
async function loadIsl(force){
 if(islBusy||(!force&&islFrom==='file'&&islAuto))return;
 islBusy=true;islErr=false;
 try{const r=await fetch('data/islamic.json',{cache:'no-cache'});if(r.ok){const j=await r.json();
  if(Array.isArray(j.stations)&&j.stations.length){islFrom='file';islAuto=j.stations.filter(x=>x&&typeof x.stationuuid==='string'&&/^https?:\/\//i.test(x.url_resolved||'')&&(!S.secure||/^https:/i.test(x.url_resolved)));
   islBusy=false;buildIsl();if(S.tab==='islamic')render();paint();return}}}catch(e){}
 islBusy=false;return gatherIsl(force)}
async function gatherIsl(force){
 if(islBusy)return;
 const c=store.get('isl2',null);
 if(!force&&!islAuto&&c&&c.secure===S.secure&&Array.isArray(c.list)){islAuto=c.list;buildIsl();if(S.tab==='islamic')render()}
 if(!force&&islAuto&&c&&c.secure===S.secure&&Date.now()-c.t<864e5)return;
 islBusy=true;islErr=false;
 const best=new Map(),urls=new Set(),jobs=ISL_Q.slice();let done=0,fails=0;
 const add=s=>{
  if(!s||!s.stationuuid)return;const txt=(s.name||'')+' '+(s.tags||'');
  if(!ISL_RX.test(txt)||SHIA_RX.test(txt)||String(s.countrycode).toUpperCase()==='IR')return;
  const u=(s.url_resolved||s.url||'').replace(/\/+$/,'');if(urls.has(u))return;urls.add(u);
  const k=sortKey(s).toLowerCase()+'|'+(s.countrycode||'');const o=best.get(k);
  if(!o||(s.clickcount||0)>(o.clickcount||0))best.set(k,s);
 };
 const work=async()=>{while(jobs.length){const[k,v]=jobs.shift();
  const p=new URLSearchParams({[k]:v,limit:'500',hidebroken:'true',order:'clickcount',reverse:'true'});if(S.secure)p.set('is_https','true');
  try{(await api('stations/search?'+p)).forEach(add)}catch(e){fails++}
  done++;if(!islAuto&&S.tab==='islamic')count(`Gathering Sunni Islamic stations… ${Math.round(done/ISL_Q.length*100)}%`)}};
 await Promise.all([work(),work(),work(),work()]);
 islBusy=false;
 if(fails===ISL_Q.length){islErr=!islAuto;if(S.tab==='islamic')render();return}
 const list=[...best.values()].map(slim);
 try{localStorage.removeItem('wr.isl')}catch(e){}
 store.set('isl2',{t:Date.now(),secure:S.secure,list});islAuto=list;buildIsl();if(S.tab==='islamic')render();paint();
}
async function meta(){
 api('stats').then(st=>{$('#stat').textContent=`${fmt(st.stations)} stations · ${fmt(st.countries)} countries · ${fmt(st.languages)} languages`}).catch(()=>{$('#stat').textContent='Station directory is not reachable right now'});
 api('countries?hidebroken=true').then(c=>{const m=new Map(),put=(k,name,n)=>{const o=m.get(k);if(o)o.n+=n;else m.set(k,{name:name||k,n})};
  for(const x of c){const k=String(x.iso_3166_1||'').toUpperCase();if(/^[A-Z]{2}$/.test(k)&&x.stationcount)put(k,x.name,x.stationcount)}
  for(const s of reg)put(s.countrycode,s.country,1);
  fill('cc','All countries',[...m].sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(([k,o])=>[k,o.name,o.n]),S.cc)}).catch(()=>{});
 api('languages?order=stationcount&reverse=true&hidebroken=true&limit=400').then(l=>fill('lang','All languages',l.filter(x=>x.name&&x.stationcount>=3).sort((a,b)=>a.name.localeCompare(b.name)).map(x=>[x.name,cap(x.name),x.stationcount]),S.lang)).catch(()=>{});
 api('tags?order=stationcount&reverse=true&hidebroken=true&limit=300').then(t=>fill('tag','All genres',t.filter(x=>x.name&&x.name.length<30).map(x=>[x.name,cap(x.name),x.stationcount]),S.tag)).catch(()=>{});
}
function fill(id,all,items,val){const el=$('#'+id);el.innerHTML=`<option value="">${all}</option>`+items.map(([v,t,n])=>`<option value="${esc(v)}">${esc(t)} (${fmt(n)})</option>`).join('');setSel(el,val)}
function setSel(el,v){if(v&&![...el.options].some(o=>o.value===v))el.insertAdjacentHTML('beforeend',`<option value="${esc(v)}">${esc(el.id==='cc'?v:cap(v))}</option>`);el.value=v||''}
function markChips(){$$('#chips .chip').forEach(b=>{const f=CHIPS[+b.dataset.c][1],k=Object.keys(f)[0];b.classList.toggle('on',k?S[k]===f[k]:!S.q&&!S.cc&&!S.lang&&!S.tag)})}
function sync(){filtBadge();$('#q').value=S.q;setSel($('#cc'),S.cc);setSel($('#lang'),S.lang);setSel($('#tag'),S.tag);$('#order').value=S.order;$('#secure').checked=S.secure;markChips()}
const saveF=()=>{store.set('filters',{q:S.q,cc:S.cc,lang:S.lang,tag:S.tag,order:S.order,secure:S.secure});filtBadge()};
function apply(f){S.q=f.q||'';S.cc=f.cc||'';S.lang=f.lang||'';S.tag=f.tag||'';sync();saveF();load(true)}

/* ---------- player: keeps the stream alive ---------- */
const au=new Audio();au.preload='none';au.volume=+store.get('vol',1);$('#vol').value=au.volume;
let hls=null,hlsLib=null,switching=false,pending=false,lastT=-1,stuck=0,rt=0,shown='';
const needHls=()=>hlsLib||(hlsLib=new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='vendor/hls-1.7.4.min.js';sc.integrity='sha384-p9vgU/7IYJWd3I4STrtqxqR/2cAQlhIX7D/HrTnIMEjjcUox165b7se7sxmm3zDg';sc.onload=()=>ok(window.Hls);sc.onerror=()=>{hlsLib=null;no()};document.head.appendChild(sc)}));
const streamUrl=s=>{let u=s.url_resolved||s.url||'';if(WEB&&/^http:/i.test(u))u='https:'+u.slice(5);return u};
/* auto = a reconnect or a resume the app started by itself, not a tap */
async function start(auto){
 const s=S.cur;if(!s)return;const ep=isEp(s);savePos();
 clearTimeout(rt);pending=false;switching=true;lastT=-1;stuck=0;setStatus(ep?'Loading…':'Connecting…','wait');
 if(hls){hls.destroy();hls=null}
 podLoad(ep?s:null);
 const u=ep?podUrl(s):streamUrl(s),isH=!ep&&(s.hls==1||/\.m3u8($|\?)/i.test(u));
 try{
  if(isH&&!au.canPlayType('application/vnd.apple.mpegurl')){
   const H=await needHls();if(S.cur!==s)return;
   if(H&&H.isSupported()){hls=new H();hls.on(H.Events.ERROR,(e,d)=>{if(d&&d.fatal)fail()});hls.loadSource(u);hls.attachMedia(au)}else au.src=u;
  }else au.src=u;
  if(ep)au.playbackRate=podRate;
  await au.play();switching=false;if(!S.want&&S.cur===s){if(ep)au.pause();else stop()}
 }catch(err){
  switching=false;if(S.cur!==s||!S.want)return;
  if(err&&err.name==='NotAllowedError'){
   if(document.hidden)park(ep?'Ready · starts when you come back':'Signal dropped while in the background · carries on when you come back');
   else{S.want=false;setStatus(auto?'Tap ▶ to carry on':'Tap play to listen','idle');paint();if(auto)nudge(true)}}
  else if(!(err&&err.name==='AbortError'))fail();
 }
 media();
}
function fail(){
 if(!S.want||!S.cur||pending)return;savePos();switching=false;S.tries++;
 /* in the background or locked, iPhone pauses the app's timers once the sound stops, so a delayed retry never runs:
    reconnect straight away, inside this event, and if that is refused keep the station ready for when you're back */
 if(document.hidden){if(S.tries<=2){start(true);return}park('Signal dropped while in the background · carries on when you come back');return}
 if(S.tries<=3){pending=true;setStatus(`Signal lost, reconnecting (${S.tries} of 3)…`,'wait');clearTimeout(rt);rt=setTimeout(()=>start(true),1200*S.tries);return}
 if(isEp(S.cur)){stop();setStatus(navigator.onLine===false?'You are offline. Episodes need the internet.':"This episode won't play right now. Try again, or pick another one.",'err');return}
 if($('#skip').checked&&S.queue.some(x=>!isEp(x)&&x.stationuuid!==S.cur.stationuuid)){toast(`${nm(S.cur)} is off air. Moving to the next station.`);step(1);return}
 stop();setStatus('This station is off air right now. Try another one.','err');
}
function stop(){savePos();podLoad(null);S.want=false;pending=false;clearTimeout(rt);switching=true;au.pause();if(hls){hls.destroy();hls=null}au.removeAttribute('src');au.load();switching=false;paint()}
au.addEventListener('playing',()=>{if(isEp(S.cur)){if(!S.want){au.pause();return}setStatus('Playing','live');media()}else{S.tries=0;setStatus('Live','live')}paint()});
au.addEventListener('waiting',()=>{if(S.want&&!pending)setStatus('Buffering…','wait')});
au.addEventListener('error',()=>{if(!switching&&au.getAttribute('src'))fail()});
au.addEventListener('ended',()=>{if(!S.want)return;if(isEp(S.cur)&&!cutShort())podEnd();else fail()});
au.addEventListener('pause',()=>{if(!switching&&!pending&&S.want&&!au.ended&&!au.error){
 savePos();S.want=false;
 if(document.hidden&&$('#resume').checked){resumeAfter=true;store.set('resumeOnOpen',Date.now());setStatus('Paused by another app · resumes when you come back','idle')}
 else setStatus('Paused','idle');
 paint()}});
/* Another app (video, call, voice note) took the sound while World Radio was in the background:
   phones don't let a web page restart sound from the background, so pick up as soon as you're back. */
let resumeAfter=false;var waveMode='idle',wv=null;
function comeBack(){if(document.hidden||!resumeAfter||!S.cur||S.want)return;resumeAfter=false;store.set('resumeOnOpen',0);S.want=true;S.tries=0;pending=false;paint();go(true)}
/* keep the station ready: lock-screen controls stay on World Radio (▶ there restarts it), and it carries on when you're back.
   The time is saved too, in case iPhone closes the app while you're in other apps. */
function park(msg){S.want=false;pending=false;clearTimeout(rt);switching=false;
 if($('#resume').checked){resumeAfter=true;store.set('resumeOnOpen',Date.now())}
 setStatus(msg,'idle');paint();media()}
const nudge=on=>$$('.js-play').forEach(b=>b.classList.toggle('nudge',!!on));
document.addEventListener('visibilitychange',comeBack);window.addEventListener('focus',comeBack);window.addEventListener('pageshow',comeBack);
setInterval(()=>{if(!S.want||switching||pending)return;const t=au.currentTime;if(!au.paused&&t>lastT+.05){lastT=t;stuck=0;return}if(++stuck>=4){stuck=0;fail()}},4000);

/* carry on: an episode still in the player just continues, everything else is opened again */
function go(auto){
 if(isEp(S.cur)&&podNow===S.cur.stationuuid&&au.getAttribute('src')&&!au.error&&au.readyState>=1){lastT=-1;stuck=0;const s=S.cur;setStatus('Loading…','wait');au.playbackRate=podRate;au.play().catch(()=>{if(S.want&&S.cur===s)start(auto)});media();return}
 start(auto)}
function halt(){if(!isEp(S.cur))return stop();savePos();S.want=false;pending=false;clearTimeout(rt);au.pause();paint()}

function play(s,q,i){
 savePos();
 resumeAfter=false;store.set('resumeOnOpen',0);nudge(false);S.cur=s;S.queue=q&&q.length?q:[s];S.idx=i??S.queue.findIndex(x=>x.stationuuid===s.stationuuid);S.want=true;S.tries=0;pending=false;
 recent=[slim(s),...recent.filter(x=>x.stationuuid!==s.stationuuid)].slice(0,50);store.set('recent',recent);store.set('last',slim(s));
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s.stationuuid))api('url/'+encodeURIComponent(s.stationuuid)).catch(()=>{});   // vote a click in the directory (its own stations only)
 paint();start();
 if(S.tab==='recent')render();
 if(S.queue===S.list&&S.idx>=S.list.length-3)load(false);
}
function step(d){const q=S.queue;if(!S.cur||!q.length)return toggle();let i=S.idx<0?0:S.idx;for(let n=0;n<q.length;n++){i=(i+d+q.length)%q.length;if(!isEp(q[i]))return play(q[i],q,i)}toggle()}   // Prev and Next change stations, never into an episode
function toggle(){
 resumeAfter=false;store.set('resumeOnOpen',0);nudge(false);
 if(!S.cur){const r=rows();return r.length?play(r[0],r,0):surprise()}
 if(S.want){halt();setStatus('Paused','idle')}else{S.want=true;S.tries=0;pending=false;paint();go()}
}
async function refill(){try{const p=new URLSearchParams({order:'random',limit:'30',hidebroken:'true'});if(S.secure)p.set('is_https','true');pool=(await api('stations/search?'+p)).map(slim)}catch(e){pool=[]}}
async function surprise(){
 if(pool.length){const q=pool;pool=[];play(q[0],q,0);refill();return}
 toast('Spinning the globe…');await refill();if(pool.length){const q=pool;pool=[];play(q[0],q,0);refill()}else toast("Couldn't reach the radio directory")
}
function fav(s){
 if(!s)return;if(isEp(s))return podSave(s);const on=isFav(s);
 setFavs(on?favs.filter(f=>f.stationuuid!==s.stationuuid):[...favs,slim(s)]);{const n=favs.findIndex(f=>f.stationuuid===s.stationuuid)+1;toast(on?'Removed from favorites':n&&n<=8?`Saved to preset ${n}`:'Saved to favorites')}
 if(S.tab==='favs')render();else{$$('.st').forEach(li=>{if(li.dataset.u===s.stationuuid){const b=li.querySelector('.star');b.classList.toggle('is',!on);b.setAttribute('aria-label',(on?'Add to':'Remove from')+' favorites')}});if(S.tab==='islamic')islMeta()}
 paint();
}
function media(){
 if(!('mediaSession' in navigator)||!S.cur)return;const s=S.cur;
 try{navigator.mediaSession.metadata=new MediaMetadata({title:nm(s),artist:isEp(s)?s.show:[s.country,cap(lang1(s))].filter(Boolean).join(' · ')||'Live radio',album:'World Radio',artwork:/^https:/i.test(s.favicon||'')?[{src:s.favicon,sizes:'512x512'}]:isEp(s)?[{src:new URL('icons/icon-512.png',location.href).href,sizes:'512x512',type:'image/png'}]:[]})}catch(e){}
 lockKeys();podPlace();
}
if('mediaSession' in navigator){const h=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
 h('play',()=>{if(!S.want)toggle()});h('pause',()=>{if(S.want)toggle()});h('stop',()=>{if(S.want)toggle()})}
/* lock screen: a station gets previous and next, an episode gets back 15, forward 30 and a place you can drag */
let lockFor='';function lockKeys(){const m=isEp(S.cur)?'ep':'st';if(lockFor===m||!('mediaSession' in navigator))return;lockFor=m;const ep=m==='ep',h=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
 h('nexttrack',ep?null:()=>step(1));h('previoustrack',ep?null:()=>step(-1));h('seekbackward',ep?d=>podSkip(-(d&&d.seekOffset||15)):null);h('seekforward',ep?d=>podSkip(d&&d.seekOffset||30):null);h('seekto',ep?d=>{if(d&&isFinite(d.seekTime))podSeek(d.seekTime)}:null)}
lockKeys();

/* ---------- receiver paint ---------- */
const lonOf=s=>{const g=parseFloat(s.geo_long);if(Number.isFinite(g)&&g!==0&&Math.abs(g)<=180)return[g,false];const c=LON[String(s.countrycode||'').toUpperCase()];return c==null?null:[c,true]};
let view='radio';const dockShow=()=>{$('#dock').hidden=!(view!=='radio'&&S.cur)};
function paint(){
 const s=S.cur,on=S.want,f=isFav(s);podMode(isEp(s));
 $$('.js-play').forEach(b=>{b.innerHTML=on?I.pause:I.play;b.setAttribute('aria-label',on?'Pause':'Play');b.classList.toggle('on',on)});
 $('#playLbl').textContent=on?'Pause':'Play';$('#lcd').classList.toggle('idle',!on);renderPresets();
 $$('.js-fav').forEach(b=>{b.innerHTML=I.star;b.classList.toggle('is',f);b.setAttribute('aria-label',cap(starTip(s,f)))});
 try{if('mediaSession' in navigator)navigator.mediaSession.playbackState=on?'playing':'paused'}catch(e){}
 dockShow();$('#islBtn').hidden=!s||isEp(s);$('#listBtns').innerHTML=s&&!isEp(s)?named.map(l=>`<button class="lnk" type="button" data-l="${esc(l.id)}">${namedAll(l).some(x=>x.stationuuid===s.stationuuid)?'Remove from':'Add to'} ${esc(l.name)}</button>`).join(''):'';podPaint();if(!s)return;
 $('#islBtn').textContent=inIsl(s)?'Remove from Islamic list':'Add to Islamic list';
 if(shown!==s.stationuuid){shown=s.stationuuid;
  const n=nm(s),mq=$('#nName');mq.textContent=`${n} · ${n} · `;mq.style.animationDuration=Math.max(10,n.length*.5)+'s';$('#dName').textContent=n;
  $('#nSub').textContent=[quality(s)||'Stream',cap(lang1(s))].filter(Boolean).join(' · ');
  {const el=$('#dLogo');el.style.setProperty('--h',`hsl(${hue(s)} 46% 36%)`);el.innerHTML=logoIn(s)}
  const L=lonOf(s),nd=$('#needle');nd.style.left=L?((L[0]+180)/360*100)+'%':'50%';nd.classList.toggle('lost',!L);
  $('#dcap').textContent=[s.countrycode||s.country||'',L?`${L[1]?'~':''}${Math.abs(L[0]).toFixed(1)}°${L[0]<0?'W':'E'}`:''].filter(Boolean).join(' · ');
  const w=$('#nWeb'),hp=s.homepage||'';if(/^https?:\/\//i.test(hp)){w.href=hp;w.hidden=false}else w.hidden=true;w.textContent=isEp(s)?'Episode page':'Station website';
  $('#copy').hidden=!(s.url_resolved||s.url);$('#copy').textContent=isEp(s)?'Copy audio link':'Copy stream link';
  document.title=nm(s)+' · World Radio';
  $$('.st').forEach(li=>li.classList.toggle('on',li.dataset.u===s.stationuuid));
 }
}
const dial=$('#dial');
function drawDial(){
 const W=dial.clientWidth,H=dial.clientHeight;if(!W)return;const x=l=>((l+180)/360*W).toFixed(1);let g='';
 for(let l=-180;l<=180;l+=5){const M=l%30===0;g+=`<line x1="${x(l)}" x2="${x(l)}" y1="${H-(M?13:8)}" y2="${H-1}" stroke="currentColor" stroke-opacity="${M?.75:.4}" stroke-width="${M?1.4:1}"/>`}
 [[-98,'AMERICAS'],[14,W<360?'EUR · AFR':'EUROPE · AFRICA'],[92,'ASIA'],[150,'PACIFIC']].forEach(([l,t])=>g+=`<text x="${x(l)}" y="11" text-anchor="middle" fill="currentColor" font-size="10" font-family="'Share Tech Mono', monospace">${t}</text>`);
 dial.innerHTML=g;
}
const dro=new ResizeObserver(drawDial);dro.observe(dial);

/* ---------- events ---------- */
$('#play').onclick=$('#dPlay').onclick=toggle;
$('#next').onclick=$('#dNext').onclick=()=>step(1);
$('#prev').onclick=()=>step(-1);
$('#nFav').onclick=$('#dFav').onclick=()=>fav(S.cur);
$('#rand').onclick=surprise;
$('#islBtn').onclick=()=>{const s=S.cur;if(!s)return;
 if(inIsl(s)){islMine=islMine.filter(x=>x.stationuuid!==s.stationuuid);islHide.add(s.stationuuid);toast('Removed from your Islamic list')}
 else{islHide.delete(s.stationuuid);if(!islMine.some(x=>x.stationuuid===s.stationuuid))islMine=[slim(s),...islMine];toast('Added to your Islamic list')}
 store.set('islMine',islMine);store.set('islHide',[...islHide]);buildIsl();if(S.tab==='islamic')render();paint()};
$('#listBtns').addEventListener('click',e=>{const b=e.target.closest('[data-l]'),s=S.cur,l=b&&named.find(x=>x.id===b.dataset.l);if(!l||!s)return;
 const m=mineOf(l.id),id=s.stationuuid,on=namedAll(l).some(x=>x.stationuuid===id);
 m.add=m.add.filter(x=>x.stationuuid!==id);m.hide=m.hide.filter(x=>x!==id);
 if(on){if(l.stations.some(x=>x.stationuuid===id))m.hide.push(id)}else if(!l.stations.some(x=>x.stationuuid===id))m.add.unshift({...slim(s),category:undefined});
 saveMine(l.id,m);toast(`${on?'Removed from':'Added to'} ${l.name}`);namedShow();paint()});
$('#flists').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;namedId=b.dataset.l;namedCat='';store.set('favList',namedId);namedShow();$('#scroller').scrollTop=0});
$('#fcats').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;namedCat=b.dataset.c;namedShow();$('#scroller').scrollTop=0});
$('#copy').onclick=()=>{const u=S.cur&&(S.cur.url_resolved||S.cur.url);if(!u)return;try{navigator.clipboard.writeText(u).then(()=>toast('Link copied'),()=>toast(u))}catch(e){toast(u)}};
$('#waveMove').checked=store.get('waveMove',true);$('#waveMove').onchange=e=>{store.set('waveMove',e.target.checked);waveKick();reelKick()};
$('#resume').checked=store.get('resume',true);$('#resume').onchange=e=>{store.set('resume',e.target.checked);if(!e.target.checked){resumeAfter=false;store.set('resumeOnOpen',0);nudge(false)}};
$('#list').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const r=rows();
 if(b.dataset.f!=null)return fav(r[+b.dataset.f]);
 if(b.dataset.i!=null){const i=+b.dataset.i,s=r[i];if(!s)return;if(S.cur&&S.cur.stationuuid===s.stationuuid&&S.want)return;if(S.cur&&S.cur.stationuuid===s.stationuuid)return toggle();play(s,r,i)}});
$('#count').addEventListener('click',e=>{if(e.target.id==='clear')apply({});
 if(e.target.id==='allq'){S.q=$('#iq').value.trim();sync();saveF();setView('explore');load(true)}});
$('#form').addEventListener('submit',e=>{e.preventDefault();clearTimeout(qt);S.q=$('#q').value.trim();saveF();markChips();load(true);$('#q').blur()});
/* results follow your typing, like the Islamic filter: a search starts once you pause */
let qt=0;$('#q').addEventListener('input',()=>{clearTimeout(qt);const v=$('#q').value.trim();if(v===S.q||(v.length>0&&v.length<2))return;
 qt=setTimeout(()=>{if($('#q').value.trim()!==v||v===S.q)return;S.q=v;saveF();markChips();load(true)},650)});
$('#q').addEventListener('search',()=>{if(!$('#q').value&&S.q){S.q='';saveF();markChips();load(true)}});
for(const k of['cc','lang','tag'])$('#'+k).addEventListener('change',e=>{S[k]=e.target.value;saveF();markChips();load(true)});
$('#order').addEventListener('change',e=>{S.order=e.target.value;saveF();load(true)});
$('#secure').addEventListener('change',e=>{S.secure=e.target.checked;saveF();load(true);refill();islAuto=null;islFrom='';buildIsl();loadIsl()});
$('#chips').innerHTML=CHIPS.map(([l],i)=>`<button class="chip" type="button" data-c="${i}">${l}</button>`).join('');
$('#chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;const f=CHIPS[+b.dataset.c][1],k=Object.keys(f)[0];
 if(!k)return apply({});if(k==='open')return openFilter(f.open);S[k]=S[k]===f[k]?'':f[k];sync();saveF();load(true)});
const HASH={radio:'',explore:'explore',islamic:'islamic',favs:'favorites',recent:'recent'};
/* Back (Android button, swipe back) works inside the app: Radio is home, every other tab is one step away,
   and an open panel closes first. Only Back on the Radio screen leaves the app. */
const hurl=v=>location.pathname+location.search+(HASH[v]?'#'+HASH[v]:'');
const hst=()=>(history.state&&history.state.wr)||'';
function histView(v){try{
 if(v==='radio'){if(hst()==='tab')history.back();else history.replaceState({wr:'base'},'',hurl(v))}
 else if(hst()==='tab')history.replaceState({wr:'tab'},'',hurl(v));
 else{if(hst()!=='base')history.replaceState({wr:'base'},'',hurl('radio'));history.pushState({wr:'tab'},'',hurl(v))}
}catch(e){}}
function histPanel(){try{history.pushState({wr:'panel',v:view},'',location.href)}catch(e){}}
function histPanelDone(){try{if(hst()==='panel')history.back()}catch(e){}}
function setView(v,fromHistory){
 if(!(v in HASH))v='radio';const changed=v!==view;view=v;store.set('view',v);
 $$('.nav').forEach(x=>x.setAttribute('aria-current',String(x.dataset.v===v)));
 $('#vRadio').hidden=v!=='radio';$('#vBrowse').hidden=v==='radio';
 if(v!=='radio'){S.tab=v;store.set('tab',v);$('#finder').hidden=v!=='explore';$('#isl').hidden=v!=='islamic';$('#islHint').hidden=v!=='islamic';namedUI();
  render();if(v==='islamic')loadIsl();if(changed)$('#scroller').scrollTop=0}
 if(!fromHistory)histView(v);
 dockShow();if(v==='radio')requestAnimationFrame(fitRadio);waveKick();reelKick();
}
$$('.nav').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.v)));
const hashView=()=>{const h=location.hash.slice(1);return Object.keys(HASH).find(k=>HASH[k]===h)||'radio'};
window.addEventListener('popstate',()=>{
 if(!$('#sheet').hidden){closeSheet(true);return}
 if(!$('#cSheet').hidden){closeColour(true);return}
 const v=hashView();if(v!==view)setView(v,true);
});
window.addEventListener('hashchange',()=>{const v=hashView();if(v!==view)setView(v,true)});
$('.dtx').onclick=$('#dLogo').onclick=()=>setView('radio');

/* the radio screen always fits the phone exactly: taller phones get a taller display, shorter ones a slightly smaller radio */
function fitRadio(){
 const v=$('#vRadio'),f=$('#fit');if(v.hidden)return;
 f.style.zoom='';f.style.width='';f.style.minHeight='';f.classList.add('measure');
 const H=v.clientHeight,W=v.clientWidth,nat=f.scrollHeight;f.classList.remove('measure');v.style.overflowY=nat*.55>H?'auto':'';   // a phone held sideways is too short: scroll to the lower keys
 if(!H||!nat)return;
 if(nat<=H){f.style.minHeight=H+'px';return}
 const z=Math.max(.55,H/nat-.004);f.style.zoom=z;f.style.width=Math.min(W/z,620)+'px';f.style.minHeight=(H/z)+'px';
}
const fro=new ResizeObserver(()=>fitRadio());fro.observe($('#vRadio'));
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitRadio);

/* Filters key: country, language, genre and sort stay folded away */
function filtBadge(){const n=[S.cc,S.lang,S.tag].filter(Boolean).length+(S.order!=='clickcount'?1:0);const b=$('#fbadge');b.textContent=n;b.hidden=!n}
function filtOpen(open){$('#fpanel').hidden=!open;$('#kFilt').setAttribute('aria-expanded',String(open));$('#kFilt').classList.toggle('lit',open)}
$('#kFilt').onclick=()=>filtOpen($('#fpanel').hidden);
/* "All countries…" and its two sisters: open the filters with that list dropped down */
function openFilter(id){filtOpen(true);const e=$('#'+id);e.scrollIntoView({block:'center'});e.focus({preventScroll:true});try{if(e.showPicker)e.showPicker()}catch(x){}}

/* Info sheet: station details, links and playback settings */
function openSheet(){const s=S.cur;
 $('#infoName').textContent=s?nm(s):'No station playing yet';
 $('#shT').textContent=isEp(s)?'Episode info & settings':'Station info & settings';
 $('#infoMeta').textContent=isEp(s)?[info(s),podNote(s)].filter(Boolean).join(' · '):s?[s.country,cap(lang1(s)),quality(s),s.category,tagsOf(s).join(', ')].filter(Boolean).join(' · '):'Pick a preset or a station to see its details here.';
 $('#sheet').hidden=false;$('#sheetX').focus()}
const closeSheet=fromHistory=>{if($('#sheet').hidden)return;$('#sheet').hidden=true;if(fromHistory!==true)histPanelDone();$('#kInfo').focus({preventScroll:true})};
$('#kInfo').onclick=()=>{openSheet();histPanel()};$('#sheetX').onclick=()=>closeSheet();
$('#sheet').addEventListener('click',e=>{if(e.target.id==='sheet')closeSheet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sheet').hidden)closeSheet()});
$('#iq').addEventListener('input',()=>{filterIsl();render()});
$('#icats').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;islCat=b.dataset.v;$$('#icats .chip').forEach(x=>x.classList.toggle('on',x===b));filterIsl();render()});
$('#icc').addEventListener('change',e=>{islCC=e.target.value;filterIsl();render()});
$('#starAll').addEventListener('click',()=>{
 const v=islView;if(!v.length)return;const on=v.every(isFav),before=favs.slice();
 const undo={label:'Undo',fn:()=>{setFavs(before);render();paint();toast('Favorites put back as they were')}};
 if(on){const drop=new Set(v.map(s=>s.stationuuid));setFavs(favs.filter(f=>!drop.has(f.stationuuid)));toast(`Removed ${fmt(v.length)} station${v.length===1?'':'s'} from favorites`,undo)}
 else{const add=v.filter(s=>!isFav(s)).map(slim);setFavs([...favs,...add]);toast(`Starred ${fmt(add.length)} station${add.length===1?'':'s'}`,undo)}
 render();paint();
});
$('#toast').addEventListener('click',e=>{if(e.target.closest('.tact')&&tAct){const f=tAct.fn;tAct=null;$('#toast').classList.remove('show','act');f()}});
$('#more').onclick=()=>load(false);
const io=new IntersectionObserver(es=>{if(es[0].isIntersecting&&S.tab==='explore'&&view==='explore')load(false)},{root:$('#scroller'),rootMargin:'700px 0px'});io.observe($('#more'));
document.addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea')||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key===' '){e.preventDefault();toggle()}else if(e.key==='ArrowRight')isEp(S.cur)?podSkip(30):step(1);else if(e.key==='ArrowLeft')isEp(S.cur)?podSkip(-15):step(-1);else if(e.key==='f')fav(S.cur)});

document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.closest('.logo'))t.remove()},true);

/* ---------- podcasts: new episodes for a named list ("Tech & AI"). tools/podcasts.py reads the shows' public feeds every
   day into data/podcasts.json; each episode plays from its show's own server. The phone keeps your place in every episode,
   the ones you saved, and the speed. ---------- */
const PODS='Podcasts',DAY=864e5;
let pods={list:'',eps:[],by:new Map(),gen:'',t:0},podSaved=stList('podSaved').filter(isEp),podNow='',podAt=null,podTry=0,podRate=[1,1.25,1.5,2,.75].includes(store.get('podRate',1))?store.get('podRate',1):1,posT=0;
let podPos=(()=>{const v=store.get('podPos',{}),o={};if(v&&typeof v==='object'&&!Array.isArray(v))for(const[k,x]of Object.entries(v))if(Array.isArray(x)&&x.length>=4&&x.every(n=>typeof n==='number'&&isFinite(n)))o[k]=x;return o})();   // id: [place, length, when, finished]
const hms=t=>{t=Math.max(0,Math.floor(t||0));const h=Math.floor(t/3600),m=Math.floor(t/60)%60,x=String(t%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
const mins=t=>{const m=Math.max(1,Math.round(t/60)),h=Math.floor(m/60);return h?`${h} h${m%60?` ${m%60} min`:''}`:`${m} min`};
const dayOf=s=>{const d=new Date(s.at||'');return isNaN(d)?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',...(d.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})};
const lenOf=s=>s.dur>0?mins(s.dur):'';
const podUrl=s=>(pods.by.get(s.stationuuid)||s).url;
const podIn=s=>{const p=podPos[s.stationuuid];return p&&!p[3]&&p[0]>=20?p:null},podDone=s=>!!(podPos[s.stationuuid]||[])[3];
const podNote=s=>{const p=podIn(s);return p?(p[1]>p[0]?mins(p[1]-p[0])+' left':'Started'):podDone(s)?'Listened':''};
const podBar=s=>{const p=podIn(s);return `<span class="pbar"${p?'':' hidden'} aria-hidden="true"><i style="width:${p&&p[1]?(p[0]/p[1]*100).toFixed(1):0}%"></i></span>`};
function setPods(j){
 const ok=x=>x&&typeof x==='object',id=x=>typeof x==='string'&&/^[\w-]{1,40}$/.test(x),web=x=>typeof x==='string'&&/^https:\/\//i.test(x),eps=[];
 if(!ok(j)||!Array.isArray(j.shows)||typeof j.list!=='string')return;
 for(const w of j.shows){if(!ok(w)||!id(w.id)||typeof w.name!=='string'||!Array.isArray(w.episodes))continue;
  for(const e of w.episodes){if(!ok(e)||!id(e.id)||typeof e.title!=='string'||!e.title||!web(e.url)||isNaN(new Date(e.at)))continue;
   eps.push({stationuuid:`pod-${w.id}-${e.id}`,kind:'episode',name:e.title,show:w.name,ini:typeof w.ini==='string'?w.ini.slice(0,2):'',at:e.at,dur:+e.dur||0,url:e.url,url_resolved:e.url,homepage:web(e.link)?e.link:web(w.homepage)?w.homepage:'',favicon:'',language:'english',category:PODS,start:w.start===true})}}
 eps.sort((a,b)=>new Date(b.at)-new Date(a.at));
 pods={list:j.list,eps,by:new Map(eps.map(e=>[e.stationuuid,e])),gen:String(j.generated||''),t:Date.now()};
 namedShow()}
async function loadPods(){try{const r=await fetch('data/podcasts.json',{cache:'no-cache'});if(!r.ok)return;const j=await r.json();if(pods.gen&&j&&j.generated===pods.gen){pods.t=Date.now();return}setPods(j)}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pods.t&&Date.now()-pods.t>3*36e5)loadPods()});   // the app can stay open for days
const podsOf=l=>{if(!l||l.id!==pods.list||!pods.eps.length)return[];const old=[...podSaved,...recent.filter(e=>isEp(e)&&podIn(e))],ids=new Set(pods.by.keys());return[...pods.eps,...old.filter(e=>!ids.has(e.stationuuid)&&ids.add(e.stationuuid))]};
const podTab=()=>namedCat===PODS&&!!podsOf(namedOn()).length;
const podGroup=e=>podIn(e)?0:podSaved.some(x=>x.stationuuid===e.stationuuid)?1:2;
const podOrder=eps=>eps.map(e=>[podGroup(e),podGroup(e)?-new Date(e.at):-podPos[e.stationuuid][2],e]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);
function podList(r){
 const mid=d=>{d=new Date(d);d.setHours(0,0,0,0);return d.getTime()},now=mid(Date.now());let last='';
 return r.map((e,i)=>{const g=podGroup(e),n=Math.round((now-mid(e.at))/DAY),h=g===0?'Carry on listening':g===1?'Saved episodes':n<=0?'Today':n===1?'Yesterday':n<7?new Date(e.at).toLocaleDateString('en-GB',{weekday:'long'}):n<14?'Last week':n<31?'Earlier this month':'Older';
  const t=h===last?'':`<li class="lh" role="presentation"><span role="heading" aria-level="2">${h}</span></li>`;last=h;return t+row(e,i)}).join('')}
/* cards above the live stations: the ones you started, then the newest of the well-known shows, then of the others; two at most from one show */
let podCards=[];
function podPick(eps){const n={},go=eps.filter(podIn).sort((a,b)=>podPos[b.stationuuid][2]-podPos[a.stationuuid][2]).slice(0,3),ids=new Set(go.map(e=>e.stationuuid));
 return[...go,...[...pods.eps.filter(e=>e.start),...pods.eps.filter(e=>!e.start)].filter(e=>!ids.has(e.stationuuid)&&!podDone(e)&&(n[e.show]=(n[e.show]||0)+1)<=2)].slice(0,14)}
function podStrip(){
 const l=namedOn(),on=S.tab==='favs'&&!!l&&!namedCat&&!!podsOf(l).length,box=$('#pods');podCards=on?podPick(podsOf(l)):[];box.hidden=!podCards.length;if(box.hidden){$('#podRow').innerHTML='';return}
 $('#podLive').textContent=`Live radio · ${fmt(namedAll(l).length)} stations`;
 $('#podRow').innerHTML=podCards.map((e,i)=>`<li><button class="pcard" type="button" data-u="${esc(e.stationuuid)}" data-p="${i}"><span class="top"><span class="logo" style="--h:hsl(${hue(e)} 46% 36%)"><i>${esc(ini(e))}</i></span><span class="go">${I.play}</span></span><b>${esc(nm(e))}</b><span class="btm"><small>${esc(e.show)}</small><small class="nt"></small></span>${podBar(e)}</button></li>`).join('');podPaint()}
/* the open list follows the player without being rebuilt, so nothing jumps under your finger */
function podPaint(){
 const c=S.cur;
 for(const b of $$('#podRow .pcard')){const e=podCards[+b.dataset.p];if(!e)continue;const me=!!c&&c.stationuuid===e.stationuuid,on=me&&S.want;b.classList.toggle('on',me);
  if(b.dataset.on!==String(on)){b.dataset.on=on;b.querySelector('.go').innerHTML=on?I.pause:I.play}
  const t=[dayOf(e),podNote(e)||lenOf(e)].filter(Boolean).join(' · ');b.querySelector('.nt').textContent=t;b.setAttribute('aria-label',`${on?'Pause':'Play'}: ${nm(e)}, ${e.show}, ${t}`);podBarSet(b,e)}
 for(const li of $$('#list .st.ep')){const e=rows()[+li.querySelector('.hit').dataset.i];if(!e||e.stationuuid!==li.dataset.u)continue;const n=podNote(e);let t=li.querySelector('.tg');
  if(n&&!t){t=document.createElement('small');t.className='tg';li.querySelector('.tx').append(t)}if(t)t.textContent=n;podBarSet(li,e)}}
function podBarSet(el,e){const b=el.querySelector('.pbar'),p=podIn(e);if(!b)return;b.hidden=!p;if(p)b.firstChild.style.width=(p[1]?Math.min(100,p[0]/p[1]*100):0).toFixed(1)+'%'}
$('#podRow').addEventListener('click',ev=>{const b=ev.target.closest('.pcard'),e=b&&podCards[+b.dataset.p];if(!e)return;if(S.cur&&S.cur.stationuuid===e.stationuuid)return toggle();play(e,podCards,+b.dataset.p)});
$('#podAll').onclick=()=>{namedCat=PODS;namedShow();$('#scroller').scrollTop=0;const c=$('#fcats .chip.on');if(c)c.scrollIntoView({block:'nearest',inline:'center'})};
function podSave(s){const on=isFav(s);podSaved=on?podSaved.filter(x=>x.stationuuid!==s.stationuuid):[slim(s),...podSaved].slice(0,200);store.set('podSaved',podSaved);
 toast(on?'Removed from your saved episodes':`Episode saved. Find it in Favs › ${(named.find(l=>l.id===pods.list)||{name:'Tech & AI'}).name} › Podcasts.`);
 $$('#list .st').forEach(li=>{if(li.dataset.u===s.stationuuid){const b=li.querySelector('.star');b.classList.toggle('is',!on);b.setAttribute('aria-label',starTip(s,!on))}});paint()}

/* ---------- your place in an episode ---------- */
function podSet(id,p,d,done){podPos[id]=[Math.floor(p),Math.floor(d||0),Date.now(),done?1:0];const k=Object.keys(podPos);
 if(k.length>150)for(const x of k.sort((a,b)=>podPos[a][2]-podPos[b][2]).slice(0,k.length-150))delete podPos[x];store.set('podPos',podPos)}
/* podNow: the episode loaded in the player; podAt: the place it still has to jump to */
function podLoad(s){podNow='';podAt=null;podTry=0;au.defaultPlaybackRate=au.playbackRate=s?podRate:1;if(!s)return;const p=podPos[s.stationuuid];podNow=s.stationuuid;if(p&&!p[3]&&p[0]>3)podAt=p[0];else if(p&&p[3]){delete podPos[s.stationuuid];store.set('podPos',podPos)}}
function savePos(){if(!podNow||podAt!=null||!(au.currentTime>0)||au.readyState<1)return;posT=Date.now();const d=isFinite(au.duration)?au.duration:0,t=au.currentTime;podSet(podNow,t,d,d>60&&d-t<15)}
const podWhere=()=>{const s=S.cur;return!isEp(s)?0:podNow===s.stationuuid&&podAt!=null?podAt:podNow===s.stationuuid&&au.readyState>0?au.currentTime:podDone(s)?0:(podPos[s.stationuuid]||[0])[0]};
const podLen=()=>{const s=S.cur;return podNow===s.stationuuid&&isFinite(au.duration)&&au.duration>0?au.duration:(podPos[s.stationuuid]||[])[1]||s.dur||0};
const cutShort=()=>isFinite(au.duration)&&au.currentTime<au.duration-10;   // the connection closed early: not the real end
function podJump(){if(podAt==null)return;const d=au.duration;if(isFinite(d)&&d>0&&podAt>d-3)podAt=Math.max(0,d-3);try{au.currentTime=podAt}catch(e){}}
au.addEventListener('loadedmetadata',()=>{if(podNow){au.playbackRate=podRate;podJump();podTick();podPlace()}});
au.addEventListener('seeking',()=>{lastT=-1;stuck=0});
let podFrom=-1;
au.addEventListener('timeupdate',()=>{if(!podNow)return;
 if(podAt!=null){if(au.currentTime>=podAt-2){podAt=null;podFrom=au.currentTime}else{if(!au.seeking&&au.readyState>=2){if(++podTry<5)podJump();else podAt=null}return}}
 if(S.want&&!pending&&au.currentTime>podFrom+5){S.tries=0;podFrom=au.currentTime}   // really playing again
 if(Date.now()-posT>5000&&S.want)savePos();podTick()});
for(const[t,e]of[[window,'pagehide'],[document,'visibilitychange']])t.addEventListener(e,()=>{if(e==='pagehide'||document.hidden)savePos()});
function podSeek(t){const s=S.cur;if(!isEp(s))return;const d=podLen();t=Math.max(0,d?Math.min(t,d-1):t);
 if(podNow===s.stationuuid&&au.readyState>=1){podAt=null;try{au.currentTime=t}catch(e){}podFrom=t;podSet(s.stationuuid,t,d,false)}
 else{if(podNow===s.stationuuid)podAt=t;podSet(s.stationuuid,t,d,false)}
 podTick(t);podPlace(t);podPaint()}
function podSkip(n){const f=podWhere();podSeek(f+n);reel.v=n<0?-900:900;reelKick()}
function podPlace(t){try{if(!('mediaSession' in navigator)||!navigator.mediaSession.setPositionState)return;if(!isEp(S.cur)){navigator.mediaSession.setPositionState();return}
 const d=podLen();if(d>0)navigator.mediaSession.setPositionState({duration:d,playbackRate:podRate,position:Math.min(d,Math.max(0,t??podWhere()))})}catch(e){}}
/* the end: on to the next one you haven't heard */
function podEnd(){const s=S.cur;podSet(s.stationuuid,0,podLen(),true);podNow='';
 const some=S.queue.some(x=>isEp(x)&&x.stationuuid!==s.stationuuid),q=some?S.queue:podPick(pods.eps),i=q.findIndex(x=>x.stationuuid===s.stationuuid),n=[...q.slice(i+1),...q.slice(0,Math.max(0,i))].find(x=>isEp(x)&&!podDone(x));
 if(n){play(n,q,q.indexOf(n));return}
 stop();setStatus('That was the last new episode','idle')}

/* ---------- the cassette ---------- */
let podSays=['',''],podDrag=null;
function podStatus(t,k){podSays=[t,k];if(!tapeOn)return;podLine()}
function podLine(){const s=S.cur,[t,k]=podSays;$('#lampT').textContent=tapeOn?(k==='live'?'Playing':k==='wait'?'Loading':k==='err'?'Stopped':'Paused'):'Live';if(!tapeOn)return;
 $('#pLine').textContent=k==='live'||t==='Paused'||!t?s.show+(dayOf(s)?' · '+dayOf(s):''):t;reelKick();podTick()}
function podMode(on){
 if(on!==tapeOn){tapeOn=on;$('.app').classList.toggle('tape',on);podLine();lockKeys();requestAnimationFrame(fitRadio);waveKick();reelKick()}
 if(!on)return;const s=S.cur;if($('#pTitle').textContent!==nm(s)||$('#cass').dataset.u!==s.stationuuid){$('#cass').dataset.u=s.stationuuid;$('#pTitle').textContent=nm(s);
  const l=namedOn()&&namedOn().id===pods.list?namedOn():named.find(x=>x.id===pods.list);$('#pTop').textContent='Podcast'+(l?' · '+l.name:'');
  const t=[s.show,dayOf(s)].filter(Boolean).join(' · ').toUpperCase();$('#cassT').textContent=t;$('#cassT').setAttribute('font-size',Math.min(15,236/(t.length*.54)).toFixed(1));
  $('#cassB').textContent=s.dur>0?`TYPE AI · ${Math.round(s.dur/60)}`:'TYPE AI';podLine();requestAnimationFrame(fitRadio)}
 podTick()}
const setT=(el,t)=>{if(el.textContent!==t)el.textContent=t};
function podTick(at){
 if(!tapeOn||!isEp(S.cur))return;const d=podLen(),t=podDrag??at??podWhere(),p=d>0?Math.min(1,t/d):0;
 setT($('#pPos'),hms(t));setT($('#pLeft'),d>0?'-'+hms(d-t):'–');$('#pFill').style.width=$('#pKnob').style.left=(p*100).toFixed(2)+'%';
 const k=$('#pSeek');k.setAttribute('aria-valuemax',Math.round(d));k.setAttribute('aria-valuenow',Math.round(t));k.setAttribute('aria-valuetext',`${hms(t)} of ${hms(d)}`);
 const L=26-22*p,R=4+22*p,l=$('#tapeL'),r=$('#tapeR');l.setAttribute('r',(14+L/2).toFixed(1));l.setAttribute('stroke-width',L.toFixed(1));r.setAttribute('r',(14+R/2).toFixed(1));r.setAttribute('stroke-width',R.toFixed(1));reel.p=p;
 if(podSays[1]==='live')setT($('#dStatus .t'),`${hms(t)}${d>0?` · ${hms(d-t)} left`:''}`)}
/* the reels turn at tape speed: the fuller reel turns slower. They move even with Reduce Motion on, unless INFO holds them still. */
const reel={a:0,b:0,v:0,p:0,raf:0,last:0};
const reelOn=()=>tapeOn&&!document.hidden&&!$('#vRadio').hidden&&$('#waveMove').checked;
function reelStep(now){reel.raf=0;if(!reelOn()){reel.last=0;return}
 if(reel.last&&now-reel.last<31){reel.raf=requestAnimationFrame(reelStep);return}
 const dt=reel.last?Math.min(.1,(now-reel.last)/1000):0,go=S.want&&podSays[1]==='live'?80*podRate:0;reel.last=now;reel.v+=(go-reel.v)*Math.min(1,dt*6);
 reel.a=(reel.a-reel.v*dt*27/(40-22*reel.p))%360;reel.b=(reel.b-reel.v*dt*27/(18+22*reel.p))%360;
 $('#reelL').setAttribute('transform',`rotate(${reel.a.toFixed(1)} 92 92)`);$('#reelR').setAttribute('transform',`rotate(${reel.b.toFixed(1)} 228 92)`);
 if(!go&&Math.abs(reel.v)<1){reel.v=0;reel.last=0;return}
 reel.raf=requestAnimationFrame(reelStep)}
function reelKick(){if(!reelOn()){if(reel.raf)cancelAnimationFrame(reel.raf);reel.raf=0;reel.last=0;return}if(!reel.raf)reel.raf=requestAnimationFrame(reelStep)}
document.addEventListener('visibilitychange',reelKick);
/* the bar: tap or drag anywhere on it */
{const k=$('#pSeek'),at=e=>{const r=k.getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientX-r.left)/(r.width||1)))*podLen()};
 k.addEventListener('pointerdown',e=>{if(e.button||!isEp(S.cur)||!podLen())return;try{k.setPointerCapture(e.pointerId)}catch(x){}podDrag=at(e);podTick()});
 k.addEventListener('pointermove',e=>{if(podDrag==null)return;podDrag=at(e);podTick()});
 k.addEventListener('pointerup',e=>{if(podDrag==null)return;const t=at(e);podDrag=null;podSeek(t)});
 k.addEventListener('pointercancel',()=>{podDrag=null;podTick()});
 k.addEventListener('keydown',e=>{const n={ArrowRight:30,ArrowUp:30,ArrowLeft:-15,ArrowDown:-15,PageUp:300,PageDown:-300}[e.key];if(n){e.preventDefault();e.stopPropagation();podSkip(n)}else if(e.key==='Home'){e.preventDefault();podSeek(0)}})}
$('#pBack').onclick=()=>podSkip(-15);$('#pFwd').onclick=$('#dFwd').onclick=()=>podSkip(30);
const RATES=[1,1.25,1.5,2,.75];
function rateUI(){const b=$('#pSpeed');b.textContent=podRate+'×';b.setAttribute('aria-label',`Playing speed ${podRate} times, tap to change`)}
$('#pSpeed').onclick=()=>{podRate=RATES[(RATES.indexOf(podRate)+1)%RATES.length];store.set('podRate',podRate);if(podNow)au.defaultPlaybackRate=au.playbackRate=podRate;rateUI();podPlace()};rateUI();
/* a code from another icon: keep the later place of the two */
function podRestore(o){
 if(o.podPos&&typeof o.podPos==='object'&&!Array.isArray(o.podPos)){for(const[k,x]of Object.entries(o.podPos))if(/^pod-[\w-]{1,90}$/.test(k)&&Array.isArray(x)&&x.length>=4&&x.every(n=>typeof n==='number'&&isFinite(n))&&(!podPos[k]||podPos[k][2]<x[2]))podPos[k]=x.slice(0,4);store.set('podPos',podPos)}
 if(Array.isArray(o.podSaved)){const have=new Set(podSaved.map(x=>x.stationuuid));podSaved=[...podSaved,...o.podSaved.filter(okSt).filter(x=>isEp(x)&&/^https:/i.test(x.url||'')&&typeof x.show==='string'&&!have.has(x.stationuuid)).map(slim)].slice(0,200);store.set('podSaved',podSaved)}
 if(RATES.includes(o.podRate))store.set('podRate',o.podRate)}

/* ---------- presets: your first eight favorites ---------- */
function renderPresets(){
 const cur=S.cur&&S.cur.stationuuid;let curN=0;
 $('#presets').innerHTML=Array.from({length:8},(_,i)=>{const s=favs[i];
  if(!s)return `<button class="key pre empty" type="button" data-p="${i}" aria-label="Preset ${i+1}, empty: tap to save the station that is playing"><span class="n">${i+1}</span><span class="nm">Empty · tap to save</span><i></i></button>`;
  const c=s.stationuuid===cur;if(c)curN=i+1;
  return `<button class="key pre${c?' cur':''}" type="button" data-p="${i}" aria-label="Preset ${i+1}, ${esc(nm(s))}"><span class="n">${i+1}</span><span class="nm">${esc(nm(s))}</span><i></i></button>`}).join('');
 $('#lcdPre').textContent=curN?'Preset '+curN:'Preset –';
}
$('#presets').addEventListener('click',e=>{const b=e.target.closest('.pre');if(!b)return;const i=+b.dataset.p,s=favs[i];
 if(s){if(S.cur&&S.cur.stationuuid===s.stationuuid)return toggle();return play(s,favs,i)}
 if(!S.cur)return toast('Play a station first, then tap an empty preset to save it');
 if(isEp(S.cur))return toast('Presets are for stations. Tap FAV to save this episode.');
 if(isFav(S.cur))return toast(`Already saved as favorite ${favs.findIndex(x=>x.stationuuid===S.cur.stationuuid)+1}`);
 fav(S.cur)});

/* ---------- clock with unlit segments ---------- */
const SEG={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcfgd'};
{const d='<div class="dg">'+'abcdefg'.split('').map(k=>`<b class="sg s-${k} ${'agd'.includes(k)?'sh':'sv'}" data-k="${k}"></b>`).join('')+'</div>';
 $('#digits').innerHTML=d+d+'<div class="colon"><b></b><b></b></div>'+d+d}
const dgs=$$('#digits .dg');
const setDigit=(el,v)=>el.querySelectorAll('.sg').forEach(x=>x.classList.toggle('on',v!=null&&SEG[v].includes(x.dataset.k)));
function tick(){
 const d=new Date(),h=d.getHours(),m=d.getMinutes(),h12=h%12||12;
 setDigit(dgs[0],h12>=10?1:null);setDigit(dgs[1],h12%10);setDigit(dgs[2],Math.floor(m/10));setDigit(dgs[3],m%10);
 $('#digits .colon').classList.toggle('dim',d.getSeconds()%2===1);
 $('#ampm').textContent=h<12?'AM':'PM';
 $('#date').textContent=d.toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'}).replace(/,/g,'');
 sleepTick();
}

/* ---------- silk waveform on the display (a visual effect: reading a stream's real sound would stop
   background playback on iPhone, so the wave follows the player's state: live, tuning or paused).
   It moves even when the phone's Reduce Motion is on; INFO › "Moving wave" holds it still. ---------- */
function waveInit(){
 const cv=$('#wave'),ctx=cv&&cv.getContext&&cv.getContext('2d');if(!ctx)return;
 wv={cv,ctx,raf:0,last:0,t:Math.random()*60,env:.03,target:.03,next:0,ink:'',frames:0};
 waveInk();
 if(window.ResizeObserver)new ResizeObserver(waveSize).observe(cv);else addEventListener('resize',waveSize);
 document.addEventListener('visibilitychange',waveKick);
 waveSize();waveKick();
}
function waveInk(){if(!wv)return;wv.ink=getComputedStyle(wv.cv).color||'#16240a';if(!wv.raf)waveDraw()}
function waveSize(){
 if(!wv)return;const r=wv.cv.getBoundingClientRect(),d=Math.min(3,window.devicePixelRatio||1);
 const w=Math.round(r.width*d),h=Math.round(r.height*d);
 if(w&&h&&(w!==wv.cv.width||h!==wv.cv.height)){wv.cv.width=w;wv.cv.height=h}
 if(!wv.raf)waveDraw();
}
function waveY(x,layer){const t=wv.t,P=6.283185307;return Math.tanh(1.9*wv.env*(.5*Math.sin(P*1.15*x-2.4*t+layer*1.9)+.3*Math.sin(P*2.7*x+3.1*t+layer*.7)+.2*Math.sin(P*6.3*x-5.2*t+layer*2.6)))}
function waveDraw(){
 const{cv,ctx}=wv,W=cv.width,H=cv.height;if(W<4||H<4||!cv.clientWidth)return;
 const k=W/cv.clientWidth,n=Math.max(28,Math.min(48,Math.round(cv.clientWidth/8))),A=wv.A&&wv.A.length===n+1?wv.A:(wv.A=new Float32Array(n+1)),B=wv.B&&wv.B.length===n+1?wv.B:(wv.B=new Float32Array(n+1));
 for(let i=0;i<=n;i++){const x=i/n,w=Math.pow(Math.sin(Math.PI*x),1.1);A[i]=waveY(x,0)*w;B[i]=-waveY(x,2.4)*w*.9}
 const mid=H/2,amp=H*.44;
 ctx.clearRect(0,0,W,H);ctx.strokeStyle=wv.ink;ctx.lineJoin='miter';ctx.lineCap='butt';
 /* nine threads woven between the two waves; threads at the same distance from the edges share one stroke */
 for(let p=0;p<5;p++){const e=1-p/4;ctx.globalAlpha=.18+.82*e*e;ctx.lineWidth=(p?1.1:1.8)*k;ctx.beginPath();
  for(const f of p===4?[.5]:[p/8,1-p/8]){const g=1-f,dx=W/n,Y=i=>mid-(A[i]*g+B[i]*f)*amp;let py=Y(0);ctx.moveTo(0,py);
   for(let i=1;i<n;i++){const y=Y(i);ctx.quadraticCurveTo(i*dx,y,(i+.5)*dx,(y+Y(i+1))/2)}ctx.lineTo(W,Y(n))}
  ctx.stroke()}
 ctx.globalAlpha=1;wv.frames++;
}
const waveVisible=()=>!document.hidden&&!$('#vRadio').hidden&&!tapeOn;
function waveStep(now){
 wv.raf=0;if(!waveVisible()){wv.last=0;return}
 if(wv.last&&now-wv.last<31){wv.raf=requestAnimationFrame(waveStep);return} /* 30 frames a second, as on the design canvas */
 const dt=wv.last?Math.min(.1,(now-wv.last)/1000):0;wv.last=now;wv.t+=dt;
 const m=waveMode;
 if(m==='live'){if(wv.t>wv.next){wv.target=.38+Math.random()*.62;wv.next=wv.t+.22+Math.random()*.75}}else wv.target=m==='tune'?.16:.03;
 wv.env+=(wv.target-wv.env)*Math.min(1,dt*(m==='live'?6:2.5));
 waveDraw();
 if(m==='idle'&&Math.abs(wv.env-wv.target)<.003){wv.last=0;return}
 wv.raf=requestAnimationFrame(waveStep);
}
function waveKick(){
 if(!wv)return;
 if(!$('#waveMove').checked){if(wv.raf){cancelAnimationFrame(wv.raf);wv.raf=0}wv.last=0;wv.t=1.3;wv.env=waveMode==='live'?.55:waveMode==='tune'?.16:.03;waveDraw();return}
 if(!waveVisible()){if(wv.raf){cancelAnimationFrame(wv.raf);wv.raf=0}wv.last=0;return}
 if(!wv.raf)wv.raf=requestAnimationFrame(waveStep);
}
waveInit();

/* ---------- SLEEP: stop after 15, 30, 60 or 90 minutes ---------- */
const SLEEPS=[0,15,30,60,90];let sleepIdx=0,sleepEnd=0;
function sleepUI(){const m=SLEEPS[sleepIdx];$('#sleepLbl').textContent=m?`Sleep ${m}`:'Sleep';$('#kSleep').classList.toggle('lit',!!m);
 $('#kSleep').setAttribute('aria-label',m?`Sleep timer: ${m} minutes, tap to change`:'Sleep timer: off, tap to set');if(!m)$('#sleepTxt').textContent=$('#pSleep').textContent=''}
function sleepTick(){if(!sleepEnd)return;const left=sleepEnd-Date.now();
 if(left<=0){sleepEnd=0;sleepIdx=0;sleepUI();resumeAfter=false;store.set('resumeOnOpen',0);if(S.want){halt();setStatus('Sleep timer: good night','idle')}toast('Sleep timer ended');return}
 $('#sleepTxt').textContent=$('#pSleep').textContent='Sleep '+Math.ceil(left/60000)+'m'}
$('#kSleep').onclick=()=>{sleepIdx=(sleepIdx+1)%SLEEPS.length;const m=SLEEPS[sleepIdx];sleepEnd=m?Date.now()+m*60000:0;sleepUI();sleepTick();toast(m?`Sleep timer: ${m} minutes`:'Sleep timer off')};

/* ---------- LIGHT: backlight colour. Classic green and amber, or any colour from the panel.
   Colours are worked out in OKLCH so equal slider steps look equal; dark colours become a negative
   display (light text), and the text always keeps at least 4.5:1 contrast. ---------- */
const COL=(()=>{
 const lin=(L,C,h)=>{const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180),l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
  return[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]};
 /* wide-colour screens (iPhone) show Display P3; other screens clip to sRGB, so contrast is checked both ways */
 const p3=v=>[.8224621*v[0]+.177538*v[1],.0331941*v[0]+.9668058*v[1],.0170827*v[0]+.0723974*v[1]+.9105199*v[2]];
 const inG=(L,C,h,w)=>{const v=lin(L,C,h);return(w?p3(v):v).every(x=>x>=-.0005&&x<=1.0005)};
 const fit=(L,C,h,w)=>{if(inG(L,C,h,w))return C;let lo=0,hi=C;for(let i=0;i<18;i++){const m=(lo+hi)/2;if(inG(L,m,h,w))lo=m;else hi=m}return lo};
 const rgb=(L,C,h)=>lin(L,fit(L,C,h),h).map(x=>Math.min(1,Math.max(0,x)));
 const Y=v=>.2126*v[0]+.7152*v[1]+.0722*v[2],ratio=(x,y)=>(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
 const con=(a,b)=>{const A=lin(...a),B=lin(...b),cl=v=>v.map(x=>Math.min(1,Math.max(0,x)));return Math.min(ratio(Y(A),Y(B)),ratio(Y(cl(A)),Y(cl(B))))};
 const r3=x=>Math.round(x*1000)/1000,enc=x=>{x=x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055;return Math.round(Math.min(1,Math.max(0,x))*255)};
 const hex=c=>'#'+rgb(...c).map(v=>enc(v).toString(16).padStart(2,'0')).join('');
 const wide=!!(window.CSS&&CSS.supports&&CSS.supports('color','oklch(0.5 0.1 100)'));
 const col=(c,a)=>wide?`oklch(${r3(c[0])} ${r3(c[1])} ${Math.round(c[2]*10)/10}${a==null?'':' / '+a})`:(a==null?hex(c):`rgb(${rgb(...c).map(enc).join(' ')} / ${a})`);
 const fitc=(c,w)=>[c[0],fit(c[0],c[1],c[2],w),c[2]];
 function palette(h,s,b){
  let L=.3+.64*b;const C=.2*s,mk=L=>[[Math.min(.985,L+.07),C*.75,h],[L,C,h],[Math.max(.15,L-.09),C,h]].map(c=>fitc(c,wide)),w=(i,st)=>Math.min(...st.map(x=>con(i,x)));
  const dark=fitc([.18,Math.min(C*.45,.05),h]),light=fitc([.975,Math.min(C*.25,.03),h]);
  let st=mk(L);const neg=w(light,st)>w(dark,st);let ink=neg?light:dark;
  for(let i=0;i<12&&w(ink,st)<4.6;i++)ink=fitc(neg?[Math.min(1,ink[0]+.01),ink[1]*.6,h]:[Math.max(.04,ink[0]-.02),ink[1],h]);
  for(let i=0;i<40&&w(ink,st)<4.6;i++){L=neg?L-.01:L+.01;st=mk(L)}
  const glow=fitc([.86,.18*s,h],wide);
  return{neg,ratio:w(ink,st),vars:{'--lcd-bg':`radial-gradient(120% 90% at 40% 15%,${col(st[0])},${col(st[1])} 45%,${col(st[2])} 95%)`,
   '--ink':hex(ink),'--glow':col(glow),'--halo':col(glow,.17),'--chip-ink':hex(fitc([.2,Math.min(C*.4,.05),h]))}};
 }
 return{palette,mid:(h,s,b)=>col(fitc([.3+.64*b,.2*s,h],wide))};
})();
const CLASSIC={lime:{h:123.6,s:.912,b:.931,bg:'#c5f058'},amber:{h:76.7,s:.721,b:.811,bg:'#f8b648'}};
const SWATCHES=[['Green','lime'],['Amber','amber'],['Orange',50,.95,.72],['Red',25,1,.62],['Rose',5,.6,.8],['Pink',350,.55,.85],
 ['Magenta',330,.9,.65],['Violet',300,.7,.7],['Purple',290,.8,.45],['Indigo',275,.8,.35],['Blue',255,.9,.5],['Sky blue',235,.7,.8],
 ['Ice blue',220,.4,.92],['Cyan',200,.75,.8],['Teal',185,.8,.6],['Mint',160,.6,.88],['Neon green',130,1,.88],['Forest',145,.8,.35],
 ['Gold',90,.8,.78],['Sand',80,.3,.85],['Peach',45,.5,.88],['White',0,0,.96],['Grey',0,0,.6],['Night blue',260,.5,.2]];
const LVARS=['--lcd-bg','--ink','--glow','--halo','--chip-ink'];
let LIGHT={mode:'lime',t:null,neg:false};
function applyLight(mode,t,save){
 const R=document.documentElement;
 if(mode==='custom'&&t){const p=COL.palette(t.h,t.s,t.b);R.dataset.light='custom';for(const k of LVARS)R.style.setProperty(k,p.vars[k]);LIGHT={mode,t,neg:p.neg};if(save)store.set('tintVars',p.vars)}
 else{mode=mode==='amber'?'amber':'lime';R.dataset.light=mode;for(const k of LVARS)R.style.removeProperty(k);LIGHT={mode,t:LIGHT.t,neg:false}}
 if(save){store.set('light',mode);if(mode==='custom')store.set('tint',t)}
 waveInk();colourUI();
}
const lightNow=()=>LIGHT.mode==='custom'?LIGHT.t:CLASSIC[LIGHT.mode];
const same=(a,b)=>Math.abs(a.h-b.h)<.05&&Math.abs(a.s-b.s)<.002&&Math.abs(a.b-b.b)<.002;
$('#csw').innerHTML=SWATCHES.map((w,i)=>`<button type="button" data-i="${i}" aria-label="${w[0]}" aria-pressed="false" style="background:${w[1]in CLASSIC?CLASSIC[w[1]].bg:COL.mid(w[1],w[2],w[3])}"></button>`).join('');
function colourUI(){
 if($('#cSheet').hidden)return;
 const c=lightNow(),m=(h,s,b)=>COL.mid(h,s,b),st=f=>Array.from({length:13},(_,i)=>f(i/12)).join(',');
 if(document.activeElement!==$('#cHue'))$('#cHue').value=c.h;if(document.activeElement!==$('#cStr'))$('#cStr').value=c.s*100;if(document.activeElement!==$('#cBri'))$('#cBri').value=c.b*100;
 $('#tHue').style.background=`linear-gradient(90deg,${st(t=>m(t*360,Math.max(c.s,.35),Math.min(Math.max(c.b,.5),.85)))})`;
 $('#tStr').style.background=`linear-gradient(90deg,${m(c.h,0,c.b)},${m(c.h,1,c.b)})`;
 $('#tBri').style.background=`linear-gradient(90deg,${st(t=>m(c.h,c.s,t))})`;
 $$('#csw button').forEach(b=>{const w=SWATCHES[+b.dataset.i];b.setAttribute('aria-pressed',String(w[1]in CLASSIC?LIGHT.mode===w[1]:LIGHT.mode==='custom'&&same(LIGHT.t,{h:w[1],s:w[2],b:w[3]})))});
 const n=SWATCHES.find(w=>w[1]in CLASSIC?LIGHT.mode===w[1]:LIGHT.mode==='custom'&&same(LIGHT.t,{h:w[1],s:w[2],b:w[3]}));
 $('#cName').textContent=n?n[0]:'Your own colour';
 $('#cRead').textContent=`Hue ${Math.round(c.h)}° · colour ${Math.round(c.s*100)}% · bright ${Math.round(c.b*100)}% · ${LIGHT.neg?'light':'dark'} text`;
}
$('#csw').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const w=SWATCHES[+b.dataset.i];
 if(w[1]in CLASSIC)applyLight(w[1],null,true);else applyLight('custom',{h:w[1],s:w[2],b:w[3]},true)});
const fromSliders=()=>({h:+$('#cHue').value,s:$('#cStr').value/100,b:$('#cBri').value/100});
for(const id of['#cHue','#cStr','#cBri']){$(id).addEventListener('input',()=>applyLight('custom',fromSliders(),false));$(id).addEventListener('change',()=>applyLight('custom',fromSliders(),true))}
function openColour(){$('#cSheet').hidden=false;colourUI();($('#csw [aria-pressed=true]')||$('#cX')).focus({preventScroll:true})}
const closeColour=fromHistory=>{if($('#cSheet').hidden)return;$('#cSheet').hidden=true;if(fromHistory!==true)histPanelDone();applyLight(LIGHT.mode,LIGHT.t,true);$('#kLight').focus({preventScroll:true})};
$('#kLight').onclick=()=>{openColour();histPanel()};$('#cX').onclick=()=>closeColour();
$('#cSheet').addEventListener('click',e=>{if(e.target.id==='cSheet')closeColour()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#cSheet').hidden)closeColour()});
{const m=store.get('light','lime'),t=store.get('tint',null);applyLight(m==='custom'&&t?'custom':m==='amber'?'amber':'lime',t,m==='custom')}
/* ---------- moving favourites & settings to a new home-screen icon: on iPhone each icon keeps its own storage,
   so the old icon's data is copied as a code and pasted into the new one ---------- */
const MOVE=['favs','recent','last','islMine','islHide','filters','vol','light','tint','tintVars','waveMove','resume','lists','podPos','podSaved','podRate'];
const okSt=x=>x&&typeof x==='object'&&typeof x.stationuuid==='string'&&x.stationuuid&&typeof x.name==='string'&&typeof(x.url_resolved||x.url)==='string';
function packUp(){const o={};for(const k of MOVE){const v=store.get(k,null);if(v!=null)o[k]=v}return'WR1:'+btoa(unescape(encodeURIComponent(JSON.stringify(o))))}
function unpack(t){const m=String(t||'').replace(/\s+/g,'').match(/WR1:([A-Za-z0-9+/=]+)/);if(!m)return null;
 try{const o=JSON.parse(decodeURIComponent(escape(atob(m[1]))));return o&&typeof o==='object'&&!Array.isArray(o)?o:null}catch(e){return null}}
function restore(o){
 const list=k=>Array.isArray(o[k])?o[k].filter(okSt).map(slim):[],ids=a=>new Set(a.map(x=>x.stationuuid));
 const cur=stList('favs'),have=ids(cur),add=list('favs').filter(x=>!have.has(x.stationuuid)&&have.add(x.stationuuid));
 store.set('favs',[...cur,...add]);
 const rb=list('recent'),rid=ids(rb);store.set('recent',[...rb,...stList('recent').filter(x=>!rid.has(x.stationuuid))].slice(0,50));
 if(okSt(o.last))store.set('last',slim(o.last));
 const im=stList('islMine'),iid=ids(im);store.set('islMine',[...list('islMine').filter(x=>!iid.has(x.stationuuid)),...im]);
 if(Array.isArray(o.islHide))store.set('islHide',[...new Set([...[].concat(store.get('islHide',[])),...o.islHide.filter(x=>typeof x==='string')])]);
 if(o.filters&&typeof o.filters==='object')store.set('filters',o.filters);
 if(typeof o.vol==='number'&&o.vol>=0&&o.vol<=1)store.set('vol',o.vol);
 if(o.lists&&typeof o.lists==='object')for(const[id,v]of Object.entries(o.lists)){if(!/^[a-z0-9-]{1,30}$/.test(id)||!v||typeof v!=='object')continue;
  const m=mineOf(id),got=(Array.isArray(v.add)?v.add:[]).filter(okSt).map(slim),h=(Array.isArray(v.hide)?v.hide:[]).filter(x=>typeof x==='string'),mi=ids(m.add);
  saveMine(id,{add:[...m.add,...got.filter(x=>!mi.has(x.stationuuid))],hide:[...new Set([...m.hide,...h])]})}
 podRestore(o);
 for(const k of['waveMove','resume'])if(typeof o[k]==='boolean')store.set(k,o[k]);
 if(['lime','amber','custom'].includes(o.light)){
  const t=o.tint;if(o.light!=='custom'||(t&&[t.h,t.s,t.b].every(v=>typeof v==='number'&&isFinite(v)))){store.set('light',o.light);if(t)store.set('tint',t);
   if(o.tintVars&&typeof o.tintVars==='object')store.set('tintVars',Object.fromEntries(Object.entries(o.tintVars).filter(([k,v])=>/^--[a-z-]+$/.test(k)&&typeof v==='string')))}}
 return add.length;
}
function moveIn(text){const o=unpack(text);if(!o){toast('That is not a World Radio code. Copy it again from the old icon.');return}
 const n=restore(o);toast(`Restored: ${n} new favourite${n===1?'':'s'} and your settings. Reloading…`);setTimeout(()=>location.reload(),1500)}
$('#mvCopy').onclick=async()=>{const code=packUp();
 try{await navigator.clipboard.writeText(code);toast(`Copied ${store.get('favs',[]).length} favourites and your settings. Open the new icon › INFO › Paste them here.`)}
 catch(e){$('#mvBox').hidden=false;$('#mvText').value=code;$('#mvText').focus();$('#mvText').select();toast('Copy the code in the box, then paste it in the new icon.')}};
$('#mvPaste').onclick=async()=>{let t='';try{t=await navigator.clipboard.readText()}catch(e){}
 if(unpack(t))moveIn(t);else{$('#mvBox').hidden=false;$('#mvText').value='';$('#mvText').focus();toast('Paste your code into the box, then tap Restore.')}};
$('#mvApply').onclick=()=>moveIn($('#mvText').value);

/* ---------- installed app: keep the app's own files on the phone for a fast start (see sw.js) ---------- */
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='127.0.0.1'||location.hostname==='localhost'))
 addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));

/* ---------- volume: iPhone keeps volume on its own buttons ---------- */
const volOK=(()=>{try{const a=new Audio();a.volume=.5;return Math.abs(a.volume-.5)<.01}catch(e){return false}})();
function volUI(){const v=volOK?au.volume:1;$('#vols').innerHTML=Array.from({length:10},(_,i)=>`<b class="${i<Math.round(v*10)?'on':''}"></b>`).join('');$('#vol').style.setProperty('--p',(v*100)+'%')}
if(!volOK){$('#fader').hidden=true;$('.fn').insertAdjacentHTML('beforeend','<span class="lbl" style="align-self:center;margin:0 0 0 auto">Volume: phone buttons</span>')}
$('#vol').oninput=e=>{au.volume=+e.target.value;store.set('vol',au.volume);volUI()};
volUI();

/* ---------- nameplate, search and Islamic keys ---------- */
$('#home').onclick=()=>{setView('radio');toast($('#stat').textContent)};
$('#kSearch').onclick=()=>{setView('explore');$('#q').focus({preventScroll:true})};
$('#kIsl').onclick=()=>setView('islamic');

/* ---------- start ---------- */
setInterval(tick,1000);tick();sleepUI();
$('#secHint').hidden=!WEB;$('#fc').textContent=favs.length||'';sync();paint();
const last=store.get('last',null);
if(last&&last.stationuuid){S.cur=last;S.queue=[last];S.idx=0;paint();
 /* iPhone closed the app while another app had the sound: a phone needs one tap before a page may play again */
 const cut=store.get('resumeOnOpen',0);
 if(cut&&$('#resume').checked&&Date.now()-cut<864e5){setStatus('Interrupted · tap ▶ to carry on','idle');nudge(true);media()}
 else setStatus('Tap play to pick up where you left off','idle')}
S.tab=store.get('tab','explore');if(!(S.tab in HASH)||S.tab==='radio')S.tab='explore';
{const h=location.hash.slice(1),v=Object.keys(HASH).find(k=>HASH[k]===h&&h),want=v||store.get('view','radio');
 if(hst()==='tab'&&want!=='radio')setView(want,true);   // reloaded inside a tab: its history step is already there
 else{try{history.replaceState({wr:'base'},'',hurl('radio'))}catch(e){}setView(want)}}
{const c=store.get('isl2',null);if(c&&c.secure===S.secure&&Array.isArray(c.list))islAuto=c.list;buildIsl();paint()}
Promise.all([discover(),loadExtra(),loadRegional(),loadNamed(),loadPods()]).then(()=>{meta();load(true);refill();loadIsl()});
}
