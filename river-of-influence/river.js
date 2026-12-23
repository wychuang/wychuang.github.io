(() => {
'use strict';
const G=RIVER_GEOMETRY, $=id=>document.getElementById(id);
const scene=$('scene'),canvas=$('river'),water=$('water'),labels=$('river-labels');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let frame,mode='home',year=null,motion=null;
let camera={x:0,y:0,zoom:1},target={...camera};
const ctx=canvas.getContext('2d'),cache=new Map();
const current=$('current'),space=$('stream-space');
let paused=false,elapsed=0,highlighted=null,hovered=null,active=null,box;
let pool=[],visible=[],annual=[],previousLights=[],transition,focus,guide;
let prevFrame=0;
const repeats=new Map();
for(const r of RIVER_DATA.entries)repeats.set(r.key,1+(repeats.get(r.key)||0));
const course=y=>pool.filter(p=>p.year===y).sort((a,b)=>a.t-b.t);
const intro={amount:0,cross:0,lift:0,away:0};
const ramp=(a,b,t)=>{const v=G.clamp((t-a)/(b-a),0,1);return v*v*(3-2*v)};
const mix=(x,y,t)=>x+t*(y-x);
const idle=()=>reduced.matches||paused||document.hidden;
const size=()=>G.frame(water.clientWidth,water.clientHeight);
const at=y=>G.project(G.point(y+.5,frame.portrait,.47),frame,camera);
const focusYear=()=>year>=2004&&!current.hidden;
const announce=(type,p)=>window.dispatchEvent(new CustomEvent('river-'+type,{detail:p}));
let markers=[],controls,headline;
function layout(){
  controls=document.querySelector('.tools').getBoundingClientRect();
  headline=$('intro').getBoundingClientRect();
  markers=[...labels.children].map(pin=>({
    pin,year:+pin.dataset.at,width:pin.offsetWidth,height:pin.offsetHeight,
    radius:pin.querySelector('.portrait').offsetWidth/2
  }));
  if(focusYear()){
    const {left,top,width:w,height:h}=space.getBoundingClientRect();
    const rebuild=!box||box.w!==w||box.h!==h||box.portrait!==frame.portrait||annual[0]?.year!==year;
    box={left,top,w,h,portrait:frame.portrait};
    if(rebuild){
      annual=Valley.prepare(course(year),year,box,frame.portrait);
    }
  }
  update();
}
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
    placed.push(b);
    pin.classList.toggle('flipped',flip);
    pin.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
  }
}
function update(){
  const {zoom}=camera;
  document.body.classList.toggle('can-drag',zoom>1.01);
  $('zoom-in').disabled=target.zoom>2.68;
  $('zoom-out').disabled=target.zoom<1.02;
  $('reset').disabled=target.zoom<=1.01;
  const details=mode==='home'&&camera.zoom>1.10;
  $('intro').inert=details;
  document.body.classList.toggle('exploring',details);
  $('preview').hidden=true;
  placeMarkers();
  visible=focusYear()?annual:pool.map(p=>({...p,...G.project(p,frame,camera)}));
  draw();
}
function move(to,duration=.36){
  target=G.constrain(to,frame);
  motion?.kill();
  clearHover();
  if(idle()||document.body.classList.contains('keyboard')||!duration||
    (target.x===camera.x&&target.y===camera.y&&target.zoom===camera.zoom)){
    Object.assign(camera,target);
    update();return;
  }
  motion=gsap.to(camera,{...target,duration,ease:'power3.out',overwrite:true,onUpdate:update});
}
function overview(){return{x:0,y:0,zoom:1}}
function zoom(dir,point,factor){
  if(focusYear()||intro.amount>0)return;
  const p=point||G.project(G.point(2015.5,frame.portrait),frame,target),z=factor?G.clamp(target.zoom*factor,1,2.7):G.step(target.zoom,dir);
  const ratio=z/target.zoom;
  move({zoom:z,x:p.x-(p.x-target.x)*ratio,y:p.y-(p.y-target.y)*ratio},factor ? .2 : .34);
}
function resize(){
  const prev=frame;
  frame=size();
  if(!frame.w||!frame.h)return;
  // A return flight uses the last visible reach. When rotating the screen
  // its old bounds are no longer in the viewport.
  if(prev&&!focusYear()&&(prev.w!==frame.w||prev.h!==frame.h)){
    transition=null;intro.amount=0;intro.cross=0;intro.lift=0;box=null;
  }
  const {w,h,ww,hh,portrait}=frame;
  Brush.prepare(frame);
  if(!cache.has(portrait))cache.set(portrait,G.map(RIVER_DATA.entries,portrait));
  pool=cache.get(portrait);
  const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(4200000/(w*h)));
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  ctx?.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  scene.style.width=ww+'px';scene.style.height=hh+'px';
  scene.classList.toggle('panorama',ww<w-1);
  if(prev){
    motion?.kill();
    const next=prev.portrait===portrait?{zoom:target.zoom,x:target.x*w/prev.w,y:target.y*h/prev.h}:overview();
    target=G.constrain(next,frame);Object.assign(camera,target);
  }
  clearHover();
  layout();
}
// Advance by painted frames. A slow shader compile or a busy main thread
// cannot skip across the middle of a flight and leave the river behind.
function fly(to,duration){
  const start=intro.amount,travel=intro.cross,altitude=intro.lift;
  const lift=Math.min(1.36,.44*Math.sqrt(Math.max(0,Math.abs(travel)-1)));
  let progress=0;
  transition={progress(dt){
    progress=Math.min(1,progress+dt/duration);
    const a=ramp(0,1,progress);
    intro.amount=mix(start,to,a);
    intro.cross=travel*(1-a);
    intro.away=Math.abs(travel)*a;
    intro.lift=altitude*(1-a)+lift*4*a*(1-a);
    if(progress===1){
      intro.amount=to;intro.cross=0;intro.lift=0;transition=null;
      previousLights=[];
      if(!to)active=null;
    }
  }};
  prevFrame=0;
}
function view(m,y,restore,id,member=0){
  const previous=year,was=focusYear(),anchor=active;
  mode=m;year=y;motion?.kill();clearHover();highlighted=null;
  if(m!=='home'&&!was)Object.assign(target,camera);
  const animate=!idle()&&!document.body.classList.contains('keyboard')&&!!ctx;
  const returning=was&&animate&&m==='home'&&intro.amount>0;
  current.hidden=!(year>=2004)&&!returning;
  current.inert=returning;
  document.body.classList.toggle('expanded',focusYear());
  if(focusYear()){
    active=id==null?null:{id,member,since:elapsed};
    if(!was||year!==previous){
      const along=animate&&was&&intro.amount>.55;
      const dist=along?(previous-year)+intro.cross:0;
      guide=along?null:active;
      transition=null;
      previousLights=along?annual:[];
      intro.away=0;
      if(!animate){intro.amount=1;intro.lift=0}
      if(animate&&!was&&intro.amount&&year!==focus)intro.amount=0;
      if(was&&intro.amount<=.55&&animate&&previous!==year)intro.amount=Math.min(intro.amount,.14);
      focus=year;
      intro.cross=dist;
      if(animate){
        if(active&&!was)active.since+=.88;
        fly(1,along?Math.min(2060,500+230*Math.sqrt(Math.abs(dist))+22*Math.abs(dist)):Math.max(340,1640*(1-intro.amount)));
      }
    }
    $('year-back').disabled=year===2004;
    $('year-forward').disabled=year===2026;
    $('year-list').querySelector('time').textContent=year;
    $('year-list').querySelector('span').textContent=course(year).length+' 个光点';
  }else{
    transition=null;
    guide=anchor;
    if(returning){
      fly(0,Math.max(200,1210*intro.amount));
    }else{
      intro.amount=0;intro.cross=0;intro.lift=0;active=null;previousLights=[];
    }
    target=G.constrain(restore||overview(),frame);Object.assign(camera,target);
  }
  layout();
  if(focusYear())announce('hover',null);
}
function highlight(y){
  highlighted=y;
  if(idle())draw();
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
function ring(p){
  const {x,y}=p;
  dab(halo,x,y,38,38,1);
  ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);
  ctx.strokeStyle='#071939';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='#ffe0a0';ctx.lineWidth=1.5;ctx.stroke();
  dab(mote,x,y,8,8,1);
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
  const {x,y,z,spark,phase,k}=p;
  const wave=(.5+.5*Math.cos(6.7*z-elapsed*1.57+1.4*p.u))**6;
  const flicker=.5+.5*Math.cos(phase+2.2*elapsed);
  const power=.56+.21*spark+.18*flicker+.56*wave;
  const s=(mobile?2.1:3.25)*(.8+.32*spark+.34*wave)*k;
  const intensity=alpha*Math.min(.98,power)*(.77+.23*wave);
  dab(halo,x,y,s*5.2,s*4.5,intensity*.7);
  dab(glint,x,y,s*5,s*4,intensity);
  // Stagger and break the vertical reflection with the same current.
  for(let j=0;j<3;j++){
    const t=elapsed*3+phase+j*1.5;
    dab(glint,x+Math.cos(t)*s*.43,y+s*(1.05+j*.84),s*(3+.91*Math.cos(t)),s*.64,intensity*(.64-j*.19));
  }
  if(!mobile){
    dab(glint,x,y,s*1.18,s*(5+wave*4),intensity*.76);
    dab(glint,x,y,s*7,s*.86,intensity*.58);
  }
}
function drawValley(t,cam){
  const cross=Math.abs(intro.cross);
  const small=box.h<245||box.w<490;
  const a=ramp(.03,.75,t)*(1-ramp(.08,.87,cross));
  Valley.draw(ctx,box,frame,annual,t,pointer,elapsed,cam,intro.cross,previousLights,intro.lift);
  if(cross>0&&intro.away<1)for(const p of previousLights)riverLight(p,small,1-ramp(.08,.94,intro.away));
  let selected;
  for(const p of annual){
    if(p.id===active?.id&&p.member===active.member)selected=p;
    if(a>0)riverLight(p,small,a);
  }
  if(selected&&cross<.8){
    const l=ramp(0,.11,t)*(1-ramp(.04,.8,cross));
    const trail=l*(1-ramp(.41,.81,t));
    if(trail>0){
      dab(halo,selected.x,selected.y,66,57,trail);
      dab(glint,selected.x,selected.y,48,44,trail);
      dab(glint,selected.x,selected.y,78,7,trail*.92);
      dab(glint,selected.x,selected.y,9,52,trail*.86);
    }
    lantern(selected,true,small,l*ramp(.28,.76,t));
  }
  if(hovered&&hovered!==selected&&t===1&&focusYear())ring(hovered);
}
const reader=$('reader'),title=$('intro');
function draw(){
  if(!frame)return;
  const {w,h}=frame,t=intro.amount;
  const cam=(t>0||focusYear())&&t<1&&box&&ctx?Valley.approach(box,frame,camera,t,annual,guide):camera;
  const {cx=0,cy=0,roll=0}=cam;
  if(t<.6){
    const dx=cam.x+cam.zoom*frame.x-cx,dy=cam.y+cam.zoom*frame.y-cy;
    scene.style.transform='translate3d('+cx+'px,'+cy+'px,0) rotate('+roll+'rad) translate('+dx+'px,'+dy+'px) scale('+cam.zoom+')';
  }
  scene.style.opacity=ctx?1-ramp(.16,.58,t):1;
  const home=mode==='home',out=home&&t>0;
  document.body.classList.toggle('returning',out);
  const captions=ramp(.01,.19,t);
  labels.style.opacity=title.style.opacity=1-captions;
  if(t===0){title.style.opacity='';labels.style.opacity=''}
  current.style.opacity=ramp(.60,.94,t);
  current.inert=out||t<.67;
  if(focusYear()||out){
    const show=ramp(.43,.78,t);
    reader.style.opacity=show;
    reader.style.transform='translate3d(0,'+(1-show)*(frame.portrait?48:12)+'px,0)';
    reader.inert=out||show<.1;
    title.inert=!home||camera.zoom>1.1;
    if(!home&&t===1)title.hidden=true;
  }else{
    reader.style.opacity=reader.style.transform='';
    reader.hidden=home;reader.inert=false;
    if(home)current.hidden=true;
  }
  if(!ctx)return;
  ctx.globalAlpha=1;
  ctx.clearRect(0,0,w,h);
  if(t<.55){
    const fade=1-ramp(.04,.51,t);
    ctx.save();
    ctx.translate(cx,cy);ctx.rotate(roll);ctx.translate(-cx,-cy);
    Brush.sky(ctx,elapsed,frame,cam,fade);
    overviewFlow(cam,fade);
    drawLights(cam,fade);
    ctx.restore();
  }
  if((t>0||focusYear())&&box)drawValley(t,cam);
  else Valley.hide();
}
function overviewFlow(cam,fade){
  const f=frame;
  ctx.save();
  ctx.translate(f.x*cam.zoom+cam.x,f.y*cam.zoom+cam.y);
  ctx.scale(f.scale*cam.zoom,f.scale*cam.zoom);
  for(let j=0;j<20;j++){
    const u=.08+.84*j/20;
    const phase=(elapsed*(1.56+.11*Math.cos(j))+j*.089+Math.sin(j*2)*.68+12)%8;
    for(let a=-1;a<3;a++){
      const start=phase+8*a;
      if(start>23||start<-2.7)continue;
      const pts=[];
      for(let i=0;i<=22;i++){
        const k=i/22,d=start+2.7*k;
        if(d<0||d>23)continue;
        const p=G.point(2004+d,f.portrait,u+.03*Math.sin(d*4+j+elapsed));
        pts.push([p.x,p.y,Math.sin(k*Math.PI)*(.68+d*.084)*(.68+.32*Math.sin(7*k))]);
      }
      if(pts.length<3)continue;
      ctx.globalAlpha=(.32+.27*Math.sin(j*32))*fade;
      ctx.fillStyle=j%3===0?'#7ce5e6':'#fff2b5';
      ctx.beginPath();
      for(const [x,y,s] of pts)ctx.lineTo(x,y-s);
      for(let i=pts.length-1;i>=0;i--){const [x,y,s]=pts[i];ctx.lineTo(x,y+s)}
      ctx.fill();
    }
  }
  ctx.restore();
}
function drawLights(cam,fade){
  const {w,h,scale}=frame;
  const depthScale=G.clamp(Math.sqrt(scale*cam.zoom),.64,1.65);
  const light=pointer.strength;
  const still=cam===camera;
  for(const p of (still?visible:pool)){
    const {x,y}=still?p:G.project(p,frame,cam);
    if(!cam.roll&&(x<-25||x>w+25||y<-25||y>h+25))continue;
    const alpha=!still&&p.year===focus?fade*(1-ramp(.035,.25,intro.amount)):fade;
    const depth=(p.year+p.t-2004)/23;
    const phase=depth*17.9-elapsed*1.34+.98*p.u+.14*Math.sin(p.phase);
    const wave=(.5+.5*Math.cos(phase))**10;
    const pulse=(.5+.5*Math.sin(elapsed*1.9+p.phase))**6;
    const near=light*Math.max(0,1-((x-pointer.x)**2+(y-pointer.y)**2)/4400);
    const power=highlighted?(p.year===highlighted?1.6:.03):wave*.91+near*.86;
    const size=(.65+depth*.7)*depthScale*(.6+.8*p.spark);
    const brightness=(.32+.5*p.spark+.38*pulse)*(highlighted&&p.year!==highlighted?.25:1);
    const gleam=power*(.31+p.spark*.73)+pulse*.19;
    if(gleam>.17){
      const length=size*(6+gleam*10),thickness=size*(2+gleam*3);
      ctx.save();ctx.translate(x,y);ctx.rotate(p.angle);
      dab(glint,0,0,length,thickness,gleam*alpha);
      ctx.restore();
    }
    if(power>.28)dab(halo,x,y,size*9,size*5,power*.46*alpha);
    const r=size*(.8+.47*gleam);
    dab(glint,x,y,r*7,r*5,(brightness*.38+gleam*.52)*alpha);
  }
  if(hovered&&cam===camera)ring(hovered);
}
const pointer={x:0,y:0,sx:0,sy:0,strength:0,target:0};
function nearest(x,y,touch=false){
  if(!ctx||Math.abs(intro.cross)>.12||(!focusYear()&&intro.amount>0)||(focusYear()&&intro.amount<.9))return null;
  let best=null,limit=(focusYear()?touch?24:17:touch?19:12)**2;
  for(const item of visible){
    const d=(item.x-x)**2+(item.y-y)**2;
    if(d<limit){best=item;limit=d}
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
  if(p===hovered)return;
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
  if(focusYear()||intro.amount>0)return;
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
  if(Math.abs(intro.cross)>.12||!focusYear()&&intro.amount>0||focusYear()&&intro.amount<.9)return;
  const p=nearest(e.clientX,e.clientY,e.pointerType!=='mouse');
  if(p)announce('select',p);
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
  if(focusYear()||e.target.closest('#reader,header,footer')||e.metaKey||!e.deltaY)return;
  e.preventDefault();
  const change=G.clamp(e.deltaY*(e.deltaMode?18:1),-110,110);
  zoom(0,{x:e.clientX,y:e.clientY},Math.exp(-change*(e.ctrlKey ? .009 : .00175)));
},{passive:false});
$('zoom-in').onclick=()=>zoom(1);
$('zoom-out').onclick=()=>zoom(-1);
$('reset').onclick=()=>move(overview());
let last=0,raf=0;
function animate(now){
  raf=0;
  if(idle())return;
  if(transition||now-last>=1000/48){
    const dt=Math.min((now-last)*.001,.06);
    elapsed+=dt;last=now;
    const step=1-Math.exp(-dt*12);
    pointer.strength+=(pointer.target-pointer.strength)*step;
    if(!hovered){
      pointer.sx+=(pointer.x-pointer.sx)*step;
      pointer.sy+=(pointer.y-pointer.sy)*step;
    }
    if(transition){
      transition.progress(prevFrame?Math.min(now-prevFrame,34):0);
      prevFrame=now;
    }
    if(!motion?.isActive())draw();
  }
  raf=requestAnimationFrame(animate);
}
function sync(){
  if(idle()){
    pointer.strength=0;last=0;
    motion?.progress(1);transition?.progress(Infinity);draw();
  }else if(!raf)raf=requestAnimationFrame(animate);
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
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',sync);
resize();sync();
// Pay setup and upload costs between interactions, not on the first draw.
const defer=window.requestIdleCallback||((f)=>setTimeout(f,65));
const queue=[...new Set([2008,2015,2024,2004,2026,...Array.from({length:23},(_,i)=>2004+i)])];
function prepareNext(){
  if(!queue.length)return;
  if(document.hidden){document.addEventListener('visibilitychange',prepareNext,{once:true});return}
  if(!transition&&!motion?.isActive())Valley.warm(queue.shift(),frame);
  if(queue.length)setTimeout(()=>defer(prepareNext),95);
}
defer(prepareNext);
window.RIVER={view,highlight,layout,move,at,resize,nearest,course,
  get webgl(){return Valley.ready},get approach(){return intro.amount},get camera(){return {...target}},get paused(){return idle()},get elapsed(){return elapsed},
  get points(){return visible},get total(){return pool.length}};
})();
