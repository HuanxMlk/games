(() => {
  const C=G.C,S=48,N=S*S;
  let field,spawnAt,flowAt;
  G.combatTargets=()=>G.bosses[0]?.parts?.length?[...G.mobs,...G.bosses[0].parts]:G.mobs;
  G.invalidateFlow=()=>{flowAt=0;};
  G.resetMobs=()=>{field=null;spawnAt=G.clock+2;flowAt=0;};
  G.canAddMob=()=>G.mobs.length+G.animals.length<(G.raid?80:60);
  G.createMob=(key,x,y)=>{
    const d=G.MOBS[key];
    if(!d||!G.canAddMob())return null;
    const bloodBoost=!!(d.damage&&G.bloodMoon);
    const hp=d.damage?Math.round(d.hp*G.difficultyRules().hp*(1+.04*Math.min(G.day-1,20))*(1+.1*(G.litPillarCount?.()??0))*(bloodBoost?1.3:1)*G.echoScale()*10)/10:d.hp;
    const mob={key,x,y,hp,maxHp:hp,bloodBoost,status:Object.create(null),radius:d.radius,phase:Math.random()*6,hopAt:G.clock-.8,
      shotAt:G.clock+2.5,attackAt:G.clock,shellUntil:0,dirAt:0,dir:0,fleeUntil:0,flashUntil:0};
    G.mobs.push(mob);return mob;
  };
  G.spawnNear=(key,radius)=>{
    const p=G.player,def=G.MOBS[key];if(!def)return null;
    for(let i=0;i<32;i++){
      const angle=(i+Math.random())*Math.PI/16,x=p.x+Math.cos(angle)*radius,y=p.y+Math.sin(angle)*radius;
      if(G.canMove(x,y,def.radius,key==='watcher'?'fly':'mob'))return G.createMob(key,x,y);
    }
    return null;
  };
  G.nightMobCap=()=>{
    const rules=G.difficultyRules();
    return Math.ceil((Math.ceil(Math.min(4+2*G.day,16)*rules.night)+rules.extra)*G.weatherNightFactor()*(G.cleared?.7:1));
  };
  function spawn(){
    if(G.raid||G.activeBoss||G.mobs.length>=60)return;
    const rules=G.difficultyRules();
    const p=G.player,view=G.view,counts={fluffbun:0,rockshell:0,night:0};
    for(const m of G.mobs){
      const key=G.ANIMALS[m.key]||m.key==='rockshell'?m.key:'night';
      counts[key]=(counts[key]||0)+1;
    }
    for(let n=0;n<10;n++){
      const angle=Math.random()*Math.PI*2,r=12+Math.random()*12;
      const x=Math.floor(p.x+Math.cos(angle)*r),y=Math.floor(p.y+Math.sin(angle)*r);
      if(!G.inside(x,y))continue;
      const solid=G.OBJECTS[G.world.obj[G.index(x,y)]]?.solid;
      if(solid||G.currentRegion==='main'&&!p.boat&&G.blocked(x,y,'mob'))continue;
      const sx=(x+.5)*view.tile-view.left,sy=(y+.5)*view.tile-view.top;
      if(sx>-view.tile&&sy>-view.tile&&sx<view.width+view.tile&&sy<view.height+view.tile)continue;
      const i=G.index(x,y),g=G.world.ground[i];
      if(([7,8].includes(g)||G.GROUNDS[g].spawn===false)||G.lightAt(x+.5,y+.5)>=.15||G.occupied(x,y))continue;
      let key;
      if(p.boat&&G.onDeepWater()||G.currentRegion==='reef')key=G.reefSpawn(x,y,g);
      else if(G.currentRegion==='cavern')key=G.cavernSpawn(x,y,g);
      else if(G.currentRegion!=='main')key=G.regionSpawn?.(x,y,g);
      else if(rules.night&&g===6&&counts.rockshell<4)key='rockshell';
      else if(G.time<570&&G.darkness()>=.6&&counts.night<G.nightMobCap())
        key=G.day>=2&&Math.random()<(G.moonPhase()===4?.52:G.moonPhase()===0?.26:.35)?'watcher':'gloomblob';
      else if(G.time<360){
        if(Math.random()<.55)key=G.spawnFarmAnimal(g,counts);
        if(!key&&(g===3||g===4||g===G.groundId.meadow)&&counts.fluffbun<8)key='fluffbun';
      }
      if(key){G.createMob(key,x+.5,y+.5);return;}
    }
  }
  function rebuild(){
    const p=G.player,x0=Math.floor(p.x)-S/2,y0=Math.floor(p.y)-S/2;
    const passable=new Uint8Array(N);
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const gx=x+x0,gy=y+y0;
      if(!G.blocked(gx,gy,'mob'))passable[y*S+x]=G.lightAt(gx+.5,gy+.5)>.35?1:2;
    }
    function bfs(darkOnly){
      const dist=new Int16Array(N).fill(-1),queue=new Int16Array(N),start=S/2*S+S/2;
      dist[start]=0;queue[0]=start;
      let size=1;
      for(let cursor=0;cursor<size;cursor++){
        const i=queue[cursor],x=i%S,y=i/S|0;
        for(const [dx,dy] of G.directions){
          const a=x+dx,b=y+dy,j=b*S+a;
          if(a<0||a>=S||b<0||b>=S||dist[j]>=0||passable[j]<(darkOnly?2:1))continue;
          dist[j]=dist[i]+1;queue[size++]=j;
        }
      }
      return dist;
    }
    field={x0,y0,open:bfs(false),dark:bfs(true)};
  }
  function path(m,avoidLight){
    const p=G.player,x=Math.floor(m.x)-field.x0,y=Math.floor(m.y)-field.y0;
    if(x<0||x>=S||y<0||y>=S)return [p.x-m.x,p.y-m.y];
    const distances=avoidLight?field.dark:field.open;
    let best=distances[y*S+x], next=null;
    if(best===0)return [p.x-m.x,p.y-m.y];
    if(best<0)best=Infinity;
    for(const [dx,dy] of G.directions){
      const a=x+dx,b=y+dy,n=distances[b*S+a];
      if(a>=0&&a<S&&b>=0&&b<S&&n>=0&&n<best){best=n;next=[a+field.x0+.5-m.x,b+field.y0+.5-m.y];}
    }
    return next||[p.x-m.x,p.y-m.y];
  }
  function move(m,dx,dy,speed,dt,avoid=false,fly=false){
    const d=Math.hypot(dx,dy);if(!d)return;
    const x=dx/d*Math.min(d,speed*dt),y=dy/d*Math.min(d,speed*dt),actor=fly?'fly':'mob';
    const lit=avoid&&G.lightAt(m.x,m.y)>.35;
    if(!avoid||lit||G.lightAt(m.x+x,m.y)<=.35)G.move(m,x,0,m.radius,actor);
    if(!avoid||lit||G.lightAt(m.x,m.y+y)<=.35)G.move(m,0,y,m.radius,actor);
  }
  function wander(m){
    if(m.dirAt<=G.clock){m.dirAt=G.clock+1+Math.random()*2;m.dir=Math.random()*Math.PI*2;}
    return [Math.cos(m.dir),Math.sin(m.dir)];
  }
  function retreat(m){
    let best=Infinity,dir=[0,0];
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,x=Math.cos(a),y=Math.sin(a);
      if(!G.canMove(m.x+x*.35,m.y+y*.35,m.radius,m.key==='watcher'?'fly':'mob'))continue;
      const value=G.lightAt(m.x+x*.7,m.y+y*.7);
      if(value<best){best=value;dir=[x,y];}
    }
    return dir;
  }
  const meleeWindup=.35;
  G.meleeContact=(m,range,cooldown,{damage=G.MOBS[m.key].damage,status}={})=>{
    const p=G.player;
    if(G.dist(m,p)>range||!G.lineClear(m.x,m.y,p.x,p.y))return false;
    // 冷却期间也停在攻击距离内，避免追到与玩家重叠。
    if(m.attackAt<=G.clock)m.melee={until:G.clock+meleeWindup,range,cooldown,damage,status};
    return true;
  };
  function finishMelee(m,movement){
    const {until,range,cooldown,damage,status}=m.melee,p=G.player;
    if(G.clock<until)return;
    m.melee=null;m.attackAt=G.clock+cooldown;
    if(movement&&m.shellUntil<=G.clock&&G.dist(m,p)<=range+.3&&
      G.lineClear(m.x,m.y,p.x,p.y)&&G.damagePlayer(damage,m)&&status)G.applyStatus(p,...status);
  }
  function behavior(m,d,dt){
    const p=G.player,def=G.MOBS[m.key],dx=p.x-m.x,dy=p.y-m.y;
    if(!m.story&&G.hasStatus(p,'stealth')&&d>7&&def.damage){
      const [x,y]=wander(m);move(m,x,y,def.speed*.5,dt);return;
    }
    if(m.boss){G.bossBehavior(m,dt);G.wormParts(m,dt);return;}
    if(m.key==='eye_tentacle'||G.raidBehavior(m,dt,move))return;
    if(G.petTaunt(m,dt,move)||G.cavernBehavior(m,dt,move,path,wander))return;
    if(m.key==='sentinel'){
      const [x,y]=path(m,false);move(m,x,y,def.speed,dt);
      if(d<1.5&&m.attackAt<=G.clock){
        if(!m.warning)m.warning={x:m.x,y:m.y,radius:1.2,until:G.clock+.6,duration:.6};
        if(m.warning.until<=G.clock){
          m.warning=null;m.attackAt=G.clock+1.1;if(d<=1.4)G.damagePlayer(def.damage,m);
        }
      }
      return;
    }
    if(m.key==='crimson_walker'){G.crimsonBehavior(m,dt,move,path);return;}
    if(def.wallDamage){
      const mx=Math.floor(m.x)-field.x0,my=Math.floor(m.y)-field.y0;
      const canReach=mx>=0&&my>=0&&mx<S&&my<S&&field.open[my*S+mx]>=0;
      if(!canReach&&G.wallAttack(m,dt,move))return;
    }
    if(G.reefBehavior(m,dt,move,path,wander)||G.regionBehavior(m,dt,move,path,wander))return;
    if(m.key==='night_rat'){G.ratBehavior(m,dt);return;}
    if(m.key==='bees'){
      if(d<.65&&m.attackAt<=G.clock){m.attackAt=G.clock+.9;G.damagePlayer(def.damage,m);}
      else move(m,dx,dy,def.speed,dt,false,true);
      return;
    }
    if(G.ANIMALS[m.key]){
      if(d<4){m.fleeUntil=G.clock+2;m.dir=Math.atan2(-dy,-dx);m.dirAt=m.fleeUntil;}
      const fleeing=m.fleeUntil>G.clock, [x,y]=wander(m);
      move(m,x,y,fleeing?def.speed:1,dt);return;
    }
    if(m.key==='watcher'){
      const radial=d>7?1:d<5?-1:0,side=Math.sin(m.phase)>0?.75:-.75;
      const [x,y]=G.lightAt(m.x,m.y)>.35?retreat(m):[radial*dx-side*dy,radial*dy+side*dx];
      move(m,x,y,def.speed,dt,true,true);
      if(m.shotAt<=G.clock){
        m.shotAt=G.clock+2.5;
        if(d<=(G.foggy()?9.8:14)&&d>.01)G.projectiles.length<120&&G.projectiles.push({x:m.x,y:m.y,vx:dx/d*5,vy:dy/d*5,age:0,enemyShot:true,damage:def.damage});
      }
      return;
    }
    if(m.key==='tide_colossus'&&G.meleeContact(m,.8,1))return;
    if(m.key==='gloomblob'){
      if(G.lightAt(m.x,m.y)>.35){
        m.hp-=dt*2;
        const [x,y]=retreat(m);move(m,x,y,def.speed,dt,true);
      }else{
        if(G.clock-m.hopAt>=.8)m.hopAt=G.clock;
        if(G.clock-m.hopAt<.35){
          const [x,y]=path(m,true);
          move(m,x,y,d<(G.foggy()?9.8:14)?def.speed:def.speed*.5,dt,true);
        }
      }
    }else if(m.shellUntil<=G.clock){
      const [x,y]=d<(G.foggy()?5.6:8)?path(m,false):wander(m);
      move(m,x,y,d<8?def.speed:.48,dt);
    }
    if(m.key!=='tide_colossus'&&d<.8&&m.attackAt<=G.clock&&m.shellUntil<=G.clock&&
      !G.blocked(Math.floor((m.x+p.x)/2),Math.floor((m.y+p.y)/2),'mob')){
      m.attackAt=G.clock+1;G.damagePlayer?.(def.damage,m);
    }
  }
  function death(m,drop){
    G.frontierDefeat(m);G.eventMobDefeat(m,drop);
    if(drop){
      const luck=(G.hasAccessory('lucky_shell')?.2:0)+(G.hasStatus(G.player,'luck')?.25:0);
      const rolls=G.bloodMoon&&G.MOBS[m.key].damage?2:1;
      for(let i=0;i<rolls;i++)G.rollDrops(G.MOBS[m.key].drops,m.x,m.y,{force:.55,mobDrop:true,bonus:luck+(G.echo?.25:0)});
    }
    G.burst?.(m.x,m.y,G.MOBS[m.key].color,14);
    G.burst?.(m.x,m.y,'#c1a3cc',7,'smoke');G.sound('mob');
  }
  G.attackMob=(m,amount,{elem='physical',quiet=false,knockback=.6,crit=false}={})=>{
    if(m?.parent){
      const factor=m.tail?1.5:m.scuffed?.6:.3;m.scuffed=true;
      return G.attackMob(m.parent,amount*factor,{elem,quiet,knockback:0,crit});
    }
    if(!m||m.tame||m.hp<=0||m.underground)return 0;
    const def=G.MOBS[m.key];
    if(m.key==='marsh_wisp'&&!(m.visibleUntil>G.clock)&&G.lightAt(m.x,m.y)<.6)return 0;
    if(def.neutral||m.key==='frost_hyena')m.angered=true;
    if(G.quest.flags.echoBadge)amount*=1.05;
    amount=G.bossDamage(m,amount);if(amount<=0)return 0;
    if(m.puffed)amount*=.5;
    amount*=m.elem?.[elem]??def.elem?.[elem]??1;
    if(G.hasStatus(m,'armor_break'))amount*=1.3;
    if(m.shellUntil>G.clock)amount*=.5;
    amount=G.roundDamage?.(m,amount,elem)??Math.max(1,Math.round(amount*10)/10);
    if(amount<=0)return 0;
    m.hp-=amount;m.flashUntil=G.clock+.1;
    if(['rockshell','crystal_shell'].includes(m.key)&&!quiet)m.shellUntil=G.clock+1;
    const p=G.player,d=G.dist(p,m)||1,step=knockback*(1-(m.kbResist??def.kbResist??0))/6;
    if(step)for(let i=0;i<6;i++)G.move(m,(m.x-p.x)/d*step,(m.y-p.y)/d*step,m.radius,m.key==='watcher'?'fly':'mob');
    if(!quiet){G.floatText?.(m.x,m.y,'−'+amount+(crit?'！':''),crit?'#ffe198':'#ff777b');G.sound('hit');}
    const index=G.mobs.indexOf(m);
    if(m.hp<=0&&index>=0){
      if(def.damage)p.stats.kills=(p.stats.kills||0)+1;
      death(m,true);G.mobs.splice(index,1);G.residentGuardDefeat(m);G.codexDefeat(m);G.eyeTentacleDefeat(m);G.bossDefeat(m);G.onMobDefeat?.(m);
    }
    return amount;
  };
  G.updateMobs=dt=>{
    if(G.dead||G.sleepUntil)return;
    const p=G.player;
    if(spawnAt<=G.clock){spawnAt=G.clock+2;spawn();}
    if(flowAt<=G.clock){flowAt=G.clock+.5;rebuild();}
    for(let i=G.mobs.length-1;i>=0;i--){
      const m=G.mobs[i];if(!m)continue;
      const d=G.dist(m,p),nightMob=m.key==='gloomblob'||m.key==='watcher';
      if(d>40&&!m.story&&!m.raid){G.mobs.splice(i,1);continue;}
      const dawn=nightMob&&(G.time>=570||G.time<360);
      if(dawn&&!m.story&&!m.raid){m.hp-=2*dt;if(Math.random()<dt*4)G.burst?.(m.x,m.y,'#9175ba',1,'smoke');}
      if(m.hp>0)G.tickStatuses(m);
      if(G.mobs[i]!==m)continue;
      const movement=G.statusMove(m),x=m.x,y=m.y;
      if(m.hp>0){
        if(m.melee)finishMelee(m,movement);
        else if(movement)behavior(m,d,dt*movement);
      }
      const length=Math.hypot(m.x-x,m.y-y);
      if(length)m.heading=[(m.x-x)/length,(m.y-y)/length];
      if(m.hp<=0){death(m,!dawn);G.mobs.splice(i,1);}
    }
    for(let i=0;i<G.mobs.length;i++)for(let j=i+1;j<G.mobs.length;j++){
      const a=G.mobs[i],b=G.mobs[j],dx=a.x-b.x,dy=a.y-b.y;
      if(Math.abs(dx)>=.6||Math.abs(dy)>=.6||a.boss||b.boss)continue;
      const d=Math.hypot(dx,dy);if(d>=.6)continue;
      const x=d?(a.x-b.x)/d:1,y=d?(a.y-b.y)/d:0;
      if(!a.melee&&a.shellUntil<=G.clock&&G.statusMove(a))move(a,x,y,1.2,dt,a.key==='gloomblob'||a.key==='watcher',a.key==='watcher');
      if(!b.melee&&b.shellUntil<=G.clock&&G.statusMove(b))move(b,-x,-y,1.2,dt,b.key==='gloomblob'||b.key==='watcher',b.key==='watcher');
    }
  };
})();
