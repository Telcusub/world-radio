/* World Radio: everything you see. One set of screens, three looks (data-look on <html>, styled in style.css).
   The Home screen is arranged differently for each look; the other screens share one structure. */
'use strict';
const LOOKS={
 atlas:{name:'Atlas Light',about:'Clean and bright, like a travel map',bg:'#eaf6fd',tabs:['home','radio','podcasts','favorites','settings'],head:['islamic','tech','recent'],top:['home','radio','podcasts','islamic','tech','favorites','recent','settings']},
 warm:{name:'Editorial Warm',about:'Paper tones, easy to read by day',bg:'#fbf3ea',tabs:['home','radio','podcasts','islamic','tech'],head:['favorites','recent','settings'],top:['home','radio','podcasts','islamic','tech']},
 pulse:{name:'Night Pulse',about:'Dark and calm, made for the night',bg:'#080e1a',tabs:['home','radio','podcasts','favorites','recent'],head:['islamic','tech','settings'],top:[]}};
const ROUTES={home:['house','Home'],radio:['radio','Live radio'],podcasts:['headphones','Podcasts'],islamic:['moon-star','Islamic'],tech:['cpu','Tech & AI'],favorites:['star','Favorites'],recent:['clock','Recent'],settings:['settings','Settings']};
const TABNAME={radio:'Radio',favorites:'Favorites',recent:'Recent',settings:'Settings'};
const root=document.documentElement;let look=LOOKS[root.dataset.look]?root.dataset.look:'pulse',route='home',shownRoute='';
const icon=(n,c='')=>`<svg class="i${c?' '+c:''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]||''}</svg>`;
const LISTS={},put=(k,a)=>{LISTS[k]=a;return a};   // every list on screen, so a tap knows its neighbours
const F={q:'',cc:'',lang:'',tag:'',order:store.get('order2','clickcount')};
const U={homeTab:'radio',islQ:'',islCat:'',islCC:'',techCat:'',podTab:'new',podFrom:str(store.get('podFrom','')),podKind:'',podQ:'',podMax:60,show:'',showMax:40,showOld:false,edit:false,stations:0,brQ:'',brR:'',brw:false,homeMax:8};
const OPT={cc:[],lang:[],tag:[],t:0};
const ORDERS=[['clickcount','Most listened'],['clicktrend','Trending now'],['votes','Most liked'],['bitrate','Best sound'],['name','A to Z'],['random','Random mix']];

/* ---------- toast ---------- */
let tt=0,tAct=null;
function toast(t,act){const el=$('#toast');el.innerHTML=esc(t)+(act?`<button type="button">${esc(act.label)}</button>`:'');tAct=act||null;el.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>{el.classList.remove('show');tAct=null},act?7000:3200)}
$('#toast').addEventListener('click',e=>{if(e.target.closest('button')&&tAct){const f=tAct.fn;$('#toast').classList.remove('show');tAct=null;f()}});
bus.on('toast',toast);

/* ---------- building blocks ---------- */
const ISL=['Quran','Lectures & dawah','Nasheed','Mosque live','Islamic talk'];
function thumb(s,c=''){
 const cc=!isEp(s)&&/^[A-Z]{2}$/i.test(s.countrycode||'')?s.countrycode.toLowerCase():'',pic=isEp(s)?s.art:/^https?:/i.test(s.favicon||'')?s.favicon:'';
 return`<span class="th${c?' '+c:''}${isEp(s)?' ep':''}" style="--h:${hue(s)}"><i>${!cc&&ISL.includes(s.category)?icon('book-open'):esc(ini(s))}</i>${cc?`<b style="background-image:url(flags/${cc}.svg)"></b>`:''}${pic?`<img src="${esc(isEp(s)&&!c.includes('xl')?pic.replace('/400x400bb.','/200x200bb.'):pic)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}</span>`}
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.closest('.th'))t.remove()},true);
const starTip=(s,on)=>isEp(s)?(on?'Remove from saved episodes':'Save this episode'):`${on?'Remove from':'Add to'} favorites`;
const star=(s,l,i)=>`<button class="star${isFav(s)?' is':''}" type="button" data-a="fav" data-l="${l}" data-i="${i}" data-s="${esc(s.stationuuid)}" aria-pressed="${isFav(s)}" aria-label="${starTip(s,isFav(s))}: ${esc(nm(s))}">${icon('star')}</button>`;
const playBtn=(l,i)=>`<button class="pl" type="button" data-a="play" data-l="${l}" data-i="${i}" tabindex="-1" aria-hidden="true">${icon('play','f')}${icon('pause','f')}</button>`;
const prog=s=>`<span class="prog"${podIn(s)?'':' hidden'}><i style="width:${podPart(s).toFixed(1)}%"></i></span>`;
const secure=s=>/^https:/i.test(urlOf(s))?`<small class="sec">${icon('lock')}Secure</small>`:'';
function row(s,l,i,about){const ep=isEp(s);
 return`<li class="row${ep?' ep':''}" data-u="${esc(s.stationuuid)}"><button class="hit" type="button" data-a="play" data-l="${l}" data-i="${i}" aria-label="Play ${esc(nm(s))}, ${esc(meta(s))}">${thumb(s)}<span class="tx"><b>${esc(nm(s))}</b><small>${esc(l==='show'?[dayOf(s),lenOf(s)].filter(Boolean).join(' · '):about&&s.about||meta(s))}</small>${ep?`<span class="pg">${prog(s)}<small class="note">${esc(podNote(s))}</small></span>`:secure(s)}</span></button>${rate(s)?`<span class="q" aria-label="${s.bitrate} kilobits per second">${rate(s)}</span>`:''}${star(s,l,i)}${playBtn(l,i)}</li>`}
const rows=(k,a,about)=>put(k,a).map((s,i)=>row(s,k,i,about)).join('');
const card=(s,l,i)=>`<li class="card" data-u="${esc(s.stationuuid)}"><button class="hit" type="button" data-a="play" data-l="${l}" data-i="${i}" aria-label="Play ${esc(nm(s))}, ${esc(meta(s))}">${thumb(s,'wide')}<b>${esc(nm(s))}</b><small>${esc(meta(s))}</small><span class="lv">${icon('play','f')}${icon('pause','f')}Live</span></button>${star(s,l,i)}</li>`;
const epCard=(e,l,i)=>`<li class="epc ep" data-u="${esc(e.stationuuid)}"><button class="hit" type="button" data-a="play" data-l="${l}" data-i="${i}" aria-label="Play ${esc(nm(e))}, ${esc(meta(e))}">${thumb(e)}<span class="tx"><small>${esc(e.show)}</small><b>${esc(nm(e))}</b><span class="pg"><small>${esc([dayOf(e),lenOf(e)].filter(Boolean).join(' · '))}</small><small class="note">${esc(podNote(e))}</small></span></span>${prog(e)}</button>${playBtn(l,i)}</li>`;
const shelf=(k,a)=>`<ul class="shelf" tabindex="-1">${put(k,a).map((e,i)=>epCard(e,k,i)).join('')}</ul>`;
const head=(t,ic,r,label)=>`<div class="hd"><h2>${ic?icon(ic):''}${esc(t)}</h2>${r?`<a class="all" href="#${r}" data-a="go" data-r="${r}">${esc(label||'View all')}${icon('arrow-right')}</a>`:''}</div>`;
const chip=(a,v,t,on,n)=>`<button class="chip${on?' on':''}" type="button" data-a="${a}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(t)}${n!=null?`<em>${fmt(n)}</em>`:''}</button>`;
const empty=(ic,t,b='')=>`<div class="empty">${icon(ic)}<p>${t}</p>${b}</div>`;
const skel=n=>`<ul class="rows sk" aria-hidden="true">${'<li class="row"><span class="th"></span><span class="tx"><b></b><small></small></span></li>'.repeat(n)}</ul>`;
const searchBox=(id,ph)=>`<form class="sb" role="search" data-sb="${id}">${icon('search')}<input type="search" value="${esc(F.q)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button class="sx" type="button" data-a="sx" aria-label="Clear search"${F.q?'':' hidden'}>${icon('x')}</button><div class="sug" hidden></div></form>`;
/* shortcuts: countries, then kinds of talk and languages, then music */
const TOPICS=[['News','newspaper',{tag:'news'}],['Talk','mic',{tag:'talk'}],['Quran','moon-star',{tag:'quran'}],['Sports','gauge',{tag:'sports'}],['Somali','Aa',{lang:'somali'}],['Swahili','Aa',{lang:'swahili'}],['Arabic','ع',{lang:'arabic'}]],
 MUSIC=[['Pop',{tag:'pop'}],['Hip hop',{tag:'hip hop'}],['Afrobeats',{tag:'afrobeat'}],['Jazz',{tag:'jazz'}],['Classical',{tag:'classical'}],['Lo-fi',{tag:'lofi'}]].map(([n,f])=>[n,'music',f]);
