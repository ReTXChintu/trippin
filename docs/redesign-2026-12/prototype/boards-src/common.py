import re,json,os
HERE=os.path.dirname(os.path.abspath(__file__));SRC=os.path.join(HERE,'..','redesign','trippin','src');OUT=os.path.join(HERE,'..','redesign','trippin','project')
R=lambda f:open(f,encoding='utf8').read()
ICON=dict(re.findall(r"^(\w+): *'([^']+)'",R(SRC+'/icons.js'),re.M))
g=R(SRC+'/geo.js')
def js(n): return re.search(r'const '+n+r'=(\{.*?\}|".*?");',g,re.S).group(1)
XY=json.loads(js('XY'));ROAD=json.loads(js('ROAD'));LAND=json.loads(js('LAND'));WATER=json.loads(js('WATER'));NH=json.loads(js('NH'))
EAST='M517 -300H2400V1500H900L640 1050 517 890z'
def pts(a,b):
    f=ROAD.get(a+'>'+b);rev=False
    if not f: f=ROAD.get(b+'>'+a);rev=True
    if not f: return [XY[a],XY[b]]
    n=[float(x) for x in f.split()];p=[[n[i],n[i+1]] for i in range(0,len(n),2)]
    return p[::-1] if rev else p
def path(ids,skip=1):
    o=[]
    for a,b in zip(ids,ids[1:]):
        p=pts(a,b);p=[q for i,q in enumerate(p) if i%skip==0 or i==len(p)-1];o+=p
    return 'M'+'L'.join('%g %g'%(round(x,1),round(y,1)) for x,y in o)
DAYS=[['apricot','zest','butterfly','dropadi','cabo','agonda','kopi','bobby','duck','apricot'],['apricot','little','braganza','martins','betal','benaulim','pedros','deck','joecons','apricot'],['kens','baba','chapora','vagator','mango','makims','kens'],['kens','mojigao','morjim','nu','mandrem','lake','arambol','fellini','twice','kens'],['kens','artjuna','flea','anand','aguada','sinq','mikey','pablos','kens'],['kens','bomjesus','secath','fontainhas','viva','joseph']]
def ic(name,cls=''): return '<svg class="ic %s" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"></path></svg>'%(cls,ICON[name])
def icons(h): return re.sub(r'\[\[(\w+)(?: ([\w ]+))?\]\]',lambda m:ic(m[1],m[2] or ''),h)
SKY='linear-gradient(90deg,#F9B79B 0,#FFDF9E 5.7%,#D2F0EE 17%,#A6E1EE 30%,#A9DFEA 46%,#FFD59A 56%,#FF9A6B 62%,#A273AE 66.5%,#4B4C90 71%,#32356F 80%,#23264F 100%)'
FONTS='https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Sora:wght@600;700;800&display=swap'
def write(name,title,w,h,css,html,script,flex=False):
    base=R(SRC+'/style.css')
    props='{"scheme":{"editor":"enum","options":["pop","night","clean"],"default":"pop"},"$preview":{"width":%d,"height":%d}}'%(w,h)
    out='''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="%s" rel="stylesheet">
<style>
%s
%s
@media (prefers-reduced-motion:reduce){.app *{animation:none!important;transition:none!important}}
</style>
</helmet>
%s
</x-dc>
<script type="text/x-dc" data-dc-script data-props='%s'>
%s
</script>
</body>
</html>
'''%(title,FONTS,base,css,icons(html),props,script)
    assert '\u2014' not in out and '\u2013' not in out
    open(OUT+'/%s.dc.html'%name,'w',encoding='utf8',newline='\n').write(out);print(name,len(out))
