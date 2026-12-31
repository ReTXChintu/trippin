from common import *
W=1440;PX=72.0
X=lambda h:(h-6)*PX
def T(h,m=0): return h+m/60
css='''
.board{width:1440px;box-sizing:border-box;background:var(--bg);color:var(--ink);font-family:'Plus Jakarta Sans','Segoe UI',sans-serif;font-size:13.5px;line-height:1.4;position:relative;overflow:hidden}
.sky{position:relative;width:1440px;background:'''+SKY+''';color:#08302C}
.t-night .sky::before{content:'';position:absolute;inset:0;background:rgba(6,16,22,.2)}
.t-night .sky{color:#061F1C}
.sky>*{position:absolute}
.bad1{top:12px;bottom:12px;background:#FDE2DF;color:#8F1B14;border:1.5px solid #B3261E;border-radius:9px;box-sizing:border-box;overflow:hidden;font-weight:700;font-size:12px;line-height:1.25;display:flex;align-items:center;justify-content:center;text-align:center}
.vt{writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap}
.ok1{top:12px;bottom:12px;border-radius:12px;overflow:hidden;box-shadow:0 0 0 2px #fff,0 4px 12px rgba(4,24,22,.28);color:#fff}
.ok1 img{width:100%;height:100%;object-fit:cover;display:block}
.ok1>span{position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,24,22,.08) 20%,rgba(4,24,22,.82) 74%);display:flex;flex-direction:column;justify-content:flex-end;padding:0 7px 7px;font-weight:700;font-size:12.5px;line-height:1.2}
.ok1 small{font-size:12px;font-weight:600;margin-top:1px}
.hopm{top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-weight:800;font-size:12px;line-height:1.1}
.hopm small{font-size:11.5px;font-weight:600}
.ax{position:relative;height:30px;font-size:12px;font-weight:700;color:var(--sub)}
.ax>span{position:absolute;top:0;height:30px;display:flex;align-items:center;transform:translateX(-50%);white-space:nowrap}
.co{position:absolute;top:0;font-size:12.5px;line-height:1.3;font-weight:600}
.co::before{content:'';position:absolute;left:0;top:-4px;height:100%;width:2px;border-radius:2px;background:var(--good)}
.co{padding-left:9px}
.co b{display:block;font-weight:800;color:var(--good)}
.co.sunx::before{background:var(--sun)}.co.sunx b{color:var(--sunk)}
.dr{display:block;width:100%;height:92px;border-radius:14px;overflow:hidden;background:var(--soft);position:relative}
.dr svg.full{position:absolute;inset:0;width:100%;height:100%;display:block}
.rule h3{font-family:var(--fd);font-weight:800;font-size:16.5px;line-height:1.15;margin:9px 0 2px}
.rule p{text-wrap:balance;font-size:12.5px;line-height:1.38;color:var(--sub)}
.t{font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;font-size:12px}
.f{font-family:var(--fd);font-weight:800}
.ab{position:absolute}
.pic{position:absolute;overflow:hidden;border-radius:9px;box-shadow:0 0 0 2px var(--card)}
.pic img{width:100%;height:100%;object-fit:cover;display:block}
.msky{background:linear-gradient(90deg,#FFE3A3 0,#BFE8F2 22%,#9ADDEE 52%,#FFB184 66%,#7C6FB8 74%,#3B3F78 100%)}
.key{display:grid;grid-template-columns:1fr;gap:0}
.kr{padding:9px 0 9px;border-top:1px solid var(--line)}
.kb{position:relative;height:20px;border-radius:7px;overflow:hidden;margin:6px 0 5px}
.kb i{position:absolute;top:4px;bottom:4px;border-radius:4px;background:#0B3C49;box-shadow:0 0 0 1.5px rgba(255,255,255,.85)}
.kb i.x{background:#B3261E}
@keyframes lift{0%,12%{transform:translate(0,0) rotate(0)}30%,62%{transform:translate(70px,-3px) rotate(-3deg)}80%,100%{transform:translate(0,0) rotate(0)}}
@keyframes nudge{0%,20%{transform:none}36%,64%{transform:translateX(-62px)}80%,100%{transform:none}}
@keyframes go{from{left:14px}to{left:74px}}
'''
# ---------- before
def bad(a,b,txt,vert=False,extra=''):
    return '<div class="bad1" style="left: %.0fpx; width: %.0fpx%s"><span class="%s">%s</span></div>'%(X(a),(b-a)*PX,extra,'vt' if vert else '',txt)