const isOn=f=>Object.entries(f).every(([k,v])=>F[k]===v);
const tile=(n,ic,f,cc)=>`<button class="tile${isOn(f)?' on':''}" type="button" data-a="quick" data-f="${esc(JSON.stringify(f))}" aria-pressed="${isOn(f)}" data-n="${esc(n)}"><span class="ti">${cc?`<b class="flag" style="background-image:url(flags/${cc.toLowerCase()}.svg)"></b>`:ICON[ic]?icon(ic):`<i class="gl">${ic}</i>`}</span>${esc(n)}</button>`;
const allTile=(r,n,t,ic)=>`<a class="tile every" href="#${r}" data-a="go" data-r="${r}" aria-label="${t}"><span class="ti">${icon(ic)}</span>${n}</a>`;
const quick=more=>`<div class="quick"><div class="tiles cc">${myCC.map(c=>tile(ccName(c),'',{cc:c},c)).join('')}${allTile('countries',`All ${fmt(allCC().length)}`,'All countries','globe')}</div><div class="tiles tp">${[...TOPICS,...(more?MUSIC:[])].map(([n,i,f])=>tile(n,i,f)).join('')}${allTile('genres','More','All languages and genres','plus')}</div></div>`;
const sel=(k,all,lab)=>{const a=k==='tag'?OPT.tag.slice(0,300):k==='lang'?OPT.lang.filter(x=>x[2]>2):OPT[k],v=F[k],f=x=>k==='cc'?x.toUpperCase():x.toLowerCase();return`<label class="sel"><span>${lab}</span><select data-f="${k}" aria-label="${lab}"><option value="">${all}</option>${(v&&!a.some(o=>f(o[0])===f(v))?[[v,k==='cc'?ccName(v):cap(v)],...a]:a).map(([x,t,n])=>`<option value="${esc(x)}"${v&&f(x)===f(v)?' selected':''}>${esc(t)}${n?` (${fmt(n)})`:''}</option>`).join('')}</select>${icon('chevron-down')}</label>`};
const anyF=()=>!!(F.cc||F.lang||F.tag);
const filters=()=>`<div class="filters" role="group" aria-label="Filters"><h2>${icon('sliders-horizontal')}Filters</h2>${sel('cc','All countries','Country')}${sel('lang','All languages','Language')}${sel('tag','All genres','Genre')}<label class="sel ord"><span>Sort by</span><select data-f="order" aria-label="Sort by">${ORDERS.map(([v,t])=>`<option value="${v}"${F.order===v?' selected':''}>${t}</option>`).join('')}</select>${icon('chevron-down')}</label><button class="lnk" type="button" data-a="clearf"${anyF()||F.q?'':' hidden'}>Clear all</button></div>`;
function presets(){
 if(route==='home'&&!favs.length)return'<section id="presets" hidden></section>';const n=route==='home'?Math.min(8,Math.ceil(favs.length/4)*4):8;
 return`<section class="presets" id="presets"><div class="hd"><h2>${icon('bookmark')}Quick presets</h2>${favs.length&&route==='home'?`<a class="all" href="#favorites" data-a="edit">Edit${icon('pencil')}</a>`:''}</div><ul>${Array.from({length:n},(_,i)=>{const s=favs[i];
  return s?`<li data-u="${esc(s.stationuuid)}"><button class="hit" type="button" data-a="play" data-l="favs" data-i="${i}" aria-label="Preset ${i+1}: ${esc(nm(s))}">${thumb(s)}<b>${esc(nm(s))}</b></button></li>`:`<li class="no"><button class="hit" type="button" data-a="slot" aria-label="Preset ${i+1} is empty. Tap to save the station that is playing."><span class="th"><i>${i+1}</i></span><b>Empty</b></button></li>`}).join('')}</ul></section>`}

/* ---------- Home, arranged for each look ---------- */
const picCard=(r,cls,t,d,ic)=>`<a class="pic ${cls}" href="#${r}" data-a="go" data-r="${r}"><span class="pi">${icon(ic)}</span><span><b>${t}</b><small>${d}</small></span>${icon('chevron-right','go')}</a>`;
const PICS=[['islamic','is','Islamic','Quran, lectures, nasheed and live from mosques','moon-star'],['tech','te','Tech & AI','Talk radio on technology, AI and the future','cpu'],['podcasts','po','Podcasts','Hundreds of shows, and a search for all the rest','headphones']];
const liveList=f=>homeList.length?f(put('home',homeList.slice(0,U.homeMax)))+(homeList.length>U.homeMax?'<div class="more"><button class="btn" type="button" data-a="hmore">Show more stations</button></div>':''):skel(5);
const total=()=>U.stations?`${fmt(U.stations)} live stations`:'50,000+ live stations';
const HOMES={
 atlas:()=>`<section class="hero"><div><h1>Live Radio <span>from Around the World</span></h1><p>Radio stations, Islamic channels, news, talk and podcasts, from Somalia to the world.</p>${searchBox('home','Search stations, podcasts, shows')}</div></section>${quick()}
  <div class="grid3">${filters()}<section class="stations"><div class="hd"><h2>${icon('radio')}Stations for you</h2><a class="all" href="#radio" data-a="go" data-r="radio"><span class="dt">${total()}</span><span class="mb">View all</span>${icon('arrow-right')}</a></div>${liveList(a=>`<ul class="rows">${a.map((s,i)=>row(s,'home',i)).join('')}</ul>`)}</section>
  <div class="sidec">${PICS.map(p=>picCard(...p)).join('')}${presets()}</div></div>${pods.eps.length?`<section class="ne">${head('New podcast episodes','headphones','podcasts')}${shelf('shelf',podPick())}</section>`:''}`,
 warm:()=>`<section class="hero"><div><h1><span class="dt">World Radio</span><span class="mb">Listen to the world</span></h1><p><span class="dt">Radio from every corner of the world</span><span class="mb">Live radio, Islamic stations, podcasts and more</span></p><p class="dt s">News, talk, Islamic, podcasts, tech &amp; AI, all in one place.</p></div></section>${searchBox('home','Search stations, podcasts or shows')}${quick()}${filters()}
  ${presets()}<section>${head('Live Radio','radio-tower','radio')}${liveList(a=>`<ul class="cards">${a.map((s,i)=>card(s,'home',i)).join('')}</ul>`)}</section>
  <div class="pics">${PICS.map(p=>picCard(...p)).join('')}</div>${pods.eps.length?`<section class="ne">${head('New episodes','headphones','podcasts')}${shelf('shelf',podPick())}</section>`:''}`,
 pulse:()=>{const t=tech(),tab=(v,n)=>`<button type="button" role="tab" data-a="htab" data-v="${v}" aria-selected="${U.homeTab===v}">${n}</button>`,p=(v,h,b)=>`<section class="panel p-${v}${U.homeTab===v?' on':''}">${h}${b}</section>`,q=islAll.filter(s=>s.category==='Quran'||s.category==='Mosque live'),pick=[...extra.add.filter(s=>s.category==='Mosque live'),...q.filter(s=>(s.clickcount||0)>0||s.countrycode)].slice(0,6);
  return`${searchBox('home','Search stations, podcasts, shows…')}<section class="hero"><div><h1>World <span>Radio</span></h1><p>Live radio <i></i> Podcasts <i></i> News <i></i> Islam <i></i> Tech &amp; AI</p></div></section>${quick()}${filters()}
  <div class="htabs" role="tablist" aria-label="Home lists">${tab('radio','Live radio')}${tab('islamic','Islamic')}${tab('tech','Tech & AI')}${tab('podcasts','Podcasts')}</div>
  <div class="panels">${p('radio',head('Live stations','radio-tower','radio'),liveList(a=>`<ul class="rows">${a.map((s,i)=>row(s,'home',i)).join('')}</ul>`))}
  ${p('islamic',head('Islamic','moon-star','islamic'),islAll.length?`<ul class="rows">${rows('hisl',pick)}</ul>`:skel(4))}
  ${p('tech',head('Tech & AI','cpu','tech'),t?`<ul class="rows">${rows('htech',namedAll(t).slice(0,6),true)}</ul>`:skel(4))}
  ${p('podcasts',head('Podcasts','headphones','podcasts'),pods.eps.length?`<ul class="rows">${rows('hpod',podPick().slice(0,6))}</ul>`:skel(3))}</div>${presets()}`}};

/* ---------- Live radio: search, filters, results ---------- */
let found=null,qt=0;
const words=()=>[F.cc&&ccName(F.cc),F.lang&&cap(F.lang),F.tag&&tagName(F.tag)].filter(Boolean).join(', ');
const only=()=>U.brw&&anyF()&&!F.q;   // came from the Browse screens: the shortcuts would only be in the way
const radioHead=()=>{const c=F.cc,on=myCC.includes(c),o=only(),pin=c?`<button class="fol${on?' is':''}" type="button" data-a="pinc" data-v="${esc(c)}" aria-pressed="${on}" aria-label="Show ${esc(ccName(c))} on Home">${icon('plus')}${icon('check')}<span>${on?'On Home':'Add to Home'}</span></button>`:'';
 return`<div class="rh" id="rh">${o?`<div><button class="btn back" type="button" data-a="goback">${icon('chevron-left')}Back</button>${pin}</div>`:''}<div>${c?flagPic(c):''}<h1>${esc(words()||'Live radio')}</h1>${o?'':pin}</div></div>`};
function vRadio(){if(!found)found=newSearch(F);
 return`<div class="v-radio${only()?' only':''}">${radioHead()}${searchBox('radio','Search stations, podcasts, shows')}${quick(true)}<div class="grid2">${filters()}<section><p class="count" id="count" aria-live="polite"></p><div id="hits"></div><ul class="rows" id="found"></ul><div class="more"><button class="btn" type="button" data-a="more" hidden>Load more stations</button></div></section></div></div>`}
function drawFound(from=0){
 const s=found,ul=$('#found');if(!s||!ul)return;put('found',s.list);s.drawn=s.list.length;
 const h=s.list.slice(from).map((x,i)=>row(x,'found',from+i)).join('');if(from)ul.insertAdjacentHTML('beforeend',h);else ul.innerHTML=s.busy&&!s.list.length?skel(6).replace(/^<ul[^>]*>|<\/ul>$/g,''):h;
 const ep=F.q?epHits(F.q):[];$('#hits').innerHTML=F.q?`${placeHits(F.q).map(x=>`<button class="btn plc" type="button" data-a="quick" data-f="${ff(x.f)}">${x.p}<span>${esc(x.t)}</span><em>${esc(x.s)}</em></button>`).join('')}<button class="btn" type="button" data-a="podq">${icon('headphones')}Search podcasts for “${esc(F.q)}”</button>${ep.length?`${head('Podcast episodes','headphones')}<ul class="rows">${rows('hits',ep)}</ul>${head('Stations','radio')}`:''}`:'';
 const n=s.list.length,w=words(),st=n===1?'station':'stations',c=$('#count');
 c.textContent=s.busy&&!n?'Searching…':s.err?(n?`${fmt(n)} ${st}. The main station directory can't be reached right now, so some may be missing.`:"Couldn't reach the station directory. Check your connection, then try again."):!n?F.q?`No station matches “${F.q}”${w?` in ${w}`:''}.`:`No station found${w?` for ${w}`:''}.`
  :s.wide?`Nothing called “${F.q}” in ${w}, so here ${n===1?'is':'are'} ${fmt(n)} from everywhere.`:`${fmt(n)} ${st}${F.q?` for “${F.q}”`:''}${w?` in ${w}`:''}${s.done?'':', more as you scroll'}`;
 const b=$('[data-a=more]');b.hidden=s.done&&!s.err;b.textContent=s.err?'Try again':'Load more stations';paint()}
