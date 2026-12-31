from common import *
W,H=1440,1200
def A(w,card='var(--card)',ink='var(--ink)',pk='var(--pk)',label=''):
    return '<svg width="%g" height="%g" viewBox="0 0 34 38" style="overflow: visible" %s><path d="M3 38V15a14 14 0 0 1 28 0v23z" fill="%s" stroke="%s" stroke-width="2.500"></path><path d="M3 17v-2a14 14 0 0 1 28 0v2z" fill="#FFD43B" stroke="%s" stroke-width="2.500" stroke-linejoin="round"></path><path d="M10.500 23h13M17 23v10" fill="none" stroke="%s" stroke-width="4" stroke-linecap="round"></path></svg>'%(w,w*38/34,'role="img" aria-label="%s"'%label if label else 'aria-hidden="true"',card,ink,ink,pk)
def B(w,card='var(--card)',ink='var(--ink)',pk='var(--pk)',sun='var(--sun)',label=''):
    return '<svg width="%g" height="%g" viewBox="0 0 36 38" %s><path d="M4 8h16a6 6 0 0 1 0 12h-3v4" fill="none" stroke="%s" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"></path><path d="M17 37s7-6 7-10.500a7 7 0 0 0-14 0C10 31 17 37 17 37z" fill="%s"></path><circle cx="17" cy="26.500" r="2.600" fill="%s"></circle><circle cx="30" cy="8" r="3.500" fill="#FFD43B" stroke="%s" stroke-width="1.500"></circle></svg>'%(w,w*38/36,'role="img" aria-label="%s"'%label if label else 'aria-hidden="true"',pk,sun,card,ink)
def C(w,card='var(--card)',pk='var(--pk)',label=''):
    return '<svg width="%g" height="%g" viewBox="0 0 38 38" %s><circle cx="19" cy="19" r="17" fill="#FFD43B"></circle><path d="M2 21a17 17 0 0 0 34 0z" fill="%s"></path><path d="M12 36L17 21h4l5 15z" fill="%s"></path><path d="M19 24v2.500M19 30v3" stroke="%s" stroke-width="2" stroke-linecap="round"></path></svg>'%(w,w,'role="img" aria-label="%s"'%label if label else 'aria-hidden="true"',pk,card,pk)
