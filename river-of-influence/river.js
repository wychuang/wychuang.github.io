(() => {
'use strict';
const G=RIVER_GEOMETRY, $=id=>document.getElementById(id);
const scene=$('scene'),canvas=$('river'),water=$('water'),labels=$('river-labels');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let frame,mode='home',year=null,motion=null;
let camera={x:0,y:0,zoom:1},target={...camera};
let paused=false,elapsed=0,render=()=>{},resetArt=()=>{},available=false;
const idle=()=>reduced.matches || paused || document.hidden;
const size=()=>G.frame(water.clientWidth,water.clientHeight);
const at=y=>G.project(G.point(y,frame.portrait),frame,camera);
let markers=[],leftBank=0,controls,headline;
function layout(){
  leftBank=frame.portrait?0:$('reader').offsetLeft+$('reader').offsetWidth;
  controls=document.querySelector('.tools').getBoundingClientRect();
  headline=$('intro').getBoundingClientRect();
  markers=[...labels.children].map(pin=>({
    pin,year:+pin.dataset.at,width:pin.offsetWidth,height:pin.offsetHeight,
    radius:pin.querySelector('.portrait').offsetWidth/2
  }));
  placeMarkers();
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
  const {x,y,zoom}=camera, f=frame;
  scene.style.transform='translate3d('+(x+zoom*f.x)+'px,'+(y+zoom*f.y)+'px,0) scale('+zoom+')';
  document.body.classList.toggle('can-drag',zoom>1.01);
  $('zoom-in').disabled=target.zoom>2.68;
  $('zoom-out').disabled=target.zoom<1.02;
  $('reset').disabled=target.zoom<=1.01;
  const details=mode==='home'&&camera.zoom>1.10;
  $('intro').inert=details;
  document.body.classList.toggle('exploring',details);
  $('preview').hidden=true;
  placeMarkers();
  positionBoat();
  render();
}
function move(to,duration=.36){
  target=G.constrain(to,frame,vessel.visible);
  motion?.kill();
  if(idle()||document.body.classList.contains('keyboard')||!duration||
    (target.x===camera.x&&target.y===camera.y&&target.zoom===camera.zoom)){
    Object.assign(camera,target);
    update();return;
  }
  motion=gsap.to(camera,{...target,duration,ease:'power3.out',overwrite:true,onUpdate:update});
}
function overview(){return{x:0,y:0,zoom:1}}
function zoom(dir,point,factor){
  const p=point||G.project(G.point(year||2016,frame.portrait),frame,target),z=factor?G.clamp(target.zoom*factor,1,2.7):G.step(target.zoom,dir);
  const ratio=z/target.zoom;
  move({zoom:z,x:p.x-(p.x-target.x)*ratio,y:p.y-(p.y-target.y)*ratio},factor ? .2 : .34);
}
function resize(){
  frame=size();
  scene.style.width=frame.ww+'px';scene.style.height=frame.hh+'px';
  resetArt();
  layout();
  move(focus(year),0);
}
const vessel={visible:false,pos:2004},boat=$('boat');
let journeyMotion=null;
const narrow=()=>frame.w<=850||frame.portrait;
function positionBoat(){
  if(!vessel.visible){boat.hidden=true;return}
  const p=at(vessel.pos),h=frame.h,w=frame.w;
  const bottom=frame.portrait?h*.32-3:h-65;
  boat.hidden=p.x<leftBank+24||p.x>w-23||p.y>bottom||p.y<105;
  boat.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
}
function focus(year){
  if(!year||year<2004)return overview();
  const {w,h,portrait}=frame;
  const small=narrow(),x=portrait ? .47 : small ? .8 : .712;
  const aimY=portrait ? .254 : small ? .57 : .553;
  const p=G.project(G.point(year,portrait),frame,overview());
  let z=small&&portrait?1.34:small?1.45:1.38;
  // A very early or late bend can be near the image boundary. The camera
  // pans along that bank instead of blindly centering a crop beyond the image.
  if(portrait)z=Math.max(1.42,(.32-aimY)*h/(frame.y+frame.hh-p.y));
  if(!portrait&&p.x<w*x)z=Math.max(z,Math.max(w*(small ? .70 : .59),leftBank+68)/p.x);
  z=G.clamp(z,1.25,2.7);
  return {zoom:z,x:w*x-p.x*z,y:h*aimY-p.y*z};
}
function view(m,y,restore){
  const previous=year;
  const canTravel=vessel.visible&&Math.abs(y-previous)<=3&&!idle()&&!document.body.classList.contains('keyboard');
  mode=m;year=y;vessel.visible=m!=='home'&&y>=2004;
  layout();
  journeyMotion?.kill();
  if(vessel.visible){
    boat.querySelector('time').textContent=y;
    if(canTravel)journeyMotion=gsap.to(vessel,{pos:y,duration:.44,ease:'power2.inOut',onUpdate:positionBoat});
    else vessel.pos=y;
  }
  move(restore||focus(y),canTravel&&Math.abs(y-previous)===1 ? .44 : .36);
  positionBoat();
}

function highlight(y){
  const p=y?at(y):null;
  $('glow').hidden=!y;
  if(y)$('glow').style.transform='translate('+p.x+'px,'+p.y+'px)';
}
const glow=document.createElement('i');glow.id='glow';glow.hidden=true;water.append(glow);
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
  const c=drag.cam,z=G.clamp(c.zoom*(p.gap?p.gap/drag.gap:1),1,2.7);
  move({zoom:z,x:p.x+(c.x-drag.x)*z/c.zoom,y:p.y+(c.y-drag.y)*z/c.zoom},0);
});
function release(e){
  if(!fingers.delete(e.pointerId))return;
  if(drag?.moved&&e.type==='pointerup'&&e.target.closest('.pin')){
    swallowed.add(e.pointerId);
    setTimeout(()=>swallowed.delete(e.pointerId),400);
  }
  const close=drag&&!drag.moved&&e.type==='pointerup'&&mode!=='home';
  grab(true);
  if(close)window.dispatchEvent(new Event('river-dismiss'));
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
  if(e.target.closest('#reader,header,footer')||e.metaKey||!e.deltaY)return;
  e.preventDefault();
  const change=G.clamp(e.deltaY*(e.deltaMode?18:1),-110,110);
  zoom(0,{x:e.clientX,y:e.clientY},Math.exp(-change*(e.ctrlKey ? .009 : .00175)));
},{passive:false});
$('zoom-in').onclick=()=>zoom(1);
$('zoom-out').onclick=()=>zoom(-1);
$('reset').onclick=()=>move(overview());
// The river is a ribbon mesh in painting coordinates. Local downstream and
// cross-stream coordinates follow each bend; no part of the landscape is warped.
function waterRenderer(){
  const gl=canvas.getContext('webgl',{alpha:true,depth:false,antialias:false,premultipliedAlpha:false,powerPreference:'low-power',preserveDrawingBuffer:true});
  if(!gl)return;
  const program=gl.createProgram();
  function shader(type,source){
    const s=gl.createShader(type);
    gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec4 river;
    uniform vec4 projection;
    varying highp vec2 st;
    varying highp vec2 pos;
    void main(){
      st=river.zw;
      pos=river.xy*projection.xy+projection.zw;
      gl_Position=vec4(pos.x*2.-1.,1.-pos.y*2.,0.,1.);
    }
  `);
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 st;
    varying vec2 pos;
    uniform sampler2D field;
    uniform float time;
    uniform vec2 aspect;
    uniform vec4 wakes[6];
    uniform vec3 cursor;
    uniform vec2 boat;
    float noise(vec2 v){return texture2D(field,v/256.).r;}
    float bell(float f){return exp(-f*f);}
    void main(){
      float t=st.x,u=st.y;
      float edge=(1.-smoothstep(.26,1.,abs(u)))*smoothstep(0.,1.,t)*(1.-smoothstep(21.2,23.,t));
      if(edge<.001)discard;
      float depth=.34+.66*smoothstep(0.,20.,t);
      vec2 p=pos*aspect;
      float wave=0., gleam=0.;
      for(int i=0;i<6;i++){
        vec4 w=wakes[i];
        if(w.w>0.){
          float d=length((pos-w.xy)*aspect);
          float a=d-w.z*.146;
          float strength=bell(a*26.)*w.w;
          wave+=sin(a*133.)*strength;
          gleam+=strength;
        }
      }
      float nearMouse=bell(length(p-cursor.xy*aspect)*12.)*cursor.z;
      float nearBoat=bell(length(p-boat*aspect)*17.);
      u+=.075*wave+.065*nearMouse*sin(time*4.+t)+.045*nearBoat*sin(t*13.-time*3.);
      float phase=t*.79-time*1.12;
      float swell=pow(.5+.5*cos(phase+.58*sin(t*.59)+u*1.6),8.);
      float second=pow(.5+.5*sin(t*1.6-time*1.48+u*2.),9.);
      float distanceDown=t-time*1.15;
      float big=noise(vec2(t*.84-time*.53,u*3.+time*.09));
      float stream=u+.078*sin(t*1.4+u*5.-time*.83)+.10*(big-.5)+.022*cos(4.*t+u*13.-time*1.67);
      float streak=noise(vec2(distanceDown*2.8,stream*27.));
      float foam=noise(vec2(t*34.-time*15.,stream*74.));
      float foil=noise(vec2(distanceDown*9.,stream*67.));
      float thread=smoothstep(.63,.94,noise(vec2(distanceDown*2.6+big*.6,stream*19.+big*.7)));
      float chop=noise(vec2(t*11.-time*5.,stream*8.+big));
      float crest=smoothstep(.62,.87,streak*.5+foil*.5);
      float wavefront=swell*(.65+.58*big)+second*.31;
      float light=wavefront+.88*gleam+.43*nearMouse+.65*nearBoat;
      float spark=smoothstep(.75,.91,foam*.54+foil*.46);
      float hot=thread*(.22+.53*streak)*chop+.66*crest+spark;
      float shine=clamp(.33*light*(.35+big)+hot*(.35+1.85*light)+.27*wave,0.,1.);
      vec3 blue=vec3(.035,.165,.51);
      vec3 amber=vec3(1.,.60,.14);
      vec3 lit=mix(amber,vec3(1.,.952,.715),smoothstep(.04,.72,shine));
      vec3 col=mix(blue,lit,smoothstep(.015,.22,shine));
      // The cool trough just ahead of each crest makes the wave legible
      // even where the painting already has a strong highlight.
      float trough=pow(.5+.5*cos(phase-1.4+.58*sin(t*.59)+u*1.6),5.);
      float shadow=trough*(1.-smoothstep(.01,.33,shine))*.30;
      col=mix(col,blue,shadow*2.8);
      float opacity=(.09+.19*light+.86*shine+shadow)*edge*depth;
      gl_FragColor=vec4(col,clamp(opacity,0.,.95));
    }
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc=key=>gl.getUniformLocation(program,key);
  const projection=loc('projection'),clock=loc('time'),aspect=loc('aspect'),wakes=loc('wakes[0]'),cursor=loc('cursor'),boat=loc('boat');
  const mesh=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
  const index=gl.getAttribLocation(program,'river');
  gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,4,gl.FLOAT,false,0,0);
  const data=new Uint8Array(256*256);
  let seed=716;
  for(let i=0;i<data.length;i++){seed=(1664525*seed+1013904223)>>>0;data[i]=seed>>>24}
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,256,256,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  let vertices=0,orientation=null;
  resetArt=()=>{
    const {w,h,portrait}=frame;
    const ratio=Math.min(devicePixelRatio,1.8,Math.sqrt(2600000/(w*h)));
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    gl.viewport(0,0,canvas.width,canvas.height);
    if(orientation===portrait)return;
    orientation=portrait;
    const points=[];
    for(let t=0;t<=24;t+=1/32){
      const p=G.point(2004+t,portrait),a=G.point(2004+t-.05,portrait),b=G.point(2004+t+.05,portrait);
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
      // Narrow the strip around the inner bank of hairpins.
      const radius=p.radius*(.62+.39*Math.abs(dx/len));
      for(const u of [-1,1])points.push(p.x-dy/len*radius*u,p.y+dx/len*radius*u,t,u);
    }
    vertices=points.length/4;
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
  };
  render=()=>{
    const {w,h,scale,x,y}=frame,z=camera.zoom;
    gl.uniform4f(projection,scale*z/w,scale*z/h,(x*z+camera.x)/w,(y*z+camera.y)/h);
    gl.uniform2f(aspect,w/h,1);
    gl.uniform1f(clock,elapsed);
    gl.uniform3f(cursor,pointer.x,pointer.y,pointer.strength);
    const bp=vessel.visible?at(vessel.pos):{x:-1000,y:-1000};
    gl.uniform2f(boat,bp.x/w,bp.y/h);
    for(let i=0;i<6;i++){
      const wake=traces[i],age=elapsed-wake.start;
      packet[i*4]=wake.x;packet[i*4+1]=wake.y;
      packet[i*4+2]=age;packet[i*4+3]=Math.max(0,1-age/1.4)*wake.strength;
    }
    gl.uniform4fv(wakes,packet);
    gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLE_STRIP,0,vertices);
  };
  canvas.hidden=false;available=true;
}
const pointer={x:-1,y:-1,strength:0,target:0};
const traces=Array.from({length:6},()=>({x:0,y:0,start:-10,strength:0}));
const packet=new Float32Array(24);
let head=0,emitted=null,then=0,raf=0;
function trail(e,tap=false){
  if(idle()||!available)return;
  const x=e.clientX,y=e.clientY;
  pointer.x=x/frame.w;pointer.y=y/frame.h;
  pointer.target=1;
  if(!tap&&emitted&&(elapsed-emitted.t<.061||Math.hypot(x-emitted.x,y-emitted.y)<5))return;
  emitted={x,y,t:elapsed};
  Object.assign(traces[head],{x:pointer.x,y:pointer.y,start:elapsed,strength:tap?1:.55});
  head=(head+1)%traces.length;
}
function forget(){emitted=null;pointer.target=0}
water.addEventListener('pointermove',e=>trail(e));
water.addEventListener('pointerdown',e=>trail(e,true));
water.addEventListener('pointerleave',forget);
water.addEventListener('pointercancel',forget);
water.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')forget()});
function schedule(){
  if(!raf&&!idle()&&available)raf=requestAnimationFrame(animate);
}
function animate(now){
  raf=0;
  if(idle()||!available)return;
  if(now-then>=1000/60-1){
    const dt=Math.min((now-then)*.001,.09);
    elapsed+=dt;then=now;
    pointer.strength+=(pointer.target-pointer.strength)*(1-Math.exp(-dt*10));
    render();
  }
  schedule();
}
function stopRenderer(){
  available=false;canvas.hidden=true;render=resetArt=()=>{};sync();
}
function initRenderer(){
  try{waterRenderer()}catch(e){console.warn('静态河面',e.message);stopRenderer()}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopRenderer()});
canvas.addEventListener('webglcontextrestored',()=>{initRenderer();resetArt();update();sync()});

function sync(){
  if(idle()){forget();then=0;}else schedule();
  document.body.classList.toggle('still',idle()||!available);
  const p=idle()||!available;
  $('motion').setAttribute('aria-pressed',String(p));
  $('motion').disabled=!available||reduced.matches;
  $('motion').title=!available?'静态河面':reduced.matches?'已跟随系统减少动态效果':p?'恢复水流':'暂停水流';
  $('motion').setAttribute('aria-label',$('motion').title);
  $('motion').querySelector('use').setAttribute('href',p?'#play':'#pause');
}
$('motion').onclick=()=>{paused=!paused;sync()};
reduced.addEventListener('change',()=>{
  if(reduced.matches&&year){journeyMotion?.kill();vessel.pos=year}
  sync();move(target,0);
});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',sync);
initRenderer();resize();sync();
window.RIVER={view,highlight,layout,move,at,refresh:()=>render(),get camera(){return {zoom:target.zoom,x:target.x,y:target.y}},get paused(){return idle()||!available},get elapsed(){return elapsed},get webgl(){return available}};
})();
