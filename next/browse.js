/* World Radio: every country, language and genre, arranged to look through. The numbers come from data/places.json, made
   every day by tools/places.py; the screens are drawn here with the pieces of ui.js. */
'use strict';
const REGIONS=[
 ['Africa','AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW'],
 ['Middle East','AE BH IL IQ IR JO KW LB OM PS QA SA SY TR YE'],
 ['Asia','AF AM AZ BD BN BT CN GE HK ID IN IO JP KG KH KP KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TL TM TW UZ VN'],
 ['Europe','AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK'],
 ['North America','BM CA GL MX PM US'],
 ['Central America and Caribbean','AG AI AN AW BB BL BQ BS BZ CR CU CW DM DO GD GP GT HN HT JM KN KY LC MF MQ MS NI PA PR SV SX TC TT VC VG VI'],
 ['South America','AR BO BR CL CO EC FK GF GS GY PE PY SR UY VE'],
 ['Oceania and Antarctica','AQ AS AU BV CC CK CX FJ FM GU HM KI MH MP NC NF NR NU NZ PF PG PN PW SB TF TK TO TV UM VU WF WS']].map(([n,c])=>[n,c.split(' ')]);
const REG_OF=new Map(REGIONS.flatMap(([n,c])=>c.map(x=>[x,n])));
/* other names people type */
const CC_AKA={GB:'United Kingdom Britain England Scotland Wales Northern Ireland London',US:'United States of America USA',AE:'United Arab Emirates Dubai Abu Dhabi',SA:'Saudi Makkah Mecca Madinah',SO:'Somaliland Puntland Soomaaliya Mogadishu Hargeisa',TZ:'Zanzibar Dar es Salaam',KE:'Nairobi Mombasa',CD:'Congo Kinshasa Zaire',CG:'Congo Brazzaville',CI:'Ivory Coast',MM:'Burma',NL:'Holland',CZ:'Czech Republic',SZ:'Swaziland',MK:'Macedonia',TR:'Turkey',CV:'Cape Verde',TL:'East Timor',VA:'Vatican',PS:'Palestine Gaza West Bank',KR:'South Korea',KP:'North Korea',RU:'Russian Federation',SY:'Syria',LA:'Laos',FK:'Malvinas',HK:'Hong Kong',MO:'Macau',QA:'Doha'};

