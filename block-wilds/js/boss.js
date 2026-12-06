(() => {
  const data=G.BOSS_DATA,o=G.objectId;
  const bosses=()=>G.quest.bosses;
  const phase=m=>m.key==='abyss_eye'?G.eyePhase(m):m.hp/m.maxHp<(data[m.key].phaseAt??.5)?1:0;
  const current=()=>G.activeBoss;
  G.clearBoss=()=>{
    const m=current();G.restoreArena(m);
    if(m?.arena){
      for(const i of m.arena.gates)if(G.world.obj[i]===o.boss_seal)G.setObject(i,0);
      for(const i of m.braziers??[])G.setObject(i,o.brazier);
    }
    if(m&&G.mobs.includes(m))G.mobs.splice(G.mobs.indexOf(m),1);
    if(m?.key==='abyss_eye')G.mobs=G.mobs.filter(e=>e.eyeParent!==m);
    G.activeBoss=null;G.bosses=[];
  };
  function awaken(m){
    const def=data[m.key],arena=m.arena;
    m.mode='wake';m.next=G.clock+1.5;m.attackId=null;
    G.activeBoss=m;m.damageAtStart=G.player.stats.damageTaken||0;
    G.banner={text:def.name,sub:def.title+' · '+def.line,until:G.clock+2.6};
    G.sound('bossAwake');
    if(arena){
      for(const i of arena.gates)if(!G.world.obj[i])G.setObject(i,o.boss_seal);
      m.braziers=[];
      for(let b=(arena.y-arena.r)|0;b<arena.y+arena.r;b++)for(let a=(arena.x-arena.r)|0;a<arena.x+arena.r;a++){
        const i=G.index(a,b);
        if(G.inside(a,b)&&G.world.obj[i]===o.brazier){m.braziers.push(i);G.setObject(i,o.brazier,{lit:true});}
      }
    }
  }
  function create(key,x,y,arena=null){
    const def=data[key];if(!def)return null;
    const m=G.createMob(key,x,y);if(!m)return null;
    const difficulty={easy:.7,normal:1,peaceful:1,hard:1.3,hardcore:1.5};
    m.hp=m.maxHp=Math.round(def.hp*(difficulty[G.difficulty]??1)*G.echoScale(true));
    Object.assign(m,{boss:true,story:true,arena,mode:'sleep',cd:{},recent:[],kbResist:1});
    if(def.segments)m.parts=Array.from({length:def.segments},(_,i)=>({
      key,x,y,hp:1,parent:m,radius:.6,tail:i===def.segments-1,boss:true
    }));
    G.bosses=[m];
    return m;
  }
  G.spawnBoss=(key,x,y)=>{
    G.clearBoss();
    const m=create(key,x,y);
    if(m){awaken(m);m.mode='rest';m.next=G.clock+.2;}
    return m;
  };
  G.checkArena=()=>{
    const a=G.world.arena;
    if(!a||bosses()[a.key]||G.dead||current())return;
    const d=G.dist(G.player,a);
    let m=G.bosses.find(b=>b.key===a.key&&G.mobs.includes(b));
    if(!m&&d<a.r+8)m=create(a.key,a.x,a.y,a);
    if(m&&d<a.r-2)awaken(m);
  };
  G.bossDamage=(m,amount)=>{
    if(!m.boss)return amount;
    if(m.mode==='sleep'||m.mode==='wake'||m.underground)return 0;
    return G.bossThermalDamage(m,G.eyeDamage(m,amount))*(m.stuckUntil>G.clock?1.5:1);
  };
  function warning(m,strike){
    const p=G.player,angle=Math.atan2(p.y-m.y,p.x-m.x);
    const a=strike.key==='surge'&&m.arena?m.arena:strike.target?p:m;
    const x=a.x,y=a.y;
    m.warning={kind:strike.shape,x,y,angle,radius:strike.radius,arc:strike.arc,width:strike.width,length:strike.length,
      duration:strike.windup,until:G.clock+strike.windup};
    m.attackId=strike.key;m.mode='windup';m.next=m.warning.until;
    if(strike.key==='burrow'||strike.key==='hide_mist')m.underground=true;
    G.sound('windup');
  }
  function hit(m,damage,x=m.x,y=m.y){
    return G.damagePlayer(damage,{x,y,key:m.key,boss:true});
  }
  function recover(m,delay){
    m.mode='rest';m.next=G.clock+delay*(phase(m)?.7:1);m.warning=null;m.underground=false;m.action=null;
  }
  function select(m,d){
    const options=data[m.key].attacks.filter(a=>(a.stage??0)<=phase(m)&&phase(m)<=(a.maxStage??2)&&d<=a.range&&(a.key!=='dark_gaze'||G.eyeOpen(m))&&
      (m.cd[a.key]??0)<=G.clock&&!(m.recent.length===2&&m.recent.every(key=>key===a.key)));
    let weight=options.reduce((n,a)=>n+a.weight,0)*Math.random();
    return options.find(a=>(weight-=a.weight)<0);
  }
  function damageFan(m,a,w){
    const p=G.player,angle=Math.atan2(p.y-m.y,p.x-m.x)-w.angle;
    if(G.dist(p,m)<=a.radius&&Math.cos(angle)>=Math.cos(a.arc/2))hit(m,a.damage);
  }
  function finishWindup(m,a){
    const w=m.warning;
    m.warning=null;
    m.cd[a.key]=G.clock+a.cooldown;m.recent=[...m.recent.slice(-1),a.key];
    if(G.wormAttack(m,a,w,hit,recover)||G.bossFrontierAttack(m,a,w,hit,recover))return;
    if(a.key==='charge'){
      const extra=m.key==='frost_fang'&&G.world.ground[G.index(m.x|0,m.y|0)]===G.groundId.ice?2:0;
      const repeating=m.remainingCharges??(a.repeat??1)-1+phase(m);
      m.mode='action';m.action={angle:w.angle,until:G.clock+(a.length+extra)/a.speed,didHit:false,remaining:repeating};
    }else if(a.key==='claw'){
      damageFan(m,a,w);
      m.mode='action';m.action={...w,until:G.clock+.65};
    }else if(a.key==='bubbles'){
      for(let i=0;i<a.count&&G.projectiles.length<120;i++){
        const angle=w.angle+(i-(a.count-1)/2)*.27;
        G.projectiles.push({x:m.x,y:m.y,vx:Math.cos(angle)*a.speed,vy:Math.sin(angle)*a.speed,damage:a.damage,
          age:0,boss:true,enemyShot:true,bullet:'bubble',expires:4});
      }
      recover(m,.9);
    }else if(a.key==='burrow'){
      if(G.canMove(w.x,w.y,m.radius,'mob')){m.x=w.x;m.y=w.y;}
      if(G.dist(G.player,w)<=a.radius)hit(m,a.damage,w.x,w.y);
      G.burst(w.x,w.y,'#e7bf9a',20);recover(m,a.rest??1.1);
    }else if(a.key==='surge'){
      m.mode='action';m.action={x:w.x,y:w.y,until:G.clock+2,didHit:false};
    }
  }
  function activeAttack(m,a,dt){
    if(G.laterBossActive(m,a,dt,hit,recover))return;
    const state=m.action,p=G.player;
    if(a.key==='charge'){
      const x=m.x,y=m.y;
      G.move(m,Math.cos(state.angle)*a.speed*dt,Math.sin(state.angle)*a.speed*dt,m.radius,'mob');
      if(!state.didHit&&G.dist(p,m)<m.radius+.65){state.didHit=true;hit(m,a.damage);}
      const stopped=Math.hypot(m.x-x,m.y-y)<a.speed*dt*.4;
      if(stopped||state.until<=G.clock){
        if(state.remaining){
          m.remainingCharges=state.remaining-1;warning(m,a);
        }else{delete m.remainingCharges;m.stuckUntil=G.clock+2;recover(m,2);}
      }
    }else if(a.key==='claw'){
      if(state.until<=G.clock){damageFan(m,a,state);recover(m,.8);}
    }else{
      const radius=2+(a.radius-2)*G.clamp((state.until-G.clock)/2,0,1),d=G.dist(p,state);
      if(d>2&&Math.abs(d-radius)<.78&&!state.didHit){state.didHit=true;hit(m,a.damage,state.x,state.y);}
      if(state.until<=G.clock)recover(m,.8);
    }
  }
  G.bossBehavior=(m,dt)=>{
    if(m.mode==='sleep')return;
    const def=data[m.key];G.bossFrontierPhase(m);G.emberPhase(m);G.eyeStep(m);
    if(m.key==='worm_king'&&phase(m)&&!m.summoned){
      m.summoned=true;G.spawnNear('burrow_worm',5);G.spawnNear('burrow_worm',6);
    }
    const a=def.attacks.find(a=>a.key===m.attackId);
    if(m.mode==='windup'){
      if(G.clock>=m.next){
        finishWindup(m,a);
      }
      return;
    }
    if(m.mode==='action'){activeAttack(m,a,dt);return;}
    if(m.next>G.clock||m.mode==='wake'&&G.clock<m.next)return;
    const p=G.player,d=G.dist(m,p),strike=select(m,d);
    if(strike){warning(m,strike);return;}
    if(d>1.3){
      const speed=def.stages[phase(m)].speed;
      G.move(m,(p.x-m.x)/d*speed*dt,(p.y-m.y)/d*speed*dt,m.radius,'mob');
    }
  };
  G.bossDefeat=m=>{
    if(!m.boss)return false;
    const def=data[m.key],p=G.player;
    if(m.key==='abyss_eye'&&!m.echo)return G.winEnding(m);
    if(m.echo)G.echoWon(m);
    else{
      bosses()[m.key]=true;p.stats.bossKills=(p.stats.bossKills||0)+1;
      if((p.stats.damageTaken||0)===m.damageAtStart)p.stats.flawlessBoss=true;
      for(const [id,n] of def.drops)G.drop(G.stack(id,n),m.x,m.y,{force:.45,persistent:true});
      p.coins+=def.coins;
    }
    G.clearBoss();G.sound('goal');G.burst(m.x,m.y,def.color,32);
    if(G.settings.shake)G.bossFlashAt=performance.now()+500;
    G.banner={text:'击败 '+def.name+'！',until:G.clock+2.5};
    G.saveGame();return true;
  };
  G.drawBossExtras=ctx=>{
    const m=current();if(!m||m.mode!=='action'||m.attackId!=='surge')return;
    const s=m.action,{tile,left,top}=G.view;
    const radius=2+6*G.clamp((s.until-G.clock)/2,0,1);
    ctx.strokeStyle='#91e4f0ad';ctx.lineWidth=tile*.39;ctx.beginPath();
    ctx.arc(s.x*tile-left,s.y*tile-top,radius*tile,0,2*Math.PI);ctx.stroke();
  };
})();