async function more(){const s=found;if(!s||s.busy)return;const p=s.more();if(!s.drawn)drawFound();await p;if(found===s&&$('#found'))drawFound(s.drawn&&$('#found').children.length===s.drawn&&!s.sorted?s.drawn:0)}   // new ones go below, without rebuilding the list
function research(){found=newSearch(F);if(route==='radio'){syncF();more()}else go('radio')}
function syncF(){   // filters, tiles and search boxes show what is active, without rebuilding the screen under your fingers
 const rh=$('#rh');if(rh){rh.outerHTML=radioHead();$('.v-radio').classList.toggle('only',only())}
 $$('.filters').forEach(e=>{const h=document.activeElement,k=e.contains(h)&&h.dataset?h.dataset.f:'';e.outerHTML=filters();if(k){const x=$(`.filters select[data-f=${k}]`);if(x)x.focus({preventScroll:true})}});
 $$('.tile[data-f]').forEach(b=>{const on=isOn(JSON.parse(b.dataset.f));b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 $$('.sb').forEach(f=>{const i=$('input',f);if(i!==document.activeElement)i.value=F.q;$('.sx',f).hidden=!i.value})}
const seer=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)&&route==='radio'&&found&&!found.done&&!found.err&&found.list.length)more()},{rootMargin:'700px 0px'});

/* suggestions while you type on any other screen */
let sugN=0;
async function suggest(form,q){
 const box=$('.sug',form),n=++sugN,draw=(a,wait)=>{const ep=epHits(q,3),all=put('sug',[...a.slice(0,6),...ep]);
  const pl=placeHits(q);box.innerHTML=`<ul>${pl.map(x=>`<li><button type="button" data-a="quick" data-f="${ff(x.f)}">${x.p}<span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></button></li>`).join('')}${showHits(q,2).map(x=>{SHOWS.set(x.id,x);return`<li><button type="button" data-a="open" data-v="${esc(x.id)}">${showPic(x)}<span><b>${esc(x.name)}</b><small>Podcast · ${esc(x.by)}</small></span></button></li>`}).join('')}${all.map((s,i)=>`<li data-u="${esc(s.stationuuid)}"><button type="button" data-a="play" data-l="sug" data-i="${i}">${thumb(s)}<span><b>${esc(nm(s))}</b><small>${esc(meta(s))}</small></span></button></li>`).join('')}${wait&&!all.length?'<li class="wt">Searching…</li>':!all.length&&!pl.length&&!showHits(q,1).length?'<li class="wt">No match yet</li>':''}</ul><button type="button" class="sa" data-a="sall">${icon('search')}Stations for “${esc(q)}”</button><button type="button" class="sa" data-a="podq">${icon('headphones')}Podcasts about “${esc(q)}”</button>`;box.hidden=false;paint()};
 if(q.length<2){box.hidden=true;return}
 const mine=localHits(q,6);draw(mine,true);
 try{const p=new URLSearchParams({name:q,limit:8,hidebroken:'true',order:'clickcount',reverse:'true',...(secureOnly()?{is_https:'true'}:{})}),r=await api('stations/search?'+p);if(n!==sugN||box.hidden)return;
  const ids=new Set(mine.map(x=>x.stationuuid));draw([...mine,...r.filter(x=>okId(x)&&!ids.has(x.stationuuid)).map(slim)])}catch(e){if(n===sugN&&!box.hidden)draw(mine)}}
const closeSug=()=>{sugN++;$$('.sug').forEach(x=>x.hidden=true)};
document.addEventListener('input',e=>{const t=e.target;
 if(t.matches('.sb input')){const f=t.closest('form'),q=t.value.trim();$('.sx',f).hidden=!t.value;clearTimeout(qt);
  if(f.dataset.sb==='isl'){U.islQ=q;qt=setTimeout(drawIsl,120);return}
  if(f.dataset.sb==='brw'){U.brQ=q;qt=setTimeout(drawBrowse,90);return}
  if(f.dataset.sb==='pods'){qt=setTimeout(()=>{if(q!==U.podQ){U.podQ=q;drawShows()}},600);return}
  if(route==='radio'){qt=setTimeout(()=>{if(q!==F.q&&q.length!==1){F.q=q;research()}},500);return}
  if(q.length<2)return closeSug();qt=setTimeout(()=>suggest(f,q),220)}
 else if(t.matches('.fine input'))setAccent(fromFine(),false);
 else if(t.matches('.vol input')){au.volume=+t.value;store.set('vol',au.volume);volUI()}});
document.addEventListener('submit',e=>{const f=e.target.closest('.sb');if(!f)return;e.preventDefault();const i=$('input',f);i.blur();const q=i.value.trim();if(f.dataset.sb==='pods'){clearTimeout(qt);if(q!==U.podQ){U.podQ=q;drawShows()}}else if(f.dataset.sb==='brw'){U.brQ=q;drawBrowse()}else if(f.dataset.sb!=='isl')submitQ(q)});
function submitQ(q){clearTimeout(qt);closeSug();F.q=q;if(route!=='radio'){F.cc=F.lang=F.tag=''}research()}

/* ---------- Islamic ---------- */
/* countries of the chosen kind only, so a choice never leads to an empty list */
function islCountries(){const cc=new Map();for(const s of islAll)if(!U.islCat||(s.category||'Islamic talk')===U.islCat){const k=s.countrycode||'--';cc.set(k,(cc.get(k)||0)+1)}if(!cc.has(U.islCC))U.islCC='';
 return'<option value="">All countries</option>'+[...cc].map(([k,n])=>[k,k==='--'?'Online (Quran reciters)':ccName(k),n]).sort((x,y)=>x[1].localeCompare(y[1])).map(([k,t,n])=>`<option value="${esc(k)}"${U.islCC===k?' selected':''}>${esc(t)} (${n})</option>`).join('')}
function vIslamic(){const a=islAll,cat=new Map();for(const s of a){const c=s.category||'Islamic talk';cat.set(c,(cat.get(c)||0)+1)}
 return`<div class="v-isl"><div class="vh1"><div><h1>${icon('moon-star')}Islamic stations</h1><p>Sunni Quran, lectures, nasheed and live mosque stations, A to Z</p></div><button class="btn" type="button" data-a="starall">${icon('star')}<span>Star all</span></button></div>
 ${searchBox('isl','Find by name or country').replace(/value="[^"]*"/,`value="${esc(U.islQ)}"`)}<div class="chips" role="group" aria-label="Kinds">${chip('icat','','All',!U.islCat,a.length)}${ISL.filter(c=>cat.get(c)).map(c=>chip('icat',c,c,U.islCat===c,cat.get(c))).join('')}</div>
 <div class="bar2"><p class="count" id="count" aria-live="polite"></p><label class="sel"><span>Country</span><select data-f="icc" aria-label="Country">${islCountries()}</select>${icon('chevron-down')}</label></div>
 <div class="az"><ul class="rows" id="isl"></ul><nav class="rail" id="rail" aria-label="Jump to a letter"></nav></div>
 <p class="hint">Rebuilt every day from the free Radio Browser directory, the mp3quran.net reciters and stations added by hand. Stations marked Shia or Ahmadi, and stations from Iran, are left out. Missing one? Play it from Live radio, open the player, then tap “Add to Islamic list”.</p></div>`}
function drawIsl(){
 const ul=$('#isl');if(!ul)return;const q=norm(U.islQ),a=put('isl',islAll.filter(s=>(!q||norm([s.name,s.aka,s.about,ccName(s.countrycode),s.country,s.language,s.tags,s.category].join(' ')).includes(q))&&(!U.islCat||(s.category||'Islamic talk')===U.islCat)&&(!U.islCC||(s.countrycode||'--')===U.islCC)));
 let last='';const L=[];ul.innerHTML=a.map((s,i)=>{const c=[...sortKey(s).normalize('NFKD')][0]||'#',k=/[a-z]/i.test(c)?c.toUpperCase():/\d/.test(c)?'#':'ع',h=k!==last?`<li class="lt" id="lt${L.length}"><h2>${k==='ع'?'عربي and others':k}</h2></li>`:'';if(h){L.push(k);last=k}return h+row(s,'isl',i,true)}).join('');
 $('#rail').innerHTML=a.length>24?L.map((k,i)=>`<button type="button" data-a="lt" data-v="${i}" aria-label="Jump to ${k==='ع'?'Arabic names':k}">${k}</button>`).join(''):'';
 const on=a.length>0&&a.every(isFav),b=$('[data-a=starall]');b.hidden=!a.length;$('span',b).textContent=on?'Unstar all':'Star all';
 $('#count').textContent=!islAll.length?(islErr?"Couldn't load the list. Check your connection, then open this screen again.":'Loading the stations…'):a.length===islAll.length?`${fmt(a.length)} stations from ${fmt(new Set(a.map(s=>s.countrycode||'')).size)} countries`:a.length?`${fmt(a.length)} of ${fmt(islAll.length)} stations`:`Nothing matches “${U.islQ||U.islCat}”.`;paint()}
function starAll(){const v=LISTS.isl||[];if(!v.length)return;const on=v.every(isFav),before=favs.slice(),ids=new Set(v.map(s=>s.stationuuid)),undo={label:'Undo',fn:()=>{setFavs(before);drawIsl();toast('Favorites put back as they were')}};
 if(on){setFavs(favs.filter(f=>!ids.has(f.stationuuid)));toast(`Removed ${fmt(v.length)} from favorites`,undo)}else{const add=v.filter(s=>!isFav(s)).map(slim);setFavs([...favs,...add]);toast(`Starred ${fmt(add.length)} station${add.length===1?'':'s'}`,undo)}drawIsl()}

/* ---------- Tech & AI, Podcasts, Favorites, Recent ---------- */
function vTech(){const l=tech();if(!l)return`<h1>${icon('cpu')}Tech &amp; AI</h1>${skel(6)}`;const all=namedAll(l),cats=[...new Set([...l.categories,...all.map(catOf)])].filter(c=>all.some(x=>catOf(x)===c));if(!cats.includes(U.techCat))U.techCat='';
 const v=all.filter(x=>!U.techCat||catOf(x)===U.techCat);
 return`<div class="v-tech"><h1>${icon('cpu')}${esc(l.name)}</h1><p class="lead">English talk radio about AI, technology, science and how the world is changing</p>${pods.eps.length&&!U.techCat?`<section>${head('New podcast episodes','headphones','podcasts')}${shelf('shelf',podPick())}</section>`:''}
 <div class="chips" role="group" aria-label="Kinds">${chip('tcat','','All',!U.techCat,all.length)}${cats.map(c=>chip('tcat',c,c,U.techCat===c,all.filter(x=>catOf(x)===c).length)).join('')}</div>${v.length?`<ul class="rows">${rows('tech',v,true)}</ul>`:empty('cpu',`${esc(l.name)} is empty. Play a station, open the player, then tap “Add to ${esc(l.name)}”.`)}</div>`}
