(() => {
  const g=G.groundId;
  const counts=(key)=>G.mobs.reduce((n,m)=>n+(m.key===key&&!m.story?1:0),0);
  G.reefSpawn=(x,y,ground)=>{
    const rules=G.difficultyRules(),day=G.time<360,p=G.player;
    if(p.boat&&G.onDeepWater()){
      if(rules.night&&G.GROUNDS[ground].swim&&counts('finback')<2)return 'finback';
      if(rules.night&&G.isNight()&&counts('watcher')<3)return 'watcher';
      return null;
    }
    const sand=ground===g.sand||ground===g.coral_sand;
    if(day&&sand&&counts('reef_gull')<6&&Math.random()<.45)return 'reef_gull';
    if(!rules.night)return null;
    if(day&&sand&&counts('sidecrab')<6)return 'sidecrab';
    if(ground===g.water&&counts('puffer')<4&&Math.random()<.4)return 'puffer';
    const night=counts('watcher')+counts('gloomblob')+counts('tide_shade');
    if(G.isNight()&&night<Math.min(3+G.day,10)*G.weatherNightFactor())
      return ground===g.water?'tide_shade':Math.random()<.25?'watcher':'gloomblob';
    return null;
  };
  const seaMove=(m,x,y,dt,speed)=>{
    const a=m.x+x*speed*dt,b=m.y+y*speed*dt;
    const can=(a,b)=>G.inside(a,b)&&G.GROUNDS[G.world.ground[G.index(a|0,b|0)]].swim;
    if(can(a,m.y))m.x=a;if(can(m.x,b))m.y=b;
  };
  G.reefBehavior=(m,dt,move,path,wander)=>{
    const p=G.player,def=G.MOBS[m.key],dx=p.x-m.x,dy=p.y-m.y,d=Math.hypot(dx,dy)||1;
    if(m.key==='sidecrab'){
      const [x,y]=path(m,false);
      const dxMove=Math.abs(x)>=Math.abs(y)?x:0,dyMove=dxMove?0:y;
      move(m,dxMove,dyMove,def.speed,dt);
      if(d<.8&&m.attackAt<=G.clock){m.attackAt=G.clock+1.1;G.damagePlayer(def.damage,m);}
    }else if(m.key==='puffer'){
      if(d<2){
        m.puffed=true;seaMove(m,dx/d,dy/d,dt,.7);
        if(d<.72&&m.attackAt<=G.clock){m.attackAt=G.clock+1.1;G.damagePlayer(def.damage,m);}
      }else{
        m.puffed=false;const [x,y]=wander(m);seaMove(m,x,y,dt,def.speed);
      }
    }else if(m.key==='reef_gull'){
      const [x,y]=d<4?[-dx/d,-dy/d]:wander(m);move(m,x,y,d<4?def.speed:1,dt,false,true);
    }else if(m.key==='tide_shade'){
      move(m,dx,dy,def.speed,dt,true,true);
      if(d<.82&&m.attackAt<=G.clock){m.attackAt=G.clock+1;G.damagePlayer(def.damage,m);}
      if(!G.isNight())m.hp-=dt;
    }else if(m.key==='finback'){
      if(!p.boat){m.hp-=dt*3;return;}
      m.rushAt??=G.clock+3+Math.random()*3;
      const rushing=m.rushAt<=G.clock;
      if(!rushing&&m.rushAt-G.clock<.5)m.warning={x:m.x,y:m.y,kind:'line',angle:Math.atan2(dy,dx),
        length:3,width:1,until:m.rushAt,duration:.5};
      if(rushing){
        seaMove(m,dx/d,dy/d,dt,5.6);
        if(d<.84){m.rushAt=G.clock+3+Math.random()*3;m.warning=null;G.hitBoat(5);}
        else if(G.clock-m.rushAt>2){m.rushAt=G.clock+3;m.warning=null;}
      }else seaMove(m,(dy+(d-5)*dx*.2)/d,(-dx+(d-5)*dy*.2)/d,dt,def.speed);
    }else return false;
    return true;
  };
})();