/* languages: English name in the directory → code, so its own name can be shown beside it */
const LANG_CODES='aa ab af ak am ar as ay az ba be bg bi bm bn bo br bs ca ce co cs cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi hr ht hu hy ia id ig is it iu ja jv ka kg ki kk kl km kn ko ks ku kv kw ky la lb lg ln lo lt lv mg mi mk ml mn mr ms mt my nd ne nl nn no nr nv ny oc om or os pa pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tn to tr ts tt tw ty ug uk ur uz ve vi wa wo xh yi yo za zh zu ace ach arn arz ast awa ban bem bho ceb ckb crh dyu fil fur gsw haw hmn hsb ilo kab kac kam kln kmb krl kri lad lua luo luy mad mai mak mas men mer min mni nds new nso nyn pap pcm raj rom sah sat scn shi sid srn swb syr szl tet tpi tum umb vec war yue zgh zza'.split(' ');
const LANG_AKA={farsi:'fa',mandarin:'zh',tagalog:'tl',flemish:'nl',oriya:'or',luganda:'lg',kirundi:'rn',sinhalese:'si',pidgin:'pcm','haitian creole':'ht',kirghiz:'ky',creole:'ht',gaelic:'gd','scottish gaelic':'gd',kikuyu:'ki',dholuo:'luo',tamazight:'zgh',moldovan:'ro',moldovian:'ro',chichewa:'ny',bengali:'bn',dari:'fa-AF',panjabi:'pa',montenegrin:'sr',haitian:'ht',papiamentu:'pap','moroccan arabic':'ar','bahasa indonesia':'id','american english':'en','british english':'en','brazilian portuguese':'pt',valencian:'ca',slovene:'sl',pushto:'ps',"n'ko":'nqo',twi:'tw',sotho:'st',xitsonga:'ts',tshivenda:'ve',isixhosa:'xh',isizulu:'zu',setswana:'tn',sepedi:'nso',siswati:'ss',ndebele:'nd',burmese:'my','western frisian':'fy',frisian:'fy',basque:'eu'};
const LANGS=(()=>{const m=new Map(Object.entries(LANG_AKA));try{const d=new Intl.DisplayNames(['en'],{type:'language',fallback:'none'});for(const c of LANG_CODES){const n=d.of(c);if(n)m.set(n.toLowerCase(),c)}}catch(e){}return m})();
/* their own names, written out because browsers know only some of them */
const OWN_NAME={am:'አማርኛ',ar:'العربية',as:'অসমীয়া',az:'Azərbaycan',ba:'Башҡорт',be:'Беларуская',bg:'Български',bm:'Bamanakan',bn:'বাংলা',bo:'བོད་སྐད་',br:'Brezhoneg',bs:'Bosanski',ca:'Català',ce:'Нохчийн',cs:'Čeština',cv:'Чӑваш чӗлхи',cy:'Cymraeg',da:'Dansk',de:'Deutsch',dz:'རྫོང་ཁ',ee:'Eʋegbe',el:'Ελληνικά',es:'Español',et:'Eesti',eu:'Euskara',fa:'فارسی',ff:'Pulaar',fi:'Suomi',fo:'Føroyskt',fr:'Français',fy:'Frysk',ga:'Gaeilge',gd:'Gàidhlig',gl:'Galego',gu:'ગુજરાતી',gv:'Gaelg',he:'עברית',hi:'हिन्दी',hr:'Hrvatski',hu:'Magyar',hy:'Հայերեն',id:'Bahasa Indonesia',is:'Íslenska',it:'Italiano',ja:'日本語',jv:'Basa Jawa',ka:'Ქართული',ki:'Gikuyu',kk:'Қазақ тілі',km:'ខ្មែរ',kn:'ಕನ್ನಡ',ko:'한국어',ks:'کٲشُر',ku:'Kurdî',kw:'Kernewek',ky:'Кыргызча',lb:'Lëtzebuergesch',lg:'Luganda',ln:'Lingála',lo:'ລາວ',lt:'Lietuvių',lv:'Latviešu',mk:'Македонски',ml:'മലയാളം',mn:'Монгол',mr:'मराठी',ms:'Bahasa Melayu',mt:'Malti',my:'မြန်မာ',nd:'IsiNdebele',ne:'नेपाली',nl:'Nederlands',nn:'Norsk nynorsk',no:'Norsk',om:'Afaan Oromoo',or:'ଓଡ଼ିଆ',os:'Ирон',pa:'ਪੰਜਾਬੀ',pl:'Polski',ps:'پښتو',pt:'Português',qu:'Runasimi',rm:'Rumantsch',rn:'Ikirundi',ro:'Română',ru:'Русский',rw:'Ikinyarwanda',sa:'संस्कृत भाषा',sc:'Sardu',sd:'سنڌي',se:'Davvisámegiella',sg:'Sängö',si:'සිංහල',sk:'Slovenčina',sl:'Slovenščina',sn:'ChiShona',so:'Soomaali',sq:'Shqip',sr:'Српски',st:'Sesotho',su:'Basa Sunda',sv:'Svenska',sw:'Kiswahili',ta:'தமிழ்',te:'తెలుగు',tg:'Тоҷикӣ',th:'ไทย',ti:'ትግርኛ',tk:'Türkmen dili',tn:'Setswana',to:'Lea fakatonga',tr:'Türkçe',tt:'Татар',ug:'ئۇيغۇرچە',uk:'Українська',ur:'اردو',uz:'O‘zbek',vi:'Tiếng Việt',xh:'IsiXhosa',yi:'ייִדיש',yo:'Èdè Yorùbá',za:'Vahcuengh',zh:'中文',zu:'IsiZulu',ast:'Asturianu',bem:'Ichibemba',bho:'भोजपुरी',ckb:'کوردیی ناوەندی',fur:'Furlan',gsw:'Schwiizertüütsch',haw:'ʻŌlelo Hawaiʻi',hsb:'Hornjoserbšćina',kab:'Taqbaylit',kam:'Kikamba',luo:'Dholuo',luy:'Luluhia',mai:'मैथिली',mas:'Maa',mer:'Kĩmĩrũ',mni:'মৈতৈলোন্',nds:'Neddersass’sch',nso:'Sesotho sa Leboa',nyn:'Runyankore',pcm:'Naijíriá Píjin',raj:'राजस्थानी',sah:'Саха тыла',sat:'ᱥᱟᱱᱛᱟᱲᱤ',scn:'Sicilianu',shi:'ⵜⴰⵛⵍⵃⵉⵜ',syr:'ܣܘܪܝܝܐ',szl:'Ślōnski',vec:'Veneto',yue:'粵語',zgh:'ⵜⴰⵎⴰⵣⵉⵖⵜ',"fa-AF":'دری',nqo:'ߒߞߏ',ny:'Chicheŵa',ht:'Kreyòl ayisyen',pap:'Papiamentu',tl:'Tagalog',sm:'Gagana Sāmoa',fj:'Na Vosa Vakaviti',mg:'Malagasy',ve:'Tshivenḓa',ts:'Xitsonga'};
const ownName=c=>OWN_NAME[c]||'';
const RTL=/^(ar|arz|fa|he|ur|ps|sd|ckb|ug|yi|dv|syr|ks)$/;