const libN=()=>pods.shows.length,busyMsg=e=>e&&e.message==='busy'?'Too many searches in a short time. Wait a minute, then try again.':e&&e.message==='gone'?'This show is not in the directory any more.':"Couldn't reach the podcast directory. Check your connection, then try again.";
const dayName=at=>{const mid=d=>{d=new Date(d);d.setHours(0,0,0,0);return d.getTime()},n=Math.round((mid(Date.now())-mid(at))/DAY);return n<=0?'Today':n===1?'Yesterday':n<7?new Date(at).toLocaleDateString('en-GB',{weekday:'long'}):n<14?'Last week':n<31?'Earlier this month':'Older'};
const folBtn=x=>{const on=isFollow(x.id);return`<button class="fol${on?' is':''}" type="button" data-a="follow" data-v="${esc(x.id)}" aria-pressed="${on}" aria-label="Follow ${esc(x.name)}">${icon('plus')}${icon('check')}<span>${on?'Following':'Follow'}</span></button>`};
const showPic=(x,c)=>thumb({kind:'episode',name:x.name,show:x.name,ini:x.ini||ini({name:x.name.replace(/^the /i,''),stationuuid:x.id}),art:x.art},c);
const showCard=x=>{SHOWS.set(x.id,x);return`<li class="shc"><button class="hit" type="button" data-a="open" data-v="${esc(x.id)}">${showPic(x)}<b>${esc(x.name)}</b><small>${esc(x.by)}</small></button>${folBtn(x)}</li>`};
function vPods(){
 const from=U.podFrom==='*'||pods.kinds.includes(U.podFrom)?U.podFrom:'',kindOf=new Map(pods.shows.map(x=>[x.id,x.kind])),st=epStarted(),tabs=[['new','New'],['browse','All shows',libN()],['started','Unfinished',st.length],['saved','Saved',podSaved.length]],top=`<h1>${icon('headphones')}Podcasts</h1><div class="chips" role="group" aria-label="Lists">${tabs.map(([v,t,n])=>chip('ptab',v,t,U.podTab===v,n)).join('')}</div>`;
 if(U.podTab==='browse')return`<div class="v-pods">${top}${searchBox('pods','Search every podcast').replace(/value="[^"]*"/,`value="${esc(U.podQ)}"`)}<div class="chips" id="pkinds" role="group" aria-label="Topics">${chip('pkind','','All topics',!U.podKind)}${chip('pkind','*','Following',U.podKind==='*',follows().length)}${pods.kinds.map(k=>chip('pkind',k,k,U.podKind===k,pods.shows.filter(x=>x.kind===k).length)).join('')}</div><div class="subj" id="psubj"><h2>${icon('search')}Or search a subject</h2><div class="chips" role="group" aria-label="Subjects">${SUBJ.map(t=>chip('subj',t,t,false)).join('')}</div></div><div id="shows" aria-live="polite"></div></div>`;
 if(!pods.eps.length&&U.podTab==='new')return`<div class="v-pods">${top}${pods.t?empty('headphones','No new episodes could be loaded. You can still search every podcast under “All shows”.'):skel(6)}</div>`;
 const src=U.podTab==='started'?st:U.podTab==='saved'?podSaved.map(e=>pods.by.get(e.stationuuid)||e):!from?pods.eps:from==='*'?epNew():pods.eps.filter(e=>kindOf.get(e.sid)===from),a=put('pods',src.slice(0,U.podMax));let last='';
 const list=a.map((e,i)=>{const h=U.podTab==='new'?dayName(e.at):'',t=h===last?'':`<li class="lt"><h2>${h}</h2></li>`;last=h;return t+row(e,'pods',i)}).join('');
 return`<div class="v-pods">${top}${U.podTab==='new'?`<div class="bar2"><p class="count">${fmt(src.length)} episode${src.length===1?'':'s'} from ${fmt(new Set(src.map(e=>e.show)).size)} show${new Set(src.map(e=>e.show)).size===1?'':'s'}</p><label class="sel"><span>Episodes from</span><select data-f="pfrom" aria-label="Episodes from"><option value="">All ${fmt(libN())} shows</option><option value="*"${from==='*'?' selected':''}>Shows you follow</option>${pods.kinds.map(k=>`<option${from===k?' selected':''}>${esc(k)}</option>`).join('')}</select>${icon('chevron-down')}</label></div>`:''}
 ${list?`<ul class="rows">${list}</ul>${src.length>U.podMax?'<div class="more"><button class="btn" type="button" data-a="pmore">Show more episodes</button></div>':''}`:empty(U.podTab==='saved'?'star':'headphones',U.podTab==='saved'?'No saved episodes yet. Tap the star on any episode to keep it here.':U.podTab==='new'?'No new episodes from shows you follow. Open “All shows” and tap Follow on the ones you like.':'Nothing unfinished. Episodes you start will wait for you here.')}</div>`}
const SUBJ=['Islam','Quran','Somalia','Kenya','Africa','History','Business','Money','Health','Psychology','Self improvement','Philosophy','Books','Learn English','Engineering','Medicine','Law','Politics','Marketing','Real estate','Farming','Parenting','Food','Travel','Nature','Climate','Cars','Football','Comedy','True crime','Movies','Music','Design','Education','Kids stories'];
/* Find shows: our library by topic; type, and the whole directory is searched as well */
let podN=0;
async function drawShows(){
 const box=$('#shows');if(!box)return;const q=U.podQ,n=++podN,mine=q.length<2?pods.shows.filter(x=>!U.podKind||U.podKind==='*'||x.kind===U.podKind):showHits(q,24),lib=U.podKind==='*'&&q.length<2?follows().map(x=>showById(x.id)||x):mine,grid=a=>`<ul class="shows">${a.map(showCard).join('')}</ul>`;
 $('#pkinds').hidden=$('#psubj').hidden=q.length>1;
 if(q.length<2){box.innerHTML=lib.length?grid(lib):empty('headphones',U.podKind==='*'?'You follow no shows yet. Tap Follow on any show.':'The library could not be loaded. Search still works.');return}
 const draw=(shows,eps,wait,err)=>{const ids=new Set(lib.map(x=>x.id)),more=shows.filter(x=>!ids.has(x.id));
  box.innerHTML=`${lib.length?head('In the library','bookmark')+grid(lib):''}${more.length?head('All other podcasts','globe')+grid(more):''}${eps.length?head('Episodes','headphones')+`<ul class="rows">${rows('peps',eps)}</ul>`:''}${wait?`<p class="count">${wait}</p>${lib.length||more.length?'':skel(3)}`:err?empty('info',busyMsg(err),'<button class="btn" type="button" data-a="pretry">Try again</button>'):!lib.length&&!more.length&&!eps.length?empty('search',`No podcast found for “${esc(q)}”.`):''}`;paint()};
 draw([],[],'Searching every podcast…');let sh=[];
 try{sh=await findShows(q);if(n!==podN)return;draw(sh,[],'Looking for episodes…')}catch(e){if(n===podN)draw([],[],'',e);return}
 try{const ep=await findEps(q);if(n===podN)draw(sh,ep)}catch(e){if(n===podN)draw(sh,[],'')}}
/* one show: who makes it, follow, and its episodes back to the older ones */
let showGot=null;
function vShow(){const x=showGot&&showGot.id===U.show&&showGot.show||showById(U.show);
 return`<div class="v-show"><button class="btn back" type="button" data-a="goback">${icon('chevron-left')}Back</button>${x?`<div class="shh">${showPic(x,'xl')}<div><h1>${esc(x.name)}</h1><p>${esc([x.by,x.kind].filter(Boolean).join(' · '))}</p><div class="btns"><button class="btn pri" type="button" data-a="playnew">${icon('play','f')}Play newest</button>${folBtn(x)}${web(x.homepage)?`<a class="btn" href="${esc(x.homepage)}" target="_blank" rel="noopener">${icon('external-link')}Website</a>`:''}</div></div></div>`:''}<div id="eps">${x?'':skel(5)}</div></div>`}
function drawShow(msg){const box=$('#eps'),g=showGot;if(!box)return;if(!g||g.id!==U.show||!g.eps){box.innerHTML=skel(5);return}
 const all=U.showOld?g.eps.slice().reverse():g.eps,a=put('show',all.slice(0,U.showMax));const pb=$('[data-a=playnew]');if(pb)pb.hidden=!g.eps.length;
 box.innerHTML=`<div class="bar2"><p class="count" aria-live="polite">${g.eps.length?`${fmt(g.eps.length)}${g.full&&g.eps.length>=200?' newest':''} episode${g.eps.length===1?'':'s'}`:''}</p>${g.eps.length>1?`<label class="sel"><span>Order</span><select data-f="eord" aria-label="Order"><option value="">Newest first</option><option value="1"${U.showOld?' selected':''}>Oldest first</option></select>${icon('chevron-down')}</label>`:''}</div>${msg?`<p class="count">${esc(msg)}</p>`:''}${a.length?`<ul class="rows">${a.map((s,i)=>row(s,'show',i)).join('')}</ul>`:msg?'':empty('headphones','No episodes to play here.')}${all.length>U.showMax?'<div class="more"><button class="btn" type="button" data-a="smore">Show more episodes</button></div>':''}`;paint()}
async function openShow(){const id=U.show,lib=pods.shows.find(x=>x.id===id);if(!showGot||showGot.id!==id)showGot={id,show:showById(id),eps:lib?lib.eps:null};drawShow(lib||showGot.eps?'':undefined);
 try{const r=await loadShow(id);if(U.show!==id||route!=='show')return;const named=!!showGot.show;showGot={id,show:r.show,eps:r.eps,full:true};if(!named)$('#main').innerHTML=vShow();drawShow()}
 catch(e){if(U.show!==id||route!=='show')return;const had=showGot.eps&&showGot.eps.length;showGot={id,show:showGot.show,eps:showGot.eps||[]};drawShow(had?'Older episodes could not be loaded. '+busyMsg(e):busyMsg(e))}}