before='<div class="sky" style="height: 124px">'
before+=bad(6.5,8,'Temple<br>6:30 am')
before+=bad(20,20.5,'Breakfast 8:00',True)+bad(20.5,21.5,'Lunch<br>8:30')+bad(21.5,22,'Snacks 9:30',True)+bad(22,23,'Dinner<br>10:00')+bad(23.5,25,'Sarafa night market<br>11:30 pm to 1 am')
before+='''<div style="left: 168px; top: 0; bottom: 0; width: 250px; display: flex; flex-direction: column; justify-content: center"><span class="f" style="font-size: 34px; line-height: 1">Before</span><span style="font-weight: 600; font-size: 13.5px; margin-top: 3px">Indore, day 4. A real day from the current planner.</span></div>
<div style="left: 420px; top: 0; bottom: 0; width: 466px; display: grid; grid-template-columns: 172px 134px 144px; gap: 8px; align-content: center">
<div><b class="f" style="font-size: 18px; display: block; line-height: 1.2; white-space: nowrap">No food till 8 pm</b><span style="font-size: 12.5px; font-weight: 600">Then breakfast, lunch, snacks and dinner in 3 hours.</span></div>
<div><b class="f" style="font-size: 18px; display: block; line-height: 1.2; white-space: nowrap">90 min each</b><span style="font-size: 12.5px; font-weight: 600">Every sight gets the same, big or small.</span></div>
<div><b class="f" style="font-size: 18px; display: block; line-height: 1.2; white-space: nowrap">155 min drive</b><span style="font-size: 12.5px; font-weight: 600">One morning starts with it. No warning.</span></div></div></div>'''
# ---------- after
def ok(a,b,n,t,img,pos='center'):
    return '<div class="ok1" style="left: %.0fpx; width: %.0fpx"><img src="img/%s.jpg" alt="" style="object-position: %s"><span>%s<small class="num">%s</small></span></div>'%(X(a)+1,(b-a)*PX-2,img,pos,n,t)
def hop(a,b,icn,t,col='#08302C'):
    return '<div class="hopm num" style="left: %.0fpx; width: %.0fpx; color: %s">%s%s<small>min</small></div>'%(X(a),(b-a)*PX,col,ic(icn,'i18'),t)
