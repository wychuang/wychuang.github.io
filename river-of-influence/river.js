(() => {
'use strict';
const G=RIVER_GEOMETRY,$=id=>document.getElementById(id);
const scene=$('scene'),canvas=$('river'),water=$('water'),labels=$('river-labels');
const reader=$('reader'),title=$('intro'),current=$('current'),space=$('stream-space'),locator=$('locator');
const needle=locator.querySelector('circle');
const ctx=canvas.getContext('2d'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const {min,max,abs,sin,cos,exp,sqrt,PI}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const ramp=(a,b,t)=>smooth(G.clamp((t-a)/(b-a),0,1));
const overview=()=>({zoom:1,x:0,y:0});
let frame,box,mode='home',year=null,focus=2008;
let camera=overview(),target=overview(),motion,pose,transition;
let amount=0,cursorYear=focus,elapsed=0,last=0,raf=0,paused=false;
let active=null,hovered=null,highlighted=null,returnMark=null,echoes=[];
let large=false,sheetAmount=0;
let comparing=false,mapAmount=0,mapLabels=[],links=[],mapRise=0,displayedRise=-1;
let pool=[],visible=[],nearby=[],channels,markers=[],controls,headline;
const pointer={x:0,y:0,sx:0,sy:0,strength:0,target:0};
const repeats=new Map();
for(const r of RIVER_DATA.entries)repeats.set(r.key,1+(repeats.get(r.key)||0));
const course=y=>channels.get(y)||[];
const focusYear=()=>year>=2004;
const idle=()=>reduced.matches||paused||document.hidden||mode==='themes';
const direct=()=>idle()||document.body.classList.contains('keyboard')||!ctx;
const announce=(type,p)=>window.dispatchEvent(new CustomEvent('river-'+type,{detail:p}));
const size=()=>G.frame(water.clientWidth,water.clientHeight);
const locate=(y,person)=>course(y).find(p=>p.id===(person?.id??G.special[y-2004])&&p.member===(person?.member||0));
const at=y=>G.project(locate(y).map,frame,camera);
function measure(){
  if(mode==='home'){
    controls=document.querySelector('.tools').getBoundingClientRect();
    headline=title.getBoundingClientRect();
    markers=[...labels.children].map(pin=>({
      pin,year:+pin.dataset.at,width:pin.offsetWidth,height:pin.offsetHeight,
      radius:pin.querySelector('.portrait').offsetWidth/2
    }));
  }else markers=[];
  if(focusYear()){
    const {left,top,width,height}=space.getBoundingClientRect();
    box={left,top,w:max(1,width),h:max(1,height)};
    mapRise=frame.portrait?max(0,reader.clientHeight-reader.firstElementChild.offsetHeight-24):0;
  }
}
function regionPath(start,end,vertical){
  const steps=Math.ceil((end-start)*12),points=[];
  for(const side of [0,1])for(let j=0;j<=steps;j++){
    const p=G.point(mix(start,end,side?1-j/steps:j/steps),vertical,side);
    points.push(p.x.toFixed(1)+','+p.y.toFixed(1));
  }
  return 'M'+points.join('L')+'Z';
}
function markPosition(p){
  needle.setAttribute('cx',p.x.toFixed(2));needle.setAttribute('cy',p.y.toFixed(2));
}
function updateLocator(){
  if(!focusYear())return;
  const vertical=frame.portrait;
  const path=locator.querySelector('.whole');
  if(locator.dataset.orientation!==String(vertical)){
    path.setAttribute('d',regionPath(2004,2027,vertical));
    locator.querySelector('svg').setAttribute('viewBox',vertical?'0 840 865 960':'195 248 1595 630');
    locator.dataset.orientation=String(vertical);
  }
  locator.querySelector('.reach').setAttribute('d',regionPath(year,year+1,vertical));
  markPosition(locate(year,active)?.map||G.point(year+.5,vertical));
  needle.setAttribute('r',vertical?54:49);
  locator.querySelector('span').textContent=comparing?'回到近景':'对照全景';
  locator.setAttribute('aria-pressed',String(comparing));
  locator.title=comparing?'靠近 '+year+' 年':'把 '+year+' 年的光放回整条河';
  locator.setAttribute('aria-label',locator.title);
  $('fold').setAttribute('aria-expanded',String(!large&&!comparing));
  $('fold').querySelector('span').textContent=large||comparing?'继续阅读':'展开河面';
}
locator.onclick=()=>compareMap(!comparing);
$('fold').onclick=()=>compareMap(false,!large&&!comparing);
function placeMarkers(){
  if(!markers.length)return;
  const {w,h,portrait}=frame,short=h<530;
  const detail=camera.zoom>1.1,placed=[];
  const intersects=(a,b)=>a.top<b.bottom+8&&a.bottom>b.top-8&&a.left<b.right+8&&a.right>b.left-8;
  for(const {pin,year:y,width,height,radius} of markers){
    const p=at(y),flip=(y===2015&&!portrait&&p.x+radius>width+10)||p.x-radius+width>w-15;
    const left=p.x+(flip?radius-width:-radius);
    const b={top:p.y-height,bottom:p.y,left,right:left+width};
    const hide=(!detail&&pin.hasAttribute('data-extra'))||placed.length>=(portrait?3:5)||
      b.top<(short?46:74)||left<9||b.right>w-8||p.y>h-(short?65:86)||
      intersects(b,controls)||(!detail&&intersects(b,headline))||placed.some(v=>intersects(b,v));
    pin.classList.toggle('away',hide);
    if(hide)continue;
    const image=pin.querySelector('img[data-src]');
    if(image){image.src=image.dataset.src;image.removeAttribute('data-src')}
    placed.push(b);
    pin.classList.toggle('flipped',flip);
    pin.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
  }
}
function layout(){measure();updateLocator();update()}
function update(){
  const {zoom}=camera;
  document.body.classList.toggle('can-drag',zoom>1.01);
  $('zoom-in').disabled=target.zoom>2.68;
  $('zoom-out').disabled=target.zoom<1.02;
  $('reset').disabled=target.zoom<=1.01;
  const details=mode==='home'&&zoom>1.1;
  title.inert=details||mode!=='home';
  document.body.classList.toggle('exploring',details);
  if(echoes.length)highlighted=null;
  $('preview').hidden=true;echoes=[];
  placeMarkers();
  visible=focusYear()?course(year):pool;
  nearby=focusYear()?[...course(year-1),...course(year+1)]:[];
  draw();
}
function move(to,duration=.36){
  target=G.constrain(to,frame);
  motion?.kill();
  clearHover();
  if(direct()||!duration||
    (target.x===camera.x&&target.y===camera.y&&target.zoom===camera.zoom)){
    Object.assign(camera,target);
    update();return;
  }
  motion=gsap.to(camera,{...target,duration,ease:'power3.out',overwrite:true,onUpdate:update});
}
function zoom(dir,point,factor){
  if(focusYear()||amount>0)return;
  const p=point||G.project(G.point(2015.5,frame.portrait),frame,target),z=factor?G.clamp(target.zoom*factor,1,2.7):G.step(target.zoom,dir);
  const ratio=z/target.zoom;
  move({zoom:z,x:p.x-(p.x-target.x)*ratio,y:p.y-(p.y-target.y)*ratio},factor ? .2 : .34);
}
function resize(force=false){
  const f=size(),prev=frame;
  if(!f.w||!f.h)return;
  if(prev&&prev.w===f.w&&prev.h===f.h&&force!==true)return;
  frame=f;
  if(!prev||prev.portrait!==f.portrait){
    pool=G.map(RIVER_DATA.entries,f.portrait);
    channels=new Map();
    for(const p of pool){
      p.map={x:p.x,y:p.y};
      p.date=p.year+p.t;
      p.beat=p.date-2004+p.u*.69+.15*sin(p.phase);
      if(!channels.has(p.year))channels.set(p.year,[]);
      channels.get(p.year).push(p);
    }
    for(const lights of channels.values())lights.sort((a,b)=>a.t-b.t);
    if(focusYear())Valley.load(f,true);
  }
  const ratio=min(devicePixelRatio||1,Valley.lite?1.18:1.65,sqrt((Valley.lite?1130000:2360000)/(f.w*f.h)));
  const width=Math.round(f.w*ratio),height=Math.round(f.h*ratio);
  if(canvas.width!==width||canvas.height!==height){
    canvas.width=width;canvas.height=height;
    ctx?.setTransform(width/f.w,0,0,height/f.h,0,0);
  }
  scene.style.width=f.width+'px';scene.style.height=f.height+'px';
  scene.classList.toggle('panorama',f.ww<f.w-1);
  if(prev){
    motion?.kill();
    const next=prev.portrait===f.portrait?{zoom:target.zoom,x:target.x*f.w/prev.w,y:target.y*f.h/prev.h}:overview();
    target=G.constrain(next,f);Object.assign(camera,target);
    transition=null;amount=focusYear()?1:0;cursorYear=focus;mapAmount=comparing?1:0;
    if(!f.portrait)large=false;
    sheetAmount=large||comparing?1:0;
    if(!amount){box=null;active=null}
  }
  invalidateStars();
  if(prev){clearHover();layout()}
}
function mapBox(){return {...box,h:box.h+mapRise}}
function closeup(rest=false){
  if(comparing)return G.entire(frame,mapBox());
  const v=G.reach(frame,large?mapBox():box,focus);
  if(!rest&&!idle()&&!transition&&pointer.strength>.012){
    const dx=G.clamp((pointer.sx-box.left)/box.w-.5,-.65,.65)*pointer.strength;
    const dy=G.clamp((pointer.sy-box.top)/box.h-.5,-.65,.65)*pointer.strength;
    v.shear=dx*.065;
    v.ox+=dx*box.w*.024;v.oy+=dy*box.h*.022;
    v.bend*=1+.24*dy;v.tilt+=dy*.21;
  }
  return v;
}
// An inset in the reader lets the user compare the actual full survey with
// the close view without losing their article, list or scroll position.
function compareMap(on,enlarge=false){
  if(!focusYear()||comparing===on&&large===enlarge)return;
  const rise=sheetAmount,end=on||enlarge?1:0;
  clearHover();comparing=on;large=enlarge;
  if(!on)Valley.load(frame,true);
  const start=pose,finish=closeup(true),before=mapAmount;
  const pivot=locate(focus,active)?.map||G.point(focus+.5,frame.portrait);
  amount=1;cursorYear=focus;transition=null;
  if(direct()){mapAmount=on?1:0;sheetAmount=end}
  else {
    const begin=performance.now(),duration=on||before?920:470;
    transition={frame(now){
      const t=smooth(G.clamp((now-begin)/duration,0,1));
      mapAmount=mix(before,on?1:0,t);sheetAmount=mix(rise,end,t);
      if(t===1)transition=null;
      return G.flight(start,finish,t,pivot);
    }};
  }
  updateLocator();update();announce('hover',null);startLoop();
}
function view(m,y,restore,id,member=0,group=[],map=false){
  const prev=year,was=focusYear(),origin=pose,oldActive=active,oldDate=cursorYear;
  // A theme already names a group of points. Start at that group's
  // whole-river view rather than flashing the unlabelled home painting.
  const fromSpread=mode==='themes'&&m==='route'&&!map;
  const before=fromSpread?1:amount,priorMap=fromSpread?1:mapAmount,priorSheet=fromSpread?1:sheetAmount;
  mode=m;year=y;motion?.kill();clearHover();highlighted=null;
  comparing=!!(map&&focusYear());links=group;large=false;mapAmount=sheetAmount=0;returnMark=null;
  transition=null;
  if(!was&&m!=='home')Object.assign(target,camera);
  const entering=focusYear(),returning=!entering&&m==='home'&&before>0&&!direct();
  current.hidden=!entering&&!returning;
  document.body.classList.toggle('expanded',entering);
  if(entering){
    focus=y;
    active=id==null?null:{id,member,since:elapsed};
    $('year-back').disabled=year===2004;
    $('year-forward').disabled=year===2026;
    $('year-list').querySelector('time').textContent=year;
    $('year-list').querySelector('span').textContent=course(year).length+' 个光点';
    if(!comparing)Valley.load(frame,true);
  }else{
    target=G.constrain(restore||overview(),frame);Object.assign(camera,target);
    if(!returning)active=null;
  }
  measure();updateLocator();
  const timeTravel=entering&&before>0&&abs(oldDate-y)>.001&&origin?.tilt>.025;
  if(!direct()&&(entering&&(!was||timeTravel||prev!==y||before<1||priorMap>0||priorSheet>0)||returning)){
    const destination=entering?closeup(true):G.panorama(frame,camera);
    const start=fromSpread?G.entire(frame,mapBox()):origin||G.panorama(frame,camera);
    const source=timeTravel&&abs(oldDate-prev)<.001?locate(prev,oldActive):null;
    const startDate=start.date??source?.date??oldDate+.5,fromBank=start.bank??source?.u??.5;
    const endLight=locate(focus,entering?active:oldActive);
    const p=endLight?.map||G.point(focus+.5,frame.portrait);
    const screen=G.project3(p,start);
    const anchor=returning&&(abs(oldDate-focus)>.01||screen.k<0||screen.x<0||screen.x>frame.w||screen.y<0||screen.y>frame.h)
      ?{x:start.cx,y:start.cy}:p;
    const distance=abs(oldDate-focus);
    const duration=timeTravel?min(1980,450+215*sqrt(distance)+25*distance):
      fromSpread?1330:comparing?740:entering?max(290,1450*(1-before),1060*priorMap,470*priorSheet):max(180,1090*before);
    let began;
    transition={frame(now){
      if(began==null)began=now;
      const u=now===Infinity?1:G.clamp((now-began)/duration,0,1),t=fromSpread?ramp(.12,1,u):smooth(u);
      amount=mix(before,entering?1:0,t);
      mapAmount=mix(priorMap,comparing?1:0,t);sheetAmount=mix(priorSheet,comparing?1:0,t);
      cursorYear=timeTravel?mix(oldDate,focus,t):returning?oldDate:focus;
      if(active&&entering&&u<.73)active.since=elapsed;
      const v=timeTravel?G.along(frame,start,destination,oldDate,focus,t):
        entering?G.flight(start,destination,t,anchor):G.flight(destination,start,1-t,anchor);
      if(timeTravel){
        // The miniature survey follows the same crossing as the wave of
        // real entries. Re-targeting starts at its current water coordinate.
        const date=mix(startDate,endLight?.date??focus+.5,t),bank=mix(fromBank,endLight?.u??.5,t);
        markPosition(G.point(date,frame.portrait,bank));
        if(u>0&&u<1){
          v.date=date;v.bank=bank;v.wave=ramp(0,.29,u)*(1-ramp(.68,1,u));
        }
      }
      if(u===1){
        transition=null;
        if(returning){active=null;returnMark={year:focus,since:elapsed}}
      }
      return v;
    }};
  }else{
    amount=entering?1:0;sheetAmount=mapAmount=comparing?1:0;cursorYear=focus;
    if(was&&!entering&&m==='home'&&!idle())returnMark={year:focus,since:elapsed};
  }
  update();
  if(entering)announce('hover',null);
  startLoop();
}
function highlight(y,others=[]){
  highlighted=y;echoes=others;
  if(idle()&&mode!=='themes')draw();
}
function sprite(stops){
  if(!ctx)return;
  const c=document.createElement('canvas');c.width=c.height=96;
  const g=c.getContext('2d'),fill=g.createRadialGradient(48,48,0,48,48,48);
  stops.forEach(([t,v])=>fill.addColorStop(t,v));g.fillStyle=fill;g.fillRect(0,0,96,96);
  return c;
}
const glint=sprite([[0,'#fff'],[.085,'#fffce6'],[.12,'#ffe1a4'],[.2,'#ffb14c80'],[.50,'#ffaa3926'],[1,'#ff9f2100']]);
const halo=sprite([[0,'#fffbde'],[.12,'#ffcb6888'],[.4,'#ff9e382e'],[1,'#ff932700']]);
const mote=sprite([[0,'#fff'],[.39,'#fff9df'],[.52,'#ffdd88'],[.66,'#74401bb0'],[.75,'#161d3cd4'],[1,'#06143200']]);
function dab(img,x,y,w,h,a){
  ctx.globalAlpha=Math.min(1,a);
  ctx.drawImage(img,x-w,y-h,w*2,h*2);
}
function ring(p,alpha=1){
  const {x,y}=p;
  dab(halo,x,y,38,38,alpha);
  ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);
  ctx.strokeStyle='#071939';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='#ffe0a0';ctx.lineWidth=1.5;ctx.stroke();
  dab(mote,x,y,8,8,alpha);
}
// A reflection is attached to one named entry. On selection its rings
// count appearances with the same identity, one at a time.
function lantern(p,selected,mobile,alpha){
  const {x,y,k}=p;
  const r=(mobile?6.4:12.75)*k;
  const count=selected?repeats.get(RIVER_DATA.entries[p.id].key):1;
  const time=(Math.max(0,elapsed-(active?.since||0))+.05)%(count*.47+2);
  ctx.save();
  ctx.translate(x,y);
  ctx.strokeStyle='#ffe5a4';ctx.lineWidth=1.3;
  for(let i=0;i<count;i++){
    const t=idle()?(i+.5)/count:(time-i*.47)/1.68;
    if(t<0||t>1)continue;
    ctx.globalAlpha=alpha*(1-t)*.96;
    ctx.beginPath();ctx.ellipse(0,2,r*(1+4*t),r*(.48+1.35*t),.02,0,Math.PI*2);ctx.stroke();
  }
  dab(halo,0,0,6*r,5*r,alpha);
  ctx.globalAlpha=alpha;
  ctx.fillStyle='#ffde8a';ctx.strokeStyle='#8e401d';ctx.lineWidth=1.2;
  // Folded gold petals frame a small flame above the reflection.
  for(let i=-2;i<=2;i++){
    ctx.save();ctx.translate(0,r*.4);ctx.rotate(i*.57);
    ctx.fillStyle=i===0?'#fffadd':Math.abs(i)===1?'#ffde7f':'#ed913b';
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-.83*r,-.68*r,0,-r*(i===0?1.98:1.42));
    ctx.quadraticCurveTo(.72*r,-.68*r,0,0);ctx.stroke();ctx.fill();
    ctx.restore();
  }
  dab(glint,0,-r*.94,2.9*r,3*r,alpha);
  ctx.restore();
}
function riverLight(p,mobile,alpha){
  const {x,y,spark,phase,k}=p,z=p.date-2004;
  const wave=(.5+.5*cos(5.14*z-elapsed*1.58+1.8*p.u+.57*sin(phase)))**6;
  const flicker=.5+.5*cos(phase+1.9*elapsed);
  const brush=pointer.strength*max(0,1-((x-pointer.x)**2+(y-pointer.y)**2)/9400);
  const power=.52+.29*spark+.17*flicker+.39*wave+.34*brush;
  const s=(mobile?2.12:3.21)*(.64+.58*spark+.31*wave+.23*brush)*k;
  const intensity=alpha*min(1,power)*(.79+.21*wave);
  dab(halo,x,y,s*4.7,s*4.3,intensity*(.55+.24*wave));
  dab(glint,x,y,s*4.6,s*3.8,intensity);
  const length=mobile||Valley.lite?2:3;
  for(let j=0;j<length;j++){
    const t=elapsed*3+phase+j*1.5;
    dab(glint,x+cos(t)*s*.45,y+s*(1.01+j*.76),s*(2.7+.91*cos(t)),s*.61,intensity*(.68-j*.19));
  }
  if(!mobile&&wave+spark+brush>.62){
    dab(glint,x,y,s*1.17,s*(4.1+wave*5),intensity*(.45+.31*wave));
    dab(glint,x,y,s*(6.7+wave*2),s*.92,intensity*.56);
  }
}
// Cache the quiet lights at the resting camera. Only glints in the moving
// wave, timeline selection and pointer trail need individual drawing calls.
let stars=null,starView=null;
function invalidateStars(){starView=null}
function depth(p){return (p.date-2004)/23}
function drawStars(v){
  const {w,h}=frame;
  const key=[v.ox,v.oy,v.cx,v.cy,v.sx,v.sy].join('/');
  if(starView===key)return;
  stars??=document.createElement('canvas');
  if(stars.width!==canvas.width||stars.height!==canvas.height){
    stars.width=canvas.width;stars.height=canvas.height;
  }
  const g=stars.getContext('2d');
  g.setTransform(stars.width/w,0,0,stars.height/h,0,0);
  g.clearRect(0,0,w,h);
  for(const p of pool){
    const q=G.project3(p.map,v);
    p.x=q.x;p.y=q.y;p.k=q.k;
    const s=(.74+depth(p)*.8)*G.clamp(sqrt(v.sx),.72,1.4)*(.63+.76*p.spark);
    p.size=s;
    if(p.x<-10||p.y<-10||p.x>w+10||p.y>h+10)continue;
    g.globalAlpha=.28+.47*p.spark;
    g.drawImage(glint,p.x-5*s,p.y-3.9*s,10*s,7.8*s);
  }
  starView=key;
}
// A taper grows from hairline to broad tip and dissolves. Both scales
// overlap during flight; their phases never reset at an edition boundary.
function drawCurrents(v,t){
  const blend=ramp(.16,.79,t);
  ctx.save();
  if(blend<.999)wash(v,1-blend,false);
  if(blend>.001)wash(v,blend,true);
  ctx.restore();
}
function wash(v,opacity,close){
  const count=close?Valley.lite?14:22:12;
  const from=close?cursorYear-1.58:2004,to=close?cursorYear+2.58:2027;
  const interval=close?1.46:6.8,steps=close?12:24;
  const edgeX=frame.w+60,edgeY=frame.h+60;
  for(let i=0;i<count;i++){
    const lane=.082+.83*(i+.24*sin(4*i))/(count-1);
    const phase=(elapsed*(close?.145+.037*cos(7*i):.154+.026*cos(7*i))+i*.623)%1;
    const length=interval*(.18+.32*(.5+.5*sin(1.58*i)));
    const start=2004+phase*interval;
    const lineWidth=(.54+1.39*(.5+.5*sin(i*2.17+elapsed*.82)))*(close?frame.w<760?.85:1.62:1.09);
    const golden=i%4!==1&&i%5!==2;
    const ink=golden?'#ffd988':'#8ef0ea';
    ctx.globalAlpha=opacity*(.13+.13*(.5+.5*cos(i*3.45)))*(close?1.03:.82);
    ctx.fillStyle=ink;
    ctx.beginPath();
    let drew=false;
    for(let j=start+Math.floor((from-start)/interval)*interval;j<to;j+=interval){
      if(j+length<from)continue;
      let x0,y0,w0;
      for(let k=0;k<=steps;k++){
        const a=k/steps,d=j+length*a;
        if(d<2004||d>2027)continue;
        const u=lane+.032*sin(i+d*2.2+.42*elapsed)+.013*sin(d*6.4-i*3.1);
        if(!G.clearOfIslands(d,u)){x0=undefined;continue}
        const p=G.project3(G.point(d,frame.portrait,u),v);
        const x=p.x,y=p.y;
        if(p.k<0||x<-60||x>edgeX||y<-60||y>edgeY){x0=undefined;continue}
        const w=lineWidth*(a*(1-a)*4)*(.56+.43*a+.17*sin(14*a+i));
        if(x0!==undefined){
          const dx=x-x0,dy=y-y0,len=sqrt(dx*dx+dy*dy)||1;
          const rx=-dy/len,ry=dx/len;
          ctx.moveTo(x0-w0*rx,y0-w0*ry);ctx.lineTo(x0+w0*rx,y0+w0*ry);
          ctx.lineTo(x+w*rx,y+w*ry);ctx.lineTo(x-w*rx,y-w*ry);
          ctx.closePath();drew=true;
        }
        x0=x;y0=y;w0=w;
      }
    }
    if(drew)ctx.fill();
  }
}
// Let the highlights taper with the current. A calendar boundary should
// never look like a dam, even at the wide, downstream end of the river.
function lightReach(y,v,alpha){
  const sample=(z,u)=>G.project3(G.point(y+z,frame.portrait,u),v);
  const head=sample(0,.5),tail=sample(1,.5);
  const glow=ctx.createLinearGradient(head.x,head.y,tail.x,tail.y);
  for(const [t,c] of [[0,'#f5bd5200'],[.32,'#ffcb71aa'],[.54,'#fff8cb'],[.76,'#ffd980ba'],[1,'#ffa53a00']])glow.addColorStop(t,c);
  ctx.save();ctx.strokeStyle=glow;ctx.lineCap='round';
  for(let i=0;i<=9;i++){
    const bank=i===0||i===9;
    ctx.beginPath();
    let drawing=false;
    for(let k=0;k<=21;k++){
      const z=k/21,u=i/9+(bank?0:.013*sin(4*z+i));
      const p=sample(z,u);
      if(p.k<=0||!G.clearOfIslands(y+z,u)){drawing=false;continue}
      if(!drawing)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
      drawing=true;
    }
    ctx.globalAlpha=alpha*(bank?.98:.54);ctx.lineWidth=bank?2:1.16;ctx.stroke();
  }
  ctx.restore();
}
function drawMap(v,alpha,selected){
  const currentYear=highlighted||hovered?.year||focus;
  const area=mapBox(),small=area.w<475||area.h<240;
  const years=small&&area.h<280?[2004,2026]:[2004,2009,2015,2020,2026];
  const linked=links.length>1;
  if(currentYear!==focus)lightReach(focus,v,alpha*.56);
  if(linked)for(const link of links){
    if(link.year!==focus&&link.year!==currentYear)lightReach(link.year,v,alpha*.51);
  }
  lightReach(currentYear,v,alpha);
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+(small?12:14)+'px system-ui,sans-serif';
  mapLabels=[];
  function mark(y){
    const link=links.find(l=>l.year===y);
    const light=link?locate(y,link):null;
    const p=light||(y===focus&&selected)||G.project3(G.point(y+.5,frame.portrait),v);
    const name=link?.caption;
    const caption=name&&name.length<=(small?6:13)?y+'  '+name:String(y);
    const main=y===currentYear;
    const radius=Math.ceil(ctx.measureText(caption).width*.5)+9;
    const side=p.y>area.top+area.h*.52?1:-1,dist=small?30:39;
    const color=main?'#ffdc8f':'#f0f5ff';
    let x,py,found=false;
    for(const direction of [side,-side,side*2,-side*2]){
      py=G.clamp(p.y+dist*direction,area.top+9,area.top+area.h-9);
      for(const dx of [0,-radius,radius]){
        x=G.clamp(p.x+dx,area.left+radius+2,area.left+area.w-radius-2);
        if(!mapLabels.some(l=>abs(l.x-x)<radius+l.radius+6&&abs(l.y-py)<27)){
          found=true;break;
        }
      }
      if(found)break;
    }
    if(light&&light!==selected){
      ctx.globalAlpha=alpha;ctx.strokeStyle='#ffdd90';ctx.fillStyle='#09213e';
      ctx.beginPath();ctx.arc(p.x,p.y,4.4,0,PI*2);ctx.fill();ctx.stroke();
    }
    if(!found)return;
    ctx.strokeStyle=color;ctx.lineWidth=main?1.4:1;ctx.globalAlpha=alpha*.91;
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,py);ctx.stroke();
    ctx.globalAlpha=alpha;
    ctx.fillStyle=main?'#ffdc8f':'#05142dee';
    ctx.beginPath();ctx.roundRect(x-radius,py-11,radius*2,22,4);ctx.fill();
    ctx.fillStyle=main?'#03132c':color;ctx.fillText(caption,x,py);
    mapLabels.push({x,y:py,year:y,link,radius});
  }
  // Hover changes emphasis only; never move the label being aimed at.
  mark(focus);
  for(const y of linked?links.map(p=>p.year):years)if(linked?y!==focus:abs(y-focus)>1)mark(y);
  if(selected&&alpha>.25)ring(selected,ramp(.25,.82,alpha));
  ctx.restore();
}
function lights(v){
  const {w,h}=frame,still=(!amount||comparing)&&!transition&&!motion?.isActive()&&!drag?.moved;
  const small=box&&(box.h<245||box.w<490);
  const near=ramp(.16,.93,v.tilt);
  const age=returnMark&&!idle()?elapsed-returnMark.since:4;
  const highlight=!amount&&(highlighted||age<1.85&&returnMark.year);
  if(highlight)lightReach(highlight,v,highlighted?1:1-ramp(.25,1.85,age));
  if(!still)invalidateStars();
  if(still){
    drawStars(v);ctx.globalAlpha=highlighted?.29:comparing?.47:1;
    ctx.drawImage(stars,0,0,w,h);
  }
  const pulse=elapsed*1.25;
  const range=near>.85?2.7:24;
  let selected;
  for(const p of pool){
    if(abs(p.year-cursorYear)>range)continue;
    if(!still){
      const q=G.project3(p.map,v);
      p.x=q.x;p.y=q.y;p.k=q.k;
    }
    const {x,y}=p;
    if(p.k<=0||x<-35||x>w+35||y<-35||y>h+35)continue;
    const focusWeight=near*(1-ramp(.04,.94,abs(cursorYear-p.year)));
    if(p.id===active?.id&&p.member===active.member)selected=p;
    if(focusWeight>.006)riverLight(p,small,focusWeight);
    if(v.wave&&abs(p.date-v.date)<.78){
      const d=p.date-v.date+.19*(p.u-v.bank);
      const crest=(1-ramp(.035,.59,abs(d)))*v.wave;
      if(crest>.02){
        const size=(3.5+5*p.spark)*G.clamp(sqrt(v.sx),.61,1.7);
        dab(halo,x,y,size*2.5,size*1.75,crest*.65);
        dab(glint,x,y,size*2.85,size*.9,crest);
      }
    }
    // Neighbouring lights do not end in a hard rectangle at New Year.
    const fringe=1-ramp(.5,1.54,abs(p.date-cursorYear-.5));
    const other=(1-focusWeight)*(1-near)+near*(1-focusWeight)*fringe*.82;
    if(other<.005)continue;
    const size=still?p.size:mix((.74+depth(p)*.8)*G.clamp(sqrt(v.sx),.72,1.63)*(.63+.76*p.spark),
      (small?.83:1.33)*(.69+.68*p.spark),near);
    const distance=abs((p.beat-pulse%6+6)%6-3);
    const swell=distance<.88?1-ramp(0,.88,distance):0;
    const brush=pointer.strength*max(0,1-((x-pointer.x)**2+(y-pointer.y)**2)/6400);
    const power=highlighted?p.year===highlighted?1.25:0:swell+brush;
    const flash=power*(.46+.65*p.spark);
    const base=(still?0:.25+.46*p.spark)*(highlighted&&p.year!==highlighted?.35:1);
    if(flash>.17){
      const r=7+flash*11;
      dab(glint,x,y,r*size,(3+.7*flash)*size,flash*other*.86);
      if(flash>.58)dab(halo,x,y,10*size,10*size,flash*other*.64);
    }
    if(flash>.045||base>0)dab(glint,x,y,7*size,5*size,other*(base+.71*flash));
  }
  if(transition&&!comparing&&amount>.04&&amount<.72&&focusYear()&&abs(cursorYear-focus)<.1){
    lightReach(focus,v,.53*ramp(.04,.24,amount)*(1-ramp(.27,.72,amount)));
  }
  if(selected){
    const a=1-ramp(.025,.84,abs(focus-cursorYear));
    const shine=a*ramp(0,.09,amount)*(1-ramp(.48,.86,amount));
    if(shine>0){
      dab(halo,selected.x,selected.y,60,58,shine);
      dab(glint,selected.x,selected.y,62,42,shine);
      dab(glint,selected.x,selected.y,84,6,shine*.87);
      dab(glint,selected.x,selected.y,8,64,shine*.85);
    }
    if(near>.03)lantern(selected,true,small,a*near);
  }
  for(const record of echoes){
    const p=locate(record.year,record);
    if(!p||p.x<0||p.y<0||p.x>w||p.y>h)continue;
    const radius=idle()?6:6+.9*sin(elapsed*3-p.year*.47);
    ctx.globalAlpha=1;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,2*PI);
    ctx.lineWidth=3.4;ctx.strokeStyle='#041934de';ctx.stroke();
    ctx.lineWidth=1.6;ctx.strokeStyle='#fff0bd';ctx.stroke();
    dab(mote,p.x,p.y,5.8,5.8,1);
  }
  if(mapAmount>.05)drawMap(v,mapAmount,selected);
  if(hovered&&hovered!==selected&&!transition&&!comparing)ring(hovered);
}
function painting(v){
  // Homogeneous transform of z = 0, identical to project3(). The glow and
  // bank under a finger stay together even when the pitch starts changing.
  const c=(v.shear-v.bend*v.ox)*v.sy,d=(1-v.bend*v.oy)*v.sy;
  scene.style.transform='matrix3d('+[v.sx,0,0,0,c,d,0,-v.sy*v.bend,
    0,0,1,0,v.ox-v.sx*v.cx-c*v.cy,v.oy-d*v.cy,0,1+v.sy*v.bend*v.cy].join(',')+')';
}
function chrome(t){
  const home=mode==='home',out=home&&t>0;
  document.body.classList.toggle('returning',out);
  const captions=ramp(.01,.21,t);
  labels.style.opacity=title.style.opacity=t?1-captions:'';
  current.style.opacity=ramp(.61,.92,t);
  current.inert=out||t<.75;
  if(focusYear()||out){
    const show=ramp(.42,.78,t);
    reader.style.opacity=show;
    reader.style.transform='translate3d(0,'+(1-show)*(frame.portrait?33:11)+'px,0)';
    reader.inert=out||show<.1;
    if(!home&&t===1)title.hidden=true;
  }else{
    reader.style.opacity=reader.style.transform='';
    reader.hidden=home;reader.inert=false;
    if(home)current.hidden=true;
  }
}
function liftSheet(){
  const shift=sheetAmount*mapRise;
  if(shift===displayedRise)return;
  displayedRise=shift;
  const offset=shift?'0 '+shift+'px':'';
  reader.style.translate=$('stream-note').style.translate=offset;
  reader.classList.toggle('folded',shift>0&&sheetAmount>.99);
  $('article').inert=$('steps').inert=shift>1;
}
let lastChrome=-1,lastMode;
function draw(now=performance.now()){
  if(!frame)return;
  if(mode==='themes'){
    pose=G.panorama(frame,camera);liftSheet();
    lastMode=mode;Valley.hide();return;
  }
  const v=pose=transition?transition.frame(now):focusYear()?closeup():G.panorama(frame,camera);
  if(lastChrome!==amount||lastMode!==mode){chrome(amount);lastMode=mode;lastChrome=amount}
  liftSheet();
  const alpha=ramp(.245,.755,v.tilt);
  if(alpha<1)painting(v);
  scene.style.opacity=(1-ramp(.80,1,alpha))*(1-.22*mapAmount);
  const unsettled=!!transition||abs(pointer.target-pointer.strength)>.006||
    pointer.strength>.01&&!hovered&&(abs(pointer.x-pointer.sx)>.45||abs(pointer.y-pointer.sy)>.45);
  Valley.draw(v,frame,alpha,unsettled);
  Scenery.draw(v,frame,ramp(.25,.84,v.tilt),!!transition);
  if(!ctx)return;
  ctx.globalAlpha=1;ctx.clearRect(0,0,frame.w,frame.h);
  if(v.tilt<.41)Brush.sky(ctx,elapsed,frame,v,1-ramp(.02,.41,v.tilt));
  drawCurrents(v,v.tilt);
  lights(v);
}
function nearest(x,y,touch=false){
  if(!ctx||transition||(!focusYear()&&amount>0)||(focusYear()&&amount<.9))return null;
  let best=null,limit=(focusYear()?touch?24:17:touch?19:12)**2;
  if(comparing){
    const label=mapLabels.find(p=>abs(x-p.x)<=p.radius+3&&abs(y-p.y)<=(touch?16:13));
    if(label)return locate(label.year,label.link);
    limit=(touch?24:18)**2;
  }
  for(const item of comparing?pool:visible){
    const d=(item.x-x)**2+(item.y-y)**2;
    if(d<limit){best=item;limit=d}
  }
  if(!comparing&&focusYear()&&limit>16){
    let d0=min(11*11,limit*.77);
    for(const p of nearby){
      if(p.k<0||abs(p.date-focus-.5)>1.25)continue;
      const d=(p.x-x)**2+(p.y-y)**2;
      if(d<d0){best=p;d0=d}
    }
  }
  return best;
}
function clearHover(){
  pointer.target=0;
  water.style.cursor='';
  if(!hovered)return;
  hovered=null;
  announce('hover',null);
  if(idle())draw();
}
water.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||drag)return;
  if(pointer.strength<.001){pointer.sx=e.clientX;pointer.sy=e.clientY}
  Object.assign(pointer,{x:e.clientX,y:e.clientY,target:1});
  const p=nearest(e.clientX,e.clientY);
  if(p===hovered||comparing&&p?.year===hovered?.year)return;
  hovered=p;
  water.style.cursor=p?'pointer':'';
  announce('hover',hovered);
  if(idle())draw();
});
water.addEventListener('pointerleave',clearHover);
water.addEventListener('pointerdown',clearHover);
const fingers=new Map();
let drag=null;
const stage=water.parentElement,swallowed=new Set();
const midpoint=()=>{
  const [a,b]=[...fingers.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,gap:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y))};
};
function grab(moved=false){
  const p=fingers.size>1?midpoint():fingers.values().next().value;
  drag=p?{...p,cam:{x:camera.x,y:camera.y,zoom:camera.zoom},moved}:null;
}
stage.addEventListener('pointerdown',e=>{
  const surface=e.target.closest('#water,.pin');
  swallowed.delete(e.pointerId);
  if(!surface||e.button!==0)return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  grab(fingers.size>1);surface.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
  if(!drag||!fingers.has(e.pointerId))return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const p=fingers.size>1?midpoint():fingers.get(e.pointerId);
  if(Math.hypot(p.x-drag.x,p.y-drag.y)>5)drag.moved=true;
  if(!drag.moved)return;
  if(focusYear()||amount>0)return;
  const c=drag.cam,z=G.clamp(c.zoom*(p.gap?p.gap/drag.gap:1),1,2.7);
  move({zoom:z,x:p.x+(c.x-drag.x)*z/c.zoom,y:p.y+(c.y-drag.y)*z/c.zoom},0);
});
function release(e){
  if(!fingers.delete(e.pointerId))return;
  if(drag?.moved&&e.type==='pointerup'&&e.target.closest('.pin')){
    swallowed.add(e.pointerId);
    setTimeout(()=>swallowed.delete(e.pointerId),400);
  }
  const tap=drag&&!drag.moved&&e.type==='pointerup'&&e.target===water;
  grab(true);
  if(!tap)return;
  if(transition||!focusYear()&&amount>0||focusYear()&&amount<.9)return;
  const p=nearest(e.clientX,e.clientY,e.pointerType!=='mouse');
  if(comparing){
    if(p&&p.year!==focus)announce('mapyear',p.year);
    else compareMap(false);
  }else if(large&&(!p||p.id===active?.id&&p.member===active.member))compareMap(false);
  else if(p)announce('select',p);
  else if(mode!=='home')announce('dismiss');
}
stage.addEventListener('pointercancel',release);
stage.addEventListener('pointerup',release);
stage.addEventListener('lostpointercapture',release);
stage.addEventListener('click',e=>{
  if(e.detail&&swallowed.delete(e.pointerId)){
    e.stopPropagation();e.preventDefault();
  }
},true);
stage.addEventListener('wheel',e=>{
  if(focusYear()||e.target.closest('#reader,header,footer,#topics')||e.metaKey||!e.deltaY)return;
  e.preventDefault();
  const change=G.clamp(e.deltaY*(e.deltaMode?18:1),-110,110);
  zoom(0,{x:e.clientX,y:e.clientY},Math.exp(-change*(e.ctrlKey ? .009 : .00175)));
},{passive:false});
$('zoom-in').onclick=()=>zoom(1);
$('zoom-out').onclick=()=>zoom(-1);
$('reset').onclick=()=>move(overview());
let slowFrames=0,budget=1000/30;
function startLoop(){
  if(!idle()&&!raf)raf=requestAnimationFrame(animate);
}
function animate(now){
  raf=0;
  if(idle())return;
  const delta=last?now-last:0;
  if(!last||transition||delta>=budget-1){
    const dt=min(delta*.001,.08);
    elapsed+=dt;last=now;
    const step=1-exp(-dt*12);
    pointer.strength+=(pointer.target-pointer.strength)*step;
    if(abs(pointer.target-pointer.strength)<.006)pointer.strength=pointer.target;
    if(!hovered){
      pointer.sx+=(pointer.x-pointer.sx)*step;
      pointer.sy+=(pointer.y-pointer.sy)*step;
      if(abs(pointer.sx-pointer.x)<.35)pointer.sx=pointer.x;
      if(abs(pointer.sy-pointer.y)<.35)pointer.sy=pointer.y;
    }
    if(!motion?.isActive())draw(now);
    slowFrames=max(0,slowFrames+(delta>56?1:-1));
    if(slowFrames>=7&&budget<40){budget=1000/24;Valley.economize();invalidateStars()}
  }
  startLoop();
}
function sync(){
  if(idle()){
    if(raf)cancelAnimationFrame(raf);
    raf=0;pointer.strength=0;last=0;
    motion?.progress(1);
    if(transition)transition.frame(Infinity);
    if(window.RIVER)draw();
  }else startLoop();
  const p=paused||reduced.matches;
  document.body.classList.toggle('still',p);
  $('motion').setAttribute('aria-pressed',String(p));
  $('motion').disabled=reduced.matches;
  $('motion').title=reduced.matches?'已跟随系统减少动态效果':p?'恢复水流':'暂停水流';
  $('motion').setAttribute('aria-label',$('motion').title);
  $('motion').querySelector('use').setAttribute('href',p?'#play':'#pause');
}
$('motion').onclick=()=>{paused=!paused;sync()};
reduced.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
resize();sync();
window.RIVER={view,compareMap,get comparing(){return comparing},get enlarged(){return large},highlight,layout,move,at,resize,nearest,course,redraw:draw,
  get webgl(){return Valley.ready},get approach(){return amount},get camera(){return {...target}},
  get paused(){return idle()},get elapsed(){return elapsed},get pose(){return {...pose}},
  regionPath,get moving(){return !!transition},get points(){return visible},get total(){return pool.length}};
// Small static maps load in the background. WebGL waits until the first approach.
window.addEventListener('load',()=>{
  const defer=window.requestIdleCallback||((fn)=>setTimeout(fn,250));
  defer(()=>{if(mode==='home'&&!idle())Valley.load(frame)});
},{once:true});
})();