function vFavs(){put('favs',favs);const n=favs.length;
 return`<div class="v-favs"><div class="vh1"><h1>${icon('star')}Favorites</h1>${n?`<button class="btn" type="button" data-a="edit" aria-pressed="${U.edit}">${icon(U.edit?'check':'pencil')}<span>${U.edit?'Done':'Edit'}</span></button>`:''}</div>${presets()}
 <div class="grid2b"><section><div class="hd"><h2>${icon('radio')}All favorites${n?` <em>${fmt(n)}</em>`:''}</h2></div>${!n?empty('star','No favorites yet. Tap the star on any station. Your first eight become quick presets.',`<button class="btn" type="button" data-a="go" data-r="radio">Find stations</button>`):U.edit?`<p class="hint">Move a station up into the first eight to make it a quick preset.</p><ul class="rows ed">${favs.map((s,i)=>`<li class="row"><span class="no">${i+1}</span>${thumb(s)}<span class="tx"><b>${esc(nm(s))}</b><small>${esc(meta(s))}</small></span><button class="mv" type="button" data-a="up" data-i="${i}" aria-label="Move ${esc(nm(s))} up"${i?'':' disabled'}>${icon('arrow-up')}</button><button class="mv" type="button" data-a="down" data-i="${i}" aria-label="Move ${esc(nm(s))} down"${i<n-1?'':' disabled'}>${icon('arrow-down')}</button><button class="mv" type="button" data-a="del" data-i="${i}" aria-label="Remove ${esc(nm(s))}">${icon('trash-2')}</button></li>`).join('')}</ul>`:`<ul class="rows">${rows('favs',favs)}</ul>`}</section>
 <section class="rc">${head('Recent','clock','recent')}${recent.length?`<ul class="rows">${rows('rec8',recent.slice(0,8))}</ul>`:empty('clock','Stations and episodes you play will show up here.')}</section></div></div>`}
const vRecent=()=>`<h1>${icon('clock')}Recent</h1><p class="lead">Kept on this device only</p>${recent.length?`<ul class="rows">${rows('recent',recent)}</ul>`:empty('clock','Stations and episodes you play will show up here.')}`;

/* ---------- Settings ---------- */
const ICONS={signal:'Night signal',sky:'Clear sky',sunrise:'Sunrise',paper:'Paper',wave:'Wave globe',bars:'Colour bars'},myIcon=()=>ICONS[store.get('icon','signal')]?store.get('icon','signal'):'signal';
const sameAcc=(a,b)=>!!a&&a.h===b.h&&a.s===b.s&&a.b===b.b;
function setAccent(a,save){applyAccent(a&&{h:+a.h,s:+a.s,b:+a.b},look,save);$('meta[name=theme-color]').content=getComputedStyle(root).getPropertyValue('--bg2').trim()||LOOKS[look].bg;colourUI();waveDraw();waveKick()}
function colourUI(){const box=$('.sws');if(!box)return;const a=accent||OWN[look],n=PALETTE.find(c=>sameAcc(accent,c)),[L,C]=accLC(a),g=f=>`linear-gradient(90deg,${Array.from({length:13},(_,i)=>f(i/12)).join(',')})`;
 $$('button',box).forEach(b=>b.setAttribute('aria-checked',+b.dataset.v<0?!accent:sameAcc(accent,PALETTE[+b.dataset.v])));$('.cnow span').innerHTML=accent?(n?n.n:'Your own colour'):'The design’s own colours';
 const bg={h:g(t=>COL.hex(Math.min(.8,Math.max(.5,L)),Math.max(C,.1),t*360)),s:g(t=>COL.hex(L,t*.2,a.h)),b:g(t=>COL.hex(.32+.56*t,C,a.h))};
 $$('.fine input').forEach(i=>{const k=i.dataset.c;i.style.setProperty('--g',bg[k]);if(i!==document.activeElement||!accent)i.value=a[k];i.setAttribute('aria-valuetext',k==='h'?Math.round(a.h)+' degrees':Math.round(a[k]*100)+' percent')})}
const fromFine=()=>Object.fromEntries($$('.fine input').map(i=>[i.dataset.c,+i.value]));
function setIcon(k){if(!ICONS[k])return;store.set('icon',k);$('link[rel=manifest]').href=`manifest-${k}.webmanifest`;$('link[rel=apple-touch-icon]').href=`icons/${k}-180.png`;$('link[rel=icon]').href=`icons/${k}-192.png`;$$('[data-a=ico]').forEach(b=>b.setAttribute('aria-checked',b.dataset.v===k));toast(standalone()?'Saved. To see it, copy your code, then add the app to your home screen again.':`${ICONS[k]} is ready. Now add the app to your home screen.`)}
const sw=(k,t,d,on=opt(k))=>`<label class="sw"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" role="switch" data-k="${k}"${on?' checked':''}><i></i></label>`;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;let installEv=null;
const iOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const vSettings=()=>`<div class="v-set"><h1>${icon('settings')}Settings</h1>
 <section class="box wide"><h2>${icon('sliders-horizontal')}Look</h2><div class="looks" role="radiogroup" aria-label="Look">${Object.entries(LOOKS).map(([k,l])=>`<button type="button" role="radio" aria-checked="${look===k}" class="lk ${k}" data-a="look" data-v="${k}"><span class="pv"><i></i><i></i><i></i><i></i></span><b>${l.name}</b><small>${l.about}</small></button>`).join('')}</div>${sw('waveMove','Moving wave','Also when the phone’s Reduce Motion is on')}</section>
 <section class="box wide"><h2>${icon('palette')}Colour</h2><p>Pick a colour for buttons, links and the wave. In Night Pulse it colours the whole screen.</p><div class="sws" role="radiogroup" aria-label="Colour"><button type="button" role="radio" class="own" data-a="acc" data-v="-1" aria-checked="${!accent}" aria-label="The design’s own colours"></button>${PALETTE.map((c,i)=>`<button type="button" role="radio" data-a="acc" data-v="${i}" aria-label="${c.n}" aria-checked="${sameAcc(accent,c)}" style="--x:${COL.hex(...accLC(c),c.h)}"></button>`).join('')}</div><p class="cnow" aria-live="polite"><i></i><span></span></p><div class="fine">${[['h','Colour'],['s','Strength'],['b','Brightness']].map(([k,t])=>`<label>${t}<input type="range" data-c="${k}" min="0" max="${k==='h'?360:1}" step="${k==='h'?1:.01}"></label>`).join('')}</div></section>
 <section class="box wide"><h2>${icon('house')}Home screen icon</h2><p>Choose first, then put the app on your home screen. An icon that is already there keeps its old picture until you add it again.</p><div class="icos" role="radiogroup" aria-label="Home screen icon">${Object.entries(ICONS).map(([k,n])=>`<button type="button" role="radio" data-a="ico" data-v="${k}" aria-checked="${myIcon()===k}"><img src="icons/${k}-180.png" alt="" width="72" height="72">${n}</button>`).join('')}</div></section>
 <section class="box"><h2>${icon('radio')}Playing</h2>${sw('skip','Skip stations that are off air','Moves to the next station in the list')}${sw('resume','Carry on after other apps','Starts again when you come back from a call or video')}${sw('secure2','Only secure streams','Others usually cannot play in a web app',secureOnly())}</section>
 <section class="box"><h2>${icon('refresh-cw')}Move to another phone</h2><p>The code holds your favorites, presets, recent stations, your place in each episode and your settings.</p><div class="btns"><button class="btn pri" type="button" data-a="copycode">${icon('copy')}Copy my code</button><button class="btn" type="button" data-a="pastecode">${icon('download')}Paste a code</button></div><div id="mv" hidden><label for="mvT">Your code</label><textarea id="mvT" rows="3" spellcheck="false" autocomplete="off"></textarea><button class="btn pri" type="button" data-a="usecode">Restore from this code</button></div></section>
 <section class="box" id="install"><h2>${icon('download')}Put it on your home screen</h2>${standalone()?`<p class="ok">${icon('check')}You are using the installed app.</p>`:installEv?`<p>Opens full screen, like any other app.</p><button class="btn pri" type="button" data-a="install">${icon('download')}Install World Radio</button>`:`<ol>${(iOS?['Open this page in Safari','Tap the Share button (a square with an arrow)','Tap “Add to Home Screen”, then “Add”']:['Open this page in Chrome','Tap the menu ⋮ at the top right','Tap “Add to Home screen” or “Install app”']).map(x=>`<li>${x}</li>`).join('')}</ol>`}<p class="hint">The app opens without internet. Live radio and podcasts need a connection.</p></section>
 <section class="box"><h2>${icon('info')}About</h2><p>Stations come from <a href="https://www.radio-browser.info" target="_blank" rel="noopener">Radio Browser</a>, a free community directory. More Tanzanian and Somali stations are gathered from <a href="https://onlineradiobox.com" target="_blank" rel="noopener">OnlineRadioBox</a> and <a href="https://zeno.fm" target="_blank" rel="noopener">Zeno.fm</a>, and Quran reciters from <a href="https://mp3quran.net" target="_blank" rel="noopener">mp3quran.net</a>. Audio plays straight from each station or show. No account, no ads: your lists stay on this device.</p><p><a href="../">${icon('external-link')}Open the classic World Radio</a></p></section></div>`;

/* ---------- moving around ---------- */
const VIEWS={home:()=>HOMES[look](),radio:vRadio,islamic:vIslamic,tech:vTech,podcasts:vPods,favorites:vFavs,recent:vRecent,settings:vSettings,show:vShow,countries:vBrowse,languages:vBrowse,genres:vBrowse};
const spots={};let tapped=false,hops=0;   // hops: screens opened since the app started, so Back never leaves it
const to=h=>{if(location.hash==='#now')location.replace(h);else location.hash=h};   // a screen opened from the player takes the player's place, so Back skips it
function go(r,keep){closeSug();const h=r==='home'?'':'#'+r;if(r===route&&$('#now').hidden){if(!keep)scrollTo(0,0);return render()}tapped=true;if(h)to(h);else{history.pushState(null,'',location.pathname+location.search);onHash()}}
const OLD={explore:'radio',favorites:'favorites',main:null};
function onHash(){const h=decodeURIComponent(location.hash.slice(1));if(h==='main'){$('#main').focus();return}
 if(h==='now'){if(P.cur)openNow();else history.replaceState(null,'',location.pathname+location.search);return}
 const wasNow=!$('#now').hidden;closeNow();const sh=/^show-([\w-]{1,40})$/.exec(h),r=sh?'show':OLD[h]||(Object.keys(VIEWS).includes(h)&&h!=='show'?h:'home'),other=sh&&sh[1]!==U.show;if(other){U.show=sh[1];U.showMax=40;U.showOld=false}
 if(r===route&&shownRoute&&wasNow&&!other){tapped=false;return}
 if(shownRoute){spots[route]=scrollY;hops+=tapped?1:-1}const back=!tapped;tapped=false;route=r;if(r!=='favorites')U.edit=false;render();scrollTo(0,back?spots[r]||0:0)}
