(() => {
  const canvas=document.querySelector('#game');
  const ui=document.createElement('div'),probe=document.createElement('div'),portrait=document.createElement('div');
  ui.id='touch-ui';ui.hidden=true;
  probe.id='safe-area';
  portrait.id='touch-portrait';portrait.textContent='请把手机横过来';portrait.hidden=true;
  const stick=document.createElement('div'),thumb=document.createElement('div');
  stick.className='touch-stick';stick.setAttribute('aria-hidden','true');stick.append(thumb);ui.append(stick);
  const {button}=G.panels;
  const buttons=new Map();
  function tapButton(label,action,className){
    const node=button(label,event=>{
      if(event.detail===0&&G.touchMode&&active())action?.();
    },className);
    if(action)node.addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'&&active())buttons.set(event.pointerId,{node,action});
    });
    return node;
  }
  function control(id,label,action){
    const node=tapButton(label,action,'touch-control touch-'+id);
    const icon=document.createElement('span');
    icon.className='touch-icon';icon.setAttribute('aria-hidden','true');
    node.prepend(icon);ui.append(node);
    return {node,icon};
  }
  const work=control('work','干活'),use=control('use','使用',useSelected);
  const pack=control('pack','背包',()=>G.openInventory());
  const pause=control('pause','暂停',()=>G.openPause());
  const mini=tapButton('',()=>G.openMap(),'touch-minimap');
  mini.setAttribute('aria-label','打开大地图');ui.append(mini);
  pause.icon.textContent='⏸';
  document.body.append(probe,ui,portrait);

  let joystick=null,working=null,scene=null,bar=null,locked=null;
  let safe={left:0,right:0,top:0,bottom:0};
  const {REACH,ATTACK_REACH}=G.C;
  const coarse=matchMedia('(hover: none) and (pointer: coarse)');
  G.touchMode=coarse.matches;
  const active=()=>G.player&&!G.panels.mode&&!G.touchPortrait&&!G.paused&&!G.sleepUntil;

  G.touchLayout=()=>{
    const {width,height}=G.view;
    const usable=width-safe.left-safe.right;
    const slot=G.clamp(Math.floor((usable-340)/9),34,48);
    const start=safe.left+Math.round((usable-slot*9)/2);
    const size=usable<760?96:116;
    return {safe,slot,start,bottom:height-safe.bottom,
      mini:{x:width-safe.right-size-15,y:safe.top+15,width:size,height:size}};
  };
  function refresh(){
    const css=getComputedStyle(probe);
    safe=Object.fromEntries(['left','right','top','bottom'].map(side=>[side,parseFloat(css.getPropertyValue('padding-'+side))||0]));
    const {width,height,tile}=G.view;
    const rotate=G.touchMode&&width<height&&width<600;
    if(rotate&&!G.touchPortrait)G.cancelTouchGestures?.();
    G.touchPortrait=rotate;
    portrait.hidden=!rotate;
    if(!tile)return;
    const {mini:box,start}=G.touchLayout();
    ui.style.setProperty('--stick-left',Math.max(safe.left,Math.min(safe.left+34,start-120))+'px');
    Object.assign(mini.style,{left:box.x-3+'px',top:box.y-3+'px',width:box.width+6+'px',height:box.height+6+'px'});
    Object.assign(pause.node.style,{left:box.x-55+'px',top:box.y-3+'px'});
  }
  G.setTouchMode=enabled=>{
    if(enabled===G.touchMode)return;
    G.touchMode=enabled;
    document.documentElement.classList.toggle('touch-mode',enabled);
    G.input.left=G.input.right=false;G.input.wheel=0;
    if(enabled){G.input.keys.clear();G.input.press.clear();}
    else{G.cancelTouchGestures();G.touchPick=null;}
    G.resizeGame();
    G.refreshControlMode?.();
    G.syncTouchUI();
  };
  document.documentElement.classList.toggle('touch-mode',G.touchMode);
  G.touchResized=refresh;

  function setIcon(control,id){
    if(control.icon.dataset.icon===id)return;
    control.icon.dataset.icon=id;
    control.icon.style.backgroundImage='url('+G.sprites.icons[id]+')';
  }
  setIcon(pack,'chest');
  G.syncTouchUI=()=>{
    const visible=G.touchMode&&active();
    if(!visible&&!ui.hidden)G.cancelTouchGestures();
    ui.hidden=!visible;
    if(!visible)return;
    const def=G.heldItem(),tool=def?.tool?.type;
    setIcon(use,def?.id||'hand');
    setIcon(work,locked?.mob?(tool?def.id:'hand'):tool==='pick'||tool==='axe'?def.id:'hand');
  };

  function clearPick(){
    const pick=G.touchPick;
    if(!pick)return;
    const t=G.cellTarget(pick.x,pick.y);
    if(G.clock>=pick.until||distance(t)>REACH+1||
      (pick.object&&G.world.obj[t.i]!==pick.object)||
      (pick.floor&&G.world.ground[t.i]!==pick.floor))G.touchPick=null;
  }
  const distance=t=>Math.hypot(t.x+.5-G.player.x,t.y+.5-G.player.y);
  const natural=t=>t.inside&&G.world.obj[t.i]>=1&&G.world.obj[t.i]<=9&&G.world.ground[t.i]<7;
  function visitNearby(consider){
    const p=G.player;
    for(let y=Math.floor(p.y-REACH);y<=Math.floor(p.y+REACH);y++){
      for(let x=Math.floor(p.x-REACH);x<=Math.floor(p.x+REACH);x++){
        const t=G.cellTarget(x,y);
        if(t.inside&&t.near)consider(t);
      }
    }
  }
  function nearestMob(hostile){
    let best=null,range=ATTACK_REACH;
    for(const mob of G.mobs){
      if(mob.hp<=0||Boolean(G.MOBS[mob.key].damage)!==hostile)continue;
      const d=G.dist(G.player,mob);
      if(d<=range){best=mob;range=d;}
    }
    return best;
  }
  function mobTarget(mob){
    return {...G.cellTarget(Math.floor(mob.x),Math.floor(mob.y)),mob};
  }
  function facingCell(){
    const p=G.player,[dx,dy]=G.directions[p.facing];
    return G.cellTarget(Math.floor(p.x)+dx,Math.floor(p.y)+dy);
  }
  function chooseWork(){
    const enemy=nearestMob(true);
    if(enemy)return mobTarget(enemy);
    if(G.touchPick){
      const t=G.cellTarget(G.touchPick.x,G.touchPick.y);
      if(t.near&&natural(t)&&G.harvestTarget(t))return t;
    }
    const rabbit=nearestMob(false);
    if(rabbit)return mobTarget(rabbit);
    const p=G.player,[dx,dy]=G.directions[p.facing];
    let target=null,fallback=null,best=Infinity,blocked=Infinity;
    visitNearby(t=>{
      if(!natural(t))return;
      const d=distance(t);
      const score=d-.8*(dx*(t.x+.5-p.x)+dy*(t.y+.5-p.y))/(d||1);
      if(G.requirement(t)){
        if(score<blocked){blocked=score;fallback=t;}
      }else if(score<best){best=score;target=t;}
    });
    return target||fallback;
  }
  function workLock(){
    if(locked?.mob){
      if(locked.mob.hp>0&&G.mobs.includes(locked.mob)&&G.dist(G.player,locked.mob)<=ATTACK_REACH)
        return mobTarget(locked.mob);
    }else if(locked){
      const t=G.cellTarget(locked.x,locked.y);
      if(t.near&&natural(t))return t;
    }
    return chooseWork();
  }
  function interactable(t){
    if(!t.inside||!t.near)return false;
    const id=G.world.obj[t.i];
    return id===2?!(G.world.objData.get(t.i)?.ripeAt>G.clock):id>=14&&id<=18;
  }
  function useSelected(){
    clearPick();
    if(G.touchPick){
      const t=G.cellTarget(G.touchPick.x,G.touchPick.y);
      if(t.near){G.player.touchPlace=t;G.interact(t,G.C.TICK);return;}
    }
    const def=G.heldItem(),front=facingCell();
    if(def?.kind==='place'||def?.kind==='floor'){
      const x=Math.floor(G.player.x),y=Math.floor(G.player.y);
      let target=front,best=G.canPlace(front,def)?0:Infinity;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy)continue;
        const t=G.cellTarget(x+dx,y+dy),d=Math.hypot(t.x-front.x,t.y-front.y);
        if(d<best&&G.canPlace(t,def)){target=t;best=d;}
      }
      G.player.touchPlace=target;
      G.place(target,def);return;
    }
    let closest=null,best=Infinity;
    visitNearby(t=>{
      const d=distance(t);
      if(d<best&&interactable(t)){closest=t;best=d;}
    });
    if(closest)G.interact(closest,G.C.TICK);
    else if(def?.kind==='food'||def?.kind==='heal')G.useItem(def,G.C.TICK);
  }
  G.touchTarget=()=>{
    if(scene?.held)return G.pointTarget(scene.x,scene.y);
    if(working!==null&&locked)return locked;
    if(G.touchPick)return G.cellTarget(G.touchPick.x,G.touchPick.y);
    return G.cellTarget(-1,-1);
  };
  G.updateTouchActions=dt=>{
    clearPick();
    if(!active())return;
    if(scene?.held){G.workTarget(G.touchTarget(),dt);return;}
    if(working===null){G.player.mine=null;return;}
    locked=workLock();
    if(locked){G.workTarget(locked,dt);return;}
    G.player.mine=null;
    if(G.player.attackAt<=G.clock){G.player.attackAt=G.clock+.4;G.player.swingAt=G.clock;}
  };

  function moveStick(x,y){
    const dx=x-joystick.x,dy=y-joystick.y,d=Math.hypot(dx,dy),radius=32;
    const speed=d/radius<=.15?0:.3+.7*G.clamp((d/radius-.15)/.7,0,1);
    G.input.move={x:dx/(d||1)*speed,y:dy/(d||1)*speed};
    const scale=Math.min(1,radius/(d||1));
    thumb.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
  }
  function stopStick(){
    joystick=null;G.input.move=null;
    stick.style.left=stick.style.top=stick.style.bottom=thumb.style.transform='';
  }
  function stopWork(){
    working=null;locked=null;work.node.classList.remove('pressed');
  }
  function stopHold(){
    clearTimeout(scene?.timer);clearTimeout(bar?.timer);scene=bar=null;
  }
  G.cancelTouchGestures=()=>{
    stopStick();stopWork();stopHold();buttons.clear();G.cancelPackGesture?.();
    if(G.player)G.player.mine=null;
  };

  function rememberTouch(event){
    G.input.x=event.clientX;G.input.y=event.clientY;G.updateHand?.();
  }
  window.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch')return;
    G.setTouchMode(true);rememberTouch(event);
  },true);
  work.node.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||working!==null||!active())return;
    event.preventDefault();
    working=event.pointerId;G.input.serial++;clearPick();locked=chooseWork();
    work.node.classList.add('pressed');
  });
  canvas.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||!active())return;
    const x=event.clientX,y=event.clientY,id=event.pointerId;
    const {safe,slot,start,bottom}=G.touchLayout();
    event.preventDefault();
    const index=Math.floor((x-start)/slot);
    const slotY=bottom-slot-14-(index===G.player.selected?4:0);
    if(index>=0&&index<9&&y>=slotY-6&&y<=slotY+slot+6){
      if(bar)return;
      bar={id,x,y,index,timer:setTimeout(()=>{
        if(!active())return;
        G.select(bar.index);G.dropSelected();bar.dropped=true;
      },600)};
    }else if(x<safe.left+(G.view.width-safe.left-safe.right)*.4&&y>safe.top+(x<safe.left+232?184:90)&&y<bottom-slot-24){
      if(joystick)return;
      joystick={id,x,y};
      stick.style.left=x-56+'px';stick.style.top=y-56+'px';stick.style.bottom='auto';
      moveStick(x,y);
    }else if(!scene){
      if(y<=safe.top+90&&x<safe.left+218)return;
      scene={id,x,y,startX:x,startY:y,started:performance.now(),timer:setTimeout(()=>{
        if(!active())return;
        scene.held=true;G.input.serial++;
      },250)};
    }
  });
  window.addEventListener('pointermove',event=>{
    if(event.pointerType!=='touch'||!G.touchMode)return;
    const x=event.clientX,y=event.clientY,id=event.pointerId;
    if(joystick?.id===id)moveStick(x,y);
    if(scene?.id===id){scene.x=x;scene.y=y;scene.moved||=Math.hypot(x-scene.startX,y-scene.startY)>=12;}
    if(bar?.id===id&&Math.hypot(x-bar.x,y-bar.y)>=12){clearTimeout(bar.timer);bar=null;}
    if(G.panels.mode==='inventory')rememberTouch(event);
  });
  function release(event){
    if(event.pointerType!=='touch')return;
    const id=event.pointerId,x=event.clientX,y=event.clientY,up=event.type==='pointerup'&&active();
    const button=buttons.get(id);
    buttons.delete(id);
    if(up&&button?.node.contains(document.elementFromPoint(x,y)))button.action();
    if(joystick?.id===id)stopStick();
    if(working===id){stopWork();if(!scene?.held&&G.player)G.player.mine=null;}
    if(bar?.id===id){
      clearTimeout(bar.timer);
      if(up&&!bar.dropped&&Math.hypot(x-bar.x,y-bar.y)<12)G.select(bar.index);
      bar=null;
    }
    if(scene?.id===id){
      clearTimeout(scene.timer);
      if(up&&!scene.held&&!scene.moved&&performance.now()-scene.started<250&&Math.hypot(x-scene.startX,y-scene.startY)<12){
        const t=G.pointTarget(x,y);
        if(t.inside){
          const ground=G.world.ground[t.i];
          G.touchPick={x:t.x,y:t.y,until:G.clock+8,object:G.world.obj[t.i],floor:ground>=7?ground:0};
          if(interactable(t))G.interact(t,G.C.TICK);
        }
      }
      if(scene?.held&&G.player)G.player.mine=null;
      scene=null;
    }
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  window.addEventListener('blur',()=>{if(G.touchMode)G.cancelTouchGestures();});
  document.addEventListener('gesturestart',event=>{
    if(G.touchMode&&!(event.target instanceof HTMLInputElement))event.preventDefault();
  },{passive:false});
  G.pauseTouchOnBackground=()=>{
    if(!G.touchMode||G.titleMode||!G.player)return;
    G.cancelTouchGestures();
    if(!G.dead&&G.panels.mode!=='pause')G.openPause();
  };
  window.addEventListener('pagehide',()=>{
    if(G.touchMode){G.saveGame();G.pauseTouchOnBackground();}
  });
  G.resizeGame();
})();