/* genres by family; the directory's words are in English capitals or not, singular or not, so each has the one most used */
const GENRES=[
 ['Talk and news','mic','news,talk,news talk,talk radio,information,public radio,politics,business news,sports,sports talk,culture,education,comedy,old time radio,audiobooks,science,technology,ai,history,health,traffic,weather,community radio,college radio,university radio'],
 ['Islam and other faiths','moon-star','quran,islamic,islam,nasheed,hadith,sunnah,religious,christian,gospel,catholic,bible,christian contemporary,christian preaching,worship,buddhism,hindu,sikh,jewish,spiritual'],
 ['Pop and hits','star','pop,hits,top 40,charts,adult contemporary,hot adult contemporary,contemporary hits,pop rock,dance,soft rock,love songs,romantic,easy listening,party,k-pop,j-pop,kpop,jpop,anime,indie pop,singer-songwriter'],
 ['Hip hop, soul and reggae','music','hip hop,rap,rnb,r&b,soul,funk,urban,reggae,dancehall,dub,ska,neo soul,trap,motown'],
 ['Africa','globe','african music,afrobeats,afrobeat,amapiano,afro house,bongo flava,taarab,highlife,soukous,kizomba,gnawa,rai'],
 ['Around the world','globe','world music,arabic,bollywood,hindi,punjabi,bhangra,tamil,turkish,persian,latin,salsa,reggaeton,bachata,merengue,cumbia,tango,flamenco,regional mexican,mpb,sertanejo,samba,bossa nova,fado,chanson,schlager,celtic,irish,greek music,balkan,folk,traditional'],
 ['Rock and metal','radio','rock,classic rock,alternative,alternative rock,indie,indie rock,hard rock,metal,heavy metal,punk,progressive rock,new wave,grunge,hardcore,gothic,rock and roll,rockabilly,blues rock,soundtrack'],
 ['Electronic and dance','gauge','electronic,house,techno,trance,edm,deep house,tech house,electro,drum and bass,dubstep,eurodance,disco,club,synthwave,hardstyle,downtempo,progressive house,minimal,psytrance,garage'],
 ['Jazz, blues and country','music','jazz,smooth jazz,blues,swing,big band,country,classic country,bluegrass,americana'],
 ['Classical','landmark','classical,classical music,opera,baroque,piano,instrumental,symphonic,choral'],
 ['Calm and focus','moon','chillout,chill,ambient,lounge,lofi,lo-fi,relax,relaxing,meditation,sleep,nature sounds,nature,new age,spa,study'],
 ['By decade','clock','oldies,1950s,1960s,1970s,1980s,1990s,2000s,2010s,classic hits,retro,nostalgia'],
 ['Families and holidays','heart','kids,children,family,christmas,christmas music,disney,video game music,games']].map(([n,i,g])=>[n,i,g.split(',')]);
