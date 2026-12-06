(() => {
  const attackRules={
    sword:{reach:2.2,angle:Math.SQRT1_2,cooldown:.4},
    spear:{reach:3,cooldown:.55},
    hammer:{reach:2.4,cooldown:.95},
    axe:{reach:2.2,cooldown:.5},
    pick:{reach:2.2,cooldown:.5},
    default:{reach:2.2,cooldown:.4}
  };
  G.meleeReach=()=>attackRules[G.heldItem()?.tool?.type]?.reach??G.C.ATTACK_REACH;
  G.combatDirection=(x,y)=>{
    const p=G.player,dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
    return d>.01?[dx/d,dy/d]:G.directions[p.facing];
  };
  G.faceDirection=(x,y)=>{
    G.player.facing=Math.abs(x)>Math.abs(y)?x>0?2:1:y>0?0:3;
    G.player.aim=[x,y];
  };
  G.lineClear=(ax,ay,bx,by)=>{
    const distance=Math.hypot(bx-ax,by-ay),steps=Math.ceil(distance/.25);
    for(let i=1;i<=steps;i++){
      const t=i/steps;
      if(G.blocked(Math.floor(ax+(bx-ax)*t),Math.floor(ay+(by-ay)*t),'fly'))return false;
    }
    return true;
  };
  function hits(type,rule,dx,dy,target){
    const p=G.player,candidates=[];
    for(const m of G.combatTargets()){
      if(m.hp<=0||m.friendly)continue;
      const x=m.x-p.x,y=m.y-p.y,d=Math.hypot(x,y),forward=x*dx+y*dy;
      let inside=d<=rule.reach+m.radius*.25&&m===target;
      if(type==='sword')inside=d<=rule.reach+m.radius*.25&&forward>=d*rule.angle;
      if(type==='spear')inside=forward>=0&&forward<=rule.reach&&Math.abs(x*dy-y*dx)<=m.radius+.22;
      if(type==='hammer')inside=Math.hypot(x-dx*1.2,y-dy*1.2)<=1.2+m.radius*.3;
      if(inside&&G.lineClear(p.x,p.y,m.x,m.y))candidates.push(m);
    }
    candidates.sort((a,b)=>G.dist(a,p)-G.dist(b,p));
    const owners=new Set();
    const unique=candidates.filter(m=>{const owner=m.parent??m;if(owners.has(owner))return false;owners.add(owner);return true;});
    return type==='spear'?unique.slice(0,2):unique;
  }
  G.damageGear=(slot,amount=1)=>{
    const s=G.player.equip[slot];
    if(s?.dur==null)return;
    s.dur-=amount;
    if(s.dur<=0){G.note(G.ITEMS[s.id].name+'损坏了');G.player.equip[slot]=null;}
    G.inventoryChanged();
  };
  G.canEquip=(slot,s)=>{
    if(!s)return true;
    const def=G.ITEMS[s.id],p=G.player;
    if(slot==='off')return def.equip==='off'||['torch','lantern','firefly_jar'].includes(s.id);
    if(slot==='acc1'||slot==='acc2')return def.equip==='acc'&&p.equip[slot==='acc1'?'acc2':'acc1']?.id!==s.id;
    return def.equip===slot;
  };
  G.setGuard=held=>{
    const p=G.player,def=G.ITEMS[p.equip.off?.id];
    const active=held&&!!def?.block&&!p.roll&&!p.windup&&G.statusMove(p)>0;
    if(active&&!p.guarding){p.guardAt=G.clock;G.sound('guard');p.charge=null;}
    p.guarding=active;
  };
  G.guardDamage=(amount,source)=>{
    const p=G.player,def=G.ITEMS[p.equip.off?.id];
    if(!p.guarding||!def?.block||!source)return amount;
    const facing=p.aim??G.directions[p.facing],dx=source.x-p.x,dy=source.y-p.y,length=Math.hypot(dx,dy);
    if(facing[0]*dx+facing[1]*dy<length*.5)return amount;
    const parry=!source.noParry&&G.clock-p.guardAt<=def.parry;
    G.damageGear('off');
    if(!parry&&!(!source.noParry&&source.enemyShot&&def.id==='coral_shield'&&Math.random()<.3))return amount*(1-def.block);
    if(source.enemyShot){
      source.enemyShot=false;source.ours=true;source.vx*=-1;source.vy*=-1;source.age=0;
      source.range=12;source.distance=0;source.damage=source.damage??3;
    }else if(G.mobs.includes(source)){
      G.applyStatus(source,'stun',1.2);G.attackMob(source,3,{knockback:.25});
    }
    if(parry)p.stats.parries=(p.stats.parries||0)+1;
    G.sound('parry');G.burst(p.x,p.y,'#fff8e3',12);
    return 0;
  };
  G.equipmentDamage=(amount,source)=>{
    const p=G.player;
    let reduction=G.hasStatus(p,'toughness')?G.statusData.toughness.armor:0;
    if(G.hasStatus(p,'armor_break'))amount*=1.3;
    if(G.hasStatus(p,'iron_skin'))reduction+=G.statusData.iron_skin.armor;
    if(G.hasStatus(p,'feast'))reduction+=.10;
    for(const slot of ['head','body']){
      const s=p.equip[slot],def=G.ITEMS[s?.id];
      if(!def?.reduction)continue;
      reduction+=def.reduction;G.damageGear(slot);
    }
    if(G.armorSet()==='ember'&&G.mobs.includes(source))G.applyStatus(source,'burn',2);
    return amount*(1-Math.min(.75,reduction));
  };
  function execute(def,dx,dy,target){
    const p=G.player,type=def?.tool?.type,rule=attackRules[type]??attackRules.default;
    const targets=hits(type,rule,dx,dy,target);
    if(!targets.length){if(type==='sword'||type==='hammer')p.combo=0;return;}
    if(type==='spear')G.move(p,dx*.2,dy*.2,p.radius,'player');
    if(type==='sword'){
      p.combo=G.clock-(p.comboAt??-10)<=1.2?(p.combo??0)+1:1;p.comboAt=G.clock;
    }
    const finisher=p.combo===3&&type==='sword',armor=G.hasAccessory('vamp_fang')?.05:0;
    for(const m of targets){
      let damage=def?.tool?.dmg||1;
      const stats=G.MOBS[m.key],rear=m.heading&&m.heading[0]*dx+m.heading[1]*dy>.5;
      const crit=Math.random()<(rear?.25:.05);
      if(finisher)damage*=1.5;
      if(type==='axe'&&stats.wood||type==='pick'&&stats.stone||type==='hammer'&&(m.armored||stats.armored))damage*=1.5;
      if(def?.waterBoost&&G.isWet(p))damage*=def.waterBoost;
      if(def?.rollBoost&&p.lastRollAt+.35>G.clock)damage*=def.rollBoost;
      if(def?.nightBoost&&G.isNight())damage*=def.nightBoost;
      if(G.hasStatus(p,'strength'))damage*=G.statusData.strength.attack;
      if(G.hasStatus(p,'power'))damage*=G.statusData.power.attack;
      if(G.hasStatus(p,'feast'))damage*=1.1;
      if(p.equip.head?.id==='tide_crown')damage*=1.1;
      if(crit)damage*=1.75;
      const dealt=G.attackMob(m,damage,{knockback:finisher||type==='hammer'?1.2:.6,elem:def?.elem,crit});
      if(m.hp>0&&type==='hammer')G.applyStatus(m,'stun',.5);
      if(m.hp>0&&def?.inflict){
        const [key,time,stacks,chance=1]=def.inflict;
        if(Math.random()<chance)G.applyStatus(m,key,time,stacks);
      }
      if(armor||def?.leech)G.changeHp(dealt*(armor+(def?.leech??0)));
    }
    if(finisher)p.combo=0;
    if(G.hasAccessory('thunder_band')){
      p.zapCount=(p.zapCount||0)+1;
      if(p.zapCount%5===0&&targets[0].hp>0)G.attackMob(targets[0],5,{elem:'star',knockback:0});
    }
    G.wearTool();
  }
  G.melee=(t,allowEmpty=false)=>{
    const p=G.player,def=G.heldItem(),type=def?.tool?.type;
    if(def?.ranged||def?.throwable||p.guarding||p.roll||p.windup||!G.statusMove(p)||p.attackAt>G.clock)return false;
    if(t.mob?G.dist(p,t.mob)>G.meleeReach()+t.mob.radius*.25:!allowEmpty)return false;
    if(!t.mob&&!['sword','spear','hammer'].includes(type))return false;
    const point=t.mob??{x:t.x+.5,y:t.y+.5};
    const [x,y]=G.combatDirection(point.x,point.y);
    G.faceDirection(x,y);
    const rule=attackRules[type]??attackRules.default;
    p.attackAt=G.clock+rule.cooldown/Math.max(.3,G.statusMove(p)*(p.heat>=100?.8:1));p.swingAt=G.clock;
    if(type==='hammer'){
      p.windup={until:G.clock+.25,item:def.id,x,y,target:t.mob};
      G.sound('windup');
    }else execute(def,x,y,t.mob);
    return true;
  };
  G.startRoll=(direction=G.input.move??null)=>{
    const p=G.player;
    if(!p||G.blockPlayer||G.dead||G.paused||G.titleMode||G.sleepUntil||G.regionTransition||
      p.roll||p.rollAt>G.clock||p.boat||!G.statusMove(p))return false;
    const [fx,fy]=G.directions[p.facing],x=direction?.x??fx,y=direction?.y??fy;
    const len=Math.hypot(x,y)||1;
    G.cancelTouchGestures?.();G.stopFishing();
    p.roll={until:G.clock+.35,x:x/len,y:y/len,trail:[]};
    p.lastRollAt=G.clock;p.rollAt=G.clock+.8;p.guarding=false;
    p.mine=p.homeCast=p.bandage=p.windup=p.charge=p.seated=null;
    G.sound('roll');G.burst(p.x,p.y,'#d1be9d',6);
    return true;
  };
  G.rollInvulnerable=()=>G.player.lastRollAt+.25>G.clock;
  G.updateCombat=(dt,dx,dy)=>{
    const p=G.player,input=G.input;
    if(input.press.delete('Space')&&!G.fishAct())G.startRoll(dx||dy?{x:dx,y:dy}:null);
    G.setGuard(G.touchMode?G.touchGuard:input.keys.has('ShiftLeft')||input.keys.has('ShiftRight'));
    if(p.roll&&G.clock>=p.roll.until)p.roll=null;
    if(p.roll){
      const r=p.roll,x=p.x,y=p.y;
      G.move(p,r.x*dt*2.2/.35,r.y*dt*2.2/.35,p.radius,'player');
      if(!r.trail.length||G.dist(p,r.trail.at(-1))>=.22){
        r.trail.push({x,y});if(r.trail.length>3)r.trail.shift();
      }
      return true;
    }
    if(p.windup?.until<=G.clock){
      const w=p.windup,def=G.heldItem();p.windup=null;
      if(def?.id===w.item&&G.statusMove(p))execute(def,w.x,w.y,w.target);
    }
    if(p.maxMana){
      const bright=G.darkness()<.2||G.lightAt(p.x,p.y)>=.5,rate=bright?1:.25;
      const max=G.armorSet()==='star'?p.maxMana+10:p.maxMana;
      p.mana=Math.min(max,p.mana+dt*rate*Math.min(6,((G.hasStatus(p,'mana')||G.hasStatus(p,'spirit'))?3:1)*(G.weather.key==='aurora'?3:1)));
    }
    return false;
  };
  G.drawWarning=(ctx,shape,fill=0)=>{
    const {tile,left,top}=G.view,x=shape.x*tile-left,y=shape.y*tile-top;
    const r=(shape.radius??1)*tile,angle=shape.angle??0;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.strokeStyle=shape.helpful?'#75e9a4':'#ff4646';ctx.fillStyle=shape.helpful?'#63dc9166':'#ff464659';
    ctx.lineWidth=2;ctx.beginPath();
    if(shape.kind==='line'){
      const width=(shape.width??1)*tile,length=(shape.length??4)*tile;
      ctx.strokeRect(0,-width/2,length,width);ctx.fillRect(0,-width/2,length*G.clamp(fill,.12,1),width);
    }else{
      const fan=shape.kind==='fan',a=fan?(shape.arc??Math.PI/2)/2:Math.PI;
      if(fan)ctx.moveTo(0,0);
      ctx.arc(0,0,r,-a,a);
      if(fan)ctx.closePath();
      ctx.stroke();ctx.beginPath();if(fan)ctx.moveTo(0,0);
      ctx.arc(0,0,r*G.clamp(fill,.12,1),-a,a);
      if(fan)ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
})();
