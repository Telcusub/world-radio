/* World Radio: your colour. One colour you pick (hue, strength, brightness) becomes a full set for each look.
   Worked out in OKLCH so equal steps look equal. Buttons keep at least 3:1 against the page and 4.5:1 for their own text;
   text in your colour keeps at least 4.6:1. The set is saved, so boot.js can paint it before the first frame. */
'use strict';
const COL=(()=>{
 const lin=(L,C,h)=>{const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180),l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
  return[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]};
 const inG=v=>v.every(x=>x>=-.0004&&x<=1.0004),fit=(L,C,h)=>{if(inG(lin(L,C,h)))return C;let a=0,b=C;for(let i=0;i<16;i++){const m=(a+b)/2;if(inG(lin(L,m,h)))a=m;else b=m}return a};
 const enc=x=>{x=Math.min(1,Math.max(0,x));return Math.round((x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055)*255)},hex=(L,C,h)=>'#'+lin(L,fit(L,C,h),h).map(v=>enc(v).toString(16).padStart(2,'0')).join('');
 const Y=x=>{const f=i=>{const v=parseInt(x.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(1)+.7152*f(3)+.0722*f(5)},con=(a,b)=>{const x=Y(a),y=Y(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 return{hex,con}})();
const accLC=a=>[.32+.56*a.b,.2*a.s];   // brightness and strength sliders to lightness and chroma
const okAcc=a=>obj(a)&&[a.h,a.s,a.b].every(v=>typeof v==='number'&&isFinite(v))&&a.h>=0&&a.h<=360&&a.s>=0&&a.s<=1&&a.b>=0&&a.b<=1;
function theme(lk,a){
 const[L0,C]=accLC(a),h=a.h,dark=lk==='pulse',{hex,con}=COL,v={};
 const base=dark?{bg:[.165,.03],card:[.225,.042],soft:[.285,.052],line:[.385,.058]}:null,k=Math.min(1,a.s*1.7);
 if(dark){for(const n in base)v['--'+n]=hex(base[n][0],base[n][1]*k,h);v['--bg2']=v['--bg'];v['--ink']=hex(.97,.008*k,h);v['--mute']=hex(.79,.03*k,h);v['--p1']=hex(.275,.06*k,h);v['--p2']=hex(.2,.036*k,h);v['--edge']=hex(.55,.07*k,h)}
 const S=dark?[v['--bg'],v['--card'],v['--soft'],v['--p1']]:lk==='warm'?['#fbf3ea','#fffaf4','#f6e6d5']:['#f2f9fd','#ffffff','#eaf5fb'],ink=dark?'#0d0f14':'#17130f',d=dark?.01:-.01;
 let L=L0;while(L>.12&&L<.97&&S.slice(0,2).some(b=>con(hex(L,C,h),b)<3.1))L+=d;
 /* the words on a button: white if it reads well, else dark; a shade in between is nudged until one of them does */
 let p=hex(L,C,h),on=con(p,'#ffffff')>=4.5?'#ffffff':con(p,ink)>=(dark?4.5:7)?ink:'';
 if(!on){if(dark){on=ink;while(L<.97&&con(p,ink)<4.5)p=hex(L+=.01,C,h)}else{on='#ffffff';while(L>.12&&con(p,on)<4.5)p=hex(L-=.01,C,h)}}
 let M=L;while(M>.1&&M<.98&&S.some(b=>con(hex(M,C,h),b)<4.65))M+=d;
 v['--pri']=p;v['--on']=on;v['--link']=hex(M,C,h);v['--w1']=v['--link'];v['--w2']=hex(dark?Math.max(.68,M):Math.min(.6,M+.1),Math.max(C,.07)*Math.min(1,a.s*3),(h>20&&h<125?h+318:h+48)%360);   // warm colours lean to coral, the others to violet
 return v}
/* calm colours, none of them neon: name, hue, strength, brightness */
const PALETTE=[['Sky',235,.5,.66],['Ocean',250,.62,.46],['Royal',268,.8,.36],['Indigo',282,.75,.28],['Lavender',300,.45,.7],['Violet',302,.75,.45],['Plum',328,.6,.32],['Orchid',338,.55,.62],
 ['Rose',5,.62,.6],['Berry',12,.8,.36],['Red',27,.9,.46],['Coral',32,.68,.68],['Terracotta',42,.62,.44],['Orange',58,.8,.68],['Amber',75,.75,.82],['Gold',92,.6,.86],
 ['Olive',115,.45,.48],['Leaf',142,.55,.56],['Emerald',160,.55,.46],['Teal',188,.45,.44],['Lagoon',210,.45,.6],['Slate',255,.16,.42],['Sand',80,.3,.74],['Coffee',52,.32,.26]].map(([n,h,s,b])=>({n,h,s,b}));
const OWN={atlas:{h:215,s:.38,b:.2},warm:{h:38,s:.7,b:.34},pulse:{h:262,s:.55,b:.7}};   // where the sliders start when no colour is chosen
let accent=okAcc(store.get('accent',null))?store.get('accent',null):null;
const VARS=['--bg','--bg2','--card','--soft','--line','--ink','--mute','--p1','--p2','--edge','--pri','--on','--link','--w1','--w2'];
function applyAccent(a,lk,save){
 const r=document.documentElement,all={};accent=a;for(const n of VARS)r.style.removeProperty(n);
 if(a){for(const x of['atlas','warm','pulse'])if(save||x===lk)all[x]=theme(x,a);for(const n in all[lk])r.style.setProperty(n,all[lk][n])}
 if(save){store.set('accent',a);store.set('accVars',a?all:null)}}
