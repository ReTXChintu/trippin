/* ---- the trip: real places from the saved Goa plan. area = how days are built. */
const SUN=18*60+25, RISE=7*60+8;
const PL={
apricot:{n:'Apricot Homestays',k:'stay',area:'Palolem'},
kens:{n:'Kensington Square',k:'stay',area:'Siolim'},
mopa:{n:'Mopa airport',k:'move',area:'Mopa'},
zest:{n:'Zest',at:'Patnem',k:'eat',m:'Breakfast',area:'Palolem side',o:480,c:1320,dur:45,cost:500,r:'4.6',img:'bowl',l:'Smoothie bowls and good coffee on the Patnem beach road.',why:'A calm start, five minutes from the boats.'},
butterfly:{n:'Butterfly Beach',at:'by boat from Palolem',k:'beach',area:'Palolem side',dur:120,cost:800,after:615,h:'Worth it',img:'butterfly',l:'A cove you can only reach by boat. Dolphins on the way, most mornings.',why:'The sea is calmest before noon, and dolphins are about.',tip:'Agree the price and the return time before you get in. A shared seat is about ₹600 to ₹1,000.',best:'Morning'},
dropadi:{n:'Dropadi',at:'Palolem beach',k:'eat',m:'Lunch',area:'Palolem side',o:720,c:1350,after:735,dur:75,cost:900,r:'4.0',img:'thali',l:'Fresh catch and fish curry rice, feet in the sand.',why:'You step off the boat almost next door.'},
cabo:{n:'Cabo de Rama Fort',k:'fort',area:'Palolem side',o:570,c:1050,dur:75,cost:0,h:'Hidden gem',img:'cabo',l:'Clifftop Portuguese fort with the sea on three sides.',why:'It shuts at 5:30 pm, and the midday heat is gone by now.',tip:'Walk the ramparts, then the small chapel inside.',best:'Late afternoon'},
agonda:{n:'Agonda Beach',k:'beach',sun:1,area:'Palolem side',dur:75,cost:200,after:1010,h:'Hidden gem',img:'agonda',l:'Long, quiet, and half as busy as Palolem.',why:'The sun sets straight into the water here at 6:25 pm.',best:'Sunset'},
kopi:{n:'Kopi Desa',at:'Agonda',k:'eat',m:'Dinner',area:'Palolem side',o:540,c:1380,after:1140,dur:90,cost:1200,r:'4.3',img:'garden',l:'Garden tables, Goan and Asian food, good cocktails.',why:'Three minutes from the beach.'},
bobby:{n:"Bobby's Bar",at:'Agonda',k:'night',area:'Palolem side',o:1080,c:1500,dur:75,cost:500,r:'4.9',h:'Hidden gem',img:'bar',l:'Tiny, friendly local bar opposite St Anne’s Church.',why:'One minute from dinner. No cover charge.'},
duck:{n:'Duck n Chill',at:'north Agonda',k:'night',area:'Palolem side',dur:60,cost:400,img:'agonda',l:'Beach bar, with live music or a fire show most nights.',why:'End the night on the sand.',tip:'Ask the bar to call your cab. Few run late in Agonda.'},
little:{n:'Little World',at:'Palolem',k:'eat',m:'Breakfast',area:'Colva side',dur:45,cost:400,r:'4.5',img:'croissant',l:'Eggs, pancakes and coffee on the main road.',why:'On your way out. Chandor is an hour away.'},
braganza:{n:'Menezes Braganza House',at:'Chandor',k:'sight',area:'Colva side',o:540,c:1020,dur:60,cost:300,h:'Hidden gem',img:'mansion',l:'A 17th century mansion. The family still lives in it and shows you round.',why:'It is on the way north, before lunch.',tip:'The two wings are separate. Each asks ₹200 to ₹300.'},
martins:{n:'Martin’s Corner',at:'Betalbatim',k:'eat',m:'Lunch',area:'Colva side',o:690,c:960,after:735,dur:90,cost:1200,r:'4.4',img:'pomfret2',l:'Crab xec xec, prawn balchão, and bebinca to finish.',why:'25,000 reviews can’t all be wrong.',tip:'Sunday lunch is packed. Call ahead.'},
betal:{n:'Betalbatim Beach',k:'beach',area:'Colva side',dur:105,cost:0,img:'morjim',l:'Wide, clean and very quiet. Good for a nap.',why:'Five minutes from lunch.'},
benaulim:{n:'Benaulim Beach',k:'beach',area:'Colva side',dur:75,cost:0,img:'boats',l:'A fishing village beach, calmer than Colva.',why:'Boats go out from here if you missed the dolphins.'},
pedros:{n:'Pedro’s',at:'Benaulim',k:'night',sun:1,area:'Colva side',o:570,c:1500,after:1050,dur:75,cost:400,r:'4.1',img:'agonda',l:'An old bar right on the sand. Order a feni cocktail.',why:'Front row seat for the 6:25 pm sunset.',best:'Sunset'},
deck:{n:'The Southern Deck',at:'Benaulim',k:'eat',m:'Dinner',area:'Colva side',o:510,c:1500,after:1140,dur:120,cost:1400,r:'4.4',img:'bebinca',l:'Beach bar and bistro, with live music many nights.',why:'Next door to Pedro’s.'},
joecons:{n:'Joecons Beach Shack',at:'Benaulim',k:'night',area:'Colva side',dur:75,cost:400,r:'4.2',h:'Hidden gem',img:'shack',l:'Family-run, at the quiet end of the beach.',why:'One for the road.',tip:'Book the cab back before dinner. It takes about an hour.'},
move:{n:'Cab north to Siolim',k:'move',area:'On the road',dur:150,cost:3400,l:'Palolem to Siolim by cab. ₹3,000 to ₹3,800.',why:'Check out, bags in the cab, roads are quiet before ten.'},
baba:{n:'Baba Au Rhum',at:'Anjuna',k:'eat',m:'Lunch',area:'Anjuna side',o:540,c:1020,after:735,dur:75,cost:900,r:'4.4',img:'croissant',l:'French bakery café in the back lanes. Great croissants.',why:'Straight from the cab to a long lunch.'},
chapora:{n:'Chapora Fort',k:'fort',area:'Anjuna side',o:600,c:1020,after:940,dur:60,cost:0,h:'Worth it',img:'chapora',l:'The Dil Chahta Hai fort. Ten minutes uphill from the car park.',why:'Cooler after four, and it shuts at 5 pm.',tip:'Wear proper shoes. The path is loose stone.',best:'Late afternoon'},
vagator:{n:'Vagator cliffs',k:'beach',sun:1,area:'Anjuna side',after:1035,dur:85,cost:200,img:'vagator',l:'Watch the sun go down from the red cliffs.',why:'Six minutes from the fort. The Ozran side is quieter.',best:'Sunset'},
mango:{n:'Mango Tree',at:'Vagator',k:'eat',m:'Dinner',area:'Anjuna side',after:1140,dur:105,cost:900,r:'4.2',img:'thali',l:'Goan and Indian food, cheap beer, full of regulars.',why:'Four minutes from the cliffs.'},
makims:{n:'Makim’s Kitchen',at:'Anjuna',k:'night',area:'Anjuna side',c:1470,dur:120,cost:600,r:'4.8',img:'bar',l:'Small and cosy, with live music downstairs.',why:'On your way home.'},
mojigao:{n:'Mojigao',at:'Assagao',k:'eat',m:'Breakfast',area:'Arambol side',o:420,c:1350,dur:60,cost:500,r:'4.5',img:'breakfast',l:'Leafy garden café with a Goan breakfast.',why:'A slow start to the beach day.'},
morjim:{n:'Morjim Beach',k:'beach',area:'Arambol side',dur:75,cost:0,img:'mouth',l:'Wide and quiet. Olive Ridley turtles nest here.',why:'Calm even on a holiday.',tip:'Keep away from the fenced nests.'},
nu:{n:'Café Nu',at:'Mandrem',k:'eat',m:'Lunch',area:'Arambol side',o:720,c:960,after:735,dur:75,cost:900,r:'4.6',img:'pomfret',l:'Family café. Fresh seafood and homemade pasta.',why:'Lunch ends at 4 pm.'},
mandrem:{n:'Mandrem Beach',k:'beach',area:'Arambol side',dur:105,cost:200,img:'palms',l:'Swim, take a sunbed, sleep.',why:'Three minutes from lunch.'},
lake:{n:'Sweet Water Lake',at:'Arambol',k:'sight',area:'Arambol side',after:960,dur:75,cost:0,img:'lake',l:'A freshwater lake just behind the beach.',why:'Fifteen minutes over the rocks, and shady by four.'},
arambol:{n:'Arambol drum circle',k:'beach',sun:1,area:'Arambol side',after:1050,dur:75,cost:0,h:'Worth it',img:'arambolsun',l:'Drums, fire jugglers and the sunset, on the sand.',why:'It starts as the sun goes down.',best:'Sunset'},
fellini:{n:'Fellini',at:'Arambol',k:'eat',m:'Dinner',area:'Arambol side',o:1110,c:1380,after:1140,dur:75,cost:700,r:'4.4',img:'pizza',l:'Wood-fired pizza everyone in Arambol agrees on.',why:'Fills up by eight, so you go at seven.'},
twice:{n:'Twice In Nature',at:'Arambol',k:'night',dry:1,area:'Arambol side',o:1080,c:1500,dur:120,cost:400,r:'4.3',img:'garden',l:'Open air, live music, no cover charge.',why:'Two minutes from the pizza.'},
artjuna:{n:'Artjuna Café',at:'Anjuna',k:'eat',m:'Breakfast',area:'Candolim side',o:420,c:1350,dur:60,cost:600,r:'4.2',img:'shakshuka',l:'Shakshuka and Middle Eastern plates in a garden.',why:'Five minutes from the market.'},
flea:{n:'Anjuna Flea Market',k:'market',only:3,area:'Candolim side',o:540,c:1080,dur:150,cost:1000,img:'flea',l:'Wednesdays only. Go before the heat and the crowds.',why:'It only runs on Wednesday, so it is pinned to this day.',tip:'Start at about half the asking price. Carry cash.',best:'Morning'},
anand:{n:'Anand Sea Food',at:'Anjuna',k:'eat',m:'Lunch',area:'Candolim side',o:750,c:990,after:735,dur:75,cost:800,r:'4.2',img:'pomfret2',l:'No-frills. Kingfish or pomfret rava fry, prawn thali.',why:'Expect a short queue.'},
aguada:{n:'Fort Aguada',k:'fort',area:'Candolim side',o:570,c:1080,after:925,dur:75,cost:50,img:'aguada',l:'17th century fort and lighthouse above Sinquerim.',why:'Busy at midday, much nicer now.',best:'Late afternoon'},
sinq:{n:'Sinquerim Beach',k:'beach',sun:1,area:'Candolim side',after:1020,dur:85,cost:0,img:'rocks',l:'Right below the fort, at the quiet end of the strip.',why:'Nine minutes from the fort, in time for 6:25 pm.',best:'Sunset'},
mikey:{n:'Mikey’s Place',at:'Candolim',k:'eat',m:'Dinner',area:'Candolim side',o:720,c:1560,after:1140,dur:105,cost:1000,r:'4.8',img:'shack',l:'Friendly, cheap beer, seafood and music.',why:'Skip the Baga strip next door. It is crowded and pricey.'},
pablos:{n:'Pablos',at:'Assagao',k:'night',shut:1,area:'Candolim side',o:1020,c:1500,dur:120,cost:700,r:'4.6',img:'bar',l:'Neighbourhood bar with a skate bowl and local gin.',why:'Halfway home.'},
bhome:{n:'Breakfast and check out',k:'eat',m:'Breakfast',xy:'kens',area:'Panjim side',dur:60,cost:400,img:'breakfast',l:'Bags go in the cab for the day.',why:'One cab covers Old Goa, Panjim and the airport.'},
bomjesus:{n:'Basilica of Bom Jesus',at:'Old Goa',k:'sight',area:'Panjim side',o:540,c:1020,dur:45,cost:0,h:'Worth it',img:'bomjesus',l:'UNESCO site, and the tomb of St Francis Xavier.',why:'Quiet before the tour buses.',tip:'Cover your shoulders and knees.'},
secath:{n:'Sé Cathedral',at:'Old Goa',k:'sight',area:'Panjim side',o:540,c:1020,dur:30,cost:0,img:'secath',l:'One of Asia’s largest churches, home of the Golden Bell.',why:'Just across the lawn.'},
fontainhas:{n:'Fontainhas walk',at:'Panjim',k:'sight',area:'Panjim side',dur:55,cost:0,h:'Worth it',img:'fontainhas',l:'Painted Portuguese lanes. Start at the church steps.',why:'Twenty minutes from Old Goa.'},
viva:{n:'Viva Panjim',at:'Fontainhas',k:'eat',m:'Lunch',area:'Panjim side',o:720,c:1380,after:735,dur:75,cost:700,r:'4.3',img:'thali',l:'Home-style Goan food in an old house. Try the xacuti.',why:'Two minutes from the walk.'},
joseph:{n:'Joseph Bar',at:'Fontainhas',k:'night',after:720,area:'Panjim side',o:720,c:1380,dur:40,cost:300,img:'bar',l:'A tiny tavern. One last feni.',why:'Three minutes away.'},
air:{n:'Head to the airport',k:'move',xy:'joseph',area:'Panjim side',after:930,dur:15,cost:0,l:'Mopa is about 1 h 15 min away, Dabolim about 40 min.',why:'Set this once your ticket is in.'},
/* not in the plan yet */
ashwem:{n:'Ashwem Beach',k:'beach',area:'Arambol side',dur:75,cost:0,img:'palms',l:'White sand between Morjim and Mandrem.',why:'You drive right past it.'},
reis:{n:'Reis Magos Fort',k:'fort',area:'Candolim side',o:570,c:1050,dur:60,cost:50,h:'Hidden gem',img:'chapora',l:'Small restored fort looking over to Panjim.',why:'Hardly anyone goes.'},
galgibaga:{n:'Galgibaga Beach',k:'beach',area:'Palolem side',dur:75,cost:0,h:'Hidden gem',img:'ashwem',l:'Pines, turtles and almost nobody.',why:'South of Palolem.'},
divar:{n:'Divar Island',k:'sight',area:'Panjim side',dur:120,cost:0,h:'Hidden gem',img:'lake',l:'Take the free ferry, then cycle through paddy fields.',why:'Ten minutes from Old Goa.'},
dudhsagar:{n:'Dudhsagar Falls',k:'sight',area:'Far inland',o:480,c:900,dur:240,cost:3000,h:'Worth it',img:'dudhsagar',l:'A four-tier waterfall, by jeep through the forest.',why:'Needs a whole day.'},
ourem:{n:'Ourem 88',at:'Palolem',k:'eat',m:'Dinner',area:'Palolem side',after:1140,dur:90,cost:1400,img:'pomfret',l:'Small menu, big flavours, tucked off the beach.',why:'Close to your stay.'},
gunpowder:{n:'Gunpowder',at:'Assagao',k:'eat',m:'Lunch',area:'Anjuna side',after:735,dur:90,cost:1300,img:'thali',l:'South Indian food in a garden.',why:'Ten minutes from Anjuna.'},
thalassa:{n:'Thalassa',at:'Siolim',k:'eat',m:'Dinner',area:'Anjuna side',after:1140,dur:105,cost:1800,img:'garden',l:'Greek food above the river.',why:'Two minutes from your stay.'},
laplage:{n:'La Plage',at:'Ashwem',k:'eat',m:'Lunch',area:'Arambol side',after:735,dur:90,cost:1600,img:'pomfret2',l:'French-Goan lunch under the palms.',why:'Between Morjim and Mandrem.'},
cheeky:{n:'Cheeky Chapati',at:'Palolem',k:'eat',m:'Lunch',area:'Palolem side',after:735,dur:75,cost:500,img:'lunch',l:'Relaxed, filling, and popular for its Sunday roast.',why:'Two minutes from Palolem beach.'},
avocado:{n:'Avocado Garden',at:'Palolem',k:'eat',m:'Breakfast',area:'Palolem side',dur:60,cost:450,img:'bowl',l:'Fruit, eggs and coffee under the trees.',why:'On the main Palolem road.'},
dolce:{n:'La Dolce Vita',at:'Agonda',k:'eat',m:'Dinner',area:'Palolem side',after:1140,dur:90,cost:900,img:'pizza',l:'Long-running Italian place by the beach.',why:'A short walk from the sand.'},
zeebop:{n:'Zeebop by the Sea',at:'Utorda',k:'eat',m:'Lunch',area:'Colva side',after:735,dur:90,cost:1300,img:'pomfret',l:'Big seafood shack right on the beach.',why:'Close to Betalbatim.'},
evacafe:{n:'Eva Café',at:'Anjuna',k:'eat',m:'Lunch',area:'Anjuna side',after:735,dur:75,cost:900,img:'shakshuka',l:'Small whitewashed café above the rocks.',why:'A few minutes from the cliffs.'},
ritz:{n:'Ritz Classic',at:'Panjim',k:'eat',m:'Lunch',area:'Panjim side',after:735,dur:75,cost:600,img:'pomfret2',l:'The fish thali locals queue for.',why:'Five minutes from Fontainhas.'},
patnem:{n:'Patnem Beach',k:'beach',area:'Palolem side',dur:75,cost:0,img:'boats',l:'Palolem’s quieter neighbour, a short walk south.',why:'Five minutes from your stay.'},
colva:{n:'Colva Beach',k:'beach',area:'Colva side',dur:60,cost:0,img:'morjim',l:'The busy one, with stalls and shacks all along.',why:'Just up the sand from Betalbatim.'},
cavelossim:{n:'Cavelossim Beach',k:'beach',area:'Colva side',dur:75,cost:0,img:'mouth',l:'Soft sand by the mouth of the River Sal.',why:'South of Benaulim.'},
anjunab:{n:'Anjuna Beach',k:'beach',area:'Anjuna side',dur:60,cost:0,img:'rocks',l:'Rocky pools, cafés and old hippie history.',why:'A few minutes from lunch.'},
terekhol:{n:'Terekhol Fort',k:'fort',area:'Arambol side',dur:60,cost:0,h:'Hidden gem',img:'cabo',l:'A small fort across the river, at Goa’s northern tip.',why:'Past Arambol.'},
hilltop:{n:'Hilltop',at:'Vagator',k:'night',area:'Anjuna side',after:1080,dur:120,cost:1500,img:'bar',l:'Open-air music under painted palm trees.',why:'Close to the cliffs.'},
leopard:{n:'Leopard Valley',at:'Palolem',k:'night',area:'Palolem side',after:1260,dur:120,cost:800,img:'bar',l:'Open-air club in the hills behind Palolem.',why:'On the way home from Agonda.'}
};
/* drive minutes measured for this plan; anything else is estimated and marked with ~ */
const MIN={'apricot>zest':10,'zest>butterfly':30,'butterfly>dropadi':30,'dropadi>cabo':45,'cabo>agonda':30,'agonda>kopi':5,'kopi>bobby':1,'bobby>duck':7,'duck>apricot':25,'apricot>little':8,'little>braganza':60,'braganza>martins':33,'martins>betal':6,'betal>benaulim':19,'benaulim>pedros':3,'pedros>deck':4,'deck>joecons':13,'joecons>apricot':60,'kens>baba':20,'baba>chapora':15,'chapora>vagator':6,'vagator>mango':4,'mango>makims':9,'makims>kens':14,'kens>mojigao':17,'mojigao>morjim':31,'morjim>nu':18,'nu>mandrem':3,'mandrem>lake':10,'lake>arambol':6,'arambol>fellini':3,'fellini>twice':2,'twice>kens':32,'kens>artjuna':17,'artjuna>flea':4,'flea>anand':12,'anand>aguada':38,'aguada>sinq':9,'sinq>mikey':4,'mikey>pablos':31,'pablos>kens':9,'kens>bomjesus':44,'bomjesus>secath':3,'secath>fontainhas':17,'fontainhas>viva':2,'viva>joseph':3};
const DAYS0=[
{n:1,d:23,wd:'Sat',full:'Saturday 23 January',t:'Boats, a cliff fort, Agonda',area:'Palolem side',from:'apricot',to:'apricot',hi:30,lo:21,items:['zest','butterfly','dropadi','cabo','agonda','kopi','bobby','duck'],pin:['butterfly']},
{n:2,d:24,wd:'Sun',full:'Sunday 24 January',t:'Old mansions, long lunch',area:'Colva side',from:'apricot',to:'apricot',hi:31,lo:21,items:['little','braganza','martins','betal','benaulim','pedros','deck','joecons'],pin:['martins']},
{n:3,d:25,wd:'Mon',full:'Monday 25 January',t:'North, then the DCH fort',area:'Anjuna side',from:'apricot',to:'kens',hi:31,lo:20,items:['move','baba','chapora','vagator','mango','makims'],pin:['move']},
{n:4,d:26,wd:'Tue',full:'Tuesday 26 January',t:'Three beaches and a drum circle',area:'Arambol side',from:'kens',to:'kens',hi:31,lo:20,items:['mojigao','morjim','nu','mandrem','lake','arambol','fellini','twice'],pin:[],dry:1},
{n:5,d:27,wd:'Wed',full:'Wednesday 27 January',t:'Flea market and a lighthouse',area:'Candolim side',from:'kens',to:'kens',hi:30,lo:20,items:['artjuna','flea','anand','aguada','sinq','mikey','pablos'],pin:['flea']},
{n:6,d:28,wd:'Thu',full:'Thursday 28 January',t:'Old Goa, painted lanes, home',area:'Panjim side',from:'kens',to:'mopa',hi:30,lo:20,items:['bhome','bomjesus','secath','fontainhas','viva','joseph','air'],pin:['air']}];
const SHELF0=['ashwem','reis','galgibaga','divar','dudhsagar'];
const at=id=>XY[(PL[id]&&PL[id].xy)||(id==='move'?'kens':id)];
const kmBetween=(a,b)=>{const p=at(a),q=at(b);return Math.hypot(p[0]-q[0],p[1]-q[1])*.111*1.35;};
const pid=id=>(PL[id]&&PL[id].xy)||(id==='move'?'kens':id);
function hop(a,b){a=pid(a);b=pid(b);if(a===b)return{min:0,km:0,est:false};const km=Math.max(.2,kmBetween(a,b)),k=MIN[a+'>'+b]??MIN[b+'>'+a];const e=km<1?Math.ceil(km*13):Math.round(km/(km<6?19:km<20?26:36)*60+3);return{min:k??e,km:Math.round(km*10)/10,est:k==null,walk:km<.9};}
const r5=m=>Math.ceil(m/5)*5;
const hm=m=>{m=((m%1440)+1440)%1440;const h=Math.floor(m/60),x=m%60;return (h%12||12)+':'+String(x).padStart(2,'0');};
const ap=m=>((m%1440)+1440)%1440<720?'am':'pm';
const tm=m=>hm(m)+' '+ap(m);
const ts=m=>{const h=((m%1440)+1440)%1440;return h===0?'midnight':(h%60?hm(m):String(Math.floor(h/60)%12||12))+' '+ap(m);};
const span=(a,b)=>(ap(a)===ap(b)?hm(a):tm(a))+' to '+tm(b);
const du=m=>{m=Math.round(m);const h=Math.floor(m/60),x=m%60;return h?(x?h+' h '+x+' min':h+' h'):x+' min';};
const inr=v=>'₹'+Number(v).toLocaleString('en-IN');
/* walk one day: every stop gets a time that respects opening hours, meals, sunset and the drive */
function walk(day,dur={},start){
 let t=null,prev=day.from,drive=0,km=0,cost=0,idle=0;const rows=[];
 day.items.forEach((id,i)=>{const p=PL[id];const isMove=id==='move';const h=isMove?{min:0,km:0}:hop(prev,id);const d=dur[id]||p.dur;
  let ready=t==null?null:t+h.min;let arr;
  if(t==null)arr=start??day.start0??(isMove?570:540);else arr=r5(ready);
  const base=arr,aft=p.after??(p.k==='night'?1110:0);if(aft&&arr<aft)arr=aft;if(p.o&&arr<p.o)arr=p.o;
  const gap=t==null?0:arr-base;let dep=arr+d;if(p.sun&&dep<SUN+15)dep=SUN+15;
  const w=[];
  if(p.c&&arr>=p.c)w.push({lv:2,t:p.n+' shuts at '+tm(p.c)+'. You would get there at '+tm(arr)+'.'});
  else if(p.c&&dep>p.c+4)w.push({lv:1,t:'Shuts at '+tm(p.c)+', so you get '+du(p.c-arr)+' instead of '+du(d)+'.'});
  if(p.sun&&arr>SUN-5)w.push({lv:2,t:'You would miss the sunset at '+tm(SUN)+'.'});
  if(p.only&&day.n!==5)w.push({lv:2,t:'Only open on Wednesdays.'});
  if(p.shut&&day.wd==='Mon')w.push({lv:2,t:'Closed on Mondays.'});
  if(p.m==='Breakfast'&&arr>690)w.push({lv:1,t:'Too late for breakfast, at '+tm(arr)+'.'});
  if(p.m==='Lunch'&&arr>870)w.push({lv:1,t:'A late lunch, at '+tm(arr)+'.'});
  if(p.m==='Dinner'&&arr>1290)w.push({lv:1,t:'A late dinner, at '+tm(arr)+'.'});
  if(day.dry&&p.dry)w.push({lv:0,t:'Republic Day is usually a dry day in Goa. Expect mocktails.'});
  drive+=h.min;if(isMove){drive+=d;km+=70;}km+=h.km;cost+=p.cost||0;idle+=gap;
  rows.push({id,p,arr,dep,d:dep-arr,h,gap,w,from:prev,leave:arr-h.min,pin:day.pin.includes(id)});t=dep;prev=id;});
 const back=hop(prev,day.to);const end=t==null?0:r5(t+(day.n===6?75:back.min));drive+=day.n===6?75:back.min;km+=day.n===6?48:back.km;
 const visits=rows.filter(r=>r.p.k!=='move').length;const bad=rows.reduce((s,r)=>s+r.w.filter(w=>w.lv>1).length,0),soft=rows.reduce((s,r)=>s+r.w.filter(w=>w.lv===1).length,0);
 const score=visits+drive/50+Math.max(0,(end-1380)/20);const pace=bad?'Needs a fix':score>=13?'Too much':score>=9.6?'Full':score>=6?'Comfortable':'Easy';
 return{rows,back:{...back,arr:end},end,drive,km:Math.round(km),cost,visits,idle,bad,soft,pace,score};}