css='''
.board{width:1440px;height:1200px;box-sizing:border-box;background:var(--bg);color:var(--ink);font-family:'Plus Jakarta Sans','Segoe UI',sans-serif;font-size:13.5px;line-height:1.4;position:relative;overflow:hidden;display:flex;flex-direction:column;gap:22px;padding:30px 32px 24px}
.lg{border-radius:26px;overflow:hidden;position:relative;height:350px;box-sizing:border-box;display:flex;flex-direction:column}
.app1{width:54px;height:54px;border-radius:15px;display:flex;align-items:center;justify-content:center;flex:none;overflow:hidden}
.tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;height:92px;border-radius:16px;font-size:11.5px;font-weight:700;flex:1;min-width:0}
.look{background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:26px;overflow:hidden;display:flex;flex-direction:column}
.cs{padding:9px 12px;display:flex;flex-direction:column;justify-content:flex-end;font-size:11.5px;font-weight:700;line-height:1.3;min-width:0}
.stone{border-radius:99px 99px 9px 9px;background:var(--dc);color:var(--dt);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11.5px;font-weight:700;line-height:1.1}
.stone b{font-family:var(--fd);font-size:19px;font-weight:800;line-height:1.05}
.demo{border-radius:22px;overflow:hidden;position:relative;height:240px}
.cap{display:flex;gap:10px;align-items:baseline;margin-top:9px}
@keyframes fly{0%,12%{transform:translate(147px,-20px) scale(.27)}34%,88%{transform:translate(-440px,-1322px) scale(1.8)}100%{transform:translate(147px,-20px) scale(.27)}}
.fly{transform-origin:0 0;transform:translate(-440px,-1322px) scale(1.8);animation:fly 9s cubic-bezier(.45,.05,.2,1) infinite}
@keyframes others{0%,12%{opacity:1}28%,92%{opacity:0}100%{opacity:1}}
.oth{opacity:0;animation:others 9s linear infinite}
@keyframes seen{0%,26%{opacity:0}34%,86%{opacity:1}92%,100%{opacity:0}}
.seen{animation:seen 9s linear infinite}
@keyframes rdraw{0%,30%{stroke-dashoffset:1}56%,100%{stroke-dashoffset:0}}
.rd{stroke-dasharray:1;animation:rdraw 9s ease-in-out infinite}
@keyframes slam{0%,6%{transform:rotate(-26deg) scale(2.900);opacity:0}14%{transform:rotate(-9deg) scale(.92);opacity:1}18%{transform:rotate(-9deg) scale(1.050)}22%,88%{transform:rotate(-9deg) scale(1);opacity:1}96%,100%{transform:rotate(-9deg) scale(1);opacity:0}}
.slam{transform:rotate(-9deg);animation:slam 4.500s cubic-bezier(.3,.8,.3,1) infinite}
@keyframes jolt{0%,13%,24%,100%{transform:none}15%{transform:translate(2px,4px)}19%{transform:translate(-2px,-2px)}}
.jolt{animation:jolt 4.500s infinite}
@keyframes fill{0%{transform:scaleY(.05)}12%,22%{transform:scaleY(.28)}34%,44%{transform:scaleY(.52)}56%,66%{transform:scaleY(.76)}76%,94%{transform:scaleY(1)}100%{transform:scaleY(.05)}}
.fill{transform-origin:46px 85px;animation:fill 7s cubic-bezier(.3,1.300,.5,1) infinite}
@keyframes hop1{0%,74%,86%,100%{transform:none}78%{transform:translateY(-9px) rotate(-3deg)}82%{transform:translateY(0) rotate(2deg)}}
.hop1{transform-origin:50% 100%;animation:hop1 7s ease-in-out infinite}
@keyframes drop{0%{transform:translateY(-60px);opacity:0}30%{opacity:1}62%,100%{transform:translateY(56px);opacity:0}}
.it{position:absolute;animation:drop 7s ease-in infinite;opacity:0}
@keyframes cnt{0%,30%{transform:translateY(0)}36%,63%{transform:translateY(-54px)}69%,96%{transform:translateY(-108px)}100%{transform:translateY(-162px)}}
.cnt{animation:cnt 6s cubic-bezier(.5,.1,.2,1) infinite}
'''
# ---- logos
AI=lambda bg,s: '<span class="app1" style="background: %s">%s</span>'%(bg,s)
def apps(light,dark,small,name):
    return '''<div style="display: flex; gap: 8px"><div class="tile" style="background: #E9F1EE; color: #08302C">%s%s</div><div class="tile" style="background: #0C1519; color: #EAF5F3">%s%s</div><div class="tile" style="background: var(--soft); color: var(--ink)"><span style="height: 54px; display: flex; align-items: center">%s</span>24 px</div></div>'''%(light,'On light',dark,'On dark',small)
lockA='<div class="row" style="gap: 12px">'+A(46)+'<span class="h" style="font-size: 38px">Trippin</span></div>'
hill='<svg viewBox="0 0 250 330" preserveAspectRatio="none" style="position: absolute; inset: 0; width: 100%; height: 100%" aria-hidden="true"><path d="M0 232C60 214 170 214 250 236V330H0z" fill="#08302C" fill-opacity=".2"></path><path d="M250 268C190 262 120 276 74 330H250z" fill="#08302C" fill-opacity=".32"></path><path d="M250 292C214 292 178 304 150 330" fill="none" stroke="#FFD43B" stroke-width="3" stroke-dasharray="12 9"></path></svg>'
def small(m): return m
logoA='''<div class="lg" style="background: var(--card); border: 3px solid var(--p); flex-direction: row">
<div style="width: 250px; flex: none; position: relative; background: #12B5A0; display: flex; align-items: center; justify-content: center">'''+hill+'''<span style="position: relative; margin-top: 6px">'''+A(180,'#fff','#08302C','#00705F','Logo A, the milestone')+'''</span></div>
<div style="flex: 1; min-width: 0; padding: 18px 20px; display: flex; flex-direction: column; justify-content: space-between">
<div class="row btw">'''+lockA+'''<span class="tag gem" style="font-size: 12.5px">Our pick</span></div>
<div><b class="h" style="font-size: 20px; display: block">A. Milestone</b><p style="margin-top: 3px">Every Indian highway has these stones, with a yellow cap and a number. They say where you are and how far is left. That is the whole app. The same stone counts down the days and marks each day of the trip.</p></div>
'''+apps(AI('#12B5A0',A(31,'#fff','#08302C','#00705F')),AI('#17333A',A(31,'#fff','#08302C','#00705F')),A(21.5),'')+'''
</div></div>'''
def logo(mark,bg,k,name,txt,lock,ap):
    return '<div class="lg" style="background: var(--card); border: 1px solid var(--line)"><div style="height: 146px; flex: none; background: %s; display: flex; align-items: center; justify-content: center">%s</div><div style="flex: 1; padding: 12px 16px 14px; display: flex; flex-direction: column; justify-content: space-between"><div class="row btw"><b class="h" style="font-size: 18px">%s. %s</b><span class="row" style="gap: 7px">%s<span class="h" style="font-size: 21px">Trippin</span></span></div><p>%s</p>%s</div></div>'%(bg,mark,k,name,lock,txt,ap)
