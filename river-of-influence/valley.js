// A reach of the river, in world coordinates. Z runs downstream, Y is elevation.
// The terrain, water and the picking layer share the same projection.
const Valley=(()=>{
'use strict';
const {sin,cos,PI,pow,exp,abs,max,min,sqrt,hypot}=Math;
const {clamp,seed,distribute}=RIVER_GEOMETRY;
const surface=document.getElementById('valley');
const gl=surface.getContext('webgl2',{alpha:false,depth:true,antialias:false,powerPreference:'low-power'});
const near=4.6;
const bend=(z,phase)=>.315*sin(3.6*z+phase)+.081*sin(1.6*z-phase);
const radius=z=>.655+.068*cos(4.1*z-.7)+.023*sin(9*z);
const world=(u,z,phase)=>bend(z,phase)+u*radius(z);
const phaseFor=y=>.50*(y-2008)-.32;
let storage,projection,land,post,vao,buffer,framebuffer,color,depth,vertices,edition,dirty=true;
let heading=0,travel=0;
const eye={yaw:0,pitch:0};
const limits=[new Float32Array(192),new Float32Array(192)];
const slice=z=>Math.round((z+1.12)*96);
// Project both shores, trees and eaves down to the water along the viewing
// rays. The union for the extreme camera angles keeps all targets in sight.
function reserve(x,y,z,side){
  if(z<-1.25||z>2.8||y<=0)return;
  const left=side<0,edge=limits[left?0:1];
  const k=y/(2.8-y);
  const i=slice(z+(z-3.57)*k);
  if(i<-3||i>edge.length+3)return;
  const bound=x+(x-.29*side)*k;
  for(let j=max(0,i-3);j<=min(edge.length-1,i+3);j++){
    if(side*bound<side*edge[j])edge[j]=bound;
  }
}
function camera(box,ease,cross){
  const {left,top,w,h}=box;
  const a=.695+(1-ease)*.75+eye.pitch*.036;
  const b=eye.yaw*.052+(1-ease)*heading+cross*.085;
  const s=1-(1-ease)*.53;
  projection={
    x:left+w*.5,y:top+h*.485,
    sx:w*.511*s,sy:h*.717*s,
    sa:sin(a),ca:cos(a),sb:sin(b),cb:cos(b),
    phase:phaseFor(edition)
  };
}
function project(x,z,y=0){
  const p=projection;
  const v=x*p.sb+z*p.cb;
  const k=near/(near-v*p.ca-y*p.sa);
  return {x:p.x+(x*p.cb-z*p.sb)*p.sx*k,y:p.y+(v*p.sa-y*p.ca)*p.sy*k,k};
}
function arrange(rows,year,box){
  // Place every entry once, testing distances in its final perspective.
  const phase=phaseFor(year);
  const place=(t,u)=>{
    const z=-1.055+t*1.86,k=near/(near-z*cos(.695));
    const i=slice(z);
    const lo=max(limits[0][i]+.037,world(-.93,z,phase),-.934/k);
    const hi=min(limits[1][i]-.037,world(.93,z,phase),.934/k);
    const wx=lo+(hi-lo)*u;
    return {x:wx*box.w*.511*k,y:z*sin(.695)*box.h*.717*k,wx,z};
  };
  const pts=distribute(rows,place,seed(7132+year)).sort((a,b)=>a.t-b.t);
  return rows.map((r,i)=>({...r,wx:pts[i].wx,z:pts[i].z}));
}

// Heights are evaluated in bank coordinates, not screen coordinates. The two
// crests follow their own spines. Each summit has its own pressure envelope.
function mountain(side,d,z){
  const wave=z*6+side*2+.34*sin(12*z);
  const crest=.288+.075*sin(3*z+side)+.032*sin(9*z+.6);
  const edge=d-crest+.009*sin(24*z+9*d)+.005*sin(46*z-17*d);
  const peak=.107+.364*pow(.5+.5*cos(wave),1.6)+.062*sin(z*16+side);
  const rock=.012*sin(44*d+10*z+side)+.009*sin(86*d-5*z)+.006*cos(49*z+58*d);
  const far=.5+.31*sin(z*5+side+sin(z*4))+.21*sin(7*d+3*z)+.13*cos(12*d-9*z);
  const ridge=peak*exp(-6.8*abs(edge)**1.26);
  const cliff=.061+.032*sin(d*7+z*15+side)+.016*sin(z*22+12*d)+.7*rock;
  const rise=1-exp(-d*13);
  const h=rise*(cliff+ridge+max(0,far)*clamp((d-.33)*1.7,0,1));
  // A broad, tapering strike climbs one face then turns over the crown.
  const t=Math.atan2(sin(wave),cos(wave));
  const stroke=t-.41-.32*sin(9*d-.64)-.27*d;
  const pressure=max(0,sin(PI*clamp((d-.019)/.57,0,1)))**.68*
    (.041+.127*pow(.5+.5*cos(d*18+side-1),1.8));
  return [max(.001,h),stroke,pressure];
}
function mesh(year){
  const phase=phaseFor(year),random=seed(88321);
  // Reuse the staging buffer when stepping through years.
  const data=storage??=new Float32Array(3850000);
  let cursor=0;
  // Each vertex holds position, material, longitudinal paint coordinates.
  let bank=0;
  limits[0].fill(-4);limits[1].fill(4);
  const v=(x,y,z,mat,s=0,t=0,l=0)=>{
    if(bank)reserve(x,y,z,bank);
    return [x,y,z,mat,s,t,l];
  };
  const tz=-.22,shore=bend(tz,phase)<0?1:-1;
  const tx=world(shore,tz,phase)+shore*.201;
  function slope(d,z){
    const x=world(bank,z,phase)+bank*d;
    const terrain=mountain(bank,d,z);
    const k=clamp((.218-hypot(x-tx,z-tz))*12,0,1)*(1-exp(-d*39));
    terrain[0]+=k*(.088-terrain[0]);
    terrain[2]*=1-k;
    return terrain;
  }
  function tri(a,b,c){
    data.set(a,cursor);data.set(b,cursor+7);data.set(c,cursor+14);cursor+=21;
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
  const longitudinal=t=>2.22-10.5*(t*.51+t*t*.49);
  grid(1,420,(f,t)=>{
    const z=longitudinal(t),u=f*2-1;
    return v(world(u,z,phase),0,z,0,u,z);
  });
  function trunk(x,y,z,x2,y2,z2,r,mat=3){
    const a=[x,y,z],b=[x2,y2,z2];
    const p=(o,i)=>v(o[0]+cos(i*PI/2)*r,o[1],o[2]+sin(i*PI/2)*r,mat);
    for(let i=0;i<4;i++)quad(p(a,i),p(a,i+1),p(b,i+1),p(b,i));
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
      for(let j=0;j<8;j++){
        const pt=k=>{
          const a=PI*k/4,dy=.1*sin(a*4+theta),m=.81+.24*sin(a*3+theta);
          return v(x+dx+cos(a)*r*m,h+r*dy,z+dz+sin(a)*r*m*.67,2,dy,i*.1);
        };
        tri(v(x+dx,h+r*.32,z+dz,2,.86,i*.1),pt(j),pt(j+1));
        tri(v(x+dx,h-r*.23,z+dz,2,-.52,i*.1),pt(j),pt(j+1));
      }
      for(let j=0;j<8;j++){
        const a=j*PI*.25+theta,l=r*(.74+.46*random()),tx=x+dx+cos(a)*l,tz=z+dz+sin(a)*l*.74;
        const y0=h+r*(random()*.33-.1);
        tri(v(tx-r*.56,y0,tz,2,0),v(tx+.41*r,y0,tz,2,.26),v(tx,y0+r*.28,tz+.05*r,2,.91));
      }
    }
  }
  function pavilion(x,y,z){
    // Two tiled roofs with swept corners, lit windows and cinnabar posts.
    const local=(a,h,b,m,t=0,u=0)=>v(x+.565*a-.238*b,y+h*.66,z+.238*a+.565*b,m,t,u);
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
      trunk(p[0],y,p[2],p[0],y+.101,p[2],.005,4);
      for(let j=1;j<4;j++){
        const [c,d]=corners[i+1],q=local((a+(c-a)*j/4)*.067,0,(b+(d-b)*j/4)*.067,3);
        trunk(q[0],y+.016,q[2],q[0],y+.096,q[2],.0021,3);
      }
    }
    floor(.14,.028,8);floor(.085,.162,6);
    tier(.171,.138);tier(.128,.21);
    trunk(x,y+.175,z,x,y+.219,z,.0045,6);
  }
  for(const side of [-1,1]){
    bank=side;
    grid(60,432,(t,f)=>{
      const d=2.35*(t*.25+t*t*t*.75),z=longitudinal(f);
      const [h,stroke,pressure]=slope(d,z);
      return v(world(side,z,phase)+side*d,h-.002,z,1,stroke,pressure,d);
    });
    for(let i=0;i<144;i++){
      const d=.054+random()**2*.42,z=random()*5.4-3.7,x=world(side,z,phase)+side*d;
      if(hypot(x-tx,z-tz)<.142)continue;
      const h=slope(d,z)[0];
      pine(x,h,z,.035+random()**2*.113);
    }
  }
  bank=shore;
  pavilion(tx,.087,tz);
  return data.subarray(0,cursor);
}

// First pass renders actual geometry into a colour and depth buffer. The
// second pass uses that depth to soften only the near and distant layers.
const vertex=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in float material;
layout(location=2) in vec3 coord;
uniform vec4 camera, lens;
uniform vec2 travel;
float bend(float z,float phase){return .315*sin(3.6*z+phase)+.081*sin(1.6*z-phase);}
out vec3 world,uv;
out float dist;
flat out int kind;
void main(){
  vec3 here=pos;
  here.x+=bend(pos.z,travel.x)-bend(pos.z,travel.y);
  float z=dot(here.xz,camera.zw);
  float x=dot(here.xz,vec2(camera.w,-camera.z));
  float y=z*camera.x-pos.y*camera.y;
  float d=4.6-z*camera.y-pos.y*camera.x;
  gl_Position=vec4(lens.xy*d+lens.zw*vec2(x,y)*4.6,1.154*d-2.154,d);
  world=pos;uv=coord;dist=d;kind=int(material);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 world,uv;
in float dist;
flat in int kind;
uniform float time;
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
    col=mix(col,leaf,paint);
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
  outColor=vec4(col,1.);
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
  vec3 c=texture(image,pos).rgb;
  float r=smoothstep(.44,1.52,abs(d-4.6))*7.;
  if(r>.26){
    vec2 v=vec2(1.,0.);
    float n=1.;
    for(int i=1;i<17;i++){
      v=mat2(-.73737,.67549,-.67549,-.73737)*v;
      vec2 p=pos+v*px*r*sqrt(float(i)*.0625);
      vec3 m=texture(image,p).rgb;
      float b=1.+1.6*smoothstep(.64,.97,m.r);
      c+=m*b;n+=b;
    }
    c/=n;
  }
  outColor=vec4(c,1.);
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
  vao=gl.createVertexArray();buffer=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  [3,1,3].forEach((n,i)=>{
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,28,[0,12,16][i]);
  });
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
  gl.viewport(0,0,width,height);
}
function render(box,frame,t,shift){
  // Only draw the part of the valley which isn't covered by the reader.
  const x=max(0,box.left-box.w*.28),w=frame.w-x,h=min(frame.h,box.top+box.h*1.78);
  if(w<1||h<1){surface.style.opacity=0;return}
  const ratio=min(devicePixelRatio,1.65,sqrt(1920000/(w*h)));
  const W=max(1,Math.round(w*ratio)),H=max(1,Math.round(h*ratio));
  if(dirty||surface.width!==W||surface.height!==H){
    Object.assign(surface.style,{left:x+'px',width:w+'px',height:h+'px'});
    target(W,H);dirty=false;
  }
  const p=projection;
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  gl.bindVertexArray(vao);
  gl.clearColor(.048,.143,.274,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.useProgram(land);
  gl.uniform4f(gl.getUniformLocation(land,'camera'),p.sa,p.ca,p.sb,p.cb);
  gl.uniform4f(gl.getUniformLocation(land,'lens'),2*(p.x-x)/w-1,1-2*p.y/h,2*p.sx/w,-2*p.sy/h);
  gl.uniform2f(gl.getUniformLocation(land,'travel'),p.phase+shift,p.phase);
  gl.uniform1f(gl.getUniformLocation(land,'time'),t);
  gl.drawArrays(gl.TRIANGLES,0,vertices);
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.disable(gl.DEPTH_TEST);gl.useProgram(post);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);
  gl.uniform2f(gl.getUniformLocation(post,'px'),1/w,1/h);
  gl.drawArrays(gl.TRIANGLES,0,3);
}