A=9
after='<div class="sky" style="height: 140px"><div style="left: 32px; top: 0; bottom: 0; width: 160px; display: flex; flex-direction: column; justify-content: center"><span class="f" style="font-size: 34px; line-height: 1">After</span><span style="font-weight: 600; font-size: 13.5px; margin-top: 3px">Goa,<br>Saturday 23 January</span></div>'
after+='<div class="hopm num" style="left: 184px; width: 32px">%s10<small>min</small></div>'%ic('bed','i18')
after+=ok(9,9.75,'Zest','9:00','bowl')+hop(9.75,10.25,'boat','30')+ok(10.25,12.25,'Butterfly Beach','10:15 am','butterfly')+hop(12.25,12.75,'boat','30')+ok(12.75,14,'Dropadi','12:45 pm','thali')+hop(14,14.75,'cab','45')+ok(14.75,16,'Cabo de Rama Fort','2:45 pm','cabo')+hop(16,T(16,50),'cab','30')+ok(T(16,50),T(18,40),'Agonda sunset','4:50 to 6:40 pm','agonda')+hop(T(18,40),19,'walk','5','#020D0C')+ok(19,20.5,'Kopi Desa','7:00 pm','garden')+ok(T(20,35),T(21,50),'Bobby’s Bar','8:35 pm','bar')+ok(22,23,'Duck n Chill','10:00','shack','50% 70%')+hop(23,T(23,25),'cab','25','#fff')
after+='<div style="left: 1262px; top: 0; bottom: 0; width: 160px; display: flex; align-items: center; gap: 9px; color: #fff"><span style="width: 34px; height: 34px; border-radius: 11px; background: #fff; color: #08302C; display: flex; align-items: center; justify-content: center; flex: none">%s</span><span style="font-weight: 600; font-size: 12.5px; line-height: 1.25"><b class="f" style="display: block; font-size: 17px; line-height: 1.1">11:25 pm</b>In your own bed</span></div></div>'%ic('bed','i18')
SUN=X(T(18,25))
axis='<div class="ax num">'+''.join('<span style="left: %.0fpx">%s</span>'%(X(h),t) for h,t in [(9,'9 am'),(12,'noon'),(15,'3 pm'),(21,'9 pm'),(24,'midnight')])+'<span style="left: 32px; transform: none">6 am</span><span style="left: auto; right: 32px; transform: none">2 am</span><span style="left: %.0fpx"><i style="font-style: normal; background: var(--sun); color: #2A0E05; border-radius: 99px; padding: 3px 10px; font-weight: 800">sunset 6:25</i></span></div>'%SUN
def co(x,w,b,t,c=''): return '<div class="co %s" style="left: %dpx; width: %dpx"><b>%s</b>%s</div>'%(c,x,w,b,t)
cos='<div style="position: relative; height: 50px; margin-top: 12px">'+co(32,150,'Starts at your bed','10 min to breakfast')+co(217,84,'9 am','Breakfast')+co(310,150,'Boat by 10:15','While the sea is calm')+co(487,120,'Lunch at 12:45','A real table')+co(631,140,'In by 2:45','The fort shuts at 5:30')+co(781,146,'Saved first','With time to find a spot','sunx')+co(937,150,'Dinner at 7','5 min from the sand')+co(1099,140,'Music nearby','1 min from dinner')+co(1262,150,'Home by 11:25','Nothing after midnight')+'</div>'
arc='''<svg width="1440" height="46" viewBox="0 0 1440 46" style="position: absolute; left: 0; top: 0" aria-hidden="true"><path d="M1314 46V30a14 14 0 0 0-14-14H104a14 14 0 0 0-14 14v11" fill="none" stroke="var(--bad)" stroke-width="2.5" stroke-dasharray="7 6" stroke-linecap="round"></path><path d="M83 34l7 9 7-9" fill="none" stroke="var(--bad)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path></svg>
<span style="position: absolute; left: 1000px; top: 5px; background: var(--bads); color: var(--bad); font-weight: 700; font-size: 13px; padding: 3px 12px; border-radius: 99px; box-shadow: 0 0 0 6px var(--bg)">Up till 1 am, then a temple at 6:30 am on the same day</span>'''
# ---------- rules
cols=['var(--d%d)'%i for i in range(1,7)]
def rule(d,h,p): return '<div class="rule">%s<h3>%s</h3><p>%s</p></div>'%(d,h,p)
def svg(inner,extra=''): return '<svg class="full" viewBox="0 -7 252 92" preserveAspectRatio="xMidYMid slice" aria-hidden="true" %s>%s</svg>'%(extra,inner)
def dr(inner,cls='',st=''):
    if not inner.startswith('<svg class="full"'): inner='<div style="position: absolute; left: 0; right: 0; top: 7px; height: 78px">'+inner+'</div>'
    return '<div class="dr %s" style="%s">%s</div>'%(cls,st,inner)
