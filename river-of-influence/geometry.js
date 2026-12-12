// The channel is traced in each painting's native coordinates. The third number
// controls the breadth of reflected light. Each numbered bend is a year.
(function(root) {
  const wide = [
    [1277,268,4],[1390,287,6],[1542,319,15],[1324,350,12],
    [1035,379,19],[919,416,40],[985,441,24],[1155,467,25],
    [1261,477,21],[1349,484,20],[1432,479,19],[1523,468,22],
    [1622,484,27],[1650,521,51],[1562,568,57],[1443,621,53],
    [1312,643,59],[1186,668,62],[1100,699,72],[1013,733,81],
    [976,752,93],[911,777,106],[819,784,110],[661,854,125],[443,916,169]
  ];
  const tall = [
    [620,854,4],[584,868,9],[694,886,13],[755,909,33],
    [647,940,20],[499,962,18],[371,982,19],[265,1006,30],
    [179,1049,69],[208,1081,45],[323,1121,36],[483,1147,37],
    [610,1175,45],[711,1216,66],[758,1255,97],[717,1307,76],
    [630,1361,64],[514,1410,67],[395,1456,70],[301,1506,85],
    [257,1530,95],[202,1562,101],[137,1615,105],[56,1691,117],[73,1816,118],[190,1899,132]
  ];
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  function point(year,portrait=false){
    const path=portrait?tall:wide;
    const t=clamp(year-2004,0,path.length-1),i=Math.floor(t),f=t-i;
    const at=offset=>path[clamp(i+offset,0,path.length-1)];
    const v=at(0).map((b,j)=>{
      const a=at(-1)[j],c=at(1)[j],d=at(2)[j];
      return b+.5*f*((c-a)+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    });
    return {x:v[0],y:v[1],radius:v[2]};
  }
  function frame(w,h){
    const portrait=w<=h;
    const width=portrait?863:1837,height=portrait?1823:856;
    const scale=portrait?Math.max(w/width,h/height):clamp(h*.88/height,w/width,w*1.16/width);
    const ww=width*scale,hh=height*scale;
    const x=(w-ww)*(portrait?.5:.57);
    // On tablets fit the horizon below the type. On a very wide screen keep the moon visible.
    const y=portrait?Math.min(0,(h-hh)*.49):Math.max(-hh*.04,Math.min((h-hh)*.57,h*.185));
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
  function constrain(c,f,reading=false){
    const zoom=clamp(c.zoom,1,stops.at(-1));
    // Keep the foreground and horizon inside the painting, even after a resize.
    let cx=clamp(c.x,Math.min(0,f.w-(f.x+f.ww)*zoom),Math.max(0,-f.x*zoom));
    const base=reading?(f.portrait ? .32 : Math.min(.87,1-86/f.h)):1;
    let cy=clamp(c.y,Math.min(0,f.h*base-(f.y+f.hh)*zoom),Math.max(0,-f.y*zoom));
    if(zoom===1)return {zoom,x:0,y:0};
    // Allow free framing within the river valley. At a high zoom, stop panning
    // before the last reachable bend disappears behind the header or controls.
    if(!reading&&zoom>1.1){
      let nearest=Infinity,dx=0,dy=0;
      for(let y=2004;y<=2026;y++){
        const p=project(point(y,f.portrait),f,{zoom,x:cx,y:cy});
        const x=clamp(p.x,f.w*.19,f.w*.81)-p.x;
        const v=clamp(p.y,f.h*.39,f.h*.72)-p.y;
        if(x*x+v*v<nearest){nearest=x*x+v*v;dx=x;dy=v}
      }
      cx=clamp(cx+dx,Math.min(0,f.w-(f.x+f.ww)*zoom),Math.max(0,-f.x*zoom));
      cy=clamp(cy+dy,Math.min(0,f.h-(f.y+f.hh)*zoom),Math.max(0,-f.y*zoom));
    }
    return {zoom,x:cx,y:cy};
  }
  const api={clamp,point,frame,project,unproject,step,constrain,stops};
  if(typeof module!=='undefined') module.exports=api; else root.RIVER_GEOMETRY=api;
})(globalThis);