const TAG_NAME={ai:'AI',rnb:'R&B','r&b':'R & B',edm:'EDM',mpb:'MPB','k-pop':'K-pop','j-pop':'J-pop',kpop:'Kpop',jpop:'Jpop',lofi:'Lo-fi beats','lo-fi':'Lo-fi',quran:'Quran','1950s':'50s','1960s':'60s','1970s':'70s','1980s':'80s','1990s':'90s'};
const tagName=t=>TAG_NAME[t]||cap(t);

/* the countries on Home: five to start with, then whatever you choose */
const CCS=['SO','KE','TZ','US','GB'],MAXCC=11;
const goodCC=a=>Array.isArray(a)?[...new Set(a.filter(c=>typeof c==='string'&&/^[A-Z]{2}$/.test(c)))].slice(0,MAXCC):null;
let myCC=goodCC(store.get('myCC',null))||CCS.slice();
function toggleCC(c){const on=myCC.includes(c);if(!on&&myCC.length>=MAXCC)return`Home has room for ${MAXCC} countries. Take one off first.`;myCC=on?myCC.filter(x=>x!==c):[...myCC,c];store.set('myCC',myCC);bus.emit('cc');return on?`${ccName(c)} is off your Home screen`:`${ccName(c)} is on your Home screen now`}
const allCC=()=>OPT.cc.length?OPT.cc:REGIONS.flatMap(r=>r[1]).filter(c=>ccName(c)!==c).map(c=>[c,ccName(c),0]).sort((a,b)=>a[1].localeCompare(b[1]));
const nLang=()=>OPT.lang.filter(x=>LANGS.has(x[0])).length;
const stN=n=>n?`${fmt(n)} station${n===1?'':'s'}`:'';

const BROWSE={countries:['Countries','Find a country'],languages:['Languages','Find a language'],genres:['Genres','Find a genre']};
const flagPic=c=>`<span class="fl"><img src="flags/${c.toLowerCase()}.svg" alt="" loading="lazy" decoding="async"></span>`;
const ff=f=>esc(JSON.stringify(f));
const ccCard=([c,n,k])=>{const on=myCC.includes(c);return`<li class="cty"><button class="hit" type="button" data-a="quick" data-f="${ff({cc:c})}">${flagPic(c)}<b>${esc(n)}</b><small>${stN(k)}</small></button><button class="pin" type="button" data-a="pinc" data-v="${c}" aria-pressed="${on}" aria-label="Show ${esc(n)} on Home">${icon('plus')}${icon('check')}</button></li>`};
const langCard=([v,t,k])=>{const c=LANGS.get(v)||'',o=c?ownName(c):'',w=o||t,g=/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Armenian}\p{Script=Georgian}]/u.test(w)?[...w].slice(0,2).join(''):[...w.replace(/^ال/,'')][0];return`<li class="lng"><button class="hit" type="button" data-a="quick" data-f="${ff({lang:v})}"><i class="gl"${RTL.test(c)?' dir="rtl"':''}>${esc(g)}</i><span><b>${esc(t)}</b><small>${o&&norm(o)!==norm(t)?`<bdi lang="${c}">${esc(o)}</bdi> · `:''}${fmt(k)}</small></span></button></li>`};
const tagPill=([v,,k])=>`<li><button class="chip" type="button" data-a="quick" data-f="${ff({tag:v})}">${esc(tagName(v))}<em>${fmt(k)}</em></button></li>`;
const group=(t,n,cls,h,ic)=>h?`<section><div class="hd"><h2>${ic?icon(ic):''}${esc(t)}${n?` <em>${fmt(n)}</em>`:''}</h2></div><ul class="${cls}">${h}</ul></section>`:'';
function vBrowse(){const b=BROWSE[route],n={countries:allCC().length,languages:nLang(),genres:0};
 return`<div class="v-brw"><h1>${icon('globe')}Browse the world</h1><nav class="chips" aria-label="Browse by">${Object.entries(BROWSE).map(([r,x])=>`<a class="chip${r===route?' on':''}" href="#${r}" data-a="go" data-r="${r}"${r===route?' aria-current="page"':''}>${x[0]}${n[r]?`<em>${fmt(n[r])}</em>`:''}</a>`).join('')}</nav>
 ${searchBox('brw',b[1]).replace(/value="[^"]*"/,`value="${esc(U.brQ)}"`)}${route==='countries'?`<div class="chips" id="brR" role="group" aria-label="Parts of the world">${chip('breg','','Everywhere',!U.brR)}${REGIONS.map(([r])=>chip('breg',r,r,U.brR===r)).join('')}</div>`:''}<div id="brw" aria-live="off"></div></div>`}