# 1 map turned on its side: north is left, sea below
s=.23
m='<g transform="translate(1 101) rotate(-90) scale(%g)">'%s
m+='<path d="%s" fill="var(--land)"></path><path d="%s" fill="var(--land)"></path>'%(LAND,EAST)
m+=''.join('<path d="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linecap="round" stroke-linejoin="round"></path>'%(path(d,4),cols[i],2.8/s) for i,d in enumerate(DAYS))+'</g>'
R1=dr(svg(m),'','background: var(--sea)')
def pn(x,y,n,c='var(--d1)'): return '<circle cx="%g" cy="%g" r="9.5" fill="%s" stroke="var(--card)" stroke-width="2"></circle><text x="%g" y="%g" text-anchor="middle" class="t" fill="var(--dt)">%s</text>'%(x,y,c,x,y+4.3,n)
R2=dr(svg('<path d="M40 39C52 8 96 12 126 17S208 14 210 38 160 66 128 61 54 70 40 39z" fill="none" stroke="var(--d1)" stroke-width="3"></path>'+pn(84,14.5,1)+pn(150,17,2)+pn(209,36,3)+pn(156,64,4)+pn(92,61.5,5)+'<rect x="24" y="23" width="32" height="32" rx="10" fill="var(--ink)"></rect><g transform="translate(30.500 28.500) scale(.8)"><path d="%s" fill="none" stroke="var(--bg)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path></g>'%ICON['bed']))
def disc(x,img,t,col='#08302C'): return '<span class="ab" style="left: %d%%; top: 9px; width: 60px; margin-left: -30px; text-align: center; color: %s"><img src="img/%s.jpg" alt="" style="width: 40px; height: 40px; border-radius: 50%%; object-fit: cover; box-shadow: 0 0 0 2px #fff; display: block; margin: 0 auto 4px"><span class="t num">%s</span></span>'%(x,col,img,t)
R3=dr(disc(14,'bowl','9:00')+disc(38,'thali','12:45')+disc(80,'garden','7:00','#fff'),'msky')
R4=dr(svg('<circle cx="126" cy="46" r="21" fill="#FFF1C9"></circle><rect x="0" y="50" width="252" height="40" fill="#0B3C49" fill-opacity=".38"></rect><path d="M80 39H69M74 33l-6 6 6 6M172 39h11M178 33l6 6-6 6" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"></path><rect x="88" y="4" width="76" height="70" rx="12" fill="none" stroke="#fff" stroke-width="3"></rect>')+'<span class="pic" style="left: 12px; top: 26px; width: 48px; height: 40px"><img src="img/cabo.jpg" alt=""></span><span class="pic" style="right: 12px; top: 26px; width: 48px; height: 40px"><img src="img/garden.jpg" alt=""></span><span class="ab t num" style="left: 50%; bottom: 17px; transform: translateX(-50%); background: #08302C; color: #fff; border-radius: 99px; padding: 1px 9px; white-space: nowrap; display: flex; align-items: center; gap: 4px">6:25</span>','','background: linear-gradient(90deg,#FFC98A,#FF9A6B 50%,#C77C9F)')
R5=dr('<span class="ab t" style="left: 14px; top: 9px; color: var(--good)">Open 9:30 to 5:30</span><span class="ab" style="left: 14px; right: 54px; top: 32px; height: 32px; border-radius: 9px; background: var(--goods); box-shadow: inset 0 0 0 1.5px var(--good)"></span><span class="ab" style="right: 0; width: 54px; top: 32px; height: 32px; background: repeating-linear-gradient(135deg,var(--line) 0 5px,transparent 5px 10px)"></span><span class="pic" style="left: 112px; width: 56px; top: 34px; height: 28px"><img src="img/cabo.jpg" alt=""></span><span class="ab t" style="right: 12px; top: 9px; color: var(--sub)">Shut</span>')
R6=dr('<span class="ab" style="left: 0; right: 0; top: 37px; height: 14px; background: var(--road); border-top: 1.5px solid var(--line); border-bottom: 1.5px solid var(--line)"></span><span class="ab" style="left: 0; right: 0; top: 44px; border-top: 2px dashed var(--nh)"></span><span class="ab" style="left: 14px; top: 34px; color: #2A2100; background: #FFD43B; border-radius: 50%; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; animation: go 3s ease-in-out infinite alternate">[[cab i15]]</span><span class="ab tag" style="left: 14px; top: 7px; background: var(--card)">45 min</span><span class="ab tag warn" style="right: 14px; top: 7px">[[warn i15]] 2 h 30 min</span><span class="ab" style="right: 14px; width: 104px; top: 60px; height: 4px; border-radius: 4px; background: var(--warn)"></span><span class="ab" style="left: 14px; width: 32px; top: 60px; height: 4px; border-radius: 4px; background: var(--good)"></span>')
def bar(y,w,img,t): return '<span class="pic" style="left: 12px; top: %dpx; width: %dpx; height: 18px; border-radius: 6px"><img src="img/%s.jpg" alt=""></span><span class="ab t" style="left: %dpx; top: %dpx; line-height: 18px">%s</span>'%(y,w,img,w+22,y,t)
R7=dr(bar(8,46,'bomjesus','Church, 45 min')+bar(30,78,'cabo','Fort, 1 h 15 min')+bar(52,124,'butterfly','Boat beach, 2 h'))
R8=dr('<span class="ab f num" style="inset: 0; display: flex; align-items: center; justify-content: center; gap: 14px"><span style="font-size: 27px; color: var(--sub); text-decoration: line-through; text-decoration-color: var(--bad); text-decoration-thickness: 3px">9:13</span><span style="color: var(--sub)">[[next]]</span><span style="font-size: 42px; line-height: 1; color: var(--pk)">9:15</span></span>')
R9=dr(svg('<rect x="0" y="-10" width="172" height="100" fill="#32356F"></rect><rect x="172" y="-10" width="80" height="100" fill="#23264F"></rect><rect x="16" y="22" width="52" height="34" rx="9" fill="#fff" fill-opacity=".92"></rect><rect x="76" y="22" width="40" height="34" rx="9" fill="#fff" fill-opacity=".92"></rect><rect x="130" y="25" width="28" height="28" rx="9" fill="#FFD43B"></rect><g transform="translate(135 30) scale(.75)"><path d="%s" fill="none" stroke="#2A2100" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></g><path d="M172 6v66" stroke="#fff" stroke-width="2.500" stroke-linecap="round"></path><text x="180" y="35" class="t" fill="#fff">midnight</text><text x="180" y="51" class="t" fill="#C9CBF0">all sleep</text>'%ICON['bed']),'','background: #23264F')
R10=dr('<span class="pic" style="left: 12px; width: 62px; top: 14px; bottom: 14px"><img src="img/cabo.jpg" alt=""></span><span class="ab" style="left: 84px; right: 84px; top: 14px; bottom: 14px; border-radius: 11px; border: 2px dashed var(--sub); box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12.5px; color: var(--ink)">20 min free</span><span class="pic" style="right: 12px; width: 62px; top: 14px; bottom: 14px"><img src="img/agonda.jpg" alt=""></span>')
def cal(d,w,c,inner='',bg='var(--card)',fg='var(--ink)'): return '<span style="flex: 1; min-width: 0; background: %s; color: %s; border-radius: 9px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px"><span class="t" style="font-weight: 600">%s</span><b class="f" style="font-size: 18px; line-height: 1">%d</b><span style="height: 17px; display: flex">%s</span></span>'%(bg,fg,w,d,inner)
R11=dr('<span class="ab" style="inset: 8px 8px; display: flex; gap: 5px">'+cal(25,'Mon',3,ic('lock','i15'),'var(--bads)','var(--bad)')+cal(26,'Tue',4,'<svg class="ic i15" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10l-1 7a4 4 0 0 1-8 0zM12 15v5M8.500 20h7M4 3l16 18"></path></svg>','var(--warns)','var(--warn)')+cal(27,'Wed',5,ic('market','i15'),'var(--goods)','var(--good)')+cal(28,'Thu',6,ic('check','i15'))+'</span>')
R12=dr('<span class="ab" style="left: 12px; right: 12px; top: 53px; height: 2px; background: var(--line)"></span><span class="ab" style="left: 82px; top: 14px; width: 62px; animation: nudge 5s ease-in-out infinite"><span style="display: block; height: 34px; border-radius: 9px; overflow: hidden; box-shadow: 0 0 0 2px var(--card)"><img class="ph" src="img/garden.jpg" alt=""></span></span><span class="ab" style="left: 12px; top: 12px; width: 62px; z-index: 2; animation: lift 5s ease-in-out infinite"><span style="display: block; height: 38px; border-radius: 9px; overflow: hidden; box-shadow: 0 0 0 2.5px var(--d1),0 8px 16px rgba(4,24,22,.3)"><img class="ph" src="img/agonda.jpg" alt=""></span></span><span class="ab t num" style="left: 12px; width: 62px; text-align: center; top: 57px">4:50</span><span class="ab t num" style="left: 82px; width: 62px; text-align: center; top: 57px">7:00</span><span class="ab tag" style="right: 12px; top: 22px; background: var(--ink); color: var(--bg); padding: 6px 12px; font-size: 12.5px">[[undo i15]] Undo</span>')
rules=''.join([rule(R1,'One area a day','Six days, six patches of coast. No criss-crossing Goa.'),rule(R2,'Bed to bed','Starts where you woke up, ends where you sleep.'),rule(R3,'Meals at meal times','And a real place to eat, not just the word “lunch”.'),rule(R4,'Sunset is saved first','Everything else moves around it.'),
rule(R5,'There while it is open','With enough time left to see it properly.'),rule(R6,'Every drive is shown','A long one gets a warning, so you can say no.'),rule(R7,'The time each place needs','Not a flat 90 minutes for everything.'),rule(R8,'Round times','Nobody has ever left a hotel at 9:13.'),
rule(R9,'Never past midnight','A late night does not leak into the next morning.'),rule(R10,'Room to do nothing','Space is left free on purpose. Fill it or don’t.'),rule(R11,'Closed days are checked','Weekly closures, festivals and dry days too.'),rule(R12,'Drag anything','The day re-times itself. One tap undoes it.')])
# ---------- key
def kb(bl): 
    P=lambda h:(h-7)/18*100
    return '<div class="kb msky">'+''.join('<i class="%s" style="left: %.1f%%; width: %.1f%%"></i>'%(x[2] if len(x)>2 else '',P(x[0]),(x[1]-x[0])/18*100) for x in bl)+'</div>'