/* where would this stop fit best? tries every slot of every day */
function fits(id,days,dur,skip){return days.map(day=>{if(day.n===skip)return null;const has=day.items.filter(x=>x!==id);const base=walk({...day,items:has},dur);let best=null;
 for(let i=day.items[0]==='move'?1:0;i<=has.length-(day.n===6?1:0);i++){const items=has.slice();items.splice(i,0,id);const w=walk({...day,items},dur);const cost=(w.bad-base.bad)*600+(w.soft-base.soft)*60+(w.drive-base.drive)+Math.max(0,w.end-base.end)*.6;if(!best||cost<best.cost)best={cost,i,items,w};}
 const add=best.w.drive-base.drive,later=best.w.end-base.end,after=best.i?PL[best.items[best.i-1]].n:'breakfast';const row=best.w.rows[best.i];
 const badNew=best.w.bad>base.bad;const why=badNew?(row.w.find(x=>x.lv>1)||best.w.rows.flatMap(r=>r.w).find(x=>x.lv>1)).t:(best.i?'After '+after:'First thing')+', at '+tm(row.arr);
 const verdict=badNew?'no':add>75||later>75?'no':(add>28||later>35||best.w.pace==='Too much')?'tight':'yes';
 return{day,i:best.i,items:best.items,add,later,why,verdict,cost:best.cost,arr:row.arr,far:add>75};}).filter(Boolean).sort((a,b)=>a.cost-b.cost);}
