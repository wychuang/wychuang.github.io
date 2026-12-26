// The moon and the birds move in the camera of the painting.
const Brush=(()=>{
  const G=RIVER_GEOMETRY;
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
    const portrait=frame.portrait,moonY=portrait?630:147;
    const q=G.project3({x:0,y:moonY},camera);
    c.save();c.translate(q.x,q.y);c.scale(camera.sx*q.k,camera.sy*q.k);
    c.translate(0,-moonY);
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
  return {sky};
})();
