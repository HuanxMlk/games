(() => {
  const g=G.groundId,o=G.objectId;
  const nearby=(test,r)=>{
    const p=G.player,w=G.world,x=p.x|0,y=p.y|0;
    for(let b=y-r;b<=y+r;b++)for(let a=x-r;a<=x+r;a++){
      if(!G.inside(a,b)||Math.hypot(a+.5-p.x,b+.5-p.y)>r)continue;
      const i=G.index(a,b);if(test(w.obj[i],w.ground[i]))return true;
    }
    return false;
  };
  G.temperatureStep=()=>{
    const p=G.player;if(p.heatAt>G.worldTime)return;
    p.heatAt=G.worldTime+1;
    const area=G.currentRegion,isFrost=area==='frost',lava=nearby((id,ground)=>ground===g.lava,3);
    if(G.dead)return;
    const room=G.roomAt(p.x|0,p.y|0),arm=G.armorSet(),old=p.heat;
    if(isFrost||G.weather.key==='blizzard'){
      const spring=G.world.springs?.some(([x,y])=>Math.hypot(p.x-x,p.y-y)<2.5);
      const fire=nearby(id=>[o.campfire,o.torch,o.furnace,o.cookpot].includes(id),4);
      let rate=G.weather.key==='blizzard'?3:G.isNight()?2:1;
      if(room)rate*=.3;
      if(G.hasAccessory('warm_stone'))rate*=.4;
      if(arm==='frost'||G.hasStatus(p,'warm'))rate=0;
      p.heat=G.clamp(p.heat+(fire?4:0)+(spring?5:0)-rate,-100,0);
    }else if(area==='ash'||lava){
      const vent=nearby(id=>id===o.geyser&&o.geyser!=null,3);
      let rate=(area==='ash'?(G.isNight()?.5:1.5):0)+(lava?3:0)+(G.weather.key==='ash'?1:0);
      if(room)rate*=.5;
      if(G.hasAccessory('cool_jade'))rate*=.4;
      if(arm==='ember'||G.hasStatus(p,'cool')||G.hasStatus(p,'fireproof'))rate=0;
      p.heat=G.clamp(p.heat+rate-(G.isWet(p)?6:0)-(vent?3:0),0,100);
    }else p.heat-=Math.sign(p.heat)*Math.min(10,Math.abs(p.heat));
    if(old>=-50&&p.heat<-50){G.note('好冷，靠近火堆');G.tip('cold','进屋、靠近火堆或泡温泉可以回暖。');}
    if(old<=50&&p.heat>50){G.note('好热，找水或阴凉');G.tip('heat','浅水和间歇泉可以降温。');}
    if(Math.abs(p.heat)===100&&(p.exposureAt??0)<=G.worldTime){
      p.exposureAt=G.worldTime+3;G.damagePlayer(1,null,{periodic:true});
    }
  };
  G.coldSpeed=()=>G.player.heat<=-100?.75:G.player.heat<-50?.9:1;
  G.iceStep=(p,dx,dy,speed,dt)=>{
    const v=p.iceV??={x:0,y:0},len=Math.max(1,Math.hypot(dx,dy)),drift=(dx||dy)?3:1.5;
    const approach=(v,target)=>v+G.clamp(target-v,-dt*drift,dt*drift);
    v.x=approach(v.x,speed*dx/len);v.y=approach(v.y,speed*dy/len);
    const x=p.x,y=p.y;
    G.move(p,v.x*dt,v.y*dt,p.radius,'player');
    if(p.x===x)v.x=0;if(p.y===y)v.y=0;
  };
  G.iceHole=t=>{
    if(!t.inside||!t.near||G.world.ground[t.i]!==g.ice||G.world.obj[t.i]||G.heldItem()?.tool?.type!=='pick')return false;
    G.setObject(t.i,o.ice_hole);G.wearTool();G.sound('break');G.note('凿出了冰洞，可以钓鱼');
    return true;
  };
  G.drawClimate=ctx=>{
    const heat=G.player.heat,{width,height}=G.view;
    if(Math.abs(heat)<50)return;
    const color=heat<0?'154,214,252':'240,137,77',t=(Math.abs(heat)-50)/50;
    const shade=ctx.createRadialGradient(width/2,height/2,Math.min(width,height)*.25,
      width/2,height/2,Math.hypot(width,height)*.5);
    shade.addColorStop(0,'transparent');shade.addColorStop(1,'rgba('+color+','+(.11+t*.32)+')');
    ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
  };
  G.usePotion=def=>{
    const p=G.player;
    if(def.home){
      if(G.activeBoss){G.note('一股力量阻止了归巢');return;}
      if(!p.homeCast){p.homeCast=G.clock+3;G.consumeSelected();}
      return;
    }
    if(def.heal){
      if(p.potionAt>G.worldTime){G.note('稍等再喝回复药水');return;}
      if(p.hp>=p.maxHp){G.note('生命已满');return;}
      p.potionAt=G.worldTime+10;G.changeHp(def.heal);
    }
    if(def.buff){
      if(p.potionBuff&&p.potionBuff!==p.foodBuff)delete p.status[p.potionBuff];
      G.applyStatus(p,...def.buff);p.potionBuff=def.buff[0];
    }
    if(def.cleanse)delete p.status[def.cleanse];
    if(def.mana){p.maxMana||=20;p.mana=Math.min(p.maxMana+(G.armorSet()==='star'?10:0),p.mana+def.mana);}
    G.consumeSelected();G.sound('water');
  };
  G.finishHomeCast=()=>{
    const p=G.player;if(!p.homeCast||p.homeCast>G.clock)return;
    p.homeCast=null;
    const {region,x,y}=p.respawn;
    if(G.activeBoss){G.note('一股力量阻止了归巢');return;}
    if(region!==G.currentRegion)G.enterRegion(region,x,y);
    else{[p.x,p.y]=G.regionArrival(G.world,x,y);G.view.x=p.x;G.view.y=p.y;}
  };
  G.onThrowEffect=s=>{
    G.createField(s.effect,s.x,s.y,s.radius,s.effect==='lava'?4:s.effect==='ice'?3:5,s);
    G.sound('geyser');G.burst(s.x,s.y,s.color,14);
    if(s.effect==='ice')for(const m of G.mobs)if(G.dist(m,s)<=s.radius)G.applyStatus(m,'chill',3,3);
  };
})();
