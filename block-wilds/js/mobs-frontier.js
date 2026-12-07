(() => {
  const g=G.groundId;
  const count=key=>G.mobs.reduce((sum,m)=>sum+Number(m.key===key),0);
  function side(x,y,dx,dy){return (x*dx+y*dy)>.2;}
  G.regionSpawn=(x,y,terrain)=>{
    const isNight=G.isNight(),hostile=!!G.difficultyRules().night;
    if(G.currentRegion==='marsh'){
      if(isNight&&count('glimfox')<2&&Math.random()<.18)return 'glimfox';
      if(!hostile)return null;
      if((terrain===g.mud||terrain===g.marsh_water)&&count('mudhopper')<5&&Math.random()<.28)return 'mudhopper';
      if(!isNight&&!G.foggy())return null;
      const pool=['sporeling','marsh_wisp','gloomblob','watcher'];
      if(pool.reduce((n,key)=>n+count(key),0)>=Math.min(4+G.day,12)*G.weatherNightFactor())return null;
      if(isNight&&count('marsh_wisp')<3&&Math.random()<.36)return 'marsh_wisp';
      if(count('sporeling')<6&&Math.random()<.72)return 'sporeling';
      return Math.random()<.22?'watcher':'gloomblob';
    }
    if(G.currentRegion==='frost'){
      if(!isNight&&count('hornwool')<6&&terrain===g.snow&&Math.random()<.4)return 'hornwool';
      if(!hostile)return null;
      if(count('frost_hyena')<6&&Math.random()<.3)return 'frost_hyena';
      if(!isNight&&G.weather.key!=='blizzard')return terrain===g.snow&&count('snowroller')<3?'snowroller':null;
      if(count('ice_wisp')<4&&Math.random()<.45)return 'ice_wisp';
      if(count('frost_blob')+count('watcher')>=Math.min(4+G.day,12))return null;
      return Math.random()<.2?'watcher':'frost_blob';
    }
    return G.nextRegionSpawn?.(x,y,terrain);
  };
  G.refreshVines=()=>{
    const w=G.world,p=G.player;
    if(!w.vines||!G.difficultyRules().night)return;
    w.vineDead??={};
    for(const i of w.vines){
      const x=i%w.w+.5,y=Math.floor(i/w.w)+.5;
      if(Math.hypot(x-p.x,y-p.y)>24||(w.vineDead[i]??0)>G.day||G.mobs.some(m=>m.vine===i))continue;
      const m=G.createMob('whipvine',x,y);if(m)m.vine=i;
    }
  };
  G.frontierDefeat=m=>{
    if(['sporeling','false_cap'].includes(m.key))
      G.createField('poison',m.x,m.y,m.key==='false_cap'?1:1.5,5,m);
    if(m.key==='whipvine'&&m.vine!=null){G.world.vineDead??={};G.world.vineDead[m.vine]=G.day+3;}
  };
  function telegraph(m,shape,x,y,seconds,range,angle=0){
    m.warning={kind:shape,x,y,radius:range,length:range,width:.75,angle,until:G.clock+seconds,duration:seconds};
  }
  function melee(m,def,range,interval,status){
    if(G.dist(m,G.player)>range||m.attackAt>G.clock)return;
    m.attackAt=G.clock+interval;
    if(G.damagePlayer(def.damage,m)&&status)G.applyStatus(G.player,...status);
  }
  function volley(m,p){
    const angle=Math.atan2(p.y-m.y,p.x-m.x);
    for(const delta of [-.24,0,.24]){
      if(G.projectiles.length>=120)break;
      const a=angle+delta;
      G.projectiles.push({x:m.x,y:m.y,vx:Math.cos(a)*6,vy:Math.sin(a)*6,damage:2,
        age:0,color:'#9fd7ff',enemyShot:true,inflict:['chill',3,1]});
    }
  }
  G.regionBehavior=(m,dt,move,path,wander)=>{
    const p=G.player,def=G.MOBS[m.key],dx=p.x-m.x,dy=p.y-m.y,d=G.dist(m,p)||1;
    if(m.key==='mudhopper'){
      if(!m.angered){const [a,b]=wander(m);move(m,a,b,.8,dt);return true;}
      const [a,b]=path(m,false);
      if(d>2.8)move(m,a,b,def.speed,dt);
      if(m.warning?.until<=G.clock){
        if(d<=3&&G.lineClear(p.x,p.y,m.x,m.y)){
          G.move(p,-dx/d*.9,-dy/d*.9,p.radius,'player');G.damagePlayer(def.damage,m);
        }
        m.warning=null;m.attackAt=G.clock+2;
      }else if(!m.warning&&d<=3&&m.attackAt<=G.clock)telegraph(m,'line',m.x,m.y,.4,3,Math.atan2(dy,dx));
    }else if(m.key==='sporeling'){
      if(G.meleeContact(m,.8,1.1,{status:['poison',6]}))return true;
      const [a,b]=path(m,false);move(m,a,b,def.speed,dt);
    }else if(m.key==='marsh_wisp'){
      if(G.lightAt(m.x,m.y)>=.6)m.visibleUntil=G.clock+2;
      if(!G.meleeContact(m,.95,1.4,{status:['dark',4]}))move(m,dx,dy,def.speed,dt,false,true);
    }else if(m.key==='whipvine'){
      if(m.warning?.until<=G.clock){melee(m,def,2.2,1.5,['poison',6]);m.warning=null;}
      if(!m.warning&&d<=2.2&&m.attackAt<=G.clock)telegraph(m,'line',m.x,m.y,.4,2.2,Math.atan2(dy,dx));
    }else if(m.key==='glimfox'){
      if(d<5.5)move(m,-dx,-dy,1.4,dt);
      else if(d>6.5)move(m,dx,dy,2.3,dt);
    }else if(m.key==='frost_hyena'){
      if(!m.story&&!m.angered&&!G.isNight()&&d<30){const [a,b]=wander(m);move(m,a,b,.6,dt);return true;}
      m.leapAt??=G.clock+2+Math.random()*2;
      if(m.warning?.until<=G.clock){
        move(m,dx,dy,10,dt);
        if(d<=2.6)melee(m,def,2.6,1.2);
        m.warning=null;m.leapAt=G.clock+2+Math.random()*2;
      }else if(d<4.1&&m.leapAt<=G.clock&&!m.warning)telegraph(m,'line',m.x,m.y,.4,4,Math.atan2(dy,dx));
      else if(!m.warning){const k=(d-4)*.26;move(m,dy+k*dx,-dx+k*dy,def.speed,dt);}
    }else if(m.key==='ice_wisp'){
      const radial=d>7?1:d<5?-1:0;
      move(m,dx*radial+dy*.6,dy*radial-dx*.6,def.speed,dt,false,true);
      if(m.warning?.until<=G.clock){volley(m,p);m.warning=null;}
      if(!m.warning&&m.shotAt<=G.clock&&d<=9){
        telegraph(m,'fan',m.x,m.y,.5,5,Math.atan2(dy,dx));m.shotAt=G.clock+2.2;
        m.warning.arc=.7;
      }
    }else if(m.key==='snowroller'){
      if(m.growsAt==null)m.growsAt=G.clock+1;
      if(m.growsAt<=G.clock&&(m.layers??0)<6&&G.world.ground[G.index(m.x|0,m.y|0)]===g.snow){
        m.layers=(m.layers||0)+1;m.radius+=.04;m.maxHp+=2;m.hp+=2;m.growsAt=G.clock+1;
      }
      if(G.meleeContact(m,1,1,{damage:def.damage+(m.layers??0)*.6}))return true;
      const [a,b]=path(m,false);move(m,a,b,def.speed+(m.layers??0)*.16,dt);
    }else if(m.key==='frost_blob'){
      const [a,b]=path(m,true);move(m,a,b,def.speed,dt,true);
      if(d<.88)melee(m,def,.88,1.1,['chill',3,1]);
      if(!G.isNight())m.hp-=dt*2;
    }else if(m.key!=='false_cap')return G.nextRegionBehavior?.(m,dt,move,path,wander)??false;
    return true;
  };
  G.tameFox=(m,def)=>{
    if(m?.key!=='glimfox'||def?.id!=='glowcap')return false;
    if(G.pets.some(p=>p.key==='fox')){G.note('已有一只萤狐跟随你');return true;}
    G.consumeSelected();m.feeds=(m.feeds||0)+1;G.burst(m.x,m.y,'#e0b5e9',8);
    if(m.feeds>=3){
      G.mobs.splice(G.mobs.indexOf(m),1);
      for(const pet of G.pets)if(pet.mode==='follow')pet.mode='wait';
      G.pets.push({key:'fox',region:G.currentRegion,x:m.x,y:m.y,hp:20,mode:'follow'});
      G.player.pet='fox';G.note('萤狐愿意跟你一起走了');G.saveGame();
    }else G.note('萤狐收下了蘑菇 · '+m.feeds+'/3');
    return true;
  };
})();