/* a small road finder: joins the known roads into a network, so any new pair still follows real roads */
let NET=null;const RP={};
function network(){if(NET)return NET;const X=[],Y=[],E=[];const add=(x,y)=>{X.push(x);Y.push(y);E.push([]);return X.length-1;};const line=p=>{let l=-1;p.forEach(q=>{const i=add(q[0],q[1]);if(l>=0){const d=Math.hypot(X[i]-X[l],Y[i]-Y[l]);E[i].push([l,d]);E[l].push([i,d]);}l=i;});};
 const nums=t=>{const n=t.match(/-?[\d.]+/g).map(Number),o=[];for(let i=0;i<n.length;i+=2)o.push([n[i],n[i+1]]);return o;};const dense=p=>{const o=[];p.forEach((q,i)=>{if(i){const r=p[i-1],n=Math.ceil(Math.hypot(q[0]-r[0],q[1]-r[1])/1.5);for(let k=1;k<n;k++)o.push([r[0]+(q[0]-r[0])*k/n,r[1]+(q[1]-r[1])*k/n]);}o.push(q);});return o;};
 (NH+ROADS).split('M').filter(Boolean).forEach(t=>line(dense(nums(t))));Object.keys(ROAD).forEach(k=>{if(k!=='zest>butterfly')line(dense(nums(ROAD[k])));});
 const g={};X.forEach((x,i)=>{const k=Math.floor(x/1.5)+','+Math.floor(Y[i]/1.5);(g[k]=g[k]||[]).push(i);});X.forEach((x,i)=>{const cx=Math.floor(x/1.5),cy=Math.floor(Y[i]/1.5);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)(g[(cx+a)+','+(cy+b)]||[]).forEach(j=>{if(j>i){const d=Math.hypot(x-X[j],Y[i]-Y[j]);if(d<1.4){E[i].push([j,d*2]);E[j].push([i,d*2]);}}});});
 return NET={X,Y,E};}
