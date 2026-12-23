// Cross sections follow the two banks in the native coordinates of each painting.
// The first value is elapsed editions (0 = start of 2004, 23 = end of 2026).
(function(root){
  const wide=[
    [0,1244,272,1258,276],[.48,1325,282,1318,287],[.8,1415,284,1400,292],
    [1.32,1535,295,1455,304],[1.68,1608,310,1484,315],[2,1598,324,1480,320],
    [2.37,1520,337,1438,327],[2.83,1424,350,1380,334],[3.44,1280,360,1250,343],
    [4,1160,366,1136,355],[4.65,1035,387,1010,363],[5.18,990,397,893,381],
    [5.88,974,413,841,410],[6.6,993,427,872,429],[7.21,1048,443,962,458],
    [8.05,1120,446,1060,468],[9.2,1230,451,1190,483],[10.42,1354,456,1310,497],
    [11.6,1480,462,1425,506],[12.58,1590,465,1510,513],[13.5,1685,480,1540,530],
    [14.5,1735,508,1510,555],[15.45,1718,542,1460,575],[16.36,1650,569,1390,585],
    [17.2,1515,598,1270,596],[18.04,1450,653,1150,610],[19.24,1240,739,1030,639],
    [20.5,1050,810,891,662],[21.52,851,837,737,682],[22.25,615,842,490,732],[23,336,837,282,765]
  ];
  const tall=[
    [0,580,865,576,873],[.48,626,873,610,880],[1,750,883,698,903],
    [1.8,808,907,712,909],[2.46,764,925,684,920],[3.2,650,950,612,926],
    [4,490,967,470,949],[5,334,994,315,975],[6,250,1015,158,1000],
    [7.04,213,1039,94,1031],[7.92,212,1063,111,1061],[8.6,268,1084,178,1095],
    [9.6,383,1108,332,1145],[10.6,545,1139,450,1179],[11.65,664,1164,552,1207],
    [12.7,792,1203,627,1234],[13.8,833,1255,622,1260],[14.8,811,1291,573,1289],
    [16,742,1335,507,1310],[17,637,1389,422,1339],[18,480,1440,337,1376],
    [19,421,1490,252,1416],[20,315,1545,158,1481],[21,264,1600,92,1519],
    [22,180,1650,45,1589],[23,144,1721,16,1677]
  ];
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const mix=(a,b,k)=>a+(b-a)*k;
  function point(year,portrait=false,u=.5){
    const path=portrait?tall:wide;
    const t=clamp(year-2004,0,23);
    let i=1;
    while(path[i][0]<t)i++;
    const a=path[i-1],b=path[i],v=(t-a[0])/(b[0]-a[0]);
    const side=j=>mix(a[j],b[j],v);
    return {x:mix(side(1),side(3),u),y:mix(side(2),side(4),u)};
  }
  // One connected reach per edition, from the upper stream to the estuary.
  // Each survey lists [west bank, east bank] in hundredths of a valley unit.
  // The first pair is shared with the previous reach. Each pair marks one quarter of a year.
  const sections=[
    [-88,11, -83,16, -54,39, -31,71],       // 2004 source, east-opening gorge
    [-15,90,  -8,99, -25,98, -69,83],       // 2005 right-hand elbow
    [-95,39,-101,12, -93, 6, -82,26],       // 2006 cut beneath the outer cliff
    [-59,48, -30,63,  -4,84, -10,99],
    [-37,93, -76,68, -94,19, -87, 8],       // 2008 left bend at the pavilion
    [-63,44, -20,85, -29,99, -62,93],
    [-96,70, -99,27, -84,20, -51,55],
    [-30,84,  -9,89, -48,85, -75,54],
    [-61,68, -78,45, -66,72, -70,86],       // 2012 quiet inlet
    [-88,78, -71,56, -70,10, -44,62],
    [-69,54, -51,81,   4,91,  -3,98],
    [-14,94, -51,84, -59,45, -82,36],
    [-97, 8, -88,35, -52,81, -45,98],
    [-24,89, -10,99, -41,91, -73,62],
    [-94,42,-100,66, -91,94, -56,99],       // 2018 broad outer basin
    [-28,83, -23,65, -34,81, -66,94],
    [-92,73, -84,17, -90, 9, -74,58],
    [-51,86,  -1,98,  -6,73, -54,43],
    [-83,56, -96,20, -73,27, -38,73],
    [-23,96, -49,99, -39,77, -14,90],
    [-34,93, -81,73, -96,55, -97,22],       // 2024 long descending spur
    [-92,47, -85,89, -54,98, -23,91],
    [-48,96, -83,79, -82,53, -93,69],
    [-96,96]
  ];
  function shore(date){
    const t=clamp((date-2004)*4,0,92),i=Math.floor(t),s=t-i;
    const at=(k,j)=>{k=clamp(k,0,92);return .01*sections[k>>2][2*(k%4)+j]};
    function edge(j){
      const a=at(i-1,j),b=at(i,j),c=at(i+1,j),d=at(i+2,j);
      return b+s*.5*(c-a+s*(2*a-5*b+4*c-d+s*(3*(b-c)+d-a)));
    }
    // The measured painted widths and direction of turn carry through the
    // camera tilt. The table supplies the coves too small for the illustration.
    const p=point(date,false,0),q=point(date,false,1);
    const back=point(date-.45),ahead=point(date+.45);
    const span=Math.hypot(p.x-q.x,p.y-q.y);
    const width=clamp(.90+.00084*span,.9,1.11);
    const turn=clamp(((p.x+q.x)-(back.x+ahead.x))*.0018,-.122,.122);
    const crag=(v)=>.018*Math.sin(t*2.94+v)+.009*Math.sin(t*7.6+v*1.3)+.004*Math.cos(t*14-v);
    const left=edge(0),right=edge(1),x=(left+right)*.5+turn,w=(right-left)*.5*width;
    return [x-w+crag(1),x+w+crag(4)];
  }
  // Retain the same cross-section coordinate in the painting and in relief.
  function channel(date,u){
    const [left,right]=shore(date);
    return mix(right,left,u);
  }
  // Low islands only where a pair of navigable channels fits. Each island
  // has a centre date, half-length, lateral position, drift, width and bow.
  const islands=[
    [2012.28,.113,-.29,.041,.102,-.054],
    [2012.75,.151, .19,-.04,.126, .042],
    [2018.48,.242,-.05,.159,.207, .067],
    [2025.43,.196, .25,.085,.116,-.095]
  ].map(([at,len,x,dx,width,bow])=>({at,len,x,dx,width,bow}));
  function islandEdge(a,v){
    const x=a.x+a.dx*v+a.bow*(1-v*v);
    const span=a.width*Math.sqrt(Math.max(0,1-v*v))*(1-.28*v+.063*Math.sin(11*v));
    return [x,span];
  }
  function passage(date,u,low,high){
    // Include the foreshortened upstream shadow of the trees in the clearance.
    const a=islands.find(s=>Math.abs(date-s.at+.027)<s.len+.085);
    if(a){
      const [mid,r]=islandEdge(a,(date-a.at+.027)/(a.len+.085));
      const left=mid-r-.069,right=mid+r+.069;
      const width=high-right+left-low,d=u*width;
      if(d<high-right)return {wx:high-d,lo:right,hi:high};
      return {wx:low+width-d,lo:low,hi:left};
    }
    return {wx:mix(high,low,u),lo:low,hi:high};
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
  // Seeded best-candidate placement. Keep a gap between neighbours, without
  // regular rows or rings. Resizing, panning and ripples never change identities.
  function distribute(items,project,rand,guide){
    const placed=[];
    for(const item of items){
      let best,score=-1;
      for(let k=0;k<32;k++){
        let t=rand(),u=.05+.9*rand();
        if(guide===item.id){t=.5;u=.47}
        const p=project(t,u);
        let d=Infinity;
        for(const other of placed){
          const dist=(other.x-p.x)**2+(other.y-p.y)**2;
          if(dist<d)d=dist;
          if(d<=score)break;
        }
        if(d>score){best={...p,t,u};score=d}
        if(guide===item.id||!placed.length)break;
      }
      placed.push({...item,...best});
    }
    return placed;
  }
  function map(entries,portrait){
    const groups=new Map();
    for(const row of entries){
      if(!groups.has(row.year))groups.set(row.year,[]);
      const joined=members(row);
      joined.forEach((label,member)=>groups.get(row.year).push({id:row.id,year:row.year,label,member}));
    }
    const all=[];
    for(const [year,items] of groups){
      const guide=special[year-2004],rand=seed(year*13);
      items.sort((a,b)=>(b.id===guide)-(a.id===guide));
      // Use the miniature's distances to avoid a second shuffle on arrival.
      // Keep identities and coordinates stable on rotation and on the way back.
      const group=distribute(items,(t,u)=>{
        const [lo,hi]=shore(year+t);
        return {x:passage(year+t,u,lo,hi).wx,y:t*1.42};
      },rand,guide);
      for(const p of group){
        Object.assign(p,point(year+p.t,portrait,p.u));
        const q=point(year+p.t+.01,portrait,p.u);
        p.angle=Math.atan2(q.y-p.y,q.x-p.x);
        p.phase=rand()*Math.PI*2;
        p.spark=rand();
      }
      all.push(...group);
    }
    return all;
  }
  const api={clamp,point,shore,channel,islands,islandEdge,passage,frame,project,unproject,step,constrain,stops,special,members,map,seed,distribute};
  if(typeof module!=='undefined')module.exports=api;else root.RIVER_GEOMETRY=api;
})(globalThis);
