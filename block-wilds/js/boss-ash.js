(() => {
  G.bossThermalDamage=(m,amount)=>{
    if(m.key!=='ember_colossus')return amount;
    return amount*(m.coreUntil>G.clock?2:.5);
  };
  G.emberPhase=m=>{
    if(m.key!=='ember_colossus'||m.hp/m.maxHp>=.5||m.summoned)return;
    m.summoned=true;G.spawnNear('slagworm',5);G.spawnNear('slagworm',6);
    if(!m.arena)return;
    const a=m.arena,g=G.groundId;
    m.lavaEdges=new Map();
    for(let y=(a.y-a.r)|0;y<a.y+a.r;y++)for(let x=(a.x-a.r)|0;x<a.x+a.r;x++){
      const d=Math.hypot(x+.5-a.x,y+.5-a.y),i=G.index(x,y);
      if(d<a.r-2||d>a.r-1||G.world.obj[i]||Math.hypot(G.player.x-x-.5,G.player.y-y-.5)<.8)continue;
      m.lavaEdges.set(i,G.world.ground[i]);G.world.ground[i]=g.lava;G.paintMapCell(i);
    }
    G.rebuildLights();
  };
  G.restoreArena=m=>{
    if(!m?.lavaEdges)return;
    for(const [i,ground] of m.lavaEdges){G.world.ground[i]=ground;G.paintMapCell(i);}
    G.rebuildLights();
  };
  G.laterBossAttack=(m,a,w,hit,recover)=>{
    const p=G.player;
    if(a.key==='shockwave'){
      m.mode='action';m.action={x:m.x,y:m.y,started:G.clock,until:G.clock+a.radius/6,hit:false};
      m.coreUntil=G.clock+3;G.sound('blast');return true;
    }
    if(a.key==='lava_drop'){
      for(let i=0;i<3;i++){
        const angle=i*Math.PI*2/3;
        G.createField('lava',w.x+Math.cos(angle)*1.4,w.y+Math.sin(angle)*1.4,a.radius,6,m);
      }
    }else if(a.key==='flamestream'){
      m.mode='action';m.action={...w,until:G.clock+1.2,next:0};return true;
    }else if(a.key==='grab_throw'){
      const distance=G.dist(p,m)||1;
      if(distance<=2&&hit(m,a.damage))for(let i=0;i<16;i++)G.move(p,(p.x-m.x)/distance*.12,(p.y-m.y)/distance*.12,p.radius,'player');
    }else return G.lastBossAttack?.(m,a,w,hit,recover)??false;
    recover(m,.9);return true;
  };
  G.laterBossActive=(m,a,dt,hit,recover)=>{
    const w=m.action,p=G.player;
    if(a.key==='shockwave'){
      const radius=(G.clock-w.started)*6,d=G.dist(p,w);
      if(!w.hit&&Math.abs(d-radius)<=.65&&hit(m,a.damage,w.x,w.y))w.hit=true;
      if(w.until<=G.clock){
        if(m.summoned){
          G.createField('lava',p.x,p.y,1.35,6,m);
          G.createField('lava',p.x+1.8,p.y,1.15,6,m);
        }
        recover(m,.85);
      }
    }else if(a.key==='flamestream'){
      if(w.next<=G.clock){
        const angle=Math.atan2(p.y-m.y,p.x-m.x)-w.angle;
        if(G.dist(m,p)<=a.radius&&Math.cos(angle)>=Math.cos(a.arc/2)&&hit(m,a.damage))G.applyStatus(p,'burn',3);
        w.next=G.clock+.3;
      }
      if(w.until<=G.clock)recover(m,.85);
    }else return G.lastBossActive?.(m,a,dt,hit,recover)??false;
    return true;
  };
  G.drawEmberAttack=ctx=>{
    const m=G.activeBoss;if(m?.key!=='ember_colossus'||m.mode!=='action')return;
    const a=m.action,{tile,left,top}=G.view,x=a.x*tile-left,y=a.y*tile-top;
    if(m.attackId==='shockwave'){
      ctx.strokeStyle='#ffc582ad';ctx.lineWidth=tile*.55;ctx.beginPath();
      ctx.arc(x,y,Math.max(0,(G.clock-a.started)*6*tile),0,2*Math.PI);ctx.stroke();
    }else if(m.attackId==='flamestream'){
      ctx.fillStyle='#ec814466';ctx.beginPath();ctx.moveTo(x,y);
      ctx.arc(x,y,7*tile,a.angle-Math.PI/3,a.angle+Math.PI/3);ctx.closePath();ctx.fill();
    }
  };
})();