addEventListener('hashchange',onHash);addEventListener('popstate',()=>{if(!location.hash)onHash()});
try{history.scrollRestoration='manual'}catch(e){}
function frame(){
 const L=LOOKS[look],at=route==='show'?'podcasts':BROWSE[route]?'radio':route,a=(r,cls='')=>`<a href="#${r}" data-a="go" data-r="${r}"${cls?` class="${cls}"`:''}${at===r?' aria-current="page"':''}>${icon(ROUTES[r][0])}<span>${esc(ROUTES[r][1])}</span></a>`;
 const brand=`<a class="brand" href="./" data-a="go" data-r="home" aria-label="World Radio, home">${look==='pulse'?icon('radio-tower','lg'):`<span class="lgw">${icon('globe','lg')}</span>`}<b>World <span>Radio</span></b></a>`;
 if($('#top').dataset.k!==look){$('#top').dataset.k=look;$('#top').innerHTML=`<div>${brand}${L.top.length?`<nav class="topnav" aria-label="Main"></nav>`:''}${look==='pulse'?searchBox('top','Search stations, podcasts, shows…'):''}<nav class="hic" aria-label="Shortcuts"></nav></div>`}
 if(L.top.length)$('.topnav').innerHTML=L.top.map(r=>a(r)).join('');$('.hic').innerHTML=L.head.map(r=>a(r)).join('');
 $('#tabs').innerHTML=L.tabs.map(r=>`<a href="#${r}" data-a="go" data-r="${r}"${at===r?' aria-current="page"':''}>${icon(ROUTES[r][0])}<span>${esc(look==='warm'&&r==='radio'?'Live':TABNAME[r]||ROUTES[r][1])}</span></a>`).join('');
 $('#side').innerHTML=look==='pulse'?`<nav aria-label="Main">${Object.keys(ROUTES).map(r=>a(r)).join('')}</nav><i class="tower" aria-hidden="true"></i>`
  :look==='warm'?`<nav aria-label="Your radio"><h2>Your radio</h2>${['favorites','recent'].map(r=>a(r)).join('')}<a href="#podcasts" data-a="saved">${icon('bookmark')}<span>Saved episodes</span></a><a href="#podcasts" data-a="unfinished">${icon('rotate-ccw')}<span>Unfinished episodes</span></a>${a('settings')}<h2>Listen from</h2>${myCC.map(c=>`<a href="#radio" data-a="quick" data-f="${esc(JSON.stringify({cc:c}))}"><b class="flag" style="background-image:url(flags/${c.toLowerCase()}.svg)"></b><span>${ccName(c)}</span></a>`).join('')}<a href="#countries" data-a="go" data-r="countries"${BROWSE[route]?' aria-current="page"':''}>${icon('globe')}<span>All countries</span></a></nav>${standalone()?'':`<button class="inst" type="button" data-a="goinstall">${icon('download')}<span><b>Install app</b><small>Open it full screen, like any other app</small></span></button>`}`:''}
const titled=()=>(route==='home'?'':route==='show'?(showById(U.show)||{name:'Podcast'}).name+' · ':(BROWSE[route]||[])[0]?BROWSE[route][0]+' · ':route==='radio'&&words()?words()+' · ':ROUTES[route][1]+' · ')+'World Radio';
function render(){
 frame();const m=$('#main');m.dataset.r=route;m.innerHTML=(VIEWS[route]||VIEWS.home)();shownRoute=route;
 document.title=titled();
 if(route==='home')put('favs',favs);
 if(route==='islamic')drawIsl();if(route==='settings')colourUI();if(route==='podcasts'&&U.podTab==='browse')drawShows();if(route==='show')openShow();if(BROWSE[route])drawBrowse();if(route==='radio'){if(found.list.length||found.done)drawFound();else more();seer.disconnect();seer.observe($('.more'))}
 paint()}
function setLook(k){if(!LOOKS[k])return;look=k;root.dataset.look=k;store.set('look',k);applyAccent(accent,k,true);$('meta[name=theme-color]').content=getComputedStyle(root).getPropertyValue('--bg2').trim()||LOOKS[k].bg;barFor='';nowFor='';render();waveKick()}

/* ---------- the player bar and the full player ---------- */
const volOK=(()=>{try{const a=new Audio();a.volume=.5;return Math.abs(a.volume-.5)<.01}catch(e){return false}})();   // iPhones keep volume on their own buttons
const vol=()=>volOK?`<label class="vol">${icon('volume-2')}<input type="range" min="0" max="1" step="0.01" value="${au.volume}" aria-label="Volume"></label>`:'';
const volUI=()=>$$('.vol input').forEach(i=>{if(i!==document.activeElement)i.value=au.volume;i.style.setProperty('--p',au.volume*100+'%')});
const ctl=(a,ic,t,c='')=>`<button class="ct ${c}" type="button" data-a="${a}" aria-label="${t}">${ic}</button>`;
const mainCtl=()=>ctl('toggle',icon('play','f')+icon('pause','f'),'Play','big');
const jump=(n,ic)=>`${icon(ic)}<em>${n}</em>`;
const keys=()=>isEp(P.cur)?ctl('back',jump(15,'rotate-ccw'),'Back 15 seconds','jp')+mainCtl()+ctl('fwd',jump(30,'rotate-cw'),'Forward 30 seconds','jp'):ctl('prev',icon('skip-back','f'),'Previous station')+mainCtl()+ctl('next',icon('skip-forward','f'),'Next station');
const lucky=()=>`<button class="lucky" type="button" data-a="surprise">${icon('dices')}<span>Surprise me</span></button>`;
let barFor='',nowFor='';
function drawBar(){const s=P.cur,b=$('#bar'),k=s?s.stationuuid+look:'';b.hidden=!s;document.body.classList.toggle('hasbar',!!s);if(!s||barFor===k)return;barFor=k;put('cur',[s]);
 b.innerHTML=`<div class="bin"><button class="id" type="button" data-a="now" aria-label="Open the player">${thumb(s)}<span class="tx"><b>${esc(nm(s))}</b><small><em class="live">Live</em><span class="st"></span></small></span></button><canvas class="wave" aria-hidden="true"></canvas><div class="keys">${keys()}</div>${isEp(s)?'':lucky()}${star(s,'cur',0)}${vol()}${ctl('now',icon('chevron-down','upd'),'Open the player','ex')}</div>${isEp(s)?'<div class="line"><i></i></div>':''}`;volUI()}
function drawNow(){const s=P.cur,n=$('#now');if(n.hidden||!s)return;const k=s.stationuuid+look;if(nowFor!==k){nowFor=k;put('cur',[s]);const ep=isEp(s),hp=/^https?:\/\//i.test(s.homepage||'')?s.homepage:'';
  n.innerHTML=`<div class="nin"><div class="nt"><button class="ct" type="button" data-a="close" aria-label="Close the player">${icon('chevron-down')}</button><span>${ep?'Podcast':'Live radio'}</span>${star(s,'cur',0)}</div>
  <div class="nb"><div class="art">${thumb(s,'xl')}</div><div class="inf"><h2>${esc(nm(s))}</h2><p>${esc(meta(s))}</p><p class="say"><em class="live">Live</em><span class="st" aria-live="polite"></span></p>
  ${ep?`<div class="seek" role="slider" tabindex="0" aria-label="Place in the episode" aria-valuemin="0"><i class="bg"></i><i class="fg"></i><i class="kn"></i></div><div class="times"><span class="t1"></span><span class="t2"></span></div>`:'<canvas class="wave" aria-hidden="true"></canvas>'}
  <div class="keys">${keys()}</div>${ep?`<div class="rates" role="group" aria-label="Speed"><span>Speed</span>${RATES.map(r=>`<button type="button" data-a="rate" data-v="${r}">${r}×</button>`).join('')}</div>`:lucky()}${vol()}</div>
  <div class="opts"><section class="sleep"><h3>${icon('moon')}Sleep timer<span class="sl"></span></h3><div role="group" aria-label="Sleep timer">${[0,15,30,60,90].map(m=>`<button type="button" data-a="sleep" data-v="${m}">${m?m+' min':'Off'}</button>`).join('')}</div></section>
  <section class="acts">${hp?`<a href="${esc(hp)}" target="_blank" rel="noopener">${icon('external-link')}${ep?'Episode page':'Station website'}</a>`:''}${ep?(s.sid&&/^(a\d+|[a-z]{1,6})$/.test(s.sid)?`<button type="button" data-a="open" data-v="${esc(s.sid)}">${icon('headphones')}All episodes</button>`:''):`<button type="button" data-a="isl">${icon('moon-star')}<span></span></button>${tech()?`<button type="button" data-a="tec">${icon('cpu')}<span></span></button>`:''}`}<button type="button" data-a="copylink">${icon('copy')}Copy ${ep?'audio':'stream'} link</button></section></div></div></div>`;
  const sb=$('.seek',n);if(sb)seekBar(sb);volUI()}
 const i=$('[data-a=isl] span',n),t=$('[data-a=tec] span',n);if(i)i.textContent=inIsl(s)?'Remove from Islamic list':'Add to Islamic list';if(t)t.textContent=(inNamed(tech(),s)?'Remove from ':'Add to ')+tech().name;
 $$('[data-a=rate]',n).forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===podRate));sleepUI()}
let focusBack=null;
function openNow(){const n=$('#now');if(!n.hidden)return;focusBack=document.activeElement;n.hidden=false;document.body.classList.add('open');drawNow();paint();const b=$('[data-a=close]',n);if(b)b.focus({preventScroll:true})}
function closeNow(){const n=$('#now');if(n.hidden)return;n.hidden=true;document.body.classList.remove('open');if(focusBack&&focusBack.isConnected)focusBack.focus({preventScroll:true});waveKick()}
const shut=()=>{if(location.hash==='#now')history.back();else closeNow()};
function sleepUI(){const m=sleepLeft();$$('[data-a=sleep]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===sleepM));$$('.sl').forEach(x=>x.textContent=m?`${m} min left`:'')}
bus.on('sleep',sleepUI);
/* tap or drag anywhere on the bar */
let drag=null;
function seekBar(k){const at=e=>{const r=k.getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientX-r.left)/(r.width||1)))*podLen()};
 k.addEventListener('pointerdown',e=>{if(e.button||!podLen())return;try{k.setPointerCapture(e.pointerId)}catch(x){}drag=at(e);tick()});
 k.addEventListener('pointermove',e=>{if(drag!=null){drag=at(e);tick()}});
 k.addEventListener('pointerup',e=>{if(drag==null)return;const t=at(e);drag=null;podSeek(t)});
 k.addEventListener('pointercancel',()=>{drag=null;tick()});
 k.addEventListener('keydown',e=>{const n={ArrowRight:30,ArrowUp:30,ArrowLeft:-15,ArrowDown:-15,PageUp:300,PageDown:-300}[e.key];if(n){e.preventDefault();e.stopPropagation();podSkip(n)}else if(e.key==='Home'){e.preventDefault();podSeek(0)}})}
