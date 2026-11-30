import math
TH={'green':dict(bg=('#e6ff92','#c5f058','#a3d437'),ink='#16240a',glow='#b9ff3d'),
    'amber':dict(bg=('#ffdc92','#f8b648','#e0901d'),ink='#2b1700',glow='#ffa33a')}
ORANGE='#ff7a1a'
def yAt(x,layer,t=7.3,env=0.62):
    P=2*math.pi
    return math.tanh(1.9*env*(0.5*math.sin(P*1.15*x-2.4*t+layer*1.9)+0.3*math.sin(P*2.7*x+3.1*t+layer*0.7)+0.2*math.sin(P*6.3*x-5.2*t+layer*2.6)))
def silk(x0,y0,W,H,col,n=56,threads=9,wmul=1.0,taper=1.1):
    A=[];B=[]
    for i in range(n+1):
        x=i/n; w=max(0,math.sin(math.pi*x))**taper; A.append(yAt(x,0)*w); B.append(-yAt(x,2.4)*w*0.9)
    out=[]
    for l in range(threads):
        f=l/(threads-1); e=abs(2*f-1); d=''
        for i in range(n+1):
            y=y0+H/2-(A[i]*(1-f)+B[i]*f)*H*0.46; d+=('L' if i else 'M')+f"{x0+i/n*W:.1f} {y:.1f}"
        out.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{(14 if e>0.99 else 7)*wmul:.1f}" stroke-linejoin="round" stroke-linecap="round" opacity="{0.2+0.8*e*e:.2f}"/>')
    return ''.join(out)
def body(u):
    return (f'<defs><radialGradient id="b{u}" cx="50%" cy="28%" r="80%"><stop offset="0" stop-color="#26262b"/><stop offset=".55" stop-color="#101013"/><stop offset="1" stop-color="#050506"/></radialGradient>'
            f'<filter id="g{u}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>'
            f'<filter id="s{u}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>'
            f'<rect width="1024" height="1024" fill="url(#b{u})"/>')
def lamp(u,x=822,y=196,r=30):
    return f'<circle cx="{x}" cy="{y}" r="{r*2.2}" fill="{ORANGE}" opacity=".55" filter="url(#g{u})"/><circle cx="{x}" cy="{y}" r="{r}" fill="{ORANGE}"/><circle cx="{x-r*.3}" cy="{y-r*.35}" r="{r*.32}" fill="#ffd2a8" opacity=".9"/>'
def icon_lcd(theme,u):
    t=TH[theme]
    s=body(u)
    s+=f'<defs><radialGradient id="l{u}" cx="40%" cy="18%" r="95%"><stop offset="0" stop-color="{t["bg"][0]}"/><stop offset=".45" stop-color="{t["bg"][1]}"/><stop offset=".95" stop-color="{t["bg"][2]}"/></radialGradient>'
    s+=f'<radialGradient id="v{u}" cx="50%" cy="50%" r="70%"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient></defs>'
    s+=f'<rect x="120" y="282" width="784" height="520" rx="104" fill="{t["glow"]}" opacity=".22" filter="url(#g{u})"/>'
    s+=f'<rect x="120" y="282" width="784" height="520" rx="104" fill="#040405"/>'
    s+=f'<rect x="150" y="312" width="724" height="460" rx="78" fill="url(#l{u})"/>'
    s+=silk(196,372,632,340,t['ink'])
    s+=f'<rect x="150" y="312" width="724" height="460" rx="78" fill="url(#v{u})"/>'
    s+=f'<rect x="150" y="312" width="724" height="6" rx="3" fill="#fff" opacity=".35" transform="translate(0 6)"/>'
    s+=lamp(u)
    return s