function findRoad(p,q){const{X,Y,E}=network(),n=X.length;const near=r=>{let b=0,m=1e9;for(let i=0;i<n;i++){const d=(X[i]-r[0])**2+(Y[i]-r[1])**2;if(d<m){m=d;b=i;}}return[b,Math.sqrt(m)];};const[s,ds]=near(p),[t,dt]=near(q);if(ds>12||dt>12)return null;
 const D=new Float64Array(n).fill(1e9),from=new Int32Array(n).fill(-1);const H=[[0,s]];D[s]=0;const push=v=>{H.push(v);let i=H.length-1;while(i){const j=(i-1)>>1;if(H[j][0]<=H[i][0])break;[H[i],H[j]]=[H[j],H[i]];i=j;}};const pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let j=i*2+1;if(j>=H.length)break;if(j+1<H.length&&H[j+1][0]<H[j][0])j++;if(H[i][0]<=H[j][0])break;[H[i],H[j]]=[H[j],H[i]];i=j;}}return r;};
 while(H.length){const[d,u]=pop();if(u===t)break;if(d>D[u])continue;for(const[v,w]of E[u])if(d+w<D[v]){D[v]=d+w;from[v]=u;push([D[v],v]);}}
 if(D[t]>9e8||D[t]>6*Math.hypot(p[0]-q[0],p[1]-q[1])+25)return null;const o=[];for(let u=t;u>=0;u=from[u])o.unshift(X[u].toFixed(1)+' '+Y[u].toFixed(1));return'M'+p[0]+' '+p[1]+'L'+o.join('L')+'L'+q[0]+' '+q[1];}
