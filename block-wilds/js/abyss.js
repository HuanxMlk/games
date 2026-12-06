(() => {
  const o=G.objectId;
  G.eyePhase=m=>m.hp/m.maxHp<.30?2:m.hp/m.maxHp<.65?1:0;
  const boss=()=>G.activeBoss?.key==='abyss_eye'?G.activeBoss:null;
  const pi=Math.PI;
  function pillars(){
    const found=[];
    const [x,y]=G.world.structures?.ruin??G.world.spawn;
    for(const a of [-5,5])for(const b of [-5,5]){
      const i=G.index((x+a)|0,(y+b)|0);
      if(G.world.obj[i]===o.star_pillar)found.push({i,x:x+a,y:y+b});
    }
    return found;
  }
  const behind=p=>pillars().some(t=>G.dist(t,p)<1.35);
  function tentacles(m){
    m.tentacles??=Array.from({length:6},(_,i)=>({angle:i*pi/3,ready:0,actor:null}));
    for(const slot of m.tentacles){
      if(slot.actor&&G.mobs.includes(slot.actor)||slot.ready>G.clock)continue;
      const x=m.x+Math.cos(slot.angle)*4.5,y=m.y+Math.sin(slot.angle)*4.5;
      let point;
      for(let r=0;r<=3&&!point;r++){
        for(let i=0;i<8;i++){
          const a=x+r*Math.cos(i*pi/4),b=y+r*Math.sin(i*pi/4);
          if(!G.canMove(a,b,.6,'mob')||G.combatTargets().some(e=>Math.hypot(e.x-a,e.y-b)<1.4))continue;
          point=[a,b];break;
        }
      }
      if(!point)continue;
      const e=G.createMob('eye_tentacle',...point);
      if(!e)continue;
      e.hp=e.maxHp=60;e.eyeParent=m;e.eyeSlot=slot;e.story=true;
      slot.actor=e;
    }
  }
  G.eyeTentacleDefeat=m=>{
    if(!m.eyeParent)return;
    const eye=m.eyeParent;
    if(eye!==boss())return;
    m.eyeSlot.actor=null;m.eyeSlot.ready=G.clock+30;
    eye.directWeak=true;G.attackMob(eye,60,{knockback:0,elem:'physical'});eye.directWeak=false;
  };
  G.eyeOpen=m=>G.eyePhase(m)===2||G.eyePhase(m)===1&&(G.clock-(m.phaseAt??G.clock))%10<4;
  G.eyeDamage=(m,amount)=>{
    if(m.key!=='abyss_eye'||m.directWeak)return amount;
    const stage=G.eyePhase(m);
    if(stage===0)return amount*.1;
    if(stage===2)return amount*1.2;
    const open=G.eyeOpen(m);
    return amount*(open?1:.16)*Math.max(.2,1-(m.drained?.length??0)*.2);
  };
  G.eyeStep=m=>{
    if(m.key!=='abyss_eye'||m.mode==='wake'||m.mode==='sleep')return;
    const phase=G.eyePhase(m),p=G.player;
    if(m.eyeStage!==phase){
      m.eyeStage=phase;m.phaseAt=G.clock;m.nextDrain=G.clock+6;m.drained=[];m.drain=null;
      if(phase===1){G.note('渊瞳熄灭了周围的灯');G.sound('blast');}
      if(phase===2){
        G.mobs=G.mobs.filter(e=>!e.eyeParent);G.note('星光照穿了暗潮！');G.sound('parry');
      }
    }
    if(phase<2)tentacles(m);
    if(phase===1){
      if(!m.drain&&m.nextDrain<=G.clock){
        const choices=pillars().filter(t=>!m.drained.includes(t.i));
        const target=choices[Math.floor(Math.random()*choices.length)];
        if(target)m.drain={...target,started:G.clock,until:G.clock+8};
        m.nextDrain=G.clock+15;
        if(target)G.note('渊瞳正在吸取一根星火柱');
      }
      if(m.drain?.until<=G.clock){
        m.drained.push(m.drain.i);m.drain=null;m.hp=Math.min(m.maxHp,m.hp+30);p.tideAssist=0;
      }
    }
    const altar=G.raid?.target??m,d=G.dist(p,altar);
    if(d>30){
      G.move(p,(altar.x-p.x)/d*.28,(altar.y-p.y)/d*.28,p.radius,'player');
      if((m.callAt??0)<=G.clock){m.callAt=G.clock+4;G.note('潮汐之手把你拉向古坛');}
    }
  };
  G.tideUnlit=(i,x,y)=>{
    const m=boss();return m?.eyeStage===1&&(m.drained.includes(i)||!G.world.objData.get(i)?.lit&&Math.hypot(m.x-x,m.y-y)<30);
  };
  G.tideLight=l=>{
    const m=boss();
    if(!m||m.eyeStage!==1)return l.r;
    if(l.kind==='altar')return l.r;
    if(l.kind==='star_pillar'){
      if(m.drained.includes(l.i))return 0;
      if(m.drain?.i===l.i)return l.r*G.clamp((m.drain.until-G.clock)/8,.12,1);
      return l.r;
    }
    if(l.held)return l.r*.5;
    return G.dist(m,l)<30?0:l.r;
  };
  G.absorbingPillar=t=>!!t?.inside&&boss()?.drain?.i===t.i;
  G.breakAbsorption=(t,dt)=>{
    const m=boss(),p=G.player;
    if(!m?.drain||m.drain.i!==t?.i||!t.near){p.tideAssist=0;return false;}
    p.tideAssist=(p.tideAssist||0)+dt;
    if(p.tideAssist>=2){
      m.drain=null;p.tideAssist=0;G.note('星火柱恢复了光芒');G.sound('parry');
    }
    return true;
  };
  function bubble(m,angle,speed,damage){
    if(G.projectiles.length>=120)return;
    G.projectiles.push({x:m.x+Math.cos(angle)*1.4,y:m.y+Math.sin(angle)*1.4,
      vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,damage,age:0,expires:8,
      boss:true,enemyShot:true,noParry:true,color:'#bd87e6',bullet:'tide'});
  }
  function beam(p,w,angle,len=24,width=.75){
    const x=p.x-w.x,y=p.y-w.y,t=x*Math.cos(angle)+y*Math.sin(angle);
    if(t<0||t>len||Math.abs(x*Math.sin(angle)-y*Math.cos(angle))>=width||!G.lineClear(w.x,w.y,p.x,p.y))return false;
    return !G.allies.slice(0,G.litPillarCount()).some(e=>{
      const dx=e.x-w.x,dy=e.y-w.y,a=dx*Math.cos(angle)+dy*Math.sin(angle);
      return a>0&&a<t&&Math.abs(dx*Math.sin(angle)-dy*Math.cos(angle))<.7;
    });
  }
  function summon(key,n){
    if(!G.difficultyRules().night)return;
    for(let i=0;i<n&&G.mobs.length<75;i++){
      const m=G.spawnNear(key,4+i*.3);
      if(m)m.raid=true;
    }
  }
  G.lastBossAttack=(m,a,w,hit,recover)=>{
    if(m.key!=='abyss_eye')return false;
    const p=G.player;
    if(a.key==='tentacle_sweep'){
      const angle=Math.atan2(p.y-w.y,p.x-w.x)-w.angle;
      if(G.dist(p,w)<=a.radius&&Math.cos(angle)>=Math.cos(a.arc/2))hit(m,a.damage);
    }else if(a.key==='summon_tide')summon('gloomblob',6);
    else if(a.key==='watcher_rain')summon('watcher',4);
    else if(a.key==='dark_gaze'){
      if(beam(p,w,w.angle)&&!behind(p)&&hit(m,a.damage))G.applyStatus(p,'dark',4);
    }else if(a.key==='falling_stars'){
      for(let i=0;i<6;i++){
        const angle=i*pi/3,x=w.x+Math.cos(angle)*2.8,y=w.y+Math.sin(angle)*2.8;
        if(Math.hypot(p.x-x,p.y-y)<=1.6)hit(m,a.damage,x,y);
        G.createField('dark',x,y,1.5,3,m);G.burst(x,y,'#e2b7ef',10);
      }
    }else{
      m.mode='action';m.action={...w,started:G.clock,
        until:G.clock+({impale:1.05,dark_wave:2,star_ring:1.45,spiral:4,gaze_sweep:3}[a.key]??1),at:G.clock,round:0};
      return true;
    }
    recover(m,.8);return true;
  };
  G.lastBossActive=(m,a,dt,hit,recover)=>{
    if(m.key!=='abyss_eye')return false;
    const r=m.action,p=G.player,time=G.clock-r.started;
    if(a.key==='star_ring'&&r.at<=G.clock&&r.round<3){
      const gap=r.round*2;
      for(let i=0;i<24;i++)if(i<gap||i>=gap+3)bubble(m,r.angle+i*pi/12,3,a.damage);
      r.at=G.clock+.5;r.round++;
    }
    if(a.key==='spiral'&&r.at<=G.clock){
      for(let i=0;i<4;i++)bubble(m,r.angle+i*pi/2+time*1.35,3.1,a.damage);
      r.at=G.clock+.24;
    }
    if(a.key==='dark_wave'&&!r.hit){
      const x=(p.x-r.x)*Math.cos(r.angle)+(p.y-r.y)*Math.sin(r.angle);
      if(Math.abs(x-(-11+time*11))<1.3&&!behind(p)&&hit(m,a.damage,r.x,r.y))r.hit=true;
    }
    if(a.key==='impale'&&r.at<=G.clock&&r.round<3){
      const target=r.mark??{x:r.x,y:r.y};
      if(G.dist(target,p)<a.radius)hit(m,a.damage,target.x,target.y);
      r.mark={x:p.x,y:p.y};r.round++;r.at=G.clock+.31;
      G.burst(target.x,target.y,'#9e67b3',11);
    }
    if(a.key==='gaze_sweep'){
      const angle=r.angle-pi/2+time*pi/3;
      if(!behind(p)&&beam(p,r,angle)&&hit(m,a.damage))G.applyStatus(p,'dark',4);
    }
    if(r.until<=G.clock)recover(m,.8);
    return true;
  };
  G.drawEyeExtras=ctx=>{
    const m=boss();if(!m)return;
    const {left,top,tile}=G.view;
    const x=m.x*tile-left,y=m.y*tile-top;
    if(m.drain){
      const d=m.drain;
      ctx.lineWidth=3;ctx.strokeStyle='#d481e6';ctx.beginPath();ctx.moveTo(d.x*tile-left,d.y*tile-top);ctx.lineTo(x,y);ctx.stroke();
      if(G.player.tideAssist>0){ctx.fillStyle='#f0d7fa';ctx.fillRect(d.x*tile-left-12,d.y*tile-top-24,24*G.player.tideAssist/2,3);}
    }
    if(m.mode!=='action')return;
    const a=m.action,t=G.clock-a.started;
    if(m.attackId==='impale'&&a.mark)G.drawWarning(ctx,{...a.mark,radius:1.2},1-(a.at-G.clock)/.31);
    if(m.attackId==='gaze_sweep'){
      const angle=a.angle-pi/2+t*pi/3;
      ctx.strokeStyle='#e99becb8';ctx.lineWidth=tile*.68;ctx.beginPath();ctx.moveTo(x,y);
      ctx.lineTo(x+Math.cos(angle)*tile*24,y+Math.sin(angle)*tile*24);ctx.stroke();
    }
  };
})();
