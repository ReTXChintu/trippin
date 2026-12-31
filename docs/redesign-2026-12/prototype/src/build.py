# joins the source parts into one board: python build.py Main
import sys,re,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
R=lambda f:open(f,encoding='utf8').read()
name=sys.argv[1] if len(sys.argv)>1 else 'Main'
C={'Main':('Trippin phone app',390,844,'main'),'Web':('Trippin web app',1440,1000,'web')}[name]
fonts='https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Sora:wght@600;700;800&display=swap'
css=R('style.css')+(R('web.css') if name=='Web' else '')
props='{"scheme":{"editor":"enum","options":["pop","night","clean"],"default":"pop"},"$preview":{"width":%d,"height":%d}}'%(C[1],C[2])
html=R(C[3]+'.html').replace('@@REST@@',R('rest.html')).replace('@@SHEETS@@',R('rest.html')[R('rest.html').index('<!-- NEW TRIP -->'):]).replace('@@ME@@',R('rest.html')[R('rest.html').index('<!-- PASSPORT -->'):R('rest.html').index('<sc-if value="{{ appNav }}"')])
html=re.sub(r'\[\[=([\w.$]+)(?: ([\w ]+))?\]\]',lambda m:'<svg class="ic %s" viewBox="0 0 24 24" aria-hidden="true"><path d="{{ %s }}"></path></svg>'%(m[2] or '',m[1]),html)
html=re.sub(r'\[\[(\w+)(?: ([\w ]+))?\]\]',lambda m:'<svg class="ic %s" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"></path></svg>'%(m[2] or '',ICON[m[1]]) ,html) if not globals().update(ICON=dict(re.findall(r"^(\w+): *'([^']+)'",R('icons.js'),re.M))) else html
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
%s</style>
</helmet>
%s
</x-dc>
<script type="text/x-dc" data-dc-script data-props='%s'>
%s
%s
%s
%s
</script>
</body>
</html>
'''%(C[0],fonts.replace('&','&amp;') if 0 else fonts,css,html,props,R('geo.js'),R('plan.js'),R('icons.js'),(R('main.js').replace('class Component extends DCLogic','class Phone extends DCLogic')+R('web.js')) if name=='Web' else R('main.js'))
open('../project/%s.dc.html'%name,'w',encoding='utf8',newline='\n').write(out);print(name,len(out))
