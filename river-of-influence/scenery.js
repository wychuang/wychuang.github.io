// Ink accents above the relief. A tree or pavilion is rooted at a surveyed
// bank or shoal, so the same landmark is seen from neighbouring editions.
const Scenery=(()=>{
'use strict';
const G=RIVER_GEOMETRY;
const {min,max,sqrt}=Math;
const canvas=document.getElementById('ink'),c=canvas.getContext('2d');
let last,sites,vertical,banks,ready=false;
const sheet=new Image();
sheet.decoding='async';sheet.fetchPriority='low';
sheet.onload=async()=>{
  try{await sheet.decode()}catch{}
  ready=true;last=null;
  if(!window.RIVER?.moving)window.RIVER?.redraw();
};
function load(){if(!sheet.src)sheet.src='art/ink.webp?v=9'}
const shapes={pine:i=>[i*192,891,192,210],house:()=>[768,891,216,225],
  peak:i=>[444*(i%3),297*Math.floor(i/3),444,297]};
// Place the nearest bank in front of its foot, with room for the canopy.
function plan(portrait){
  const rand=G.seed(8901),list=[];
  const bounds=Array.from({length:23},(_,i)=>G.bounds(2004+i,portrait));
  function add(date,u,kind,index,size,lift=0,island=false){
    const p=G.point(date,portrait,u);
    const b=bounds[Math.floor(date)-2004];
    list.push({p,kind,tile:shapes[kind](index),size,date,width:b.w,height:b.h,lift,island});
  }
  const houses=[[2004.63,0],[2007.96,1],[2010.19,0],[2013.24,0],[2016.48,0],[2019.43,1],[2021.82,1],[2024.55,1],[2026.24,1]];
  for(let year=2004;year<=2026;year++){
    for(const shore of [0,1]){
      const sign=shore?1:-1;
      const at=year+.11+rand()*.77;
      add(at,shore+sign*(.28+.29*rand()),'peak',(year*5+shore*4)%9,.33+.16*rand());
      const anchor=year+.08+.81*rand();
      for(let i=0;i<5;i++){
        const date=G.clamp(anchor+.18*(rand()-.5),2004.01,2026.99);
        add(date,shore+sign*(.048+.14*rand()),'pine',i%4,.04+.072*rand(),rand()*.018);
      }
    }
  }
  for(const [date,shore] of houses){
    add(date,shore+(shore?.086:-.086),'house',0,.126);
    add(date+.049,shore+(shore?.12:-.12),'pine',2,.088);
  }
  for(const a of G.islands){
    if(a.at===2018.48)add(a.at,a.u,'house',0,.137,0,true);
    for(let i=0;i<8;i++){
      const v=(rand()*.39+.24)*(i%2?1:-1),[x,r]=G.islandEdge(a,v);
      add(a.at+a.len*v,x+(rand()-.5)*r*.9,'pine',i%4,.035+.047*rand(),.003,true);
    }
  }
  return list.sort((a,b)=>a.island-b.island||(a.kind!=='peak')-(b.kind!=='peak')||a.p.y-b.p.y);
}
function shoal(a,v,t){
  const shore=new Path2D();
  for(const sign of [-1,1])for(let i=-23;i<=23;i++){
    const w=i*sign/23,[x,r]=G.islandEdge(a,w);
    const p=G.project3(G.point(a.at+w*a.len,vertical,x+r*sign),v);
    if(p.k<0||p.k>4)return;
    shore.lineTo(p.x,p.y);
  }
  shore.closePath();
  const q=G.project3(G.point(a.at,vertical,a.u),v);
  const r=Math.max(5,Math.min(140,v.sy*q.k*G.bounds(Math.floor(a.at),vertical).h*a.len));
  const fill=c.createLinearGradient(q.x,q.y-r,q.x,q.y+r);
  fill.addColorStop(0,'#123452');fill.addColorStop(.34,'#007576');
  fill.addColorStop(.60,'#124c4e');fill.addColorStop(1,'#031c33');
  c.globalAlpha=.95-.61*t;
  c.fillStyle=fill;c.fill(shore);
  c.globalAlpha=.89-.18*t;c.lineWidth=.9+.68*t;
  c.strokeStyle='#fdd58d';c.stroke(shore);
}
// Shoreline ink sharpens the software view too. Clip mountains to the dry
// side of the same contours, so a pine or a peak can never mask a light.
function landMask(v,frame,t){
  const cut=new Path2D();
  cut.rect(-1,-1,frame.w+2,frame.h+2);
  const stop=v.bend>0?v.cy+.78/(v.bend*v.sy):Infinity;
  for(const [i,bank] of banks.entries()){
    const line=new Path2D();
    for(let j=0;j<bank.length;j++){
      const p=bank[j];
      const z=(Math.min(p.y,stop)-v.cy)*v.sy,k=1/(1-z*v.bend);
      const x=v.ox+((p.x-v.cx)*v.sx+v.shear*z)*k,y=v.oy+z*k;
      if(!i&&!j)cut.moveTo(x,y);else cut.lineTo(x,y);
      line.lineTo(x,y);
    }
    c.globalAlpha=t*(Valley.ready?.28:.86);
    c.strokeStyle='#f8cf78';c.lineWidth=1.15;c.stroke(line);
  }
  cut.closePath();c.clip(cut,'evenodd');
}
function draw(v,frame,t,travel){
  if(!c)return;
  load();
  const key=[v.cx,v.cy,v.ox,v.oy,v.sx,v.sy,v.bend,v.shear,t,frame.w,frame.h,travel];
  if(last&&key.every((x,i)=>x===last[i]))return;
  last=key;
  const ratio=min(devicePixelRatio,Valley.lite?1.08:1.55,sqrt((Valley.lite?970000:1680000)/(frame.w*frame.h)));
  const W=Math.round(frame.w*ratio),H=Math.round(frame.h*ratio);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  c.setTransform(W/frame.w,0,0,H/frame.h,0,0);c.clearRect(0,0,frame.w,frame.h);
  if(vertical!==frame.portrait){
    vertical=frame.portrait;sites=plan(vertical);
    banks=[0,1].map(side=>Array.from({length:23*42+1},(_,i)=>G.point(side?2027-i/42:2004+i/42,vertical,side)));
  }
  for(const a of G.islands)shoal(a,v,t);
  if(!ready)return;
  const opacity=min(1,t*1.07);
  let clipped=t>.03;
  if(clipped){c.save();landMask(v,frame,t)}
  for(const site of sites){
    if(clipped&&site.island){c.restore();clipped=false}
    if(!site.island&&t<.03)continue;
    const {kind,p,size,width,height,tile,lift}=site;
    const ground=G.project3(p,v);
    if(ground.k<0||ground.k>2.2||!site.island&&ground.x<frame.w*.22&&!vertical)continue;
    const scale=sqrt(v.sx*width*v.sy*height)*ground.k;
    const h=scale*size;
    if(ground.x<-h||ground.x>frame.w+h||ground.y<-h||ground.y>frame.h+h)continue;
    const q=G.project3(p,v,scale*lift*v.tilt);
    const w=h*tile[2]/tile[3];
    const weight=site.island?.8+.2*t:opacity;
    c.globalAlpha=weight*(kind==='peak'?.76:1)*min(1,max(0,2.5-ground.k));
    c.drawImage(sheet,...tile,q.x-w*.5,q.y-h*.94,w,h);
  }
  if(clipped)c.restore();
  c.globalAlpha=1;
}
return {draw};
})();
