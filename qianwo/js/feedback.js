(() => {
  'use strict';
  const F=G.data.feedback,C=G.camera;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let folds=new WeakMap();
  let flying=[];
  let hits=[];
  let recoil;
  let shakeAt=-Infinity;
  let scenes={};
  let seen={};

  const fraction=(now,start,duration)=>G.clamp((now-start)/duration,0,1);
  const direction=(a,b)=>{
    const dx=b.x-a.x,dy=b.y-a.y;
    const length=Math.hypot(dx,dy);
    return length?{x:dx/length,y:dy/length}:{x:a.facing||1,y:0};
  };
  function vibrate(pattern) {
    if(/iPhone/.test(navigator.userAgent))navigator.vibrate?.(pattern);
  }
  // 顿帧和画布回弹只给玩家自己（§32.1.4）；回声、雾兽、剧情造成的不震屏。
  function impact(actor,target) {
    if(actor!==G.player)return;
    const now=performance.now();
    hits=hits.filter(time=>now-time<1000);
    if(hits.length>=F.stopsPerSecond)return;
    hits.push(now);
    recoil={...direction(actor,target),start:now};
  }
  function fall(actor,tree,to) {
    const angle=direction(actor,tree);
    const fold={start:G.clock,angle};
    folds.set(tree,fold);
    flying.push({from:tree,to,...fold});
  }
  function scene(kind,target,actors) {
    if(seen[kind])return false;
    seen[kind]=true;
    scenes[kind]={start:performance.now(),target,actors};
    return true;
  }
  function sample(now) {
    const echo=scenes.echo;
    const unison=scenes.unison;
    const freezeUntil=(recoil?.start??-Infinity)+F.stopMs;
    const speed=echo&&now<echo.start+F.echo.slowMs?F.echo.slow:
      unison&&now<unison.start+F.unison.slowMs?F.unison.slow:1;
    const zoom=echo&&!reduce.matches?1+F.echo.zoom*Math.sin(Math.PI*fraction(now,echo.start,F.echo.visualMs))**2:1;
    let x=0,y=0;
    if(recoil){
      const dt=now-recoil.start;
      const f=dt<F.stopMs?1:1-fraction(now,freezeUntil,100);
      x=recoil.x*F.recoil*f;
      y=recoil.y*F.recoil*f;
    }
    const elapsed=(now-shakeAt)/1000;
    if(elapsed<F.shakeSeconds&&G.settings.quality!=='low'&&!reduce.matches){
      const fade=1-elapsed/F.shakeSeconds;
      x+=Math.cos(elapsed*58)*F.shake*fade;
      y+=Math.sin(elapsed*72)*F.shake*.5*fade;
    }
    return {frozen:now<freezeUntil,freezeUntil,speed,zoom,x,y};
  }
  function trapScale(item) {
    const trap=scenes.trap;
    if(trap?.target!==item)return 1;
    const f=fraction(performance.now(),trap.start,F.trap.visualMs);
    return 1+Math.sin(Math.PI*f)*1.35;
  }
  function glowing(actor) {
    const unison=scenes.unison;
    return !!unison?.actors.includes(actor)&&performance.now()<unison.start+F.unison.visualMs;
  }
  function ripple(g,now,kind,color) {
    const effect=scenes[kind];
    if(!effect)return;
    const f=fraction(now,effect.start,F[kind].visualMs);
    if(f>=1)return;
    const p=C.screen(effect.target.x,effect.target.y);
    const r=12+Math.hypot(C.w,C.h)*f*1.3;
    g.save();
    g.globalAlpha=(1-f)*.86;
    g.strokeStyle=color;
    g.lineWidth=kind==='unison'?4:2;
    g.beginPath();g.ellipse(p.x,p.y,r,r*.66,0,0,2*Math.PI);g.stroke();
    g.restore();
  }

  G.feedback={sample,impact,fall,vibrate,trapScale,glowing,
    fold(item){
      const animation=folds.get(item);
      if(!animation||G.clock>=animation.start+F.fold)return null;
      return {f:(G.clock-animation.start)/F.fold,angle:animation.angle};
    }
  };
  G.on('world',()=>{
    folds=new WeakMap();flying=[];hits=[];recoil=undefined;shakeAt=-Infinity;scenes={};seen={};
  });
  G.on('pack',state=>{state.feedback=seen;});
  G.on('restore',state=>{
    seen=state.feedback?{...state.feedback}:{
      echo:!!(state.stats?.echoTotal||state.echoes?.length),
      trap:!!state.foundTrap
    };
  });
  G.on('landing',()=>{shakeAt=performance.now();});
  G.on('waveImpact',()=>{shakeAt=performance.now();});
  G.on('echoFormed',actor=>{
    vibrate(F.vibration.echo);
    if(!actor.temporary&&scene('echo',actor.startCell))G.music.introduce(actor);
  });
  G.on('trapNotice',item=>{
    if(!scene('trap',item))return;
    G.audio.effect('caught');
    G.map.pulse(item,F.trap.visualMs);
  });
  G.on('unison',(item,actors)=>{
    if(!scene('unison',item,actors))return;
    G.audio.effect('echoBell');
    G.music.chord(actors);
  });
  G.on('drawWorld',g=>{
    flying=flying.filter(effect=>G.clock-effect.start<F.fold);
    for(const effect of flying){
      const f=(G.clock-effect.start)/F.fold;
      const from=C.screen(effect.from.x+effect.angle.x*.7,effect.from.y+effect.angle.y*.7);
      const to=C.screen(effect.to.x,effect.to.y,effect.to.h);
      G.items.glyph(g,'wood',G.mix(from.x,to.x,f),G.mix(from.y,to.y,f)-Math.sin(f*Math.PI)*C.cell*.55,C.cell*.37,false);
    }
  });
  G.on('drawFeedback',g=>{
    const now=performance.now();
    ripple(g,now,'echo','#a8edee');
    ripple(g,now,'unison','#fff');
  });
})();