function drawBrowse(){const box=$('#brw');if(!box)return;const q=norm(U.brQ);let h='';const R=$('#brR');if(R)R.hidden=!!q;
 const best=(a,t)=>a.filter(x=>t(x).some(w=>norm(w).includes(q))).sort((x,y)=>(t(y).some(w=>norm(w).startsWith(q))-t(x).some(w=>norm(w).startsWith(q)))||y[2]-x[2]);
 if(route==='countries'){const all=allCC();
  if(q)h=group('Countries',0,'ctys',best(all,x=>[x[1],x[0],...(CC_AKA[x[0]]||'').split(' '),CC_AKA[x[0]]||'']).map(ccCard).join(''),'globe');
  else{const by=new Map(all.map(x=>[x[0],x]));if(!U.brR)h=group('On your Home screen',0,'ctys',myCC.map(c=>by.get(c)||[c,ccName(c),0]).map(ccCard).join(''),'house');
   for(const[r]of REGIONS)if(!U.brR||U.brR===r){const a=all.filter(x=>REG_OF.get(x[0])===r);h+=group(r,a.length,'ctys',a.map(ccCard).join(''))}
   const rest=U.brR?[]:all.filter(x=>!REG_OF.has(x[0]));h+=group('Elsewhere',rest.length,'ctys',rest.map(ccCard).join(''))}}
 else if(route==='languages'){const all=OPT.lang.filter(x=>LANGS.has(x[0]));
  if(q){const own=best(OPT.lang,x=>[x[1],LANGS.has(x[0])?ownName(LANGS.get(x[0])):'']);h=group('Languages',0,'lngs',own.map(langCard).join(''),'languages')}
  else h=group('Most stations',0,'lngs',all.slice().sort((a,b)=>b[2]-a[2]).slice(0,12).map(langCard).join(''),'languages')+group('All languages, A to Z',all.length,'lngs',all.map(langCard).join(''))}
 else{const by=new Map(OPT.tag.map(x=>[x[0],x]));
  if(q)h=group('Genres',0,'pills',best(OPT.tag,x=>[x[1],tagName(x[0])]).slice(0,80).map(tagPill).join(''),'music');
  else h=GENRES.map(([n,i,g])=>group(n,0,'pills',g.map(t=>by.get(t)).filter(Boolean).map(tagPill).join(''),i)).join('')}
 box.innerHTML=h||(q?empty('search',`Nothing here is called “${esc(U.brQ)}”.`,`<button class="btn" type="button" data-a="brall">Search stations for “${esc(U.brQ)}”</button>`):OPT.t?empty('globe',"The list couldn't be loaded. Check your connection, then open this screen again."):skel(5))}
/* the same places turn up while you type in any other search box */
function placeHits(q,n=2){const k=norm(q);if(k.length<2)return[];const out=[];
 for(const x of allCC())if([x[1],...(CC_AKA[x[0]]||'').split(' ')].some(w=>norm(w).startsWith(k)))out.push({f:{cc:x[0]},t:x[1],s:`Country${x[2]?` · ${stN(x[2])}`:''}`,p:flagPic(x[0]),n:x[2]});
 for(const x of OPT.lang)if(LANGS.has(x[0])&&norm(x[1]).startsWith(k))out.push({f:{lang:x[0]},t:`${x[1]} language`,s:stN(x[2]),p:`<span class="fl"><i class="gl">${esc(x[1].slice(0,2))}</i></span>`,n:x[2]});
 return out.sort((a,b)=>b.n-a.n).slice(0,n)}