sat=[(9,9.75),(10.25,12.25),(12.75,14),(14.75,16),(16.83,18.67),(19,20.5),(20.58,21.83),(22,23)]
sun=[(9,9.75),(10.75,11.75),(12.33,13.83),(14,15.75),(16.08,17.33),(17.5,18.8),(19,21),(21.25,22.5)]
thu=[(9,10),(10.75,11.5),(11.6,12.1),(12.45,13.35),(13.42,14.67),(14.75,15.42)]
def kr(t,c,bl,p,first=False): return '<div class="kr"%s><span class="tag %s" style="font-size: 12.5px">%s</span>%s<p class="sub" style="color: var(--ink)">%s</p></div>'%(' style="border-top: 0; padding-top: 4px"' if first else '',c,t,kb(bl),p)
key='<div class="key">'+kr('Easy','good',[(10,11),(13,14.25),(17,18.7)],'Three or four stops and a long lunch.',1)+kr('Comfortable','good',thu,'Room to linger, like Thursday 28.')+kr('Full','warn',sat,'Busy, but it all works, like Saturday 23.')+kr('Too much','bad',sun,'Like Sunday 24. Too many stops, so you are told which one to drop.')+kr('Needs a fix','bad',[(9,9.75),(10.5,12),(12.75,14),(17.6,18.8,'x'),(19.2,20.7)],'Something is shut when you arrive, or you miss the sunset. One tap fixes it.')+'</div>'
html='''<div class="app board {{ themeClass }}" style="height: @@Hpx; padding: 30px 0 0">
<div style="padding: 0 32px; display: flex; align-items: flex-end; justify-content: space-between; gap: 40px"><h1 class="h" style="font-size: 52px; line-height: 1">How a day gets planned</h1><p style="font-size: 15px; color: var(--sub); max-width: 560px; text-align: right; text-wrap: balance">Two real plans on the same clock, 6 am to 2 am. The colours are the sky. The blocks are where you would be.</p></div>
<div style="position: relative; height: 46px; margin-top: 12px">'''+arc+'''</div>
<div style="position: relative">'''+before+axis+after+'''<span style="position: absolute; left: 893px; top: 0; height: 124px; width: 2px; background: rgba(255,255,255,.85)"></span></div>'''+cos+'''
<div style="display: grid; grid-template-columns: minmax(0,1fr) 284px; gap: 32px; padding: 0 32px; margin-top: 18px">
<div><h2 class="h" style="font-size: 27px">The rules behind every day</h2><div style="display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 16px 20px; margin-top: 10px">'''+rules+'''</div></div>
<div style="background: var(--card); border: 1px solid var(--line); border-radius: var(--rad); padding: 14px 18px 6px; box-sizing: border-box"><h2 class="h" style="font-size: 21px; margin-bottom: 8px">What the labels mean</h2>'''+key+'''</div>
</div>
</div>'''
H=1100
write('PlanRules','How a day gets planned',W,H,css,html.replace('@@H',str(H)),'''class Component extends DCLogic {
  renderVals() { return { themeClass: 't-' + ((this.state && this.state.scheme) || (this.props || {}).scheme || 'pop') }; }
}''')
