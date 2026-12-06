(() => {
  const o=G.objectId,limit=48;
  const ruin=()=>G.regions.main.structures?.ruin;
  const pos=()=>{const [x,y]=ruin()??G.world.spawn;return {x,y};};
  const near=p=>G.dist(G.player,p);
  G.pillarColors={core_tide:'#75e7e1',core_mist:'#c0a2f1',core_frost:'#e0faff',core_ember:'#ff9477'};
  G.raidReset=()=>{G.raid=null;G.allies=[];G.altarGlow=0;G.pillarGlow=null;};
  const setAltar=G.setAltarLight=lit=>{
    const {x,y}=pos();
    if(G.currentRegion==='main'){
      const i=G.index(x|0,y|0);
      G.setObject(i,o.altar,{lit});
    }else{
      const main=G.regions.main,i=G.index(x|0,y|0,main);
      main.obj[i]=o.altar;main.objData.set(i,{lit});
    }
  };
  G.syncPillars=n=>{
    const keys=['core_tide','core_mist','core_frost','core_ember'],at=pos(),w=G.regions.main;
    const points=[[-5,-5],[-5,5],[5,-5],[5,5]];
    G.quest.pillars=points.map(([dx,dy],index)=>{
      const i=G.index((at.x+dx)|0,(at.y+dy)|0,w),lit=index<n,core=lit?keys[index]:null;
      if(w===G.world)G.setObject(i,o.star_pillar,lit?{lit,core}:null);
      else{w.obj[i]=o.star_pillar;if(lit)w.objData.set(i,{lit,core});else w.objData.delete(i);}
      return core;
    });
  };
  G.igniteAltar=(seconds=3)=>{
    G.quest.altarLit=true;G.quest.countdown=3;G.quest.tideReady=false;
    G.altarGlow=G.clock+seconds;setAltar(true);
    G.banner={text:'古坛亮了',sub:'暗潮将在 3 晚后来袭',until:G.clock+3.5};
    G.sound('altar');G.saveGame();
  };
  const gate=()=>{const p=pos();return {x:p.x+4,y:p.y+2};};
  G.echoPortal=()=>G.cleared&&G.currentRegion==='main'&&G.isNight()&&G.moonPhase()===0?gate():null;
  G.altarHint=t=>{
    if(!t.inside)return '';
    if(G.world.obj[t.i]===o.altar)return '古坛';
    const portal=G.echoPortal();
    return portal&&t.x===(portal.x|0)&&t.y===(portal.y|0)?'回响之门':'';
  };
  G.altarAction=(t,def)=>{
    if(!t.near||!G.altarHint(t))return false;
    const {element,button,panel}=G.menuUI,close=G.panels.closePanel;
    if(G.world.obj[t.i]!==o.altar){
      if(G.raid?.echo){G.failRaid('已离开回响挑战');return true;}
      panel('reading','暗潮回响',close).append(element('p','','敌人会一波波来袭。回到这里可以结束。'),
        button('开始挑战',()=>{close();G.beginRaid(true);}));
      return true;
    }
    if(G.cleared){G.note('古坛一直亮着。');return true;}
    if(G.raid){G.note('守住古坛！剩余耐久 '+Math.ceil(G.raid.hp));return true;}
    if(G.quest.altarLit){G.note('暗潮将在 '+G.quest.countdown+' 晚后来袭');return true;}
    if(G.litPillarCount()!==4||def?.id!=='keeper_lamp'){
      G.note('四根星火柱和守灯人之灯都要准备好');return true;
    }
    panel('confirm','点燃古坛？',close).append(
      element('p','','三晚后暗潮会来袭。可以在这段时间准备补给和防御。'),
      button('点燃',()=>{
        if(G.heldItem()?.id!=='keeper_lamp'||G.quest.altarLit)return;
        G.consumeSelected();close();G.igniteAltar();
      }),button('再等等',close));
    return true;
  };
  function clearMobs(){
    G.mobs=G.mobs.filter(m=>!m.raid&&!m.eyeParent);
    G.projectiles=[];G.effects=[];G.clearBoss();
  }
  G.failRaid=(message='暗潮退去了……它还会回来')=>{
    const raid=G.raid;if(!raid)return;
    G.raid=null;clearMobs();G.time=451;
    if(!raid.echo){
      G.quest.altarLit=true;G.quest.countdown=1;G.quest.tideReady=false;G.quest.flags.raidInterrupted=false;
      setAltar(false);
    }
    G.note(message);G.saveGame();
  };
  G.raidDeath=()=>{
    if(!G.raid)return false;
    if(G.raid.echo){G.failRaid('本轮回响挑战结束');return false;}
    if(++G.raid.deaths>=3){G.failRaid();return false;}
    return true;
  };
  G.raidRespawn=()=>{
    if(!G.raid)return null;
    const p=pos();
    return {region:'main',x:p.x,y:p.y+7};
  };
  function coastDirection(site){
    const w=G.world;let best=Infinity,dir=0;
    for(let i=0;i<w.ground.length;i++){
      if(w.ground[i]!==G.groundId.sand)continue;
      const x=i%w.w+.5,y=Math.floor(i/w.w)+.5,d=Math.hypot(x-site.x,y-site.y);
      if(d<best){best=d;dir=Math.atan2(y-site.y,x-site.x);}
    }
    return dir;
  }
  G.beginRaid=(echo=false)=>{
    if(G.currentRegion!=='main'||G.raid||G.activeBoss||!ruin())return false;
    const target=pos();
    G.raid={echo,hp:500,wave:0,deaths:0,at:G.clock+.7,target,nextFlow:0,angle:coastDirection(target),waveSince:0};
    G.mobs=G.mobs.filter(m=>m.story);
    G.time=450;G.bloodMoon=false;
    if(!echo){G.quest.tideReady=true;G.quest.flags.raidInterrupted=true;setAltar(true);}
    G.note(echo?'回响挑战开始':'暗潮来了！守住古坛！');G.sound('heartbeat');G.saveGame();
    return true;
  };
  G.raidDusk=()=>{
    if(!G.quest.altarLit||G.cleared||G.raid)return false;
    if(G.quest.countdown>0)G.quest.countdown--;
    if(G.quest.countdown<=0){
      if(G.beginRaid())return true;
      G.quest.countdown=1;
      G.quest.flags.tideDelays=(G.quest.flags.tideDelays||0)+1;
      G.note('古坛在呼唤你……回主岛等待下一晚');
    }else G.note('暗潮将在 '+G.quest.countdown+' 晚后来袭');
    if(G.difficultyRules().night){
      const n=Math.min(8,3-G.quest.countdown+(G.quest.flags.tideDelays||0));
      G.triggerEvent('tide_surge');
      for(let k=1;k<n;k++)G.spawnNear('tide_colossus',16+k);
    }
    G.saveGame();return true;
  };
  function attackWave(raid,modes){
    const {target,angle}=raid;
    for(const [key,count] of modes)for(let n=0;n<count&&G.mobs.length<75;n++){
      const two=raid.wave>=3&&n%2,dir=(two?angle+Math.PI*.66:angle)+(Math.random()-.5)*2;
      let spot;
      for(let j=0;j<24;j++){
        const r=j<12?13+Math.random()*6:8+Math.random()*4;
        const theta=dir+(Math.random()-.5)*(j<12?1.1:2.6);
        const x=Math.floor(target.x+Math.cos(theta)*r)+.5,y=Math.floor(target.y+Math.sin(theta)*r)+.5;
        if(!G.inside(x,y)||!G.canMove(x,y,G.MOBS[key].radius,'mob'))continue;
        const f=raid.field;
        if(!f||f.field[((y|0)-f.y0)*limit+(x|0)-f.x0]>=0){
          spot=[x,y];break;
        }
      }
      if(!spot)continue;
      const enemy=G.createMob(key,...spot);
      if(enemy){
        enemy.raid=true;enemy.raidWave=raid.wave;
        if(raid.echo){enemy.hp*=1+.15*(raid.wave-1);enemy.maxHp=enemy.hp;}
      }
    }
  }
  function advance(raid){
    raid.wave++;raid.waveSince=G.clock;raid.at=G.clock+5;
    if(raid.echo){
      G.echoRecord=Math.max(G.echoRecord||0,raid.wave);
      if(raid.wave%5===0){
        const keys=Object.keys(G.quest.bosses).filter(key=>key!=='abyss_eye'&&G.quest.bosses[key]);
        const key=keys[(raid.wave/5-1)%keys.length]??'coral_king';
        const m=G.spawnBoss(key,raid.target.x,raid.target.y+4);
        if(m){m.echo=true;m.hp=m.maxHp*=.7;}
        return;
      }
      const base=G.TIDE_WAVES[(raid.wave-1)%4];
      attackWave(raid,base.map(([key,n])=>[key,Math.ceil(n*(.65+raid.wave*.12))]));
    }else if(raid.wave===5){
      const center=G.regionArrival(G.world,raid.target.x,raid.target.y-4);
      const m=G.spawnBoss('abyss_eye',...center);
      if(m)m.raid=true;
    }else attackWave(raid,G.TIDE_WAVES[raid.wave-1]);
    G.sound('dusk');
  }
  function raidFlow(raid){
    const {target}=raid,x0=(target.x|0)-limit/2,y0=(target.y|0)-limit/2,mid=limit/2*limit+limit/2;
    const field=new Int16Array(limit*limit).fill(-1),queue=[mid];field[mid]=0;
    for(let k=0;k<queue.length;k++){
      const i=queue[k],x=i%limit,y=Math.floor(i/limit);
      for(const [dx,dy] of G.directions){
        const a=x+dx,b=y+dy,j=b*limit+a;
        if(a<0||b<0||a>=limit||b>=limit||field[j]>=0||G.blocked(a+x0,b+y0,'mob'))continue;
        field[j]=field[i]+1;queue.push(j);
      }
    }
    raid.field={x0,y0,field};
  }
  function allies(){
    if(G.currentRegion!=='main'||!ruin()||!G.litPillarCount()){G.allies=[];return;}
    const at=pos();
    if(!G.allies.length)G.allies=[[-2,-3],[2,-3],[-2,3],[2,3]]
      .map(([x,y])=>({x:at.x+x,y:at.y+y,key:'sentinel',at:0}));
    for(const m of G.allies.slice(0,G.litPillarCount())){
      const i=G.index(m.x|0,m.y|0);
      if(G.world.obj[i]===o.sentinel)G.setObject(i,0);
      const enemyGarrison=G.mobs.find(e=>e.key==='sentinel'&&e.story&&G.dist(m,e)<=.8);
      if(enemyGarrison)G.mobs.splice(G.mobs.indexOf(enemyGarrison),1);
      if(m.at>G.clock)continue;
      const enemy=G.mobs.find(e=>e.hp>0&&!e.boss&&G.MOBS[e.key].damage&&G.dist(e,m)<2.3);
      if(enemy){m.at=G.clock+1.4;G.attackMob(enemy,4,{knockback:.3});}
    }
  }
  G.raidStep=()=>{
    allies();
    const r=G.raid;
    if(!r||G.dead)return;
    if(r.nextFlow<=G.clock){r.nextFlow=G.clock+.5;raidFlow(r);}
    if(r.hp<=0){G.failRaid();return;}
    if(!r.wave&&(!G.difficultyRules().night&&!r.echo)){r.wave=4;advance(r);return;}
    if(r.at<=G.clock&&!G.activeBoss){
      const alive=G.mobs.filter(m=>m.raid&&m.raidWave===r.wave).length;
      if(!r.wave||r.wave<5&&!r.echo&&(alive<=3||G.clock-r.waveSince>60)||r.echo&&(alive===0||G.clock-r.waveSince>60))advance(r);
    }
  };
  G.raidBehavior=(m,dt,move)=>{
    const r=G.raid;if(!r||!m.raid||m.boss||m.key==='eye_tentacle'||near(m)<6)return false;
    const target=r.target,d=G.dist(m,target),def=G.MOBS[m.key];
    if(d<2){
      if(m.attackAt<=G.clock){m.attackAt=G.clock+1.25;r.hp-=def.damage;G.burst(target.x,target.y,'#ff899e',3);}
      return true;
    }
    const f=r.field,x=(m.x|0)-(f?.x0??0),y=(m.y|0)-(f?.y0??0);
    const n=x>=0&&y>=0&&x<limit&&y<limit?f?.field[y*limit+x]:-1;
    let dx=target.x-m.x,dy=target.y-m.y;
    if(n>0)for(const [a,b] of G.directions){
      if(x+a<0||y+b<0||x+a>=limit||y+b>=limit||f.field[(y+b)*limit+x+a]!==n-1)continue;
      dx=x+a+f.x0+.5-m.x;dy=y+b+f.y0+.5-m.y;break;
    }
    if((n??-1)<0&&def.wallDamage&&G.wallAttack(m,dt,move,target))return true;
    move(m,dx,dy,Math.max(1.2,def.speed),dt,false,['watcher','ember_bat','ice_wisp','tide_shade'].includes(m.key));
    return true;
  };
  G.echoWon=m=>{
    if(!m.echo||!G.raid?.echo)return;
    const wave=G.raid.wave;
    G.giveOrDrop(G.stack('stardust',5));G.player.coins+=100;
    if(wave===10&&!G.quest.flags.echoBadge){G.quest.flags.echoBadge=true;G.giveOrDrop(G.stack('echo_badge'));}
    if(wave===20)G.grantTitle('回响行者');
    G.saveGame();
  };
  G.finishTide=()=>{
    if(!G.raid||G.raid.echo)return;
    G.raid=null;clearMobs();G.quest.flags.raidInterrupted=false;setAltar(true);
    G.worldTime+=600-G.time;G.time=0;G.day++;G.dawn();
  };
  G.restoreTide=()=>{
    if(G.quest.flags.raidInterrupted){
      G.quest.flags.raidInterrupted=false;G.quest.countdown=1;G.quest.tideReady=false;G.time=451;setAltar(false);
      G.note('暗潮将在下一晚再次来袭');
    }
  };
  G.drawRaid=ctx=>{
    const r=G.raid,{width,height,tile,left,top}=G.view,portal=G.echoPortal();
    if(portal){
      const x=portal.x*tile-left,y=portal.y*tile-top;
      ctx.fillStyle='#af79e79a';ctx.fillRect(x-tile*.3,y-tile*.25,tile*.6,tile*.5);
      ctx.strokeStyle='#ebceff';ctx.strokeRect(x-tile*.29,y-tile*.24,tile*.58,tile*.48);
    }
    const shine=({x,y,until},duration)=>{
      const alpha=G.clamp((until-G.clock)/duration,0,1);
      if(!alpha)return;
      const px=(Math.floor(x)+.5)*tile-left,py=(Math.floor(y)+.5)*tile-top;
      const light=ctx.createLinearGradient(px,0,px,py);
      light.addColorStop(0,'transparent');light.addColorStop(1,'rgba(170,219,255,'+alpha*.7+')');
      ctx.fillStyle=light;ctx.fillRect(px-tile*.15,0,tile*.3,Math.max(0,py));
    };
    if(G.currentRegion==='main'&&!G.titleMode){
      if(G.pillarGlow?.until>G.clock)shine(G.pillarGlow,2);
      if(G.altarGlow>G.clock)shine({...pos(),until:G.altarGlow},3);
    }
    if(!r||G.titleMode)return;
    ctx.fillStyle='#4633582f';ctx.fillRect(0,0,width,height);
    const x=width/2-124,y=G.activeBoss?59:13;
    ctx.fillStyle='#1e142cee';ctx.fillRect(x,y,248,42);
    const alive=G.mobs.filter(m=>m.raid&&m.hp>0).length;
    ctx.fillStyle='#f0d7ff';ctx.textAlign='center';ctx.font='bold 12px sans-serif';
    ctx.fillText('第 '+Math.max(1,r.wave)+(r.echo?' 波 · 回响':' / 5 波')+' · 剩余 '+alive,width/2,y+11);
    ctx.fillStyle='#562d51';ctx.fillRect(x+6,y+25,236,10);
    ctx.fillStyle='#bfa0e1';ctx.fillRect(x+6,y+25,236*G.clamp(r.hp/500,0,1),10);
  };
})();