const setT=(el,t)=>{if(el&&el.textContent!==t)el.textContent=t};let rowT=0;
function tick(at){
 if(!isEp(P.cur))return;const d=podLen(),t=drag??at??podWhere(),p=(d>0?Math.min(1,t/d)*100:0).toFixed(2)+'%';
 const l=$('#bar .line i');if(l)l.style.width=p;if(P.k==='live')setT($('#bar .st'),`${hms(t)}${d>0?` · ${hms(d-t)} left`:''}`);
 const k=$('#now .seek');if(k&&!$('#now').hidden){$('.fg',k).style.width=$('.kn',k).style.left=p;setT($('#now .t1'),hms(t));setT($('#now .t2'),d>0?'-'+hms(d-t):'');k.setAttribute('aria-valuemax',Math.round(d));k.setAttribute('aria-valuenow',Math.round(t));k.setAttribute('aria-valuetext',`${hms(t)} of ${hms(d)}`)}
 if(at!=null||Date.now()-rowT>4000){rowT=Date.now();epPaint()}}
bus.on('tick',tick);
/* rows and cards follow the player without being rebuilt, so nothing jumps under your finger */
function epPaint(){for(const el of $$('#main .ep[data-u]')){const b=$('.hit',el),e=b&&(LISTS[b.dataset.l]||[])[+b.dataset.i];if(!e||e.stationuuid!==el.dataset.u)continue;setT($('.note',el),podNote(e));const g=$('.prog',el);if(g){g.hidden=!podIn(e);g.firstChild.style.width=podPart(e).toFixed(1)+'%'}}}
function paint(){
 const s=P.cur,on=P.want,B=document.body.classList;B.toggle('playing',on);B.toggle('k-live',P.k==='live');B.toggle('k-wait',P.k==='wait');B.toggle('k-err',P.k==='err');B.toggle('pod',isEp(s));
 for(const el of $$('[data-u]')){const me=!!s&&el.dataset.u===s.stationuuid;if(el.classList.contains('on')!==me)el.classList.toggle('on',me);const h=$('.hit',el);if(h&&h.hasAttribute('aria-label')){const l=h.getAttribute('aria-label'),w=me&&on;if(/^(Play|Pause) /.test(l))h.setAttribute('aria-label',l.replace(/^(Play|Pause)/,w?'Pause':'Play'))}}
 drawBar();drawNow();if(!s)return;
 $$('.ct.big').forEach(b=>b.setAttribute('aria-label',on?'Pause':'Play'));
 const say=isEp(s)?(P.k==='live'?'':P.t):P.k==='live'?place(s):P.t;$$('#bar .st,#now .st').forEach(x=>setT(x,isEp(s)&&P.k==='live'&&x.closest('#now')?'Playing':say||place(s)));
 document.title=on?`${nm(s)} · World Radio`:titled();tick();epPaint();waveKick()}
bus.on('player',paint);
bus.on('favs',()=>{$$('.star[data-s]').forEach(b=>{const s=(LISTS[b.dataset.l]||[])[+b.dataset.i];if(!s||s.stationuuid!==b.dataset.s)return;const on=isFav(s);b.classList.toggle('is',on);b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',`${starTip(s,on)}: ${nm(s)}`)});
 if(route==='favorites'||(route==='podcasts'&&U.podTab==='saved'))render();else{const p=$('#presets');put('favs',favs);if(p)p.outerHTML=presets();paint()}});
bus.on('follow',()=>{$$('.fol').forEach(b=>{const on=isFollow(b.dataset.v);b.classList.toggle('is',on);b.setAttribute('aria-pressed',on);$('span',b).textContent=on?'Following':'Follow'});if(route==='podcasts'&&U.podTab==='new'&&U.podFrom==='*')render()});
bus.on('cc',()=>{$$('[data-a=pinc]').forEach(b=>{const on=myCC.includes(b.dataset.v);b.classList.toggle('is',on);b.setAttribute('aria-pressed',on);const t=$('span',b);if(t)t.textContent=on?'On Home':'Add to Home'});if(look==='warm')frame();if(route==='radio'){const q=$('.quick');if(q)q.outerHTML=quick(true)}loadHome()});
bus.on('recent',()=>{if(route==='recent'){const y=scrollY;render();scrollTo(0,y)}});
bus.on('lists',()=>{if((['home','islamic','tech'].includes(route)||(route==='podcasts'&&!(U.podTab==='browse'&&U.podQ)))&&!$('.sug:not([hidden])')){const y=scrollY;render();scrollTo(0,y)}else drawNow()});
bus.on('home',()=>{if(route==='home'&&!$('.sug:not([hidden])')&&!$('#main .stations .row[data-u],#main .cards .card,#main .p-radio .row[data-u]')){render()}});

/* ---------- taps ---------- */
const copy=async(t,ok)=>{try{await navigator.clipboard.writeText(t);toast(ok);return true}catch(e){return false}};
function moveFav(i,d){const a=favs.slice(),j=i+d;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];setFavs(a);const b=$(`[data-a=${d<0?'up':'down'}][data-i="${j}"]`);if(b)b.focus()}
function useCode(t){const o=unpack(t);if(!o){toast('That is not a World Radio code. Copy it again from the other phone.');return}const n=restore(o);toast(`Restored: ${n} new favorite${n===1?'':'s'} and your settings. Reloading…`);setTimeout(()=>location.reload(),1500)}
const ACT={
 go:b=>{const r=b.dataset.r;if(r==='radio')U.brw=false;if(BROWSE[r]){if(BROWSE[route]&&r!==route){U.brQ='';closeSug();tapped=false;history.replaceState(null,'','#'+r);route=r;render();scrollTo(0,0);return}U.brQ='';U.brR=''}go(r)},
 play:b=>{const a=LISTS[b.dataset.l]||[],i=+b.dataset.i,s=a[i];if(!s)return;closeSug();if(P.cur&&P.cur.stationuuid===s.stationuuid)return toggle();play(s,a,i)},
 fav:b=>{const s=(LISTS[b.dataset.l]||[])[+b.dataset.i];if(s)toast(fav(s))},
 slot:()=>{const s=P.cur;if(!s)toast('Play a station first, then tap an empty preset to save it.');else if(isEp(s))toast('Presets are for stations. Use the star to save this episode.');else if(isFav(s))toast('This station is already in your favorites.');else toast(fav(s))},
 toggle,next:()=>step(1),prev:()=>step(-1),surprise,back:()=>podSkip(-15),fwd:()=>podSkip(30),rate:b=>setRate(+b.dataset.v),
 sleep:b=>{const m=+b.dataset.v;setSleep(m);toast(m?`The sound stops in ${m} minutes`:'Sleep timer off')},
 now:()=>{if(!P.cur)return;if(location.hash!=='#now')location.hash='now';else openNow()},close:shut,
 isl:()=>{toast(toggleIsl(P.cur));drawNow()},tec:()=>{toast(toggleNamed(tech(),P.cur));drawNow()},copylink:()=>{const u=streamUrl(P.cur);copy(u,'Link copied').then(ok=>ok||toast(u))},
 quick:b=>{const f=JSON.parse(b.dataset.f);closeSug();clearTimeout(qt);if(route!=='radio')U.brw=!!BROWSE[route];const on=isOn(f)&&route==='radio';F.q='';if(route!=='radio')F.cc=F.lang=F.tag='';for(const k in f)F[k]=on?'':f[k];research()},
 clearf:()=>{F.q=F.cc=F.lang=F.tag='';U.brw=false;research()},hmore:()=>{const y=scrollY;U.homeMax+=12;render();scrollTo(0,y)},pinc:b=>toast(toggleCC(b.dataset.v)),brall:()=>submitQ(U.brQ),
 breg:b=>{U.brR=b.dataset.v;$$('[data-a=breg]').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});drawBrowse()},
 subj:b=>{U.podQ=b.dataset.v;const i=$('[data-sb=pods] input');i.value=U.podQ;$('[data-sb=pods] .sx').hidden=false;drawShows();scrollTo(0,0)},more:()=>{if(found&&found.err)found.err=false;more()},
 sx:b=>{const f=b.closest('form'),i=$('input',f);i.value='';b.hidden=true;closeSug();i.focus();if(f.dataset.sb==='isl'){U.islQ='';drawIsl()}else if(f.dataset.sb==='brw'){U.brQ='';drawBrowse()}else if(f.dataset.sb==='pods'){clearTimeout(qt);U.podQ='';drawShows()}else if(F.q){F.q='';if(route==='radio')research()}},
 sall:b=>submitQ($('input',b.closest('form')).value.trim()),
 icat:b=>{U.islCat=b.dataset.v;$$('[data-a=icat]').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});$('select[data-f=icc]').innerHTML=islCountries();drawIsl()},
 lt:b=>{const e=$('#lt'+b.dataset.v);if(e)e.scrollIntoView({block:'start'})},starall:starAll,
 tcat:b=>{U.techCat=b.dataset.v;render()},ptab:b=>{U.podTab=b.dataset.v;U.podMax=60;render()},pmore:()=>{const y=scrollY;U.podMax+=60;render();scrollTo(0,y)},smore:()=>{U.showMax+=60;drawShow()},pretry:drawShows,
 pkind:b=>{U.podKind=b.dataset.v;$$('[data-a=pkind]').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});drawShows()},
 podq:b=>{const f=b.closest('.sb');U.podQ=(f?$('input',f).value:F.q).trim();U.podTab='browse';closeSug();clearTimeout(qt);if(f)F.q='';go('podcasts')},
 open:b=>{const h='show-'+b.dataset.v;closeSug();if(location.hash==='#'+h)return shut();tapped=true;to('#'+h)},goback:()=>{if(hops>0)history.back();else go('podcasts')},
 playnew:()=>{const a=showGot&&showGot.eps||[];if(a.length)play(a[0],a,0)},follow:b=>{const x=showById(b.dataset.v);if(x)toast(toggleFollow(x))},
 saved:()=>{U.podTab='saved';go('podcasts')},unfinished:()=>{U.podTab='started';go('podcasts')},
 htab:b=>{U.homeTab=b.dataset.v;$$('[data-a=htab]').forEach(x=>x.setAttribute('aria-selected',x===b));$$('.panel').forEach(p=>p.classList.toggle('on',p.classList.contains('p-'+b.dataset.v)))},
 edit:()=>{U.edit=route==='favorites'?!U.edit:true;if(route==='favorites')render();else go('favorites')},up:b=>moveFav(+b.dataset.i,-1),down:b=>moveFav(+b.dataset.i,1),
 del:b=>{const i=+b.dataset.i,s=favs[i],before=favs.slice();setFavs(favs.filter((_,j)=>j!==i));if(s)toast(`Removed ${nm(s)}`,{label:'Undo',fn:()=>setFavs(before)})},
 acc:b=>setAccent(+b.dataset.v<0?null:PALETTE[+b.dataset.v],true),ico:b=>setIcon(b.dataset.v),
 look:b=>{setLook(b.dataset.v);const x=$(`.lk.${look}`);if(x)x.focus({preventScroll:true})},
 copycode:()=>{const c=packUp();copy(c,'Copied. On the other phone, open Settings and tap “Paste a code”.').then(ok=>{if(!ok){$('#mv').hidden=false;$('#mvT').value=c;$('#mvT').select();toast('Copy the code in the box.')}})},
 pastecode:async()=>{let t='';try{t=await navigator.clipboard.readText()}catch(e){}if(unpack(t))useCode(t);else{$('#mv').hidden=false;$('#mvT').value='';$('#mvT').focus()}},usecode:()=>useCode($('#mvT').value),
 goinstall:()=>{go('settings');setTimeout(()=>{const e=$('#install');if(e)e.scrollIntoView({block:'center'})},60)},install:async()=>{if(!installEv)return;installEv.prompt();try{await installEv.userChoice}catch(e){}installEv=null;render()}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!e.target.closest('.sb'))closeSug();if(!b)return;if(b.tagName==='A'){if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault()}const f=ACT[b.dataset.a];if(f)f(b)});
