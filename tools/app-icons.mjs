// Draws the home-screen icons as SVG into ./icons-svg (tools/app-icons.py turns them into PNGs in next/icons). Needs: npm i d3-geo topojson-client world-atlas
import fs from 'fs';import {geoOrthographic,geoPath} from 'd3-geo';import {feature} from 'topojson-client';
const w=JSON.parse(fs.readFileSync('node_modules/world-atlas/land-110m.json')),land=feature(w,w.objects.land),f=n=>Math.round(n*10)/10;
fs.mkdirSync('icons-svg',{recursive:true});
const arc=(cx,cy,r,a,b)=>{const p=t=>[f(cx+r*Math.cos(t*Math.PI/180)),f(cy+r*Math.sin(t*Math.PI/180))],[x1,y1]=p(a),[x2,y2]=p(b);return`M${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}`};
// the world, turned to East Africa, sending out a signal
const world=(ocean,lands,arcs,cx=214,cy=300,r=146)=>{const d=geoPath(geoOrthographic().rotate([-34,-8]).translate([cx,cy]).scale(r).clipAngle(90)).digits(1)(land);
 return`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${ocean}"/><path d="${d}" fill="${lands}"/><g fill="none" stroke-width="25" stroke-linecap="round">${arcs.map((c,i)=>`<path d="${arc(cx,cy,r+36+i*41,-73+i*3,-17-i*3)}" stroke="${c}"/>`).join('')}</g>`};
const bg=(a,b=a)=>`<defs><linearGradient id="b" x1="0" x2=".35" y1="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="512" height="512" fill="url(#b)"/>`;
const wave=(()=>{let d='';for(let x=70;x<=442;x+=6){const u=(x-70)/372,y=256+Math.sin(u*17.5)*52*Math.pow(Math.sin(Math.PI*u),1.2);d+=(d?'L':'M')+x+' '+f(y)}return d})();
const rows=['#ee9a82','#e6bb72','#8fcfa1','#7cc8c2','#8db9ee','#b9a3ea','#e79ac0'];
const ICONS={
 signal:[bg('#20304f','#111b30'),world('#6d97d6','#f7ecd6',['#ee9a82','#e6bb72','#8fcfa1'])],
 sky:[bg('#ffffff','#dff0f9'),world('#0b5f73','#cfe8f1',['#1f7546','#25639f','#6448ac'])],
 sunrise:[bg('#f3ab55','#cf5630'),world('#fff4e4','#d8683a',['#fff4e4','#fff4e4','#fff4e4'])],
 paper:[bg('#fdf5ea','#f5e2cb'),world('#a63f1d','#f6d9ba',['#a63f1d','#b57a1c','#5f7a2b'])],
 wave:[bg('#262b35','#14171e'),`<g fill="none" stroke="#e9dcc3" stroke-width="15"><circle cx="256" cy="256" r="158"/><path d="M256 98C178 160 178 352 256 414M256 98C334 160 334 352 256 414M122 172H390M122 340H390" stroke-width="10" stroke-opacity=".55"/></g><path d="${wave}" fill="none" stroke="#14171e" stroke-width="50" stroke-linejoin="round" stroke-linecap="round" stroke-opacity=".94"/><linearGradient id="r">${rows.map((c,i)=>`<stop offset="${f(i/6*100)/100}" stop-color="${c}"/>`).join('')}</linearGradient><path d="${wave}" fill="none" stroke="url(#r)" stroke-width="25" stroke-linejoin="round" stroke-linecap="round"/>`],
 bars:[bg('#1d2430','#10141c'),[118,232,164,300,188,250,130].map((h,i)=>`<rect x="${79+i*52}" y="${256-h/2}" width="36" height="${h}" rx="18" fill="${rows[i]}"/>`).join('')]};
for(const[k,[b,c]]of Object.entries(ICONS)){fs.writeFileSync(`icons-svg/${k}.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${b}${c}</svg>`);
 fs.writeFileSync(`icons-svg/${k}-maskable.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${b}<g transform="translate(256 256) scale(.8) translate(-256 -256)">${c}</g></svg>`)}
