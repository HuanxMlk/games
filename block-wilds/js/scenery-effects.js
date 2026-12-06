(() => {
  const g=G.groundId;
  let prints=[],walked=0;
  G.resetFootprints=()=>{prints=[];walked=0;};
  G.walkPrint=(tile,x,y,dx,dy,d)=>{
    if(tile!==g.snow&&tile!==g.sand&&tile!==g.coral_sand||G.player.boat||!d)return;
    walked+=d;
    if(walked<.6)return;
    walked-=.6;
    const a=-dy/d,b=dx/d;
    prints.push({x:x+a*.12,y:y+b*.12,mx:x-a*.12-dx/d*.12,my:y-b*.12-dy/d*.12,until:G.clock+6,
      color:tile===g.snow?'#7b97b5':'#896b58'});
    if(prints.length>72)prints.shift();
  };
  G.drawFootprints=ctx=>{
    if(prints[0]?.until<=G.clock)prints=prints.filter(mark=>mark.until>G.clock);
    const {left,top,tile,zoom}=G.view;
    for(const p of prints){
      ctx.fillStyle=p.color;ctx.globalAlpha=G.clamp((p.until-G.clock)/4,0,.51);
      ctx.fillRect(p.x*tile-left,p.y*tile-top,zoom*2,zoom);
      ctx.fillRect(p.mx*tile-left,p.my*tile-top,zoom*2,zoom);
    }
    ctx.globalAlpha=1;
  };
  G.drawRegionalEffects=ctx=>{
    if(G.titleMode)return;
    const {width,height,left,top,tile}=G.view,t=G.visualTime;
    if(G.currentRegion==='ash'){
      ctx.fillStyle='#ff50100f';ctx.fillRect(0,0,width,height);
    }
    if(G.currentRegion==='cavern'||G.currentRegion==='reef'&&G.isNight()){
      for(let i=0;i<18;i++){
        const x=(i*137.29)%width,y=G.currentRegion==='reef'?(i*191.18)%height:(i*191.18+t*58)%height;
        const ground=G.world.ground[G.index((left+x)/tile|0,(top+y)/tile|0)];
        if(G.currentRegion==='reef'&&ground!==g.water)continue;
        ctx.globalAlpha=.18+Math.max(0,Math.sin(t*4+i))*.32;
        ctx.fillStyle=G.currentRegion==='reef'?'#93f5cf':'#b5e1ff';
        ctx.fillRect(x,y,2,G.currentRegion==='reef'?2:5);
      }
      ctx.globalAlpha=1;
    }
    const fade=G.bossFlashAt-performance.now();
    if(fade>0){
      ctx.fillStyle='rgba(255,251,227,'+Math.min(.65,fade/500)+')';ctx.fillRect(0,0,width,height);
    }
    if(G.activeBoss?.mode==='wake'){
      const v=ctx.createRadialGradient(width/2,height/2,height*.18,width/2,height/2,width*.53);
      v.addColorStop(0,'transparent');v.addColorStop(1,'#0e081bbd');
      ctx.fillStyle=v;ctx.fillRect(0,0,width,height);
    }
  };
})();