document.addEventListener('change',e=>{const t=e.target,k=t.dataset&&t.dataset.f;if(t.matches('.fine input')){setAccent(fromFine(),true);return}
 if(k==='icc'){U.islCC=t.value;drawIsl()}else if(k==='pfrom'){U.podFrom=t.value;store.set('podFrom',U.podFrom);U.podMax=60;render()}else if(k==='eord'){U.showOld=!!t.value;U.showMax=40;drawShow()}else if(k){F[k]=t.value;if(k==='order')store.set('order2',t.value);if(route!=='radio')F.q='';research()}
 else if(t.dataset&&t.dataset.k){store.set(t.dataset.k,t.checked);if(t.dataset.k==='waveMove')waveKick();if(t.dataset.k==='secure2'){found=null;pool=[];loadHome();loadOptions()}if(t.dataset.k==='resume'&&!t.checked){resumeAfter=false;store.set('resumeOnOpen',0)}}});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if($('.sug:not([hidden])'))closeSug();else if(!$('#now').hidden)shut();return}
 if(e.key==='Tab'&&!$('#now').hidden){const a=$$('#now button:not([disabled]),#now a,#now input,#now [tabindex="0"]').filter(x=>x.offsetParent&&x.tabIndex>=0),i=a.indexOf(document.activeElement);if(a.length&&(i<0||(e.shiftKey?i===0:i===a.length-1))){e.preventDefault();a[e.shiftKey?a.length-1:0].focus()}return}
 if(e.target.closest('input,select,textarea,[role=slider]')||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key===' '&&!e.target.closest('button,a')){e.preventDefault();toggle()}else if(e.key==='ArrowRight')isEp(P.cur)?podSkip(30):P.cur&&step(1);else if(e.key==='ArrowLeft')isEp(P.cur)?podSkip(-15):P.cur&&step(-1);else if(e.key==='/'){e.preventDefault();const i=$$('.sb input').find(x=>x.offsetParent);if(i)i.focus()}});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;if(route==='settings')render()});

/* ---------- the moving wave: a visual effect that follows the player's state (reading the real sound would stop background
   play on iPhone). It moves even with Reduce Motion on; Settings › Moving wave holds it still. ---------- */
const W={raf:0,last:0,t:Math.random()*60,env:.05,target:.05,next:0};
const waves=()=>document.hidden?[]:$$('canvas.wave').filter(c=>c.offsetWidth>3&&(c.closest('#now')||$('#now').hidden));
function waveDraw(){for(const cv of waves()){const d=Math.min(2.5,devicePixelRatio||1),w=Math.round(cv.offsetWidth*d),h=Math.round(cv.offsetHeight*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 const x=cv.getContext('2d'),st=getComputedStyle(cv),c1=st.getPropertyValue('--w1').trim()||'#22e3f0',c2=st.getPropertyValue('--w2').trim()||'#b04bff',g=x.createLinearGradient(0,0,w,0);g.addColorStop(0,c1);g.addColorStop(1,c2);x.clearRect(0,0,w,h);const S=Math.sin,t=W.t;
 if(look==='pulse'){const n=Math.max(12,Math.floor(w/(4.6*d))),bw=w/n;x.fillStyle=g;for(let i=0;i<n;i++){const u=i/n,e=Math.pow(S(Math.PI*(u+.5/n)),.8),a=Math.abs(.5*S(u*17+t*3.1)+.3*S(u*41-t*5.3)+.35*S(u*7.3-t*1.7)),k=Math.max(1.4*d,h*.96*Math.min(1,W.env*(.12+a*1.05))*e);x.globalAlpha=.55+.45*a;x.beginPath();x.roundRect?x.roundRect(i*bw+bw*.2,(h-k)/2,bw*.55,k,bw*.28):x.rect(i*bw+bw*.2,(h-k)/2,bw*.55,k);x.fill()}x.globalAlpha=1}
 else{x.strokeStyle=g;const n=44,Y=(u,l)=>Math.tanh(1.9*W.env*(.5*S(7.2*u-2.4*t+l*1.9)+.3*S(17*u+3.1*t+l*.7)+.2*S(39.6*u-5.2*t+l*2.6)))*Math.pow(S(Math.PI*u),1.1);for(let p=0;p<9;p++){const f=p/8,q=1-Math.abs(f-.5)*2;x.globalAlpha=.25+.75*(1-q)*(1-q);x.lineWidth=(p===0||p===8?1.8:1)*d;x.beginPath();for(let i=0;i<=n;i++){const u=i/n,y=h/2-(Y(u,0)*(1-f)-Y(u,2.4)*.9*f)*h*.46;i?x.lineTo(u*w,y):x.moveTo(0,y)}x.stroke()}x.globalAlpha=1}}}
function waveStep(now){W.raf=0;if(!waves().length){W.last=0;return}if(W.last&&now-W.last<31){W.raf=requestAnimationFrame(waveStep);return}
 const dt=W.last?Math.min(.1,(now-W.last)/1000):0,m=P.k;W.last=now;W.t+=dt;if(m==='live'&&P.want){if(W.t>W.next){W.target=.4+Math.random()*.6;W.next=W.t+.22+Math.random()*.7}}else W.target=m==='wait'?.2:.05;
 W.env+=(W.target-W.env)*Math.min(1,dt*(m==='live'?6:2.5));waveDraw();if(m!=='live'&&m!=='wait'&&Math.abs(W.env-W.target)<.004){W.last=0;return}W.raf=requestAnimationFrame(waveStep)}
function waveKick(){if(!opt('waveMove')){cancelAnimationFrame(W.raf);W.raf=0;W.last=0;W.t=1.3;W.env=P.k==='live'&&P.want?.6:.08;waveDraw();return}if(!W.raf)W.raf=requestAnimationFrame(waveStep)}
document.addEventListener('visibilitychange',waveKick);addEventListener('resize',()=>{waveDraw();waveKick()});

/* ---------- how many stations each country, language and genre has: counted every day (data/places.json), else asked live ---------- */
async function loadOptions(){
 api('stats').then(s=>{if(s&&s.stations){U.stations=s.stations;$$('.stations .all').forEach(a=>a.firstChild.textContent=total())}}).catch(()=>{});
 const i=secureOnly()?1:0,tab=(o,ok)=>Object.entries(obj(o)?o:{}).filter(([k,n])=>ok(k)&&Array.isArray(n)&&n[i]>0).map(([k,n])=>[k,n[i]]);let cc=[],lang=[],tag=[];
 try{const j=await getJson(DATA+'places.json');cc=tab(j.cc,k=>/^[A-Z]{2}$/.test(k));lang=tab(j.lang,k=>k);tag=tab(j.tag,k=>k)}catch(e){}
 if(!cc.length||!tag.length){const web=(p,k)=>api(p).then(a=>a.filter(x=>x&&x[k]&&x.stationcount).map(x=>[String(x[k]),x.stationcount])).catch(()=>[]);
  [cc,lang,tag]=await Promise.all([web('countries?hidebroken=true','iso_3166_1'),web('languages?order=stationcount&reverse=true&hidebroken=true&limit=400','name'),web('tags?order=stationcount&reverse=true&hidebroken=true&limit=600','name')]);cc=cc.map(([k,n])=>[k.toUpperCase(),n]).filter(x=>/^[A-Z]{2}$/.test(x[0]))}
 const az=(a,b)=>a[1].localeCompare(b[1]);
 OPT.cc=cc.map(([k,n])=>[k,ccName(k),n]).sort(az);OPT.lang=lang.filter(x=>x[1]>1||LANGS.has(x[0])).map(([k,n])=>[k,k.split(' ').map(cap).join(' '),n]).sort(az);OPT.tag=tag.filter(x=>x[0].length<30).map(([k,n])=>[k,cap(k),n]).sort((a,b)=>b[2]-a[2]);OPT.t=Date.now();
 if($('.filters')&&!(document.activeElement&&document.activeElement.closest('.filters')))syncF();$$('.tiles.cc .every').forEach(a=>a.lastChild.textContent=`All ${fmt(allCC().length)}`);
 if(BROWSE[route]){if(document.activeElement&&document.activeElement.closest('.sb'))drawBrowse();else{const y=scrollY;render();scrollTo(0,y)}}}

/* ---------- start ---------- */
{const last=store.get('last',null);if(okId(last)){P.cur=last;P.queue=[last];P.idx=0;const cut=store.get('resumeOnOpen',0);P.t=cut&&opt('resume')&&Date.now()-cut<DAY?'Interrupted. Tap play to carry on.':'Tap play to pick up where you left off'}}
{const h=location.hash.slice(1);if(h==='now'){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}}onHash()}
discover().then(()=>Promise.all([loadLists().then(()=>Promise.all([loadHome(),loadOptions()])),refill()])).catch(()=>{});
if('serviceWorker'in navigator&&(WEB||['127.0.0.1','localhost'].includes(location.hostname)))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
