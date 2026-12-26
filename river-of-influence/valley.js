// One relief for the entire course. Only camera changes redraw this layer.
// The two textures are generated from the same bank survey as the lights.
const Valley=(()=>{
'use strict';
const G=RIVER_GEOMETRY;
const surface=document.getElementById('valley'),paper=document.getElementById('relief');
const flat=paper.getContext('2d',{alpha:true});
const {min,max,round,ceil,log,abs}=Math;
let atlas,paint,height,gl,land,uniform,ink,rock,mesh,meshCount,dirty=true,previous;
let failed=false,attempted=false,slow=false;
// A shared link can opt into a lighter first frame without storing a
// preference on the recipient's device. Only the settings button persists it.
let manual=new URLSearchParams(location.search).get('lite')==='1';
try{manual=manual||localStorage.getItem('river-lite')==='1'}catch{}
const lightweight=()=>manual||slow||navigator.connection?.saveData||navigator.hardwareConcurrency<=2||navigator.deviceMemory<=2;
const textureURL=(kind,atlas)=>'art/'+kind+'-'+atlas.name+'.webp?v=9';
const idle=window.requestIdleCallback||((fn)=>setTimeout(fn,50));
function prepare(){
  if(attempted||failed||lightweight()||!height||document.hidden)return;
  try{setup()}catch{fallback()}
  dirty=true;
}
function load(f,ondemand=false){
  if(!ondemand&&(document.hidden||navigator.connection?.saveData))return;
  if(atlas?.portrait!==f.portrait){
    atlas={...G.atlas(f.portrait),portrait:f.portrait,pending:new Set()};
    dirty=true;previous=null;
    paint?.close?.();height?.close?.();paint=height=null;
  }
  const a=atlas;
  async function fetchLayer(kind,assign){
    if(a.pending.has(kind))return;
    a.pending.add(kind);
    const url=textureURL(kind,a),priority=ondemand?'high':'low';
    // A Blob lets Chromium decode the 4.6-megapixel map on a worker.
    // createImageBitmap(img) can still spend an entire frame in onload.
    let pixels;
    try{
      if(window.createImageBitmap&&location.protocol!=='file:'){
        const response=await fetch(url,{priority});
        if(!response.ok)return;
        const blob=await response.blob();
        if(a!==atlas)return;
        try{pixels=await createImageBitmap(blob)}catch{}
      }
      if(!pixels){
        pixels=new Image();pixels.decoding='async';pixels.fetchPriority=priority;
        pixels.src=url;await pixels.decode();
      }
    }catch{return}finally{a.pending.delete(kind)}
    if(a!==atlas){pixels.close?.();return}
    assign(pixels);dirty=true;
    if(window.RIVER?.approach>0&&!window.RIVER.moving)window.RIVER.redraw();
  }
  if(!paint)fetchLayer('valley',img=>paint=img);
  if(!height&&!lightweight()&&!failed)fetchLayer('relief',img=>height=img);
  if(ondemand&&!attempted)idle(prepare,{timeout:155});
}
const vertex=`#version 300 es
precision highp float;
uniform sampler2D relief;
uniform vec4 survey, center, lens;
uniform vec2 viewport, cells;
uniform float pitch, tilt;
out vec2 uv;
out float altitude;
out float depth;
void main(){
  float id=float(gl_VertexID);
  vec2 grid=vec2(mod(id,cells.x+1.),floor(id/(cells.x+1.)))/cells;
  vec2 screen=grid*vec2(1.2,1.55)-vec2(.1,.05);
  vec2 q=screen*viewport-center.xy;
  float inv=max(.38,1.+q.y*lens.z);
  float z=q.y/inv;
  vec2 world=center.zw+vec2(q.x/inv-lens.w*z,z)/lens.xy;
  uv=vec2((world.x-survey.x)/survey.y,log(max(.001,(world.y-survey.z)/survey.w)));
  uv.y/=pitch;
  vec2 field=textureLod(relief,uv,0.).rg;
  float elevation=max(.0,field.r-.009)*smoothstep(.495,.535,field.g);
  float h=elevation*(world.y-survey.z)*lens.y*.089*tilt;
  float w=1.-(z+.42*h)*lens.z;
  vec2 pos=(center.xy*w+vec2((world.x-center.z)*lens.x+lens.w*(z+4.*h),z-h))/viewport;
  gl_Position=vec4(2.*pos.x-w,w-2.*pos.y,0.,w);
  altitude=elevation;depth=screen.y;
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D pigment, relief, paperGrain;
in vec2 uv;
in float altitude;
in float depth;
out vec4 color;
float grain(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float wash(vec2 p){return texture(paperGrain,p/128.).r;}
void main(){
  vec3 c=texture(pigment,uv).rgb;
  vec3 field=texture(relief,uv).rgb;
  vec2 edge=min(uv,1.-uv);
  float a=smoothstep(.001,.052,min(edge.x,edge.y));
  float dust=grain(gl_FragCoord.xy);
  vec2 p=uv*vec2(2340.,1940.);
  float ridge=wash(p*.075);
  float mineral=wash(p*.315+ridge*2.);
  float stone=wash(vec2(p.x*.94+.8*mineral,p.y*.61+ridge));
  float coast=(field.g-.5)*60.+.74*(mineral-.5)+.52*(stone-.5);
  float glint=wash(p*1.7+mineral);
  vec3 gold=vec3(1.,.67,.25);
  if(coast<0.){
    // Broken horizontal reflections give scale to the water at close range.
    float rip=wash(vec2(.15*p.x+2.*field.b,1.37*p.y+2.*ridge));
    float silk=wash(vec2(89.*field.b+.53*mineral,.044*p.x+ridge));
    float foam=.23*stone+.51*silk+.26*rip;
    float light=smoothstep(.51,.91,foam);
    c*=.87+.086*silk+.075*rip;
    c+=vec3(.018,.143,.149)*(foam-.46)+vec3(.02,.126,.128)*light;
    c+=gold*light*(.047+1.09*c.r)*(.42+.61*glint);
    c+=gold*exp(.17*coast)*(.022+.16*stone)*(.3+silk);
  }else{
    float faces=clamp((dFdx(altitude)+.43*dFdy(altitude))*33.,-.46,.48);
    float relief=smoothstep(.013,.17,altitude);
    float rock=smoothstep(.36,.74,.21*ridge+.37*mineral+.27*stone+.15*glint);
    float light=clamp(.46+.56*faces+.84*(rock-.52),0.,1.);
    vec3 jade=mix(vec3(.008,.092,.153),vec3(.087,.66,.529),light);
    vec3 blue=mix(vec3(.004,.04,.139),vec3(.049,.416,.786),light);
    vec3 cliff=mix(jade,blue,smoothstep(.0,.13,c.b-c.g+.067*ridge));
    float ink=1.-smoothstep(.04,.32,c.r);
    c=mix(c,cliff,.47*ink);
    c*=.82+.35*rock+.59*faces*relief;
    c+=vec3(.02,.095,.13)*relief*(1.-smoothstep(.3,.8,depth))*.33;
    c+=gold*(.13+.42*stone)*exp(-.55*coast);
  }
  float nib=clamp(fwidth(coast),.16,1.1);
  c+=gold*(1.-smoothstep(.14*nib,1.98*nib,abs(coast)))*(.23+.31*glint);
  c+=.031*(dust-.5);
  color=vec4(c*a,a);
}`;
function setup(){
  attempted=true;
  const options={alpha:true,antialias:false,depth:false,stencil:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:true};
  gl=surface.getContext('webgl2',options);
  if(!gl){failed=true;return}
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  if(ext&&/swiftshader|llvmpipe|software|basic render|warp/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))){failed=true;return}
  const program=gl.createProgram();
  for(const [kind,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,code);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  land=program;gl.useProgram(program);
  uniform={};
  for(const name of ['paperGrain','center','lens','viewport','survey','cells','pitch','tilt','pigment','relief']){
    uniform[name]=gl.getUniformLocation(program,name);
  }
  gl.uniform1i(uniform.pigment,0);gl.uniform1i(uniform.relief,1);
  const random=G.seed(2026),grain=Uint8Array.from({length:128*128},()=>256*random());
  gl.uniform1i(uniform.paperGrain,2);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,128,128,0,gl.RED,gl.UNSIGNED_BYTE,grain);
  ink=gl.createTexture();rock=gl.createTexture();
  mesh=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh);
  meshCount=0;dirty=true;
}
function upload(img,slot,tex){
  gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
}
function grid(n,m){
  if(meshCount===n*m*6)return;
  meshCount=n*m*6;
  const indices=new Uint16Array(meshCount);
  let j=0;
  for(let y=0;y<m;y++)for(let x=0;x<n;x++){
    const a=y*(n+1)+x,b=a+n+1;
    indices[j++]=a;indices[j++]=b;indices[j++]=a+1;
    indices[j++]=b;indices[j++]=a+1;indices[j++]=b+1;
  }
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
}
function resize(canvas,f,budget){
  const ratio=min(devicePixelRatio,1.45,Math.sqrt(budget/(f.w*f.h)));
  const w=max(1,round(f.w*ratio)),h=max(1,round(f.h*ratio));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
}
function render(v,f){
  resize(surface,f,1750000);
  if(dirty){upload(paint,0,ink);upload(height,1,rock)}
  gl.viewport(0,0,surface.width,surface.height);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  const n=f.w<800?104:190,m=f.w<800?138:162;
  grid(n,m);
  gl.uniform2f(uniform.cells,n,m);
  gl.uniform2f(uniform.viewport,f.w,f.h);
  gl.uniform4f(uniform.survey,atlas.x,atlas.w,atlas.sky,atlas.base);
  gl.uniform4f(uniform.center,v.ox,v.oy,v.cx,v.cy);
  gl.uniform4f(uniform.lens,v.sx,v.sy,v.bend,v.shear);
  gl.uniform1f(uniform.pitch,atlas.range);gl.uniform1f(uniform.tilt,v.tilt);
  gl.drawElements(gl.TRIANGLES,meshCount,gl.UNSIGNED_SHORT,0);
}
// Software path. A row of pixels on the water plane projects to another
// horizontal row. Sample that row directly instead of tessellating every
// mountain, pine, reflection and island again on every frame.
function paintPaper(v,f,moving){
  if(!flat)return;
  resize(paper,f,lightweight()?790000:1280000);
  const W=paper.width,H=paper.height,kx=W/f.w,ky=H/f.h;
  flat.clearRect(0,0,W,H);
  if(!paint)return;
  const {x,w,sky,base,range}=atlas;
  const rows=min(moving?lightweight()?135:192:540,H);
  let y0=0;
  const line=y=>G.unproject3({x:0,y:y/ky},v);
  const source=y=>log(max(.001,(y-sky)/base))*paint.height/range;
  let start=line(0),a=source(start.y);
  for(let i=1;i<=rows;i++){
    const y1=round(H*i/rows),end=line(y1),b=source(end.y);
    if(a<paint.height&&b>0&&b>a){
      const mid=(y0+y1)*.5/ky,k=1+v.bend*(mid-v.oy);
      const dx=(x-(start.x+end.x)*.5)*v.sx*k*kx;
      const dw=w*v.sx*k*kx;
      flat.drawImage(paint,0,a,paint.width,b-a,dx,y0,dw,y1-y0);
    }
    y0=y1;start=end;a=b;
  }
}
function fallback(){
  failed=true;land=null;
  surface.style.opacity=0;
  previous=null;dirty=true;
}
surface.addEventListener('webglcontextlost',e=>{
  e.preventDefault();fallback();window.RIVER?.redraw();
});
surface.addEventListener('webglcontextrestored',()=>{
  failed=attempted=false;dirty=true;window.RIVER?.redraw();
});
function sketch(v,f){
  // A first-time deep link can reach the river before either texture arrives.
  // The vector banks and the lights are already available in the small survey.
  resize(paper,f,725000);
  if(!flat)return;
  flat.save();flat.scale(paper.width/f.w,paper.height/f.h);
  const m=flat.createLinearGradient(0,0,0,f.h);
  m.addColorStop(0,'#041530');m.addColorStop(.5,'#07505c');m.addColorStop(1,'#062237');
  flat.fillStyle=m;flat.fillRect(0,0,f.w,f.h);
  const point=(date,u)=>G.project3(G.point(date,f.portrait,u),v);
  flat.fillStyle='#063056';flat.strokeStyle='#dbb474';flat.lineWidth=1.8;
  for(let i=2004;i<=2026;i++){
    const c=point(i+.5,.5);
    if(c.k<=0||c.y<-f.h||c.y>2*f.h)continue;
    flat.beginPath();
    for(const side of [0,1])for(let j=0;j<=40;j++){
      const q=point(i+(side?40-j:j)/40,side);
      flat.lineTo(q.x,q.y);
    }
    flat.fill();
    for(const side of [0,1]){
      flat.beginPath();
      for(let j=0;j<=40;j++){
        const q=point(i+j/40,side);
        flat.lineTo(q.x,q.y);
      }
      flat.stroke();
    }
  }
  flat.restore();
}
function draw(v,f,alpha,moving){
  if(!alpha){hide();return}
  if(!atlas||atlas.portrait!==f.portrait)load(f,true);
  if(paint&&height&&!attempted&&!failed)prepare();
  const live=!!(land&&height&&paint&&!lightweight());
  const key=[v.cx,v.cy,v.ox,v.oy,v.sx,v.sy,v.bend,v.shear,v.tilt,f.w,f.h,moving,live];
  if(dirty||!previous||key.some((n,i)=>n!==previous[i])){
    if(live)try{render(v,f)}catch{fallback()}
    if(!paint)sketch(v,f);
    else if(!live||!land)paintPaper(v,f,moving);
    dirty=false;previous=key;
  }
  surface.style.opacity=live&&land?alpha:0;
  paper.style.opacity=live&&land?0:alpha;
}
function hide(){surface.style.opacity=paper.style.opacity=0}
return {draw,hide,load,
  economize(){slow=true;previous=null},
  simple(on){
    manual=on;dirty=true;
    if(!on){
      const url=new URL(location.href);
      if(url.searchParams.get('lite')==='1'){
        url.searchParams.delete('lite');
        history.replaceState(history.state,'',url);
      }
    }
    try{if(on)localStorage.setItem('river-lite','1');else localStorage.removeItem('river-lite')}catch{}
  },
  get manual(){return manual},get lite(){return !!lightweight()},
  get ready(){return !!land&&!!height&&!lightweight()},get loaded(){return !!paint}};
})();