def icon_knob(theme,u):
    t=TH[theme]; s=body(u); cx=cy=532
    s+=f'<defs><radialGradient id="k{u}" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="#4a4a52"/><stop offset=".5" stop-color="#1b1b1f"/><stop offset="1" stop-color="#08080a"/></radialGradient></defs>'
    ticks=''
    for i in range(37):
        a=math.radians(-135+i*7.5); lit=i<=24
        r1,r2=(318,372) if i%4==0 else (330,362)
        x1,y1=cx+r1*math.sin(a),cy-r1*math.cos(a); x2,y2=cx+r2*math.sin(a),cy-r2*math.cos(a)
        ticks+=f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{t["glow"]}" stroke-width="{16 if i%4==0 else 10}" stroke-linecap="round" opacity="{1 if lit else .16}"/>'
    s+=f'<g filter="url(#s{u})" opacity=".85">{ticks}</g>{ticks}'
    s+=f'<circle cx="{cx}" cy="{cy+14}" r="262" fill="#000" opacity=".6" filter="url(#g{u})"/>'
    s+=f'<circle cx="{cx}" cy="{cy}" r="252" fill="url(#k{u})"/>'
    kn=''.join(f'<line x1="{cx+236*math.sin(math.radians(k*6)):.1f}" y1="{cy-236*math.cos(math.radians(k*6)):.1f}" x2="{cx+252*math.sin(math.radians(k*6)):.1f}" y2="{cy-252*math.cos(math.radians(k*6)):.1f}" stroke="#000" stroke-width="5" opacity=".55"/>' for k in range(60))
    s+=kn+f'<circle cx="{cx}" cy="{cy}" r="200" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="3"/>'
    a=math.radians(45); px,py=cx+150*math.sin(a),cy-150*math.cos(a); qx,qy=cx+60*math.sin(a),cy-60*math.cos(a)
    s+=f'<line x1="{qx:.1f}" y1="{qy:.1f}" x2="{px:.1f}" y2="{py:.1f}" stroke="{ORANGE}" stroke-width="34" stroke-linecap="round" opacity=".6" filter="url(#g{u})"/>'
    s+=f'<line x1="{qx:.1f}" y1="{qy:.1f}" x2="{px:.1f}" y2="{py:.1f}" stroke="{ORANGE}" stroke-width="26" stroke-linecap="round"/>'
    return s
def icon_globe(theme,u):
    t=TH[theme]; s=body(u); cx,cy,R=512,540,318
    g=f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{t["glow"]}" stroke-width="18"/>'
    for k in (0.38,0.78):
        g+=f'<ellipse cx="{cx}" cy="{cy}" rx="{R*k:.1f}" ry="{R}" fill="none" stroke="{t["glow"]}" stroke-width="9" opacity=".45"/>'
    g+=f'<line x1="{cx}" y1="{cy-R}" x2="{cx}" y2="{cy+R}" stroke="{t["glow"]}" stroke-width="9" opacity=".45"/>'
    for dy in (-0.62,0.62):
        half=R*math.sqrt(1-dy*dy); y=cy+dy*R
        g+=f'<line x1="{cx-half:.1f}" y1="{y:.1f}" x2="{cx+half:.1f}" y2="{y:.1f}" stroke="{t["glow"]}" stroke-width="9" opacity=".45"/>'
    wave=silk(cx-R-30,cy-130,2*R+60,260,t['glow'],threads=7,wmul=1.15,taper=0.9)
    s+=f'<circle cx="{cx}" cy="{cy}" r="{R+10}" fill="{t["glow"]}" opacity=".10" filter="url(#g{u})"/>'
    s+=f'<g filter="url(#s{u})" opacity=".8">{g}</g>{g}<g filter="url(#s{u})">{wave}</g>{wave}'
    s+=lamp(u,836,178,30)
    return s
KIND={'lcd':icon_lcd,'knob':icon_knob,'globe':icon_globe}
def svg(kind,theme,u='x',size=None):
    sz=f' width="{size}" height="{size}"' if size else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"{sz}>'+KIND[kind](theme,u)+'</svg>'
if __name__=='__main__':
    html='<html><body style="margin:0;background:#2a2a30;display:flex;flex-wrap:wrap;gap:24px;padding:24px">'
    for k in KIND:
        for th in TH:
            html+=f'<div style="display:grid;gap:8px;justify-items:center;color:#ddd;font:14px system-ui"><div style="width:240px;height:240px;border-radius:54px;overflow:hidden">{svg(k,th,k+th,240)}</div><div style="width:60px;height:60px;border-radius:13.5px;overflow:hidden">{svg(k,th,k+th+"s",60)}</div>{k} {th}</div>'
    open('preview.html','w').write(html+'</body></html>')
