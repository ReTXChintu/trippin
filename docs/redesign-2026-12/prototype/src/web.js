/* the web app keeps the phone's data, planner and actions, and adds the time grid and the big maps */
const GPX=46,GTOP=480,gy=m=>Math.round((m-GTOP)/60*GPX);
class Component extends Phone{
 constructor(p){super(p);Object.assign(this.state,{scr:'trip',gd:null});this.per=6;}
 grab(id){return e=>{if(e.button)return;const d=this.dayOf(id);this.g={id,x:e.clientX,y:e.clientY,on:false,pin:d&&d.pin.includes(id)};};}
 gmove(e){const g=this.g;if(!g||!this.root)return;if(!g.on){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<6)return;if(g.pin){this.g=null;this.moved=true;setTimeout(()=>{this.moved=false;},50);return this.say_(g.id==='move'?'The cab is booked, so this stays put':PL[g.id].n+' is pinned. Open it to unpin');}g.on=true;}
  const R=this.root.getBoundingClientRect(),k=R.width/this.root.offsetWidth||1;let n=null,idx=0,out=false;
  this.root.querySelectorAll('[data-col]').forEach(c=>{const r=c.getBoundingClientRect();if(e.clientX>=r.left-4&&e.clientX<=r.right+4&&e.clientY>r.top-90&&e.clientY<r.bottom+20){n=+c.getAttribute('data-col');const m=GTOP+(e.clientY-r.top)/k/GPX*60;const d=this.state.days[n-1],it=d.items.filter(x=>x!==g.id);const w=walk({...d,items:it},this.state.dur);idx=w.rows.filter(q=>(q.arr+q.dep)/2<m).length;if(d.items[0]==='move')idx=Math.max(1,idx);if(n===6)idx=Math.min(it.length-1,idx);}});
  const o=this.root.querySelector('[data-out]');if(o){const r=o.getBoundingClientRect();out=e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top;}
  this.setState({gd:{id:g.id,x:(e.clientX-R.left)/k+14,y:(e.clientY-R.top)/k+10,n,idx,out}});}
 gup(){const g=this.g;this.g=null;if(!g)return;const d=this.state.gd;if(!g.on)return;this.moved=true;setTimeout(()=>{this.moved=false;},50);this.setState({gd:null});if(!d)return;const from=this.dayOf(g.id);if(d.n){const cur=from&&from.n===d.n?from.items.indexOf(g.id):-1;if(cur!==d.idx)this.place(g.id,d.n,d.idx);}else if(d.out&&from)this.out(g.id);}
 renderVals(){
  const s=this.state,v=super.renderVals(),set=o=>this.setState(o);const r1=x=>Math.round(x*100)/100;const gd=s.gd;
  Object.assign(v,{setRoot:this.rr||(this.rr=e=>{this.root=e;}),gMove:e=>{if(this.g)this.gmove(e);},gUp:()=>this.gup(),notTrip:s.scr!=='trip',newTrip:()=>set({scr:'new',nstep:1,bstep:0}),
   wTabs:v.tripNav.map(t=>({...t,w:'tnb'+(t.cls.includes(' on')?' on':'')})),wNav:v.mainNav.filter(t=>t.l!=='New trip'&&t.l!=='Me').map(t=>({...t,w:'tnb'+(t.cls.includes(' on')?' on':'')}))});
  v.dayTabs=v.dayTabs.map(t=>({...t,wcls:t.cls+' wdt'}));
  /* while something is dragged, the day under the pointer is planned again with it inside */
  const pd=s.days.map(d=>{if(!gd)return d;let it=d.items;if(gd.n||gd.out)it=it.filter(x=>x!==gd.id);if(gd.n===d.n){it=it.slice();it.splice(gd.idx,0,gd.id);}return{...d,items:it};});const W=pd.map(d=>walk(d,s.dur));
  v.gH=gy(1470);v.sunY=gy(SUN);v.sunT=gy(SUN)-11;v.hours=[9,11,13,15,17,20,22].map(h=>({y:gy(h*60),l:(h%12||12)+(h<12?' am':' pm')}));
  v.gCols=pd.map((d,k)=>{const w=W[k];const blocks=[],hops=[];w.rows.forEach((r,i)=>{const y=gy(r.arr)+1,h=Math.max(24,gy(r.dep)-gy(r.arr)-2);const big=h>=43&&!!IMG(r.id);const bad=r.w.some(x=>x.lv>1);const g=gd&&gd.id===r.id;
     blocks.push({cls:'bk'+(big?' pic':'')+(g?' ghosted':'')+(bad?' badb':''),y,h,pic:big,plain:!big,img:IMG(r.id),t:r.p.n,sub:h>=44?tm(r.arr)+(h>=70?', '+du(r.d):''):'',clamp:'display: -webkit-box; -webkit-line-clamp: '+(h>=62?2:1)+'; -webkit-box-orient: vertical; overflow: hidden',al:r.p.n+', '+span(r.arr,r.dep)+(bad?'. '+r.w.find(x=>x.lv>1).t:''),down:this.grab(r.id),key:()=>{if(!this.moved)set({sheet:{t:'stop',id:r.id}});}});
     if(i&&r.h.min>=25){const pe=gy(w.rows[i-1].dep),gap=gy(r.arr)-pe;if(gap>=15)hops.push({y:pe,h:gap,ic:r.id==='butterfly'||r.from==='butterfly'?I.boat:I.cab,t:r.h.min<60?r.h.min+' min':du(r.h.min).replace(' min','')});}});
    return{n:d.n,d:d.d,wd:d.wd,t:d.t,s:du(w.drive)+' travel, home '+tm(w.end),pace:w.pace,tag:'tag '+TONE[w.pace],hcls:'dh d'+d.n,ccls:'colm d'+d.n+(gd&&gd.n===d.n?' over':''),open:()=>this.view(d.n),blocks,hops};});
  v.gRoutes=pd.map(d=>({cls:'d'+d.n,d:dayRoads(d).map(r=>r.d).join('')||'M0 0'}));
  const c={s:.58,tx:92,ty:-68},AN={4:'mandrem',3:'vagator',5:'sinq',6:'fontainhas',2:'betal',1:'agonda'},LY={4:12,3:54,5:96,6:138,2:222,1:336};
  v.gPins=pd.map(d=>{const q=onScreen(AN[d.n],c),y=LY[d.n];return{n:d.n,cls:'d'+d.n,y,cy:y+18,ty:y+22.5,t:d.area.replace(' side',''),line:'M124 '+(y+18)+'L'+r1(q[0]-4)+' '+r1(q[1]),tap:()=>this.view(d.n)};});
  v.ideas=s.shelf.map((id,i)=>({...v.shelf[i],down:e=>{if(e.target.closest&&e.target.closest('button'))return;this.grab(id)(e);}})).slice(0,6);v.outL=gd&&gd.out?'3px dashed var(--bad)':'0 solid transparent';v.outT=gd&&this.dayOf(gd.id)?'Drop here to take it out':'Drag one onto a day';
  if(gd){let t='Drop it on a day',col='var(--sub)';if(gd.n){const w=W[gd.n-1],r=w.rows.find(x=>x.id===gd.id),b=r.w.find(x=>x.lv>1),w0=walk({...s.days[gd.n-1],items:s.days[gd.n-1].items.filter(x=>x!==gd.id)},s.dur),add=w.drive-w0.drive;t=b?b.t.split('. ')[0]:tm(r.arr)+(add>0?', +'+add+' min drive':', no extra drive');col=b?'var(--bad)':'var(--good)';}else if(gd.out){t='Back to ideas';col='var(--bad)';}v.gh={x:gd.x,y:gd.y,img:IMG(gd.id),t:PL[gd.id].n,s:t,c:col};v.ghc='ghost d'+(gd.n||0);}else{v.gh=null;v.ghc='';}
  /* the big day map */
  const k=Math.max(0,s.view-1),D=s.days[k],DW=walk(D,s.dur);v.day={...v.day,full:D.full};const ids=DW.rows.filter(r=>r.p.k!=='move').map(r=>r.id);const u=used(s.days);
  const near=nearby(ids[Math.floor(ids.length/2)],null,['beach','fort','sight','eat','night'],u,20).map(x=>({id:x.id,f:fits(x.id,[D],s.dur)[0]})).filter(x=>x.f.add<=30&&x.f.verdict!=='no'&&IMG(x.id)).slice(0,3);
  v.near=near.map(({id,f})=>({img:IMG(id),t:PL[id].n,s:tm(f.arr)+(f.add>0?', +'+f.add+' min drive':', no extra drive'),al:'Add '+PL[id].n,add:()=>this.place(id,D.n,f.i),open:()=>set({sheet:{t:'stop',id}})}));v.nearB=near.length?134:12;
  const wc=camera(D.n===3?ids.concat('kens'):ids.concat(D.from,D.to==='mopa'?[]:D.to),800,800,{l:90,r:150,t:70,b:near.length?170:70,max:16});v.wc={s:r1(wc.s),tx:r1(wc.tx),ty:r1(wc.ty)};v.ws={road:r1(4/wc.s),nh:r1(6/wc.s),rt:r1(7/wc.s),c1:r1(13/wc.s),c2:r1(9/wc.s),c3:r1(3/wc.s)};
  v.wRt='rt'+(s.view%2?'':' rtb');v.wPath=dayRoads(D).map(r=>r.d).join('')||'M0 0';const sp=spread(ids.map(i=>onScreen(i,wc)),36);const hv=s.hov&&ids.includes(s.hov)?s.hov:null;
  const box=[];const labOk={};ids.map((id,i)=>i).sort((a,b)=>(PL[ids[b]].h?2:0)+(PL[ids[b]].sun?3:0)-(PL[ids[a]].h?2:0)-(PL[ids[a]].sun?3:0)).forEach(i=>{const id=ids[i],w=PL[id].n.length*7.1+46,x=sp[i][0],y=sp[i][1];const hit=box.some(b=>x<b[2]&&x+w>b[0]&&y-19<b[3]&&y+19>b[1])||sp.some((q,j)=>j!==i&&q[0]>x-10&&q[0]<x+w+14&&Math.abs(q[1]-y)<33);if(!hit&&x+w<790){labOk[id]=1;box.push([x,y-19,x+w,y+19]);}});
  v.wPins=ids.map((id,i)=>{const t=PL[id].n,wd=t.length*7.1+30;const on=hv===id;return{n:i+1,x:r1(sp[i][0]),y:r1(sp[i][1]),k:on?1.18:1,t,lab:'M0 -16H'+wd.toFixed(0)+'a16 16 0 0 1 0 32H0z',lo:on||(!hv&&labOk[id])?1:0,tap:()=>set({sheet:{t:'stop',id}})};});if(hv)v.wPins.sort((a,b)=>a.k-b.k);
  v.rows=v.rows.map(r=>r.isStop?{...r,why:PL[r.id].why,hov:()=>{if(this.state.hov!==r.id)set({hov:r.id});}}:r);
  v.nStops=W.reduce((a,w)=>a+w.visits,0);v.nSun=s.days.filter(d=>d.items.some(i=>PL[i].sun)).length;
  return v;}
}
