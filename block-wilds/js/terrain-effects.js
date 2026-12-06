(() => {
  const themes={
    poison:{color:'#799d5d75',status:['poison',6],interval:.9},
    lava:{color:'#d486527d',damage:2,status:['burn',3],interval:.5},
    dark:{color:'#372346ad',status:['tide_slow',.65],interval:.4},
    ice:{color:'#8dd5f073',status:['chill',3,1],interval:.65}
  };
  G.createField=(key,x,y,r,duration,source=null)=>{
    if(!themes[key]||G.effects.length>=40)return;
    G.effects.push({key,x,y,r,until:G.clock+duration,at:G.clock,source});
  };
  G.updateFields=()=>{
    const p=G.player;
    for(let i=G.effects.length-1;i>=0;i--){
      const e=G.effects[i];if(!e)continue;
      const def=themes[e.key];
      if(e.until<=G.clock){G.effects.splice(i,1);continue;}
      if(e.at>G.clock)continue;
      if(e.source?.ours){
        e.at=G.clock+def.interval;
        for(const m of G.mobs.slice())if(G.dist(e,m)<=e.r){
          if(def.damage)G.attackMob(m,def.damage,{elem:'fire',knockback:0,quiet:true});
          if(def.status&&m.hp>0)G.applyStatus(m,...def.status);
        }
        continue;
      }
      if(G.dist(e,p)>e.r||G.rollInvulnerable())continue;
      if(e.key==='lava'&&(G.hasStatus(p,'fireproof')||G.armorSet()==='ember'))continue;
      if(e.key==='poison'&&G.lightAt(p.x,p.y)>.85){G.effects.splice(i,1);continue;}
      e.at=G.clock+def.interval;
      if(def.damage)G.damagePlayer(def.damage,e.source,{periodic:true});
      if(def.status)G.applyStatus(p,...def.status);
    }
  };
  G.drawFields=ctx=>{
    const {tile,left,top}=G.view;
    for(const e of G.effects){
      const r=e.r*tile;
      ctx.fillStyle=themes[e.key].color;ctx.beginPath();ctx.arc(e.x*tile-left,e.y*tile-top,r,0,2*Math.PI);ctx.fill();
    }
  };
  G.wormAttack=(m,a,warning,hit,recover)=>{
    const p=G.player;
    if(a.key==='tail'){
      if(G.dist(m,p)<=a.radius)hit(m,a.damage);
    }else if(a.key==='acid'){
      for(let i=0;i<3;i++){
        const angle=i*Math.PI*2/3;
        G.createField('poison',warning.x+Math.cos(angle)*1.2,warning.y+Math.sin(angle)*1.2,a.radius,5,m);
      }
    }else if(a.key==='rubble'){
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*2/5,x=Math.floor(warning.x+Math.cos(angle)*2.2)+.5,y=Math.floor(warning.y+Math.sin(angle)*2.2)+.5;
        const cell=G.index(x|0,y|0);
        if(!G.inside(x,y))continue;
        if(!G.world.obj[cell])G.setObject(cell,G.objectId.pebbles);
        if(Math.hypot(x-p.x,y-p.y)<a.radius)hit(m,a.damage,x,y);
        G.burst(x,y,'#b8a5a2',7);
      }
    }else return false;
    recover(m,1);return true;
  };
  G.wormParts=(m,dt)=>{
    if(!m.parts?.length)return;
    let prior=m;
    for(const part of m.parts){
      const dx=prior.x-part.x,dy=prior.y-part.y,d=Math.hypot(dx,dy);
      if(d>.84){
        const step=Math.min(d-.84,dt*10);
        part.x+=dx/d*step;part.y+=dy/d*step;
      }
      part.underground=m.underground;prior=part;
    }
  };
  G.drawWormParts=ctx=>{
    const m=G.activeBoss??G.bosses[0];if(m?.underground||!m?.parts?.length)return;
    const {tile,left,top}=G.view;
    for(const part of m.parts.slice().reverse()){
      const x=part.x*tile-left,y=part.y*tile-top;
      ctx.fillStyle='#57474d';ctx.beginPath();ctx.ellipse(x,y,tile*.48,tile*.35,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=part.scuffed?'#a27f62':'#a8958b';ctx.fillRect(x-tile*.29,y-tile*.24,tile*.60,tile*.31);
      ctx.fillStyle='#efc890';ctx.fillRect(x-tile*.22,y-tile*.20,tile*.42,3);
    }
  };
})();
