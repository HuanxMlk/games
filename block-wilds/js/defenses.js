(() => {
  const o=G.objectId;
  let nextTick=0;
  G.resetDefenses=()=>{nextTick=0;G.defenseVisual=[];};
  G.defenseState=id=>{
    if(id===o.spikes)return {wear:60};
    if(id===o.lightning_rod)return {charge:0};
    if(id===o.alarm_bell)return {usesAt:0};
    if(id===o.crossbow_tower||id===o.star_tower)return {items:Array(9).fill(null),usesAt:0,charge:0};
    return null;
  };
  const hostile=m=>m.hp>0&&G.MOBS[m.key].damage&&!m.friendly;
  function nearest(x,y,radius){
    let best=null;
    for(const m of G.mobs){
      const d=Math.hypot(m.x-x,m.y-y);
      if(d>radius||!hostile(m))continue;
      if(!G.lineClear(x+(m.x-x)/(d||1)*.63,y+(m.y-y)/(d||1)*.63,m.x,m.y))continue;
      best=m;radius=d;
    }
    return best;
  }
  function fireTower(state,id,x,y,m){
    if(id===o.crossbow_tower){
      const index=state.items.findIndex(s=>G.ITEMS[s?.id]?.arrow);
      if(index<0||G.projectiles.length>=120)return;
      const s=state.items[index],def=G.ITEMS[s.id],dx=m.x-x,dy=m.y-y,d=Math.hypot(dx,dy)||1;
      if(--s.count<=0)state.items[index]=null;
      G.projectiles.push({ours:true,x:x+.75*dx/d,y:y+.75*dy/d,vx:14*dx/d,vy:14*dy/d,age:0,distance:0,
        range:7,damage:4+def.damage,bullet:'arrow',color:def.color,pierce:def.pierce,hits:new Set(),inflict:def.inflict,elem:def.elem});
      state.usesAt=G.worldTime+1.2;G.sound('shoot');
    }else{
      if(!state.charge){
        const index=state.items.findIndex(s=>s?.id==='crystal');
        if(index<0)return;
        if(--state.items[index].count<=0)state.items[index]=null;
        state.charge=20;
      }
      state.charge--;state.usesAt=G.worldTime+2;
      G.defenseVisual.push({x,y,tx:m.x,ty:m.y,until:G.clock+.18});
      G.attackMob(m,6,{elem:'star',knockback:0});G.sound('cast');
    }
    G.inventoryChanged();
  }
  G.updateDefenses=()=>{
    if(nextTick>G.clock)return;
    nextTick=G.clock+.15;
    G.defenseVisual=G.defenseVisual.filter(e=>e.until>G.clock);
    const w=G.world,p=G.player;
    for(const [i,state] of w.objData){
      const id=w.obj[i];
      if(id===o.meteor&&state.litUntil<=G.worldTime&&!state.dark){
        state.dark=true;G.updateLightCell(i);
      }
      if(!G.OBJECTS[id]?.defense)continue;
      const x=i%w.w+.5,y=Math.floor(i/w.w)+.5;
      if(Math.hypot(x-p.x,y-p.y)>40)continue;
      if(id===o.spikes){
        for(const m of G.mobs.slice()){
          if(!hostile(m)||(m.spikeAt??0)>G.clock||Math.hypot(m.x-x,m.y-y)>.7)continue;
          m.spikeAt=G.clock+.8;G.applyStatus(m,'chill',1,2);
          G.attackMob(m,3,{knockback:0});
          if(--state.wear<=0){G.setObject(i,0);break;}
        }
        continue;
      }
      if((state.usesAt??0)>G.worldTime)continue;
      if(id===o.alarm_bell){
        const m=G.mobs.find(e=>hostile(e)&&Math.hypot(e.x-x,e.y-y)<=24);
        if(m){
          state.usesAt=G.worldTime+20;G.sound('alarm');G.alarmTarget={x:m.x,y:m.y,until:G.clock+4};
          G.note('警钟响了，附近有敌人');
        }
      }else{
        const m=nearest(x,y,id===o.crossbow_tower?7:6);
        if(m)fireTower(state,id,x,y,m);
      }
    }
  };
  G.defenseInteract=t=>{
    if(G.world.obj[t.i]!==o.lightning_rod||!t.near)return false;
    const state=G.world.objData.get(t.i);
    if(state?.charge){
      G.giveOrDrop(G.stack('thunder_crystal',state.charge));state.charge=0;G.sound('pickup');
    }else G.note('避雷针会收集雷晶');
    return true;
  };
  G.drawDefenses=ctx=>{
    const {tile,left,top}=G.view;
    for(const beam of G.defenseVisual){
      ctx.strokeStyle='#d9b9ff';ctx.lineWidth=3;ctx.beginPath();
      ctx.moveTo(beam.x*tile-left,beam.y*tile-top);ctx.lineTo(beam.tx*tile-left,beam.ty*tile-top);ctx.stroke();
    }
    const target=G.alarmTarget;
    if(target?.until>G.clock){
      const x=target.x*tile-left,y=target.y*tile-top,w=G.view.width,h=G.view.height;
      ctx.save();ctx.translate(G.clamp(x,22,w-22),G.clamp(y,22,h-22));
      ctx.rotate(Math.atan2(y-h/2,x-w/2));ctx.fillStyle='#fc6d6b';ctx.beginPath();
      ctx.moveTo(9,0);ctx.lineTo(-7,-6);ctx.lineTo(-7,6);ctx.closePath();ctx.fill();ctx.restore();
    }
    const p=G.player,held=G.heldItem(),range=held?.id==='crossbow_tower'?7:held?.id==='star_tower'?6:0;
    if(range)G.drawWarning(ctx,{x:p.x,y:p.y,radius:range,helpful:true},0);
  };
  G.crimsonBehavior=(m,dt,move,path)=>{
    const p=G.player;
    m.phaseAt??=G.clock+4;
    if(m.combo?.at<=G.clock){
      if(G.dist(m,p)<=2.2&&G.lineClear(m.x,m.y,p.x,p.y))G.damagePlayer(G.MOBS[m.key].damage,m);
      if(--m.combo.left<=0)m.combo=null;
      else m.combo.at=G.clock+.66;
      return;
    }
    if(m.combo)return;
    if(m.phaseAt<=G.clock){
      if(!m.warning){
        m.warning={x:m.x,y:m.y,radius:1.1,until:G.clock+.4,duration:.4};return;
      }
      if(m.warning.until>G.clock)return;
      m.warning=null;m.phaseAt=G.clock+4;
      const [dx,dy]=G.directions[p.facing],x=p.x-dx*1.8,y=p.y-dy*1.8;
      G.burst(m.x,m.y,'#b94968',12,'smoke');
      if(G.canMove(x,y,m.radius,'mob')){m.x=x;m.y=y;}
      m.combo={at:G.clock+.25,left:2};
      return;
    }
    const [x,y]=path(m,false);
    move(m,x,y,G.MOBS[m.key].speed,dt);
  };
})();
