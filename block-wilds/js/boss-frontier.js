(() => {
  G.bossFrontierAttack=(m,a,w,hit,recover)=>{
    const p=G.player,d=G.dist(p,w),arena=m.arena??m,phase=m.hp/m.maxHp<.5;
    if(a.key==='spore_cloud'){
      for(let i=0;i<3;i++){
        const dir=i*Math.PI*2/3;
        G.createField('poison',w.x+Math.cos(dir)*1.2,w.y+Math.sin(dir)*1.2,a.radius,phase?9:6,m);
      }
    }else if(a.key==='sporelings'){
      for(let i=0;i<3;i++)G.spawnNear('sporeling',3+i*.4);
    }else if(a.key==='hyphae'||a.key==='ice_spikes'){
      const x=p.x-m.x,y=p.y-m.y,k=Math.atan2(y,x),delta=k-w.angle;
      if(d<=a.length&&(a.key==='hyphae'?Math.abs(Math.sin(delta*2))*d<1.15:Math.cos(delta)>0&&Math.abs(Math.sin(delta))*d<.9)){
        if(hit(m,a.damage)&&a.key==='ice_spikes')G.applyStatus(p,'chill',3,2);
      }
      if(a.key==='ice_spikes')for(let i=1;i<=5;i++)
        G.createField('ice',m.x+Math.cos(w.angle)*i*1.4,m.y+Math.sin(w.angle)*i*1.4,.65,2,m);
    }else if(a.key==='hide_mist'){
      const points=arena.rings??[{x:m.x+2,y:m.y},{x:m.x,y:m.y+2},{x:m.x-2,y:m.y}];
      const options=points.filter(p=>G.canMove(p.x,p.y,m.radius,'mob'));
      const chosen=options[Math.floor(Math.random()*options.length)]??m;
      m.x=chosen.x;m.y=chosen.y;
      for(const prior of G.mobs.filter(e=>e.key==='false_cap'))G.mobs.splice(G.mobs.indexOf(prior),1);
      for(const point of points)if(point!==chosen&&G.mobs.length<60)G.createMob('false_cap',point.x,point.y);
      m.cd.hide_mist=G.clock+(phase?3:a.cooldown);
    }else if(a.key==='cold_breath'){
      const angle=Math.atan2(p.y-m.y,p.x-m.x)-w.angle;
      if(G.dist(p,m)<=a.radius&&Math.cos(angle)>=Math.cos(a.arc/2))G.applyStatus(p,'chill',3,2);
      for(let i=1;i<=3;i++)G.createField('ice',m.x+Math.cos(w.angle)*i,m.y+Math.sin(w.angle)*i,1,1.5,m);
    }else if(a.key==='icicle_rain'){
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4,dist=i?2+Math.random()*4:0,x=w.x+Math.cos(angle)*dist,y=w.y+Math.sin(angle)*dist;
        G.burst(x,y,'#bfe5ff',8);
        if(Math.hypot(x-p.x,y-p.y)<1.13)hit(m,a.damage,x,y);
      }
    }else return G.laterBossAttack?.(m,a,w,hit,recover)??false;
    recover(m,.85);return true;
  };
  G.bossFrontierPhase=m=>{
    if(m.key==='frost_fang'&&!m.summoned&&m.hp/m.maxHp<.4){
      m.summoned=true;G.spawnNear('frost_hyena',5);G.spawnNear('frost_hyena',6);
      for(let y=Math.floor(m.y)-3;y<=m.y+3;y++)for(let x=Math.floor(m.x)-3;x<=m.x+3;x++){
        if(!G.inside(x,y)||Math.hypot(x+.5-m.x,y+.5-m.y)>3)continue;
        const i=G.index(x,y);
        if(G.world.ground[i]===G.groundId.snow){G.world.ground[i]=G.groundId.ice;G.paintMapCell(i);}
      }
    }
  };
})();