function roadPath(a,b){a=pid(a);b=pid(b);if(a===b)return null;const f=ROAD[a+'>'+b];if(f)return'M'+f.split(' ').reduce((o,v,i)=>o+(i%2?' '+v:(i?'L':'')+v),'');const r=ROAD[b+'>'+a];if(r){const n=r.split(' ');const o=[];for(let i=0;i<n.length;i+=2)o.unshift(n[i]+' '+n[i+1]);return'M'+o.join('L');}
 const k=a+'>'+b;if(k in RP)return RP[k];const p=at(a),q=at(b);return RP[k]=(a==='butterfly'||b==='butterfly'?null:findRoad(p,q))||('M'+p[0]+' '+p[1]+'L'+q[0]+' '+q[1]);}

/* ---- what the day looks like on screen: one list of rows, used by the phone and the web */
const PART=a=>a<720?0:a<1005?1:a<1125?2:3;
const PARTS=[['Morning','morning'],['Afternoon','afternoon'],['Golden hour','golden'],['Night','night']];
const used=days=>new Set(days.flatMap(d=>d.items));
function nearby(prev,next,kinds,skip,n){return Object.keys(PL).filter(id=>PL[id].k!=='stay'&&PL[id].k!=='move'&&!PL[id].xy&&kinds.includes(PL[id].k)&&!skip.has(id)).map(id=>{const a=prev?hop(prev,id).min:0,b=next?hop(id,next).min:0,d=prev&&next?hop(prev,next).min:0;return{id,extra:a+b-d,first:a};}).sort((x,y)=>x.extra-y.extra).slice(0,n);}
function timeline(day,w,days){const out=[];let last=-1,no=0;const u=used(days);
 w.rows.forEach((r,i)=>{const mv=r.p.k==='move';const pt=r.p.sun?2:PART(r.arr);const cls=PARTS[pt][1];
  if(pt!==last){out.push({kind:'band',t:PARTS[pt][0],cls,ic:[I.sun,I.sun,I.sunset,I.moon][pt],note:pt===2?'Sun sets at '+tm(SUN):''});last=pt;}
  if(r.gap>=40){const c=nearby(r.from,r.id,['beach','fort','sight','market'],u,12).find(c=>PL[c.id].dur+c.extra<=r.gap+10&&(!PL[c.id].after)&&(!PL[c.id].c||r.arr-r.gap+PL[c.id].dur<PL[c.id].c));
   out.push({kind:'gap',cls,i,gap:r.gap,id:c&&c.id,extra:c&&c.first});}
  if(r.h.min>0)out.push({kind:'hop',cls,i,min:r.h.min,km:r.h.km,est:r.h.est,mode:r.id==='butterfly'||r.from==='butterfly'?'boat':r.h.walk?'walk':'cab',leave:r.leave,from:r.from,to:r.id});
  if(!mv)no++;
  out.push({kind:'stop',cls,i,no,r,id:r.id,p:r.p,mv});});
 return out;}