// Retain the same projection and interactive water when WebGL is unavailable.
function paper(ctx,frame,box,t){
  ctx.save();
  const p=projection;
  ctx.beginPath();ctx.rect(0,0,frame.w,frame.h);ctx.clip();
  const grad=ctx.createLinearGradient(0,box.top,0,box.top+box.h);
  grad.addColorStop(0,'#061c37');grad.addColorStop(.48,'#095066');grad.addColorStop(1,'#02132c');
  ctx.fillStyle=grad;ctx.fillRect(0,0,frame.w,frame.h);
  for(const side of [-1,1]){
    for(let j=0;j<26;j++){
      ctx.beginPath();
      for(let i=-180;i<=125;i++){
        const z=i/60;
        const a=project(world(side*(1-j/26+.04*sin(z*4-t+j)),z,p.phase),z);
        ctx.lineTo(a.x,a.y);
      }
      ctx.strokeStyle=j===0?'#ffc66a':'#b0ede316';ctx.lineWidth=j===0?4:.89;ctx.stroke();
    }
    for(let j=0;j<7;j++){
      const d=j*.065,line=[];
      ctx.beginPath();
      for(let i=-140;i<93;i++){
        const z=i*.022,[h]=mountain(side,d,z);
        const a=project(world(side,z,p.phase)+d*side,z,h);
        ctx.lineTo(a.x,a.y);
        if(i%3===0)line.push([a.x,a.y,2+2*sin(6*z)]);
      }
      const x=side<0?0:frame.w;
      ctx.lineTo(x,frame.h*1.5);ctx.lineTo(x,-frame.h);ctx.closePath();
      ctx.fillStyle=['#278b8c','#116777','#255d69','#10435e','#0b3154','#144561','#052138'][j];ctx.fill();
      if(j===1||j===4)Brush.stroke(ctx,line,false);
    }
  }
  ctx.restore();
}
let ready=false;
function prepare(rows,y,box,portrait){
  const a=RIVER_GEOMETRY.point(y+.24,portrait);
  const b=RIVER_GEOMETRY.point(y+.76,portrait);
  heading=clamp(Math.atan2(a.x-b.x,b.y-a.y),-1.46,1.46);
  if(!gl||gl.isContextLost()){limits[0].fill(-4);limits[1].fill(4)}
  else if(!ready||edition!==y){
    try{
      if(!land)setup();
      const data=mesh(y);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      vertices=data.length/7;ready=true;
    }catch(e){ready=false;console.warn('Using ink landscape',e.message)}
  }
  if(edition!==y)travel=edition?clamp(phaseFor(edition)-phaseFor(y),-.75,.75):0;
  edition=y;
  return arrange(rows,y,box);
}
surface.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;surface.style.opacity=0});
surface.addEventListener('webglcontextrestored',()=>{land=null;window.RIVER?.layout()});
function draw(ctx,box,frame,points,ease,pointer,time,alpha,cross){
  const {left,top,w,h}=box;
  eye.yaw=clamp((pointer.sx-left)/w-.5,-.6,.6)*pointer.strength;
  eye.pitch=clamp((pointer.sy-top)/h-.5,-.6,.6)*pointer.strength;
  camera(box,ease,cross);
  const shift=ready?travel*abs(cross):0,phase=projection.phase;
  if(ready){
    render(box,frame,time,shift);surface.style.opacity=alpha;
  }else{
    surface.style.opacity=0;
    ctx.save();ctx.globalAlpha=alpha;paper(ctx,frame,box,time);ctx.restore();
  }
  for(const p of points){
    const dx=shift?bend(p.z,phase+shift)-bend(p.z,phase):0;
    Object.assign(p,project(p.wx+dx,p.z));
  }
}
return {prepare,draw,hide(){surface.style.opacity=0},get ready(){return ready}};
})();
