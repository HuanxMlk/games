(() => {
  'use strict';
  const D=G.data,C=G.camera;
  const rules=D.combat;
  const warned=[];
  let flashed=0;

  function attack(actor,target){
    if(!target||target.hidden||target.dead)return false;
    if(G.distance(actor,target)>1.8)return false;
    const damage=actor.kind==='echo'?rules.echoDamage:1;
    if(G.boss?.hit(target,actor,damage))return true;
    if(target.kind!=='beast')return false;
    if(target.species==='giant'&&!(target.weakUntil>G.clock)){
      if(actor===G.player)G.say(D.text.shielded);
      return false;
    }
    target.hp-=damage;
    target.hitAt=G.clock;
    target.anger=actor;
    target.angerUntil=G.clock+7;
    G.audio.effect('hit');
    G.emit('performed',actor,{type:'act',action:'hit',targetKind:'beast',x:target.gx,y:target.gy});
    if(target.hp<=0){
      G.feedback.impact(actor,target);
      G.beasts.kill(target);
    }
    return true;
  }
  function hurt(actor,damage){
    if(!actor||actor.hidden||actor.dead||actor.hurtUntil>G.clock)return false;
    if(actor.kind==='echo'){
      G.echoPlayback.shatter(actor);
      return true;
    }
    if(!G.actor.inflict(actor,damage))return false;
    actor.hurtUntil=G.clock+rules.invulnerable;
    return true;
  }
  function warn(owner,shape,onHit){
    const warning={...shape,owner,start:G.clock,end:G.clock+shape.duration,onHit};
    warned.push(warning);
    G.audio.effect('warm');
    return warning;
  }
  function drawWarning(g,warning){
    const point=C.screen(warning.x,warning.y);
    const progress=G.clamp((G.clock-warning.start)/(warning.end-warning.start),0,1);
    const radius=warning.radius*C.cell;
    g.save();
    g.fillStyle='rgba(244,99,97,.16)';
    g.strokeStyle=`rgba(255,149,135,${.52+progress*.38})`;
    g.lineWidth=1.5;
    g.beginPath();
    g.ellipse(point.x,point.y,radius,radius*.74,0,0,Math.PI*2);
    g.fill();g.stroke();
    g.beginPath();
    g.ellipse(point.x,point.y,Math.max(1,radius*progress),Math.max(1,radius*.74*progress),0,0,Math.PI*2);
    g.stroke();
    g.restore();
  }
  function aim(target){
    if(!target.hidden&&target.state!=='shattered')G.player.attackTarget=target;
  }
  function chase(actor){
    const target=actor.attackTarget;
    if(!target||actor.dead)return;
    if(target.hidden||target.dead){actor.attackTarget=null;return;}
    if(G.distance(actor,target)<=1.7&&!actor.motion){
      actor.route.length=0;
      actor.destination=null;
      if(!(actor.nextHit>G.clock)){
        actor.nextHit=G.clock+rules.attackEvery;
        attack(actor,target);
      }
    }else if(G.clock>= (actor.nextChase||0)){
      actor.nextChase=G.clock+.35;
      if(!G.actor.route(actor,{x:target.gx,y:target.gy},true)&&!actor.motion){
        actor.attackTarget=null;
        G.say(D.text.ledge);
      }
    }
  }
  G.combat={attack,hurt,warn,drawWarning,aim};
  G.resources.on('beast',aim);
  G.on('playerStep',chase);
  G.on('interrupt',()=>{G.player.attackTarget=null;});
  G.on('world',()=>{warned.length=0;flashed=0;});
  G.on('damage',actor=>{
    if(actor!==G.player)return;
    flashed=G.clock+.26;
    G.feedback.vibrate(D.feedback.vibration.hit);
    G.audio.effect('hit');
  });
  G.on('step',()=>{
    for(let i=warned.length-1;i>=0;i--){
      const warning=warned[i];
      if(warning.owner.hidden||warning.owner.dead||G.clock>=warning.end){
        warned.splice(i,1);
        if(!warning.owner.hidden&&!warning.owner.dead)warning.onHit();
      }
    }
  });
  G.on('drawWorld',g=>{for(const warning of warned)drawWarning(g,warning);});
  G.on('drawFeedback',g=>{
    if(flashed<=G.clock)return;
    const extent=Math.max(C.w,C.h)*.55;
    const shade=g.createRadialGradient(C.w/2,C.h/2,extent*.45,C.w/2,C.h/2,extent);
    shade.addColorStop(0,'#e75b5900');
    shade.addColorStop(1,`rgba(232,82,70,${(flashed-G.clock)*2.6})`);
    g.fillStyle=shade;g.fillRect(0,0,C.w,C.h);
  });
})();