const barPos=m=>Math.max(0,Math.min(100,(m-420)/1020*100));
function sunbar(w){return w.rows.map(r=>({l:barPos(r.arr)+'%',w:Math.max(.8,barPos(r.dep)-barPos(r.arr))+'%',mv:r.p.k==='move'}));}
const TONE={'Easy':'good','Comfortable':'good','Full':'warn','Too much':'bad','Needs a fix':'bad'};
/* fit a list of places into a box of W x H pixels */
function camera(ids,W,H,pad){const p=ids.map(at);const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const s=Math.min((W-pad.l-pad.r)/Math.max(x1-x0,8),(H-pad.t-pad.b)/Math.max(y1-y0,8),pad.max||7);
 return{s,tx:pad.l+(W-pad.l-pad.r)/2-(x0+x1)/2*s,ty:pad.t+(H-pad.t-pad.b)/2-(y0+y1)/2*s};}
const onScreen=(id,c)=>{const q=at(id);return[q[0]*c.s+c.tx,q[1]*c.s+c.ty];};
/* keep pins from sitting on top of each other */
function spread(P,min){const p=P.map(q=>q.slice());for(let k=0;k<60;k++){let hit=false;for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){let dx=p[j][0]-p[i][0],dy=p[j][1]-p[i][1],d=Math.hypot(dx,dy);if(d<min){hit=true;if(d<.5){dx=1;dy=j-i;d=Math.hypot(dx,dy);}const m=(min-d)/2/d;p[i][0]-=dx*m;p[i][1]-=dy*m;p[j][0]+=dx*m;p[j][1]+=dy*m;}}if(!hit)break;}return p;}
const dayRoads=(day)=>{const o=[];let prev=day.from;day.items.forEach(id=>{if(id==='move'){prev='kens';return;}if(pid(prev)!==pid(id)){const r=roadPath(prev,id);if(r)o.push({d:r,a:prev,b:id});}prev=id;});if(day.to!=='mopa'&&pid(prev)!==day.to){const r=roadPath(prev,day.to);if(r)o.push({d:r,a:prev,b:day.to,home:true});}return o;};
/* things worth fixing in the whole trip, each with a fix that is worked out, not guessed */
function planCheck(days,W,ok){const o=[];days.forEach((d,k)=>{const w=W[k];
  if(w.pace==='Too much'){let best=null;d.items.forEach((id,i)=>{if(PL[id].m||PL[id].k==='move'||PL[id].sun||d.pin.includes(id))return;const n=walk({...d,items:d.items.filter(x=>x!==id)});const s=n.score+(n.bad-w.bad)*9+(PL[id].h?.4:0);if(!best||s<best.s)best={s,id,n};});
   if(best)o.push({key:'much'+d.n,day:d,tone:'bad',t:d.wd+' has '+w.visits+' stops and ends at '+tm(w.end),s:'Take out '+PL[best.id].n+' and you are home by '+tm(best.n.end)+'.',btn:'Lighten it',act:'drop',id:best.id});}
  w.rows.forEach(r=>{r.w.forEach((x,j)=>{if(x.lv>0)o.push({key:'w'+r.id+j,day:d,tone:x.lv>1?'bad':'warn',t:PL[r.id].n+', '+d.wd,s:x.t,btn:'See fixes',act:'stop',id:r.id});});});});
 const tue=days.find(d=>d.dry);if(tue&&tue.items.includes('twice')&&!ok.dry)o.push({key:'dry',day:tue,tone:'warn',t:'26 January is usually a dry day',s:'Twice In Nature may not serve drinks on Republic Day. The music goes on.',btn:'Keep it',act:'ok'});
 if(!ok.martins&&days.some(d=>d.items.includes('martins')))o.push({key:'martins',day:days[1],tone:'warn',t:'Martin’s Corner fills up on Sundays',s:'Book a table for five, 12:20 pm, on 24 January.',btn:'Remind me',act:'ok'});
 if(!ok.ticket)o.push({key:'ticket',day:days[5],tone:'warn',t:'No ticket home yet',s:'Add it and Thursday’s airport time sets itself.',btn:'Add ticket',act:'ticket'});
 return o;}
