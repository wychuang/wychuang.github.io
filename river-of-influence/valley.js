// A single river in world space. X runs across the water, Y is elevation,
// Z is distance downstream. Every unit of time keeps its own two banks.
const Valley=(()=>{
'use strict';
const {sin,cos,PI,pow,exp,abs,max,min,sqrt,hypot}=Math;
const G=RIVER_GEOMETRY,{clamp,seed}=G;
const surface=document.getElementById('valley');
const gl=surface.getContext('webgl2',{alpha:true,depth:true,antialias:false,powerPreference:'low-power'});
const length=1.86, near=4.6;
const station=y=>(y-2004)*length;
const date=z=>2004+z/length;
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,t){const x=clamp((t-a)/(b-a),0,1);return x*x*(3-2*x)}
let projection,land,post,vao,framebuffer,color,depth,edition;
let ready=false,failed=false,dirty=true;
const plate=new Float32Array(17*4);
const chunks=new Map();
const step=1/96;
// Look up the same cross-section from both the camera and the shader. Store
// the painted positions in a basis where the selected bend runs downstream.
function trace(y,portrait){
  const mid=G.point(y+.5,portrait,.47),a=G.point(y,portrait),b=G.point(y+1,portrait);
  const heading=Math.atan2(a.x-b.x,b.y-a.y),c=cos(heading),s=sin(heading);
  for(let i=0;i<=16;i++){
    for(let j=0;j<2;j++){
      const p=G.point(y+i/16,portrait,1-j),x=p.x-mid.x,z=p.y-mid.y;
      const k=4*i+2*j;
      plate[k]=x*c+z*s;plate[k+1]=z*c-x*s;
    }
  }
  return heading;
}
let heading=0;
const turn=t=>smooth(.07,.90,t);
// Both the painting and its light pass rotate about the tapped person. The
// projected mesh matches that pivot until the perspective camera takes over.
function approach(box,frame,base,amount,points,guide){
  const p=guide&&points.find(v=>v.id===guide.id&&v.member===guide.member);
  const at=t=>G.project(G.point(edition+t,frame.portrait),frame,base);
  const origin=G.project(G.point(edition+(p?.t??.5),frame.portrait,p?.u??.47),frame,base);
  const z=p?p.z-station(edition)-1.055:0;
  const k=near/(near-z*cos(.695));
  const endX=box.left+box.w*(.5+.504*k*(p?.wx||0));
  const endY=box.top+box.h*(.483+.718*k*z*sin(.695));
  const a=at(0),b=at(1);
  const len=max(1,hypot(a.x-b.x,a.y-b.y));
  const zoom=clamp((min(box.w*1.28,box.h*1.8)/len)**.8,1.45,5.4);
  const mag=zoom**smooth(0,.55,amount);
  const cx=mix(origin.x,endX,amount),cy=mix(origin.y,endY,amount);
  return {zoom:base.zoom*mag,x:cx-(origin.x-base.x)*mag,y:cy-(origin.y-base.y)*mag,
    cx,cy,roll:-heading*turn(amount),pivot:p};
}
function camera(box,amount,pointer,cam,frame,offset,lift=0){
  const {left,top,w,h}=box;
  const yaw=clamp((pointer.sx-left)/w-.5,-.6,.6)*pointer.strength;
  const pitch=clamp((pointer.sy-top)/h-.5,-.6,.6)*pointer.strength;
  const rise=smooth(.32,1,amount);
  const expand=smooth(.14,.94,amount);
  const a=mix(PI/2,.695+pitch*.036+lift*.41,rise);
  const b=heading*(1-turn(amount))+yaw*.052*rise;
  projection={
    x:left+w*.5,y:top+h*.483,
    sx:w*.504/(1+lift),sy:h*.718/(1+lift),lift,
    sa:sin(a),ca:cos(a),sb:sin(b),cb:cos(b),
    z0:station(edition)+1.055+offset,expand,rise,
    paper:frame.scale*cam.zoom*(1-expand),amount
  };
}
function project(x,z,y=0,u=.5,off=0){
  const p=projection,along=z-p.z0;
  let X=x*p.expand,Z=along*p.expand;
  if(p.expand<1){
    const t=(along+1.055)/length,k=clamp(t*16,0,16),i=min(15,Math.floor(k))*4;
    const horiz=j=>mix(mix(plate[i+j],plate[i+j+2],u),mix(plate[i+j+4],plate[i+j+6],u),k-i/4);
    X+=horiz(0)*p.paper/p.sx+off*(1-p.expand);
    Z+=horiz(1)*p.paper/p.sy+length*(t-clamp(t,0,1))*(1-p.expand);
  }
  const vx=X*p.sx*p.cb-Z*p.sy*p.sb;
  const vz=Z*p.cb+X*(p.sx/p.sy)*p.sb;
  const h=y*p.rise,k=near/(near-vz*p.ca-h*p.sa);
  return {x:p.x+vx*k,y:p.y+(vz*p.sa-h*p.ca)*p.sy*k,k};
}
// A crest or pine can hide the far edge of the river. Reserve this margin
// for both extremes of the interactive camera before positioning the lights.
function reserve(chunk,x,y,z,side){
  if(y<=0||!side)return;
  const edge=chunk.limits[side<0?0:1];
  const local=z-chunk.start-1.055,k=y/(2.77-y);
  const i=Math.round((z-chunk.start+(local-3.57)*k)/length/step);
  if(i<-2||i>98)return;
  const bound=x+(x-.32*side)*k;
  for(let j=max(0,i-2);j<=min(96,i+2);j++)if(side*bound<side*edge[j])edge[j]=bound;
}
function arrange(rows,year,box){
  const bounds=chunks.get(year)?.limits;
  const pts=rows.map(r=>{
    const t=r.t,z=station(year+t),k=near/(near-(t*length-1.055)*cos(.695));
    const [l,h]=G.shore(year+t),i=Math.round(t*96);
    const lo=max(l+.063,(bounds?.[0][i]??-5)+.033,-.91/k);
    const hi=min(h-.063,(bounds?.[1][i]??5)-.033,.91/k);
    return {...r,z,k,...G.passage(year+t,r.u,lo,hi)};
  });
  // A small relaxation within each cross-section protects finger targets on
  // narrow bends. Keep the longitudinal order and the hero's anchor intact.
  const W=box.w*.504,H=box.h*.461;
  const gap=min(26,sqrt(box.w*box.h/rows.length)*.47);
  for(let n=0;n<8;n++)for(let i=0;i<pts.length;i++){
    const a=pts[i];
    for(let j=i+1;j<pts.length;j++){
      const b=pts[j],dy=(b.z-a.z)*H*a.k*b.k;
      if(dy>gap*1.25)break;
      const dx=(b.wx*b.k-a.wx*a.k)*W;
      const d=hypot(dx,dy);
      if(d>=gap)continue;
      const push=(dx>0?1:-1)*.41*(sqrt(gap*gap-dy*dy)-abs(dx))/W;
      if(a.id!==G.special[year-2004])a.wx=clamp(a.wx-push/a.k,a.lo,a.hi);
      if(b.id!==G.special[year-2004])b.wx=clamp(b.wx+push/b.k,b.lo,b.hi);
    }
  }
  // On the smallest screens two lights can get pinned against the same
  // bank. Slide one into a free space along its own side of the channel.
  if(box.h<280)for(const p of pts){
    if(p.id===G.special[year-2004])continue;
    const free=x=>{
      let d=Infinity;
      for(const q of pts)if(q!==p){
        const dy=(q.z-p.z)*H*p.k*q.k;
        if(abs(dy)<gap)d=min(d,hypot((q.wx*q.k-x*p.k)*W,dy));
      }
      return d;
    };
    let best=free(p.wx);
    if(best>=gap*.85)continue;
    const x=p.wx;
    for(let i=1;i<=12&&best<gap*.94;i++)for(const sign of [1,-1]){
      const test=clamp(x+sign*i*gap/(4*W*p.k),p.lo,p.hi);
      const d=free(test);
      if(d>best){p.wx=test;best=d}
    }
  }
  return pts;
}

// The longest ridge lines cross year boundaries. Vary the height, setback,
// sediment and pressure in river coordinates, not in viewport coordinates.
function mountain(side,d,z){
  const u=z*side,z0=z*.74+side*3;
  const wave=z*4.62+side*2+1.87*sin(1.23*z0)+.48*sin(3.6*z0);
  const crest=.32+.13*sin(2.3*z0)+.052*sin(7.4*z0+.6);
  const edge=d-crest+.014*sin(16*z+9*d)+.006*sin(46*z-17*d);
  const size=.5+.34*sin(z*.69+side)+.16*sin(2.4*z+side*.86);
  const peak=.049+.07*size+(.194+.313*size)*pow(.5+.5*cos(wave),1.2+.73*cos(z0))+.034*sin(z*16+side);
  const rock=.012*sin(44*d+10*u)+.009*sin(86*d-5*z)+.006*cos(49*z+58*d);
  const far=.39+.23*sin(z*5+side+sin(z*4))+.24*sin(7*d+3*z)+.13*cos(12*d-9*z);
  const ridge=peak*exp(-(6+3*sin(z0))*abs(edge)**1.22);
  const cliff=.045+.018*sin(d*7+z*15+side)+.016*sin(z*22+12*d)+.82*rock;
  const h=(1-exp(-d*(7+4*size)))*(cliff+ridge+max(0,far)*smooth(.31,.95,d));
  const t=Math.atan2(sin(wave),cos(wave));
  const stroke=t-.38-.32*sin(9*d-.64)-.27*d;
  const pressure=max(0,sin(PI*clamp((d-.018)/.64,0,1)))**.68*
    (.057+.178*pow(.5+.5*cos(d*18+side-1),1.8));
  return [max(.001,h),stroke,pressure];
}
// Pavilions mark a few distinct promontories. Other reaches have only
// broken slopes and clustered pines. Position is [date, bank, scale, yaw].
const landmarks=[
  [2004.62,-1,.69,.7],[2007.19,-1,.84,-.31],[2008.46,1,.87,.36],
  [2011.64,-1,.75,-.54],[2014.69,-1,1,.2],[2016.23,1,.63,.43],
  [2019.34,1,.94,-.39],[2021.34,-1,.66,.61],[2024.71,1,.8,-.33],[2026.29,-1,.64,.27]
].map(([y,side,size,yaw])=>({y,side,size,yaw,z:station(y),x:G.channel(y,side<0?1:0)+side*.2}));
const scratch={data:new Float32Array(36000*9),indices:new Uint16Array(144000)};
function build(year){
  if(chunks.has(year))return chunks.get(year);
  const start=station(year),random=seed(year*3517);
  const chunk={start,limits:[new Float32Array(97).fill(-4),new Float32Array(97).fill(4)]};
  const {data,indices}=scratch;
  let cursor=0,count=0,bank=0,offset=0;
  const v=(x,y,z,mat,s=0,t=0,l=0)=>{
    const vertex=[x,y,z,mat,s,t,l,mat===0?(s+1)*.5:(bank+1)*.5,offset];
    if(bank)reserve(chunk,x,y,z,bank);
    else if(mat!==0){
      const [l,h]=G.shore(date(z));
      vertex[7]=(x-l)/(h-l);
    }
    vertex.index=cursor/9;
    data.set(vertex,cursor);cursor+=9;
    return vertex;
  };
  const sites=landmarks.filter(a=>a.z>start-.32&&a.z<start+length+.32);
  function slope(d,z,x){
    const terrain=mountain(bank,d,z);
    for(const a of sites)if(a.side===bank){
      const k=smooth(.219,.101,hypot(x-a.x,z-a.z))*(1-exp(-d*39));
      terrain[0]+=k*(.088-terrain[0]);
      terrain[2]*=1-k;
    }
    return terrain;
  }
  function tri(a,b,c){
    indices[count++]=a.index;indices[count++]=b.index;indices[count++]=c.index;
  }
  function quad(a,b,c,d){tri(a,b,c);tri(a,c,d)}
  function grid(n,m,fn){
    let prev;
    for(let j=0;j<=m;j++){
      const row=[];
      for(let i=0;i<=n;i++){
        row.push(fn(i/n,j/m));
        if(i&&j)quad(prev[i-1],prev[i],row[i],row[i-1]);
      }
      prev=row;
    }
  }
  const edges=Array.from({length:97},(_,i)=>G.shore(year+i/96));
  grid(8,96,(f,t)=>{
    const [left,right]=edges[Math.round(t*96)],z=start+length*t;
    return v(mix(left,right,f),0,z,0,2*f-1,z);
  });
  function trunk(x,y,z,x2,y2,z2,r,mat=3){
    const a=[x,y,z],b=[x2,y2,z2];
    const p=(o,i)=>v(o[0]+cos(i*PI/2)*r,o[1],o[2]+sin(i*PI/2)*r,mat);
    const lo=[],hi=[];
    for(let i=0;i<4;i++){lo.push(p(a,i));hi.push(p(b,i))}
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(lo[i],lo[j],hi[j],hi[i])}
  }
  // Staggered sprays of pine needles tilted away from the trunk.
  function pine(x,y,z,size){
    const tilt=(random()-.5)*.52;
    trunk(x,y-.012,z,x+tilt*size,y+size*.76,z,size*.038);
    for(let i=0;i<4;i++){
      const theta=2.53*i+tilt*10,f=i===3?0:.35+random()*.13;
      const dx=size*(tilt+f*sin(theta)),dz=size*f*cos(theta),h=y+size*(.59+i*.13);
      trunk(x+tilt*size*.73,h-size*.24,z,x+dx,h,z+dz,size*.024);
      const r=size*(.252+random()*.143);
      const top=v(x+dx,h+r*.32,z+dz,2,.86,i*.1),base=v(x+dx,h-r*.23,z+dz,2,-.52,i*.1);
      const crown=Array.from({length:8},(_,k)=>{
          const a=PI*k/4,dy=.1*sin(a*4+theta),m=.81+.24*sin(a*3+theta);
          return v(x+dx+cos(a)*r*m,h+r*dy,z+dz+sin(a)*r*m*.67,2,dy,i*.1);
      });
      for(let j=0;j<8;j++){
        tri(top,crown[j],crown[(j+1)%8]);tri(base,crown[j],crown[(j+1)%8]);
      }
      for(let j=0;j<8;j++){
        const a=j*PI*.25+theta,l=r*(.74+.46*random()),tx=x+dx+cos(a)*l,tz=z+dz+sin(a)*l*.74;
        const y0=h+r*(random()*.33-.1);
        tri(v(tx-r*.56,y0,tz,2,0),v(tx+.41*r,y0,tz,2,.26),v(tx,y0+r*.28,tz+.05*r,2,.91));
      }
    }
  }
  function pavilion(x,y,z,size,yaw){
    // Two tiled roofs with swept corners, lit windows and cinnabar posts.
    const local=(a,h,b,m,t=0,u=0)=>v(x+size*.61*(a*cos(yaw)-b*sin(yaw)),y+h*.66*size,z+size*.61*(a*sin(yaw)+b*cos(yaw)),m,t,u);
    function floor(w,h,m){
      quad(local(-w,h,-w,m),local(w,h,-w,m),local(w,h,w,m),local(-w,h,w,m));
    }
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]];
    function wall(i,w,h0,h1,m){
      const [a,b]=corners[i],[c,d]=corners[i+1];
      quad(local(a*w,h0,b*w,m),local(c*w,h0,d*w,m),local(c*w,h1,d*w,m),local(a*w,h1,b*w,m));
    }
    function tier(r,h){
      for(let i=0;i<4;i++){
        const [a,b]=corners[i],[c,d]=corners[i+1];
        const roof=(t,s)=>{
          const f=(t*2-1),l=s*r;
          return local((a+(c-a)*t)*l,h+r*(.66*(1-s)**2+.235*f*f*s*s),(b+(d-b)*t)*l,5,s,t);
        };
        grid(8,5,roof);
        for(let j=0;j<8;j++){
          const p=roof(j/8,1),q=roof((j+1)/8,1);
          quad(p,q,v(q[0],q[1]-.009,q[2],6),v(p[0],p[1]-.009,p[2],6));
        }
      }
    }
    for(let i=0;i<4;i++){
      const [a,b]=corners[i],p=local(a*.084,0,b*.084,4);
      wall(i,.13,-.16,.017,8);wall(i,.14,.017,.028,6);
      wall(i,.064,.028,.143,7);wall(i,.058,.164,.213,4);
      trunk(p[0],y,p[2],p[0],y+.101*size,p[2],.005,4);
      for(let j=1;j<4;j++){
        const [c,d]=corners[i+1],q=local((a+(c-a)*j/4)*.067,0,(b+(d-b)*j/4)*.067,3);
        trunk(q[0],y+.016*size,q[2],q[0],y+.096*size,q[2],.0021,3);
      }
    }
    floor(.14,.028,8);floor(.085,.162,6);
    tier(.171,.138);tier(.128,.21);
    trunk(x,y+.175*size,z,x,y+.219*size,z,.0045,6);
  }
  for(const side of [-1,1]){
    bank=side;
    const edge=side===1?1:0;
    grid(43,96,(t,f)=>{
      const d=2.95*(t*.17+t*t*t*.83),z=start+length*f;
      const x=edges[Math.round(f*96)][edge]+side*d;
      const [h,stroke,pressure]=slope(d,z,x);
      offset=side*d;
      return v(x,h-.001,z,1,stroke,pressure,d);
    });
    const groves=2+Math.floor(random()*4);
    for(let j=0;j<groves;j++){
      const stand=start+length*(.13+.74*random()),size=.046+.109*random();
      for(let i=0;i<6;i++){
        const z=stand+(random()-.5)*.37,d=.046+random()**2*.36;
        const x=G.shore(date(z))[edge]+side*d;
        if(sites.some(a=>hypot(x-a.x,z-a.z)<.146))continue;
        offset=side*d;
        pine(x,slope(d,z,x)[0],z,size*(.48+.61*random()));
      }
    }
  }
  for(const a of sites)if(Math.floor(a.y)===year){
    bank=a.side;offset=.2*bank;
    pavilion(a.x,.087,a.z,a.size,a.yaw);
  }
  for(const a of G.islands)if(Math.floor(a.at)===year){
    bank=offset=0;
    const height=(u,v)=>.081*(1-u*u)*(1-v*v)*(.98+.24*sin(9*v+3*u)+.14*cos(u*11));
    grid(18,48,(f,t)=>{
      const u=2*f-1,q=t*2-1,[x,r]=G.islandEdge(a,q);
      const d=min(r*(1-abs(u)),(1-abs(q))*a.len*length);
      return v(x+r*u,height(u,q),station(a.at+a.len*q),1,0,0,d);
    });
    for(let i=0;i<8;i++){
      const u=(random()-.5)*1.13,v=(random()-.5)*1.33,[x,r]=G.islandEdge(a,v);
      pine(x+u*r,height(u,v),station(a.at+a.len*v),.042+random()*.061);
    }
  }
  if(count>indices.length)throw Error('River mesh exceeds its index buffer');
  chunk.count=count;
  chunk.vao=gl.createVertexArray();
  gl.bindVertexArray(chunk.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,cursor),gl.STATIC_DRAW);
  [3,1,3,2].forEach((n,i)=>{
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,36,[0,12,16,28][i]);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.subarray(0,count),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  chunks.set(year,chunk);
  return chunk;
}

