// The painting is the map. A light, island or landmark has a single pair of
// coordinates: edition + distance downstream, and fraction across the water.
// Each row is [years from 2004, x0, y0, x1, y1] in the corresponding artwork.
(function(root){
  'use strict';
  const wide=[
    [0,1243,269,1241,276],[.40,1311,278,1299,286],[.82,1427,282,1415,295],
    [1.28,1545,290,1471,306],[1.68,1617,309,1482,315],[2,1596,326,1460,322],
    [2.36,1520,342,1424,329],[2.72,1437,350,1371,335],[3.25,1314,359,1286,341],
    [3.65,1228,366,1189,347],[4,1153,373,1115,352],[4.32,1099,377,1036,357],
    [4.73,1040,388,959,366],[5.14,1007,399,882,378],[5.46,997,406,837,395],
    [5.83,1004,418,812,417],[6.13,1022,427,835,435],[6.52,1056,434,902,441],
    [6.91,1090,438,963,461],[7.42,1131,443,1017,473],[8,1188,445,1098,481],
    [8.54,1249,451,1157,489],[9.15,1310,451,1220,494],[9.76,1379,453,1278,502],
    [10.35,1447,455,1330,509],[10.95,1519,458,1372,514],[11.53,1584,464,1402,522],
    [12.18,1654,475,1422,531],[12.70,1701,488,1428,541],[13.28,1738,505,1421,550],
    [13.90,1749,522,1398,559],[14.52,1733,547,1364,569],[15.1,1712,563,1317,578],
    [15.65,1669,584,1265,587],[16.13,1600,606,1185,596],[16.67,1518,628,1103,603],
    [17.20,1449,653,1027,613],[17.88,1358,694,931,627],[18.47,1276,738,867,640],
    [19.21,1174,784,789,655],[20,1033,827,701,674],[20.66,906,846,618,688],
    [21.42,731,849,507,709],[22.18,541,848,385,739],[23,342,842,242,769]
  ];
  const tall=[
    [0,577,860,569,872],[.45,642,870,623,886],[.92,751,886,692,898],
    [1.38,806,898,705,905],[1.78,820,910,699,912],[2.23,771,926,663,921],
    [2.78,691,944,590,934],[3.32,607,960,522,943],[4,508,976,435,952],
    [4.59,426,986,350,964],[5.22,332,1004,246,979],[5.79,276,1018,161,999],
    [6.34,246,1033,101,1023],[6.92,244,1050,81,1054],[7.29,256,1062,108,1078],
    [8,303,1084,183,1106],[8.67,378,1102,257,1124],[9.41,484,1124,349,1142],
    [10.06,584,1139,417,1160],[10.69,671,1162,465,1178],[11.32,759,1190,497,1194],
    [12,814,1214,520,1218],[12.67,843,1248,528,1240],[13.25,839,1278,513,1260],
    [13.99,814,1309,479,1281],[14.73,770,1344,423,1301],[15.5,705,1379,346,1325],
    [16.14,628,1413,272,1341],[17,551,1444,209,1359],[17.77,499,1467,166,1379],
    [18.62,426,1504,118,1404],[19.42,367,1549,81,1432],[20.18,320,1591,57,1468],
    [20.91,279,1634,37,1508],[21.64,236,1674,22,1554],[22.35,207,1720,14,1604],
    [23,193,1770,23,1665]
  ];
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const mix=(a,b,k)=>a+(b-a)*k;
  // Cubic Hermite splines carry the same tangent across every year boundary.
  // Precompute a short lookup table once, shared by all the camera positions.
  const samples=96, end=23*samples;
  function survey(path){
    const table=new Float64Array(4*(end+1));
    let i=1;
    for(let k=0;k<=end;k++){
      const t=k/samples;
      while(path[i][0]<t)i++;
      const a=path[i-2]||path[i-1],b=path[i-1],c=path[i],d=path[i+1]||c;
      const span=c[0]-b[0],v=(t-b[0])/span,w=1-v;
      for(let j=1;j<=4;j++){
        const m=(c[j]-a[j])*span/(c[0]-a[0]),n=(d[j]-b[j])*span/(d[0]-b[0]);
        table[4*k+j-1]=mix(b[j],c[j],v*v*(3-2*v))+v*w*(w*m-v*n);
      }
      // Small coves and promontories are part of the survey itself. Move
      // along each transect, preserving the order of the two banks.
      const shore=phase=>{
        const a=4.2*t+phase+.8*Math.sin(t*1.16+phase);
        return .024*Math.sin(a)+.021*Math.sin(2.51*a+.55*Math.sin(t*10))+
          .008*Math.sin(t*28.7+phase)+.003*Math.cos(t*65.3-phase);
      };
      const q=k*4,l=shore(.7),r=shore(4.5);
      for(const j of [q,q+1]){
        const span=table[j+2]-table[j];
        table[j]+=span*l;
        table[j+2]+=span*r;
      }
    }
    return table;
  }
  const surveys=[survey(wide),survey(tall)];
  function point(year,portrait=false,u=.5){
    const line=surveys[+portrait],k=clamp((year-2004)*samples,0,end),i=Math.min(end-1,Math.floor(k)),v=k-i;
    const j=4*i;
    const x0=mix(line[j],line[j+4],v),y0=mix(line[j+1],line[j+5],v);
    const x1=mix(line[j+2],line[j+6],v),y1=mix(line[j+3],line[j+7],v);
    return {x:mix(x0,x1,u),y:mix(y0,y1,u)};
  }
  const reachBounds=new Map();
  function bounds(year,portrait=false){
    const key=portrait?-year:year;
    if(reachBounds.has(key))return reachBounds.get(key);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(let i=0;i<=samples;i++)for(const u of [0,1]){
      const p=point(year+i/samples,portrait,u);
      x0=Math.min(p.x,x0);x1=Math.max(p.x,x1);
      y0=Math.min(p.y,y0);y1=Math.max(p.y,y1);
    }
    const b={x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0,h:y1-y0};
    reachBounds.set(key,b);return b;
  }
  // The position and shores of a shoal are specified in channel coordinates.
  // Horizontal and vertical paintings therefore share even the small islands.
  const islands=[
    {at:2012.27,len:.163,u:.308,width:.103,lean:.048},
    {at:2012.73,len:.19,u:.68,width:.111,lean:-.072},
    {at:2018.48,len:.32,u:.615,width:.15,lean:.023},
    {at:2025.39,len:.245,u:.32,width:.098,lean:-.052}
  ];
  function islandEdge(a,v){
    const x=a.u+a.lean*v+.021*Math.sin(v*3.9);
    const span=a.width*Math.sqrt(Math.max(0,1-v*v))*(1-.24*v+.054*Math.sin(12*v));
    return [x,span];
  }
  function clearOfIslands(year,u){
    for(const a of islands){
      const v=(year-a.at)/(a.len+.048);
      if(Math.abs(v)>1)continue;
      const [x,r]=islandEdge(a,v);
      if(Math.abs(x-u)<r+.055)return false;
    }
    return true;
  }
  // Texture coordinates give the distant headwaters as much detail as the
  // mouth. They only affect texel density, never the shape of a reach.
  function atlas(portrait){
    return portrait
      ?{x:-180,w:1228,sky:677,base:137,range:2.36,name:'tall'}
      :{x:-48,w:1984,sky:163,base:83,range:2.42,name:'wide'};
  }
  function frame(w,h){
    const portrait=w<=h;
    const width=portrait?863:1836,height=portrait?1823:857;
    // Keep the two bends clear of the reader controls. Extend the night sky
    // with the page background on tall screens instead of cutting a bank off.
    const scale=portrait
      ?clamp(h*.95/height,w/width,1.03*w/width)
      :Math.min(h*.978/height,clamp(h*.90/height,w/width,w*1.106/width));
    const ww=width*scale,hh=height*scale;
    const x=(w-ww)*(portrait?.5:ww<w?1:.63);
    const y=portrait?Math.min(h*.12,(h-hh)*.51):Math.min(h*.198,(h-hh)*.48);
    return {width,height,w,h,ww,hh,x,y,scale,portrait};
  }
  function project(p,f,c){
    return {x:(p.x*f.scale+f.x)*c.zoom+c.x,y:(p.y*f.scale+f.y)*c.zoom+c.y};
  }
  function unproject(p,f,c){
    return {x:((p.x-c.x)/c.zoom-f.x)/f.scale,y:((p.y-c.y)/c.zoom-f.y)/f.scale};
  }
  // A single perspective camera for the CSS painting, the relief mesh, the
  // glints and picking. The ground transformation has positive determinant at
  // every scale. Rotating a tight bend can never fold one bank over the other.
  function panorama(f,c){
    return {cx:0,cy:0,sx:c.zoom*f.scale,sy:c.zoom*f.scale,
      ox:f.x*c.zoom+c.x,oy:f.y*c.zoom+c.y,bend:0,tilt:0,shear:0};
  }
  function reach(f,box,year){
    const b=bounds(year,f.portrait);
    return {cx:b.x,cy:b.y,sx:box.w*.924/b.w,sy:box.h*.936/b.h,
      ox:box.left+box.w*.5,oy:box.top+box.h*.458,bend:.15/box.h,tilt:1,shear:0};
  }
  function project3(p,v,h=0){
    const z=(p.y-v.cy)*v.sy,k=1/(1-(z+h*.42)*v.bend);
    return {x:v.ox+((p.x-v.cx)*v.sx+v.shear*(z+h*4))*k,y:v.oy+(z-h)*k,k};
  }
  function unproject3(p,v){
    const y=p.y-v.oy,k=1+y*v.bend,z=y/k;
    return {x:v.cx+((p.x-v.ox)/k-v.shear*z)/v.sx,y:v.cy+z/v.sy};
  }
  function entire(f,box){
    const spans=Array.from({length:23},(_,i)=>bounds(2004+i,f.portrait));
    const x0=Math.min(...spans.map(b=>b.x-.5*b.w)),x1=Math.max(...spans.map(b=>b.x+.5*b.w));
    const y0=Math.min(...spans.map(b=>b.y-.5*b.h)),y1=Math.max(...spans.map(b=>b.y+.5*b.h));
    const s=Math.min(.925*box.w/(x1-x0),.86*box.h/(y1-y0));
    return {cx:.5*(x0+x1),cy:.5*(y0+y1),sx:s,sy:s,
      ox:box.left+.5*box.w,oy:box.top+.5*box.h,bend:0,tilt:0,shear:0};
  }
  // Both endpoints are real camera poses. Changing from a flat pose to the
  // perspective centre is exact at zero pitch. An interrupted glide keeps its
  // current perspective centre. The pivot follows a continuous screen path.
  function flight(a,b,t,pivot){
    if(t<=0)return a;
    if(t>=1)return b;
    const d=!a.bend?1:!b.bend?0:t;
    // Allow the vertical scale to open after the horizon has left the
    // frame. The distant moon stays round while the lens changes pitch.
    const stretch=t+(a.tilt-b.tilt)*t*(1-t);
    const sx=a.sx*(b.sx/a.sx)**t;
    const sy=sx*a.sy/a.sx*(b.sy*a.sx/(b.sx*a.sy))**stretch;
    const v={cx:mix(a.cx,b.cx,d),cy:mix(a.cy,b.cy,d),sx,sy,
      ox:0,oy:0,bend:mix(a.bend,b.bend,t),tilt:mix(a.tilt,b.tilt,t),shear:mix(a.shear,b.shear,t)};
    const start=project3(pivot,a),finish=project3(pivot,b),pos=project3(pivot,v);
    v.ox=mix(start.x,finish.x,t)-pos.x;
    v.oy=mix(start.y,finish.y,t)-pos.y;
    return v;
  }
  // Stay on the surveyed arc between two editions. For a long trip the lens
  // opens to show intervening bends while the stream stays inside the reader.
  function along(f,a,b,from,to,t){
    if(t<=0)return a;
    if(t>=1)return b;
    const span=Math.abs(to-from),lift=4*t*(1-t);
    const pull=lift*Math.min(1,span*.21);
    const p=point(mix(from,to,t)+.5,f.portrait);
    const follow=(1-(1-lift)**2)*(1-pull*.25);
    const z=a.sx*(b.sx/a.sx)**t,sx=z*(f.scale*.95/z)**pull;
    const ratio=a.sy/a.sx*(b.sy*a.sx/(b.sx*a.sy))**t;
    return {
      cx:mix(mix(a.cx,b.cx,t),p.x,follow),cy:mix(mix(a.cy,b.cy,t),p.y,follow),
      sx,sy:sx*ratio**((1-pull)**1.58),
      ox:mix(a.ox,b.ox,t),oy:mix(a.oy,b.oy,t),shear:mix(a.shear,b.shear,t),
      bend:mix(a.bend,b.bend,t)*(1-pull),tilt:mix(a.tilt,b.tilt,t)*(1-pull*.86)
    };
  }
  const stops=[1,1.25,1.6,2.1,2.7];
  function step(z,sign){
    return sign>0?stops.find(n=>n>z+.025)??stops.at(-1):stops.findLast(n=>n<z-.025)??1;
  }
  function constrain(c,f){
    const zoom=clamp(c.zoom,1,stops.at(-1));
    // Keep the foreground and horizon inside the painting, even after a resize.
    let cx=clamp(c.x,Math.min(0,f.w-(f.x+f.ww)*zoom),Math.max(0,-f.x*zoom));
    let cy=clamp(c.y,Math.min(0,f.h-(f.y+f.hh)*zoom),Math.max(0,-f.y*zoom));
    if(zoom===1)return {zoom,x:0,y:0};
    // Allow free framing within the river valley. At a high zoom, stop panning
    // before the last reachable bend disappears behind the header or controls.
    if(zoom>1.1){
      let nearest=Infinity,dx=0,dy=0;
      for(let y=2004;y<=2026;y++){
        const p=project(point(y+.5,f.portrait),f,{zoom,x:cx,y:cy});
        const x=clamp(p.x,f.w*.19,f.w*.81)-p.x;
        const v=clamp(p.y,f.h*.39,f.h*.72)-p.y;
        if(x*x+v*v<nearest){nearest=x*x+v*v;dx=x;dy=v}
      }
      cx=clamp(cx+dx,Math.min(0,f.w-(f.x+f.ww)*zoom),Math.max(0,-f.x*zoom));
      cy=clamp(cy+dy,Math.min(0,f.h-(f.y+f.hh)*zoom),Math.max(0,-f.y*zoom));
    }
    return {zoom,x:cx,y:cy};
  }

  const special=[69,159,248,362,481,547,643,705,885,977,991,1172,1209,1286,1455,1506,1605,1734,1787,1905,2001,2113,2162];
  // Names are from the heading, article or caption of that edition. Where
  // TIME only named a collective, don't substitute a present-day roster.
  const exceptions={
    19:['Bill Clinton','Hillary Clinton'],46:['André 3000','Big Boi'],
    123:['Larry Page','Sergey Brin'],141:['Mike Lazaridis','Jim Balsillie'],
    157:['Jason Jones','Marcus Lehto','Charlie Gough'],
    224:['Caterina Fake','Stewart Butterfield'],238:['Niklas Zennstrom','Janus Friis'],
    520:['Biz Stone','Evan Williams','Jack Dorsey'],
    1595:['Dafne Valdes','Sibila Sotomayor','Lea Caceres','Paula Cometa'],
    349:['Roger Federer'],890:['Matt Lauer'],
    220:['Bill Gates','Melinda Gates'],426:['Bob Wright','Suzanne Wright'],
    461:['Joel Coen','Ethan Coen'],542:['Sam Houser','Dan Houser'],
    764:['David Koch','Charles Koch'],888:['Catherine, Duchess of Cambridge','Pippa Middleton'],
    1493:['Joanna Gaines','Chip Gaines'],1657:['Prince Harry','Meghan']
  };
  function members(row){
    return exceptions[row.id]||row.name.replace(/^(Astronauts|Black Lives Matter Founders) /,'')
      .split(/,?\s+(?:and|&|\/)\s+|,\s+/i);
  }
  function seed(value){
    return ()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296};
  }
  function map(entries,portrait=false,locations=root.RIVER_LOCATIONS){
    const all=[];
    for(const row of entries){
      const {year,id}=row;
      members(row).forEach((label,member)=>{
        // The location file is indexed in article and byline order.
        const k=2*all.length,t=locations[k]/10000,u=locations[k+1]/10000;
        const v=point(year+t,portrait,u),next=point(year+t+.004,portrait,u);
        const random=seed(14933*(id+1)+137*member);
        all.push({id,year,label,member,t,u,x:v.x,y:v.y,phase:random()*Math.PI*2,spark:random(),
          angle:Math.atan2(next.y-v.y,next.x-v.x)});
      });
    }
    return all;
  }
  const api={panorama,entire,along,reach,project3,unproject3,flight,clamp,point,atlas,bounds,islands,islandEdge,clearOfIslands,frame,project,unproject,step,constrain,stops,special,members,map,seed};
  if(typeof module!=='undefined')module.exports=api;else root.RIVER_GEOMETRY=api;
})(globalThis);
