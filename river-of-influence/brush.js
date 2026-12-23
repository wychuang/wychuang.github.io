// A pressure sample is [x,y,full width]. A varying nib lays the bronze underpaint,
// the gold leaf and a broken, lighter ridge along the same projected spine.
const Brush=(()=>{
  const G=RIVER_GEOMETRY;
  const wide=[
    [[762,231,0],[784,217,4],[799,211,6],[832,186,9],[851,180,7],[867,185,3],[889,212,8],[909,248,5],[942,281,0]],
    [[792,253,0],[809,238,3],[844,216,6],[866,232,4],[895,271,0]],
    [[770,291,0],[785,287,4],[795,282,7],[824,269,10],[845,278,5],[868,296,8],[884,291,4],[908,325,3],[936,344,0]],

    [[1600,238,0],[1645,214,3],[1697,161,8],[1719,154,8],[1745,163,3],[1775,166,4],[1810,185,0]],
    [[645,476,0],[702,450,4],[738,427,8],[775,409,9],[798,415,5],[812,432,9],[849,482,0]],
    [[706,493,0],[769,440,7],[780,442,4],[798,465,0]],

    [[852,554,0],[912,540,5],[943,536,3],[977,522,7],[1002,536,3],[1042,545,0]],
    [[1334,445,0],[1412,404,6],[1434,405,3],[1489,368,8],[1515,375,5],[1580,343,0]],
    [[1573,421,0],[1615,357,5],[1643,310,7],[1669,301,0]],
    [[1632,408,0],[1665,324,8],[1695,276,11],[1730,252,8],[1756,261,5],[1789,324,0]],
    [[1672,398,0],[1708,337,5],[1736,310,8],[1751,319,3],[1773,349,0]],
    [[1682,683,0],[1710,582,5],[1752,518,10],[1779,493,7],[1797,495,3],[1841,542,0]],
    [[1711,737,0],[1762,660,7],[1790,621,12],[1840,595,0]],
    [[1483,870,0],[1517,803,5],[1533,743,10],[1564,693,8],[1595,669,13],[1611,661,6],[1633,680,9],[1684,731,0]],
    [[1543,841,0],[1572,760,5],[1615,713,8],[1640,723,0]],
    [[1586,875,0],[1617,823,8],[1673,781,7],[1696,780,3],[1753,704,0]]
  ];
  const tall=[
    [[-20,763,0],[63,723,5],[96,742,3],[132,753,6],[171,801,0]],
    [[208,857,0],[252,834,5],[324,794,10],[349,814,7],[391,858,0]],
    [[657,835,0],[757,797,6],[799,770,8],[851,782,0]],
    [[101,915,0],[182,868,7],[223,848,11],[248,839,7],[266,846,5],[302,903,12],[349,941,0]],
    [[161,949,0],[220,890,8],[242,901,5],[280,935,0]],
    [[-15,928,0],[16,927,10],[36,941,6],[89,989,0]],
    [[624,1109,0],[682,1021,5],[724,968,9],[741,967,4],[780,923,12],[808,918,8],[831,930,7],[879,1010,0]],

    [[-13,1149,0],[31,1091,8],[78,1069,13],[106,1079,6],[146,1164,13],[184,1210,0]],
    [[-5,1212,0],[64,1147,9],[97,1157,5],[128,1208,0]],
    [[135,1132,0],[175,1117,6],[208,1153,9],[254,1211,5],[337,1242,0]],
    [[315,1240,0],[401,1219,7],[434,1222,5],[497,1266,0]],
    [[748,1444,0],[788,1361,6],[867,1326,0]],
    [[516,1716,0],[574,1593,9],[618,1512,14],[695,1441,15],[727,1458,8],[759,1494,12],[820,1536,0]],
    [[619,1668,0],[669,1556,9],[714,1518,8],[758,1559,0]],
    [[604,1795,0],[643,1755,9],[680,1733,5],[738,1669,14],[780,1643,10],[802,1652,8],[855,1693,0]]
  ];
  const gold=['#a8661f','#edb64c','#fff3ad','#edab3c','#fff0a6','#c47d25'];
  function stroke(c,points,detail=true){
    const first=points[0],last=points.at(-1),samples=[];
    const gradient=c.createLinearGradient(first[0],first[1],last[0],last[1]);
    gold.forEach((color,i)=>gradient.addColorStop(i/5,color));
    const rand=G.seed((first[0]*13+first[1]*6)|0);
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i],a=points[i-2]||p,b=points[i+1]||q;
      const n=detail?Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/2.4)+3:4;
      for(let k=0;k<n;k++){
        const t=k/n,r=1-t;
        const f=j=>p[j]+(q[j]-p[j])*(3-2*t)*t*t+t*r*((q[j]-a[j])*r-(b[j]-p[j])*t)*.37;
        samples.push([f(0),f(1),Math.max(0,f(2))*.5*(detail?.88+.24*rand():1)]);
      }
    }
    samples.push(last);
    const l=[],r=[],shine=[];
    samples.forEach(([x,y,w],i)=>{
      const a=samples[i-1]||first,b=samples[i+1]||last;
      const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
      const dx=(a[1]-b[1])*w/d,dy=(b[0]-a[0])*w/d;
      l.push([x-dx,y-dy]);r.push([x+dx,y+dy]);
      shine.push([x-dx*.38,y-dy*.38]);
    });
    const path=new Path2D();
    for(const p of l)path.lineTo(...p);
    for(let i=r.length-1;i>=0;i--)path.lineTo(...r[i]);
    path.closePath();
    c.save();c.translate(.45,1.5);c.fillStyle='#381d09ab';c.fill(path);c.restore();
    c.fillStyle=gradient;c.fill(path);
    c.fillStyle='#fff8c366';c.beginPath();
    for(const p of l)c.lineTo(...p);
    for(let i=shine.length-1;i>=0;i--)c.lineTo(...shine[i]);
    c.fill();
    if(!detail)return;
    for(let i=1;i<samples.length-1;i++){
      const [x,y,w]=samples[i];
      if(w<1)continue;
      for(let j=0;j<8;j++){
        const t=rand()*2.55-1.24;
        c.fillStyle=rand()<.5?'#71351a72':'#fffbe580';
        c.fillRect(x+(l[i][0]-x)*t,y+(l[i][1]-y)*t,rand()*1.7,rand()*1.5);
      }
    }
  }
  let paths,portrait;
  function prepare(frame){
    if(paths&&portrait===frame.portrait)return;
    portrait=frame.portrait;paths=portrait?tall:wide;
    const canvas=document.getElementById('peaks');
    canvas.width=frame.width*2;canvas.height=frame.height*2;
    const c=canvas.getContext('2d');
    if(!c)return;
    c.scale(2,2);
    for(const line of paths)stroke(c,line);
  }
  function flight(c,t,x,y,s){
    c.save();c.translate(x,y);c.scale(s,s);
    const flap=Math.sin(t*3.2);
    c.fillStyle='#ffe6a9';
    c.beginPath();c.moveTo(-14,1);
    c.bezierCurveTo(-6,0,-6,-1,0,-1.4);
    c.quadraticCurveTo(4,-1,14,1.4);c.quadraticCurveTo(3,1,1,2);c.fill();
    for(const sign of [-1,1]){
      const tip=sign*4-10*flap;
      c.beginPath();c.moveTo(-3,1);
      c.quadraticCurveTo(sign*6,tip*.84,11+sign*5,tip);
      c.quadraticCurveTo(4,tip*.36,2,1);c.fill();
    }
    c.restore();
  }
  function sky(c,t,frame,camera,fade=1){
    const {x,y,scale}=frame,z=camera.zoom;
    c.save();c.translate(x*z+camera.x,y*z+camera.y);c.scale(z*scale,z*scale);
    const moon=portrait?[681,630]:[1272,147];
    const glow=c.createRadialGradient(...moon,26,...moon,104);
    glow.addColorStop(0,'#ffdfa6');glow.addColorStop(1,'#ffa32000');
    c.globalAlpha=fade*(.14+.105*Math.sin(.9*t));
    c.fillStyle=glow;c.fillRect(moon[0]-110,moon[1]-110,220,220);
    const x0=portrait?525:1150,y0=portrait?686:160;
    const offset=(t*11+160)%510-160;
    c.globalAlpha=fade*Math.min(1,(350-offset)/67,(offset+160)/85)*.93;
    for(const [i,dx,dy,s] of [[0,0,0,.82],[1,-31,-9,.65],[2,-52,8,.56],[3,-80,14,.4],[4,-89,-14,.45]]){
      flight(c,t+i*2,x0-offset-dx,y0+dy+13*Math.sin(offset*.012+i*.18),s*(portrait?1.55:1));
    }
    c.restore();
  }
  return {stroke,prepare,sky,flight};
})();
