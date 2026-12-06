(() => {
  const pmax=120,fallibleAmmo=def=>def?.arrow;
  const pending=()=>G.projectiles.length<pmax;
  const targetPoint=t=>t.mob??{x:t.x+.5,y:t.y+.5};
  G.throwRange=6;
  G.ammoFor=weapon=>{
    const ammo=weapon?.ranged?.ammo;
    return G.player.inv.findIndex(slot=>slot&&(ammo==='stone'?slot.id==='stone':fallibleAmmo(G.ITEMS[slot.id])));
  };
  const takeAmmo=i=>{
    const s=G.player.inv[i],def=G.ITEMS[s.id];
    if(--s.count<=0)G.player.inv[i]=null;
    G.inventoryChanged();return def;
  };
  function article(props){
    if(!pending())return null;
    const shot={age:0,distance:0,hits:new Set(),...props};
    G.projectiles.push(shot);return shot;
  }
  G.shoot=(x,y,force=1)=>{
    const p=G.player,def=G.heldItem(),w=def?.ranged;
    if(!w||p.guarding||p.roll||!G.statusMove(p)||p.attackAt>G.clock||!pending())return false;
    const ammoIndex=w.ammo?G.ammoFor(def):-1;
    if(w.ammo&&ammoIndex<0){
      if((p.ammoNote??0)<=G.clock){G.note(w.ammo==='stone'?'需要石块':'需要箭');p.ammoNote=G.clock+1;}
      return false;
    }
    if(w.mp){
      if(!p.maxMana){p.maxMana=20;p.mana=20;}
      if(p.mana<w.mp){
        if((p.ammoNote??0)<=G.clock){G.note('星能不足');p.ammoNote=G.clock+1;}
        return false;
      }
      p.mana-=w.mp;
    }
    const ammo=ammoIndex>=0?takeAmmo(ammoIndex):null;
    const [dx,dy]=G.combatDirection(x,y);
    G.faceDirection(dx,dy);p.swingAt=G.clock;
    p.attackAt=G.clock+(w.cooldown??.18)/Math.max(.3,G.statusMove(p));
    if(w.healing){
      G.changeHp(6);delete p.status.poison;delete p.status.burn;
      for(const m of G.mobs)if(G.dist(p,m)<=2){
        const [a,b]=G.combatDirection(m.x,m.y);
        for(let n=0;n<5;n++)G.move(m,a*.14,b*.14,m.radius,'mob');
      }
      G.burst(p.x,p.y,'#a6ffee',20);
    }else{
      const angles=w.double&&force>=1?[-Math.PI/30,Math.PI/30]:[0],base=Math.atan2(dy,dx);
      for(const extra of angles){
        const a=base+extra;
        article({ours:true,x:p.x,y:p.y,vx:Math.cos(a)*w.speed,vy:Math.sin(a)*w.speed,
          damage:Math.max(1,Math.round((w.damage+(ammo?.damage??0))*(w.mp&&G.hasStatus(p,'spirit')?1.2:1)*(force>=1?1:.5))),
          range:w.range*(force>=1?1:.6),ammo:ammo?.arrow?ammo.id:null,pierce:ammo?.pierce??1,
          elem:ammo?.elem??w.elem,color:ammo?.color??def.color,inflict:ammo?.inflict??w.inflict,
          homing:w.homing,split:w.split,blast:w.blast,bullet:w.mp?'magic':w.ammo==='stone'?'stone':'arrow'});
      }
    }
    G.wearTool();G.sound(w.mp?(w.elem==='frost'?'castFrost':w.elem==='fire'?'castEmber':'cast'):'shoot');
    return true;
  };
  G.chargeShot=(t,held,automatic=false)=>{
    const p=G.player,def=G.heldItem(),w=def?.ranged;
    if(!w||p.guarding||p.roll||!G.statusMove(p)){
      p.charge=null;return false;
    }
    const {x,y}=targetPoint(t);
    if(!w.charge)return held&&G.shoot(x,y);
    if(held){
      if(!p.charge||def.id!==p.charge.id){
        p.charge={id:def.id,at:G.clock,seconds:automatic?.5:w.charge};
        G.sound('draw');
      }
      if(automatic&&G.clock-p.charge.at>=p.charge.seconds){
        p.charge=null;return G.shoot(x,y);
      }
    }else if(p.charge?.id===def.id){
      const charged=G.clock-p.charge.at>=p.charge.seconds;
      p.charge=null;return G.shoot(x,y,+charged);
    }else p.charge=null;
    return false;
  };
  G.throwPoint=(x,y)=>{
    const p=G.player,[dx,dy]=G.combatDirection(x,y),distance=Math.min(G.throwRange,Math.hypot(x-p.x,y-p.y));
    return {x:G.clamp(p.x+dx*distance,.3,G.world.w-.3),y:G.clamp(p.y+dy*distance,.3,G.world.h-.3)};
  };
  G.throwHeld=(x,y)=>{
    const p=G.player,def=G.heldItem(),kind=def?.throwable;
    if(!kind||p.attackAt>G.clock||p.guarding||p.roll||!G.statusMove(p)||!pending())return false;
    if(kind==='return'&&G.projectiles.some(shot=>shot.bullet==='return'))return false;
    const end=G.throwPoint(x,y),[dx,dy]=G.combatDirection(end.x,end.y);
    G.faceDirection(dx,dy);p.attackAt=G.clock+.45;p.swingAt=G.clock;
    if(kind==='return'){
      article({ours:true,x:p.x,y:p.y,vx:dx*12,vy:dy*12,damage:4,range:G.throwRange,pierce:Infinity,
        color:def.color,bullet:'return'});G.wearTool();
    }else{
      article({ours:true,x:p.x,y:p.y,originX:p.x,originY:p.y,tx:end.x,ty:end.y,color:def.color,
        bullet:'throw',item:def.id,effect:kind,fuse:kind==='blast'?1:.6,radius:def.radius??1.5});
      G.consumeSelected();
    }
    G.sound('shoot');return true;
  };
  function projectileHit(m,shot){
    G.attackMob(m,shot.damage,{elem:shot.elem,knockback:.2});
    if(shot.bullet==='arrow')G.sound('arrowHit');
    if(m.hp>0&&shot.inflict)G.applyStatus(m,...shot.inflict);
  }
  function burstShot(shot){
    const {x,y,blast,inflict}=shot;
    for(const m of G.mobs.slice())if(G.dist(m,shot)<=blast)projectileHit(m,shot);
    G.burst(x,y,shot.color,18);
    if(inflict)G.burst(x,y,'#ffe2a1',12);
  }
  const naturalRock=new Set(['stone','coal_ore','iron_ore','gold_ore','ice_block','basalt','stalagmite','rubble']);
  function detonate(shot){
    const {x,y,radius}=shot;
    for(const m of G.mobs.slice())if(G.dist(m,shot)<=radius)G.attackMob(m,10,{elem:'fire',knockback:1});
    if(G.dist(G.player,shot)<=radius)G.damagePlayer(10,{x,y});
    let destroyed=0;
    for(let b=Math.floor(y-radius);b<=y+radius;b++)for(let a=Math.floor(x-radius);a<=x+radius;a++){
      if(!G.inside(a,b)||Math.hypot(x-a-.5,y-b-.5)>radius)continue;
      const i=G.index(a,b),id=G.world.obj[i],def=G.OBJECTS[id];
      if(!def||!naturalRock.has(def.key)||def.tier>3)continue;
      G.rollDrops(def.drops,a+.5,b+.5,{force:1.1});G.setObject(i,0);destroyed++;
    }
    G.player.stats.maxBlast=Math.max(G.player.stats.maxBlast||0,destroyed);
    G.burst(x,y,'#f6bf8c',24);G.burst(x,y,'#776b7e',16,'smoke');G.sound('blast');
    G.shake={power:4,until:G.clock+.28};
  }
  function updateThrown(s){
    const t=G.clamp(s.age/(s.fuse*.6),0,1);
    s.x=s.originX+(s.tx-s.originX)*t;s.y=s.originY+(s.ty-s.originY)*t;
    if(s.age<s.fuse)return false;
    if(s.effect==='blast')detonate(s);
    else G.onThrowEffect?.(s);
    return true;
  }
  function endPlayerShot(s){
    if(s.blast)burstShot(s);
    if(s.ammo&&Math.random()<.3)G.drop(G.stack(s.ammo),s.x,s.y,{force:0});
    if(s.bullet==='return'&&!s.returning){
      s.returning=true;s.hits.clear();return false;
    }
    return true;
  }
  function updatePlayerShot(s,dt){
    const p=G.player;
    if(s.returning){
      const d=G.dist(p,s);
      if(d<.45||s.age>4)return true;
      s.vx=(p.x-s.x)*14/d;s.vy=(p.y-s.y)*14/d;
    }else if(s.homing){
      let target=null,best=4;
      for(const m of G.mobs){
        const d=G.dist(m,s);
        if(d<best&&m.hp>0&&G.MOBS[m.key].damage){best=d;target=m;}
      }
      if(target&&best>.01){
        s.vx+=(12*(target.x-s.x)/best-s.vx)*dt*8;
        s.vy+=(12*(target.y-s.y)/best-s.vy)*dt*8;
      }
    }
    const x=s.x+s.vx*dt,y=s.y+s.vy*dt;
    if(!s.returning&&G.blocked(Math.floor(x),Math.floor(y),'fly'))return endPlayerShot(s);
    s.distance+=Math.hypot(x-s.x,y-s.y);s.x=x;s.y=y;
    for(const m of G.combatTargets().slice()){
      if(m.hp<=0||s.hits?.has(m)||G.dist(m,s)>m.radius+.18)continue;
      if(s.blast)return endPlayerShot(s);
      if(m.key==='crystal_shell'&&m.shellUntil>G.clock&&s.bullet!=='return'){
        s.enemyShot=true;s.ours=false;s.vx*=-.65;s.vy*=-.65;s.age=0;return false;
      }
      projectileHit(m,s);s.hits?.add(m);
      if(s.split){
        const a=Math.atan2(s.vy,s.vx);
        for(const offset of [-.5,0,.5])article({ours:true,x,y,vx:Math.cos(a+offset)*9,vy:Math.sin(a+offset)*9,
          damage:1,range:2,pierce:1,color:s.color,elem:'frost',bullet:'magic',hits:new Set([m])});
      }
      s.pierce=(s.pierce??1)-1;
      if(s.pierce<=0)return endPlayerShot(s);
    }
    return !s.returning&&s.distance>=s.range?endPlayerShot(s):false;
  }
  G.updateProjectiles=dt=>{
    if(G.dead||G.sleepUntil)return;
    for(let i=G.projectiles.length-1;i>=0;i--){
      const s=G.projectiles[i];if(!s)continue;
      s.age+=dt;
      if(s.bullet==='throw'){
        if(updateThrown(s))G.projectiles.splice(i,1);
      }else if(s.ours){
        if(updatePlayerShot(s,dt))G.projectiles.splice(i,1);
      }else{
        s.x+=s.vx*dt;s.y+=s.vy*dt;s.enemyShot=true;
        if(s.age>=(s.expires??3)||G.blocked(Math.floor(s.x),Math.floor(s.y),'fly'))G.projectiles.splice(i,1);
        else if(G.dist(s,G.player)<.43){
          if(G.damagePlayer(s.damage??3,s)&&s.inflict)G.applyStatus(G.player,...s.inflict);
          if(!s.ours&&G.projectiles[i]===s)G.projectiles.splice(i,1);
        }
      }
    }
  };
})();