// Reproject the actual mesh from the painted banks into the 3D view.
// The same transform is evaluated by project() for light placement and picking.
const vertex=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in float material;
layout(location=2) in vec3 coord;
layout(location=3) in vec2 strip;
uniform vec4 camera,lens,flight;
uniform vec4 banks[17];
uniform float aspect;
out vec3 world,uv;
out float dist;
flat out int kind;
void main(){
  float dz=pos.z-flight.x;
  vec2 v=vec2(pos.x,dz)*flight.y;
  if(flight.y<1.){
    float t=(dz+1.055)/1.86;
    float k=clamp(t*16.,0.,16.);
    int i=min(15,int(k));
    vec4 row=mix(banks[i],banks[i+1],k-float(i));
    v+=mix(row.xy,row.zw,strip.x)*flight.z*vec2(1.,aspect)+
      vec2(strip.y,1.86*(t-clamp(t,0.,1.)))*(1.-flight.y);
  }
  float z=v.y*camera.w+v.x*aspect*camera.z;
  float x=v.x*camera.w-v.y*camera.z/aspect;
  float h=pos.y*flight.w;
  float y=z*camera.x-h*camera.y;
  float d=4.6-z*camera.y-h*camera.x;
  gl_Position=vec4(lens.xy*d+lens.zw*vec2(x,y)*4.6,1.154*d-2.154,d);
  world=pos;uv=coord;dist=d;kind=int(material);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 world,uv;
in float dist;
flat in int kind;
uniform float time, unfold, origin;
out vec4 outColor;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
const vec3 gold=vec3(1.,.72,.26),azure=vec3(.03,.26,.51);
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float light=clamp(dot(n,normalize(vec3(-.75,.66,-.22))),0.,1.);
  float dust=hash(gl_FragCoord.xy);
  float z=world.z;
  vec3 col;
  if(kind==0){
    float x=uv.x+sin(32.*world.z)*.009+sin(world.z*19.+time*.43)*.011;
    float t=time*.25;
    float w=noise(vec2(x*5.5,z*4.-t));
    float f=noise(vec2(x*10.,z*56.+2.*w-1.3*t));
    float rip=noise(vec2(x*38.+w,z*184.+5.*f+t*3.));
    float silk=noise(vec2(x*92.+2.*w+sin(6.*z),z*4.-t));
    float edge=abs(x);
    col=mix(vec3(.005,.068,.201),vec3(.022,.341,.412),.15+.68*w+.11*edge);
    col+=vec3(.03,.14,.19)*(.6*f+.44*rip+.45*silk-.59);
    float stream=x+.41*sin(z*2.7+.35*t)+.32*(w-.5);
    float glow=exp(-6.*stream*stream);
    float flash=pow(max(.0,.5+.5*cos(7.7*z-5.*t+x*3.)),5.);
    float strength=smoothstep(.61,.88,.44*f+.56*rip+.06*flash);
    col+=vec3(.19,.34,.44)*strength*(.19+.31*glow);
    float trail=abs(stream+.33)+.02;
    float fleck=smoothstep(.6,.93,silk*.49+rip*.21+f*.3+.052*flash);
    col+=gold*glow*(.031+.61*fleck+.123*flash*silk);
    col+=gold*(exp(-31.*trail)*.42+exp(-20.*(1.-edge)))*(.105+.37*silk+.32*w);
    col+=gold*pow(.5+.5*sin(143.*x+5.*sin(6.*z)+w*8.),12.)*flash*w*.104;
    col+=gold*smoothstep(.964,1.,edge)*.31;
    // Gold reflections in the distance separate into glints as the eye descends.
    float sheen=.18+.35*silk+.28*rip+.31*flash;
    col+=gold*sheen*(.33+.91*glow)*(1.-smoothstep(.24,.94,unfold));
  }else if(kind==1){
    vec2 p=vec2(world.x+.38*world.y,z-.52*world.y);
    float a=noise(p*8.);
    float b=noise(p*19.+a);
    float vein=noise(vec2(p.x*91.+b*3.,p.y*26.));
    float h=world.y+.017*(vein-.5);
    float stone=smoothstep(.055,.39,h+.14*a);
    float bands=.4*noise(p*37.+b*4.)+.32*vein+.28*noise(p*200.);
    vec3 moss=mix(vec3(.012,.174,.22),vec3(.072,.66,.584),.64*a+.36*bands);
    vec3 blue=mix(vec3(.016,.083,.221),vec3(.024,.395,.695),.54*b+.46*bands);
    col=mix(moss,blue,stone)*(.59+.76*light+.19*bands);
    col+=vec3(.064,.152,.091)*smoothstep(.49,.68,bands)*(.4+light);
    float width=uv.y;
    float mark=abs(uv.x+(.026*vein+.009*b-.018));
    float aa=max(fwidth(mark),.0005);
    float paint=(1.-smoothstep(width*.71,width+min(.018,aa),mark))*smoothstep(.007,.034,width)*(1.-smoothstep(.4,1.2,aa));
    // Pressure follows elevation and fades before the foothills. Using
    // derivatives here keeps the visible stroke broad on foreshortened faces.
    float path=h+.036*sin(7.*z+world.x*5.)-.237+.013*b;
    float nib=clamp(fwidth(path),.002,.011);
    float load=smoothstep(.06,.165,uv.z)*(1.-smoothstep(.19,.30,uv.z));
    load*=smoothstep(-.45,.83,sin(z*7.+world.x*3.9+.61));
    float leafEdge=1.-smoothstep(nib*2.8*load,nib*(4.5*load+.5),abs(path));
    paint=max(paint,leafEdge*smoothstep(.35,.89,load));
    vec3 leaf=mix(vec3(.78,.403,.079),vec3(1.19,1.04,.652),.48*b+.45*light+.23*dust);
    col=mix(col,leaf,paint*smoothstep(.32,.62,unfold));
    col+=gold*(.23+.39*b)*(1.-smoothstep(.0,.024,uv.z));
  }else if(kind==2){
    float leaf=clamp(uv.x+.3*light+.18*uv.y,0.,1.);
    col=mix(vec3(.01,.054,.094),vec3(.068,.269,.229),leaf);
    col+=gold*.68*smoothstep(.64,1.24,leaf+.31*dust);
  }else if(kind==3)col=vec3(.118,.055,.043)+gold*.2*light;
  else if(kind==4)col=vec3(.64,.128,.039)+gold*.3*light;
  else if(kind==5){
    col=mix(vec3(.006,.052,.083),vec3(.075,.314,.282),light);
    col+=gold*(smoothstep(.435,.496,abs(uv.y-.5))*.84+.114*pow(abs(cos(uv.y*39.)),6.));
  }
  else if(kind==8)col=vec3(.098,.22,.242)+vec3(.17)*light;
  else if(kind==6)col=gold*(1.+.32*light);
  else col=vec3(1.,.63,.176);
  float fog=smoothstep(5.14,8.7,dist+.1*sin(z*8.));
  col=mix(col,vec3(.232,.47,.56),fog*.84);
  col+=.045*(dust-.45);
  // The river unfolds from the very same ribbon visible in the panorama.
  float extent=abs(z-origin+.125);
  float g=smoothstep(.22,.69,unfold);
  float edge=1.-smoothstep(.71+g*1.5,.95+g*3.2,extent);
  float reveal=kind==0?smoothstep(.045,.34,unfold):
    kind==1?smoothstep(.1,.45,unfold)*(1.-smoothstep(.0,2.96,uv.z/(unfold*unfold+.003))):
    smoothstep(.39,.67,unfold);
  outColor=vec4(col,mix(edge*reveal,1.,smoothstep(.63,.98,unfold)));
}`;
const screen=`#version 300 es
out vec2 pos;
void main(){
  pos=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(pos*2.-1.,0,1);
}`;
const focus=`#version 300 es
precision highp float;
in vec2 pos;
uniform sampler2D image,depth;
uniform vec2 px;
out vec4 outColor;
void main(){
  float d=2.154/(2.154-2.*texture(depth,pos).r);
  vec4 tex=texture(image,pos);
  if(tex.a<.001){outColor=vec4(0.);return;}
  vec3 c=tex.rgb;
  float r=smoothstep(.44,1.52,abs(d-4.6))*7.;
  if(r>.26&&tex.a>.96){
    vec2 v=vec2(1.,0.);
    float n=1.;
    for(int i=1;i<10;i++){
      v=mat2(-.73737,.67549,-.67549,-.73737)*v;
      vec2 p=pos+v*px*r*sqrt(float(i)*.11);
      vec3 m=texture(image,p).rgb;
      float b=1.+1.6*smoothstep(.64,.97,m.r);
      c+=m*b;n+=b;
    }
    c/=n;
  }
  outColor=vec4(c*tex.a,tex.a);
}`;
function program(v,f){
  const p=gl.createProgram();
  for(const [kind,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
    const sh=gl.createShader(kind);
    gl.shaderSource(sh,code);gl.compileShader(sh);gl.attachShader(p,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
}

function setup(){
  land=program(vertex,fragment);post=program(screen,focus);
  vao=gl.createVertexArray();
  framebuffer=gl.createFramebuffer();
  color=gl.createTexture();depth=gl.createTexture();
  gl.useProgram(post);
  gl.uniform1i(gl.getUniformLocation(post,'image'),0);
  gl.uniform1i(gl.getUniformLocation(post,'depth'),1);
  dirty=true;
}
function target(width,height){
  surface.width=width;surface.height=height;
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  for(const tex of [color,depth]){
    const d=tex===depth;
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const k of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,d?gl.NEAREST:gl.LINEAR);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,d?gl.DEPTH_COMPONENT24:gl.RGBA8,width,height,0,d?gl.DEPTH_COMPONENT:gl.RGBA,d?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,d?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  }
  gl.viewport(0,0,width,height);dirty=false;
}
function render(box,frame,t){
  // Include the approach from either edge of the panorama without resizing
  // the WebGL drawing buffer halfway through the flight.
  const w=frame.w,h=frame.h;
  const ratio=min(devicePixelRatio,1.38,sqrt(1560000/(w*h)));
  const W=max(1,Math.round(w*ratio)),H=max(1,Math.round(h*ratio));
  if(dirty||surface.width!==W||surface.height!==H)target(W,H);
  const p=projection;
  const from=Math.floor(date(p.z0-2.96-p.lift*1.86)),to=Math.floor(date(p.z0+1.73+p.lift*1.86));
  for(let i=from;i<=to;i++)build(i);
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.useProgram(land);
  const uniform=name=>gl.getUniformLocation(land,name);
  gl.uniform4f(uniform('camera'),p.sa,p.ca,p.sb,p.cb);
  gl.uniform4f(uniform('lens'),2*p.x/w-1,1-2*p.y/h,2*p.sx/w,-2*p.sy/h);
  gl.uniform4f(uniform('flight'),p.z0,p.expand,p.paper/p.sx,p.rise);
  gl.uniform1f(uniform('aspect'),p.sx/p.sy);
  gl.uniform1f(uniform('time'),t);
  gl.uniform1f(uniform('origin'),p.z0);
  gl.uniform1f(uniform('unfold'),p.amount);
  gl.uniform4fv(uniform('banks[0]'),plate);
  for(let i=from;i<=to;i++){
    const chunk=chunks.get(i);
    gl.bindVertexArray(chunk.vao);
    gl.drawElements(gl.TRIANGLES,chunk.count,gl.UNSIGNED_SHORT,0);
  }
  gl.bindVertexArray(vao);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.disable(gl.DEPTH_TEST);gl.useProgram(post);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);
  gl.uniform2f(gl.getUniformLocation(post,'px'),1/w,1/h);
  gl.drawArrays(gl.TRIANGLES,0,3);
}

// Canvas uses the same coordinates if hardware acceleration is unavailable.
function paper(ctx,frame,box,t){
  ctx.save();
  const p=projection;
  const grad=ctx.createLinearGradient(0,box.top,0,box.top+box.h);
  grad.addColorStop(0,'#061c37');grad.addColorStop(.48,'#095066');grad.addColorStop(1,'#02132c');
  const line=(u,d=0,wave=0)=>{
    const pts=[];
    for(let i=-155;i<=86;i++){
      const z=p.z0+i/48,side=2*u-1;
      const [h]=d?mountain(side,d,z):[0];
      pts.push(project(G.channel(date(z),1-u)+side*d+wave*sin(z*4-t+u*3),z,h,u,side*d));
    }
    return pts;
  };
  ctx.beginPath();
  for(const v of [...line(0),...line(1).reverse()])ctx.lineTo(v.x,v.y);
  ctx.fillStyle=grad;ctx.fill();
  for(let j=0;j<42;j++){
    ctx.beginPath();
    for(const a of line(j/41,0,.023))ctx.lineTo(a.x,a.y);
    ctx.strokeStyle='#b0ede31c';ctx.lineWidth=1;ctx.stroke();
  }
  for(const a of G.islands)if(abs(station(a.at)-p.z0)<2.8){
    ctx.beginPath();
    for(const sign of [-1,1])for(let i=-24;i<=24;i++){
      const v=sign*i/24,[x,r]=G.islandEdge(a,v),at=a.at+a.len*v;
      const [l,h]=G.shore(at),wx=x+sign*r;
      const {x:px,y:py}=project(wx,station(at),0,(wx-l)/(h-l));
      ctx.lineTo(px,py);
    }
    ctx.closePath();ctx.fillStyle='#136363';ctx.fill();ctx.strokeStyle='#e8bc73';ctx.stroke();
  }
  for(const side of [-1,1]){
    for(let j=0;j<8;j++){
      const u=(side+1)*.5,d=j*.079,a=line(u,d),b=line(u,j===7?3:d+.079);
      ctx.beginPath();
      for(const v of [...a,...b.reverse()])ctx.lineTo(v.x,v.y);
      ctx.closePath();
      ctx.fillStyle=['#278b8c','#116777','#255d69','#10435e','#0b3154','#144561','#052138','#08223b'][j];ctx.fill();
      if(j===1||j===4)Brush.stroke(ctx,a.map(({x,y},i)=>[x,y,3+3*sin(i*.12)]),false);
    }
  }
  ctx.restore();
}
function fail(e){
  failed=true;ready=false;surface.style.opacity=0;
  console.warn('Using canvas landscape',e.message);
}
function warm(y,frame){
  if(!gl||failed||gl.isContextLost())return;
  try{
    if(!land)setup();
    if(y!=null)build(y);
    if(!ready&&frame&&frame.w>0&&frame.h>0){
      const box={left:frame.w*.47,top:frame.h*.19,w:frame.w*.48,h:frame.h*.52};
      const old=edition;
      edition=y??2008;heading=trace(edition,frame.portrait);
      camera(box,1,{strength:0,sx:0,sy:0},{zoom:1,x:0,y:0},frame,0);
      render(box,frame,0);
      edition=old;ready=true;
    }
  }catch(e){fail(e)}
}
function prepare(rows,y,box,portrait){
  edition=y;heading=trace(y,portrait);
  if(!ready)warm(y);
  if(gl&&!failed&&!gl.isContextLost()){
    try{build(y);ready=true}catch(e){fail(e)}
  }
  return arrange(rows,y,box);
}
surface.addEventListener('webglcontextlost',e=>{
  e.preventDefault();ready=false;land=null;chunks.clear();surface.style.opacity=0;
});
surface.addEventListener('webglcontextrestored',()=>{
  failed=false;
  warm(edition||2008,G.frame(surface.clientWidth,surface.clientHeight));
  window.RIVER?.layout();
});
function draw(ctx,box,frame,points,amount,pointer,time,cam,offset,prior,lift){
  camera(box,amount,pointer,cam,frame,offset*length,lift);
  if(cam.cx!=null&&amount<1){
    const a=cam.pivot,fix=1-smooth(.82,1,amount);
    const before=a?project(a.wx,a.z,0,1-a.u):project(0,station(edition+.5),0,.53);
    projection.x+=fix*(cam.cx-before.x);
    projection.y+=fix*(cam.cy-before.y);
  }
  if(ready&&amount>.04){
    try{render(box,frame,time);surface.style.opacity=1}catch(e){fail(e)}
  }else surface.style.opacity=0;
  if(!ready){
    ctx.save();ctx.globalAlpha=smooth(.13,.62,amount);paper(ctx,frame,box,time);ctx.restore();
  }
  for(const p of points)Object.assign(p,project(p.wx,p.z,0,1-p.u));
  for(const p of prior)Object.assign(p,project(p.wx,p.z,0,1-p.u));
}
return {prepare,draw,approach,warm,hide(){surface.style.opacity=0},get ready(){return ready}};
})();