logoB=logo(B(114,'#fff','#08302C','#00705F','#FF6B4A','Logo B, a T made of road'),'#FFE9DC','B','T road','The T is a road, and it ends at a place pin. Clear, but it looks like many map apps.',B(26),apps(AI('#FFF8E6',B(34,'#fff','#08302C','#00705F','#FF6B4A')),AI('#17333A',B(34,'#17333A','#fff','#5FE0CC','#FFA07A')),B(23),''))
logoC=logo(C(120,'#fff','#00705F','Logo C, a road into the sunset'),'#FFF1B8','C','Sunset road','A road into the sunset. Warm, but it is quiet at small sizes and says holiday, not plan.',C(27),apps(AI('#fff',C(44,'#fff','#00705F')),AI('#17333A',C(44,'#17333A','#5FE0CC')),C(24),''))
# ---- looks
L=[('pop','Pop','Default','Bright and playful. For planning with friends.',[('Lagoon','#12B5A0','#04211E',2),('Milestone','#FFD43B','#2A2100',1.5),('Sunset','#FF6B4A','#2A0E05',1.5),('Mint','#F1FAF6','#08302C',1.2),('Deep sea','#08302C','#FFFFFF',1.4)],['#0B7285','#C2410C','#4338CA','#A21CAF','#4D7C0F','#BE123C'],'Baloo 2'),
('night','Night','','Easy on the eyes on a night bus, and in bed.',[('Glow','#5FE0CC','#06231F',2),('Lamp','#FFD06B','#2A2100',1.5),('Ember','#FFA07A','#2A0E05',1.5),('Mist','#EAF5F3','#0C1519',1.2),('Night','#0C1519','#EAF5F3',1.4)],['#5CCFE6','#FFA36B','#ABA6FF','#F08CF5','#A8D65C','#FF8FA3'],'Sora'),
('clean','Clean','','Quiet and white. The photos do the talking.',[('Palm','#00796B','#FFFFFF',2),('Dew','#D3F1EA','#00493F',1.5),('Clay','#E8590C','#1E0B00',1.5),('White','#FFFFFF','#0F1C1A',1.2),('Ink','#0F1C1A','#FFFFFF',1.4)],['#0B7285','#C2410C','#4338CA','#A21CAF','#4D7C0F','#BE123C'],'Plus Jakarta Sans')]
WD=['Sat','Sun','Mon','Tue','Wed','Thu']
def look(k,n,tag,txt,sw,days,font):
    sws=''.join('<span class="cs" style="flex: %g; background: %s; color: %s"><span>%s</span><span class="num" style="font-weight: 600">%s</span></span>'%(f,h,fg,nm,h) for nm,h,fg,f in sw)
    ds=''.join('<span class="d%d" style="flex: 1; min-width: 0; text-align: center"><span class="stone num" style="height: 56px; width: 50px; margin: 0 auto"><b>%d</b>%s</span><span class="num" style="display: block; font-size: 11.5px; color: var(--sub); margin-top: 4px">%s</span></span>'%(i+1,23+i,WD[i],days[i]) for i in range(6))
    return '''<div class="look t-%s"><div style="padding: 16px 18px 0; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px"><div><h3 class="h" style="font-size: 32px">%s</h3><p class="sub" style="margin-top: 1px">%s</p></div>%s</div>
<div style="display: flex; height: 76px; margin-top: 12px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line)">%s</div>
<div style="padding: 14px 18px 0"><div style="display: flex; gap: 2px">%s</div></div>
<div style="display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; padding: 12px 18px 16px; margin-top: auto"><div style="min-width: 0"><div class="h" style="font-size: 27px; white-space: nowrap">Goa with the gang</div><div class="sub" style="margin-top: 3px"><b style="color: var(--ink)">%s</b>%s</div></div><span class="btn sm" style="flex: none">Plan a trip</span></div></div>'''%(k,n,txt,'<span class="tag gem" style="font-size: 12.5px">%s</span>'%tag if tag else '',sws,ds,font,' for headings, Plus Jakarta Sans for text' if k!='clean' else ' for everything, bold for headings')
# ---- motion
s1=path(DAYS[0],2);cols=['var(--d%d)'%i for i in range(1,7)]
sat=[('zest',1),('butterfly',2),('dropadi',3),('cabo',4),('agonda',5),('kopi',6)]
P=lambda i:(XY[i][0]*2.15-622,XY[i][1]*2.15-1660)
mapd='<div class="demo d1" style="background: var(--sea)"><svg width="100%" height="240" viewBox="0 0 440 240" preserveAspectRatio="xMidYMid slice" style="display: block" aria-hidden="true"><g class="fly"><path d="'+LAND+'" fill="var(--land)"></path><path d="'+EAST+'" fill="var(--land)"></path><path d="'+NH+'" fill="none" stroke="var(--nh)" stroke-width="2.500" vector-effect="non-scaling-stroke"></path>'
mapd+='<g class="oth">'+''.join('<path d="%s" fill="none" stroke="%s" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"></path>'%(path(d,4),cols[i]) for i,d in enumerate(DAYS))+'</g>'
mapd+='<g class="seen"><path class="rd" d="'+s1+'" pathLength="1" fill="none" stroke="var(--d1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></path>'
for i,n in sat[:5]: mapd+='<circle cx="%g" cy="%g" r="5" fill="var(--d1)" stroke="var(--card)" stroke-width="1"></circle><text x="%g" y="%g" font-size="6" font-weight="800" text-anchor="middle" fill="var(--dt)" font-family="Plus Jakarta Sans,sans-serif">%d</text>'%(XY[i][0],XY[i][1],XY[i][0],XY[i][1]+2.1,n)
mapd+='<g class="cab"><animateMotion dur="9s" repeatCount="indefinite" path="'+s1+'" keyPoints="0;0;1;1" keyTimes="0;0.4;0.86;1" calcMode="linear"></animateMotion><circle r="3.700" fill="#fff"></circle><circle r="2.700" fill="#FFD43B" stroke="#08302C" stroke-width="1"></circle></g></g></g></svg><span style="position: absolute; left: 12px; bottom: 9px; font-size: 11.5px; font-weight: 600; color: var(--mapink)">© OpenStreetMap contributors</span></div>'
hexs='M48 5l37 21.500v43L48 91 11 69.500v-43z'
stamp='<div class="demo d1" style="background: var(--card); border: 1px solid var(--line); box-sizing: border-box; background-image: linear-gradient(var(--soft) 1px,transparent 1px); background-size: 100% 22px"><div class="jolt" style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center"><div class="slam"><svg width="200" height="200" viewBox="0 0 96 96" aria-hidden="true"><path d="'+hexs+'" fill="var(--card)" stroke="var(--dc)" stroke-width="3"></path><path d="'+hexs+'" fill="none" stroke="var(--dc)" stroke-width="1.200" transform="translate(48 48) scale(.87) translate(-48 -48)"></path><g transform="translate(36 20)"><path d="'+ICON['fort']+'" fill="none" stroke="var(--dc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></g><text x="48" y="59" text-anchor="middle" font-size="7.800" font-weight="800" fill="var(--dc)" font-family="Baloo 2,sans-serif">CABO DE RAMA</text><text x="48" y="70" text-anchor="middle" font-size="7" font-weight="700" fill="var(--dc)" font-family="Plus Jakarta Sans,sans-serif">23 JAN 2027</text></svg></div></div></div>'
def it(icn,l,d): return '<span class="it" style="left: %d%%; top: 14px; width: 34px; height: 34px; border-radius: 11px; background: var(--card); color: var(--ink); display: flex; align-items: center; justify-content: center; animation-delay: %gs">%s</span>'%(l,d,ic(icn,'i18'))
case='<div class="demo" style="background: var(--hero); color: var(--ht)">'+it('camera',46,-.6)+it('umbrella',40,.95)+it('passport',50,2.5)+it('sun',43,3.9)+'''<div class="hop1" style="position: absolute; left: 50%; bottom: 14px; margin-left: -78px"><svg width="156" height="170" viewBox="0 0 92 100" style="display: block; overflow: visible" aria-hidden="true"><path d="M32 18V9a5 5 0 0 1 5-5h18a5 5 0 0 1 5 5v9" fill="none" stroke="currentColor" stroke-width="5"></path><rect x="6" y="18" width="80" height="70" rx="14" fill="#fff"></rect><g style="clip-path: inset(0 round 11px)"><rect class="fill" x="9" y="21" width="74" height="64" rx="11" fill="#FFD43B"></rect></g><path d="M28 18v70M64 18v70" stroke="#08302C" stroke-opacity=".25" stroke-width="4"></path><circle cx="22" cy="93" r="5" fill="currentColor"></circle><circle cx="70" cy="93" r="5" fill="currentColor"></circle></svg></div></div>'''
count='''<div class="demo"><img class="ph" src="img/agonda.jpg" alt="Sunset at Agonda beach"><div class="bob" style="position: absolute; left: 50%; bottom: -6px; margin-left: -76px; width: 152px; height: 179px"><svg width="152" height="179" viewBox="0 0 74 87" aria-hidden="true"><path d="M3 87V37a34 34 0 0 1 68 0v50z" fill="#fff"></path><path d="M3 38v-1a34 34 0 0 1 68 0v1z" fill="#FFD43B"></path></svg><div style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; color: #08302C"><span style="font-size: 18px; font-weight: 800; margin-top: 34px">GOA</span><span class="h num" style="font-size: 52px; line-height: 46px; height: 44px; margin-top: 21px; overflow: hidden; display: block"><span class="cnt" style="display: block"><span style="display: block; height: 54px">23</span><span style="display: block; height: 54px">22</span><span style="display: block; height: 54px">21</span><span style="display: block; height: 54px">23</span></span></span><span style="font-size: 15px; font-weight: 700; margin-top: 2px">days</span></div></div></div>'''
def cap(b,t): return '<div class="cap"><b class="h" style="font-size: 17px; flex: none">%s</b><span class="sub">%s</span></div>'%(b,t)
html='''<div class="app board {{ themeClass }}">
<div style="display: flex; align-items: flex-end; justify-content: space-between; gap: 40px"><h1 class="h" style="font-size: 52px; line-height: 1">A face for Trippin</h1><p style="font-size: 15px; color: var(--sub); text-align: right">Three logos, three looks, and the four moments that move.</p></div>
<div style="display: grid; grid-template-columns: minmax(0,2fr) minmax(0,1.12fr) minmax(0,1.12fr); gap: 18px">'''+logoA+logoB+logoC+'''</div>
<div style="display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 18px; height: 340px">'''+''.join(look(*l) for l in L)+'''</div>
<div style="display: grid; grid-template-columns: 1.5fr 1fr 1fr 1fr; gap: 18px"><div>'''+mapd+cap('Fly to a day','The map dives in, then the cab drives the route.')+'</div><div>'+stamp+cap('Stamp it','When you reach a place.')+'</div><div>'+case+cap('Pack it','Fills as you tick things off.')+'</div><div>'+count+cap('Count down','The logo, doing a job.')+'''</div></div>
<p class="sub" style="margin-top: auto; border-top: 1px solid var(--line); padding-top: 12px">Map data © OpenStreetMap contributors. People, food and place pictures here are AI-made stand-ins. The real app shows each place’s own photos.</p>
</div>'''
if __name__=="__main__": write('Brand','Trippin logo, looks and motion',W,H,css,html,'''class Component extends DCLogic {
  renderVals() { return { themeClass: 't-' + ((this.state && this.state.scheme) || (this.props || {}).scheme || 'pop') }; }
}''')
