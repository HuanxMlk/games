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
    const caption=document.createElement('span');
    caption.textContent=label;node.replaceChildren(icon,caption);ui.append(node);
    return {node,icon,caption};
  }
  const action=control('action','——'),item=control('item','放下',useSelected);
  const pack=control('pack','背包',()=>G.openInventory());
  const pause=control('pause','暂停',()=>G.openPause());
  const roll=control('roll','翻滚',()=>{
    const t=G.touchOrder?.target;
    let move=G.input.move;
    if(!move&&t){const [x,y]=G.combatDirection(t.mob?.x??t.x+.5,t.mob?.y??t.y+.5);move={x,y};}
    G.startRoll(move);
  });
  const shield=control('shield','举盾');
  roll.icon.textContent='↝';shield.icon.textContent='◈';
  let guardPointer=null;
  shield.node.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||!active()||guardPointer!==null)return;
    event.preventDefault();guardPointer=event.pointerId;G.touchGuard=true;
    G.setGuard(true);
  });
  const mini=tapButton('',()=>G.openMap(),'touch-minimap');
  mini.setAttribute('aria-label','打开大地图');ui.append(mini);
  pause.icon.textContent='⏸';
  document.body.append(probe,ui,portrait);

  let joystick=null,working=null,scene=null,bar=null,locked=null;
  let nextBerryAt=0;
  const {REACH}=G.C;
  const actionLabels={tree:'砍树',tallgrass:'割草',pebbles:'捡石子',stone:'挖石头',
    coal_ore:'挖煤',iron_ore:'挖铁',gold_ore:'挖金',crystal_ore:'挖星晶',driftwood:'拾漂流木',
    flower:'采野花',wild_hive:'采蜂巢',wreck:'拆残骸',urn:'打陶罐',meteor:'挖陨星',ash_tree:'砍焦木',bottle:'捡漂流瓶'};
  const itemLabels={food:'吃',heal:'包扎',place:'放下',floor:'放下',throwable:'投掷',upgrade:'使用',readable:'阅读',boat:'放船',potion:'饮用'};
  const {bush,campfire,bedroll,bag}=G.objectId;
  const HOLD_MS=300;
  G.touchOrder=null;
  G.touchFeedback=null;
  const coarse=matchMedia('(hover: none) and (pointer: coarse)');
  G.touchMode=coarse.matches;
  const active=()=>G.player&&!G.titleMode&&!G.dead&&!G.panels.mode&&!G.touchPortrait&&!G.paused&&!G.sleepUntil&&!G.regionTransition;

  G.attachTouchLayout({ui,probe,portrait,mini,pause:pause.node,pack:pack.node});
  G.setTouchMode=enabled=>{
    if(enabled===G.touchMode)return;
    G.touchMode=enabled;
    document.documentElement.classList.toggle('touch-mode',enabled);
    G.input.left=G.input.tapLeft=G.input.right=false;G.input.wheel=0;
    if(enabled){G.input.keys.clear();G.input.press.clear();}
    else G.cancelTouchGestures();
    G.resizeGame();
    G.refreshControlMode?.();G.refreshSettingsLayout?.();
    G.syncTouchUI();
  };
  document.documentElement.classList.toggle('touch-mode',G.touchMode);

  function setIcon(control,id){
    if(control.icon.dataset.icon===id)return;
    control.icon.dataset.icon=id;
    control.icon.style.backgroundImage='url('+G.sprites.icons[id]+')';
  }
  setIcon(pack,'chest');
  function setLabel(control,label){
    if(control.caption.textContent!==label)control.caption.textContent=label;
  }
  const hostile=mob=>Boolean(mob&&G.MOBS[mob.key].damage);
  const canHoldPlace=def=>def?.kind==='place'||def?.kind==='floor';
  const canHoldUse=def=>def?.kind==='food'||def?.kind==='heal'||def?.kind==='upgrade'||def?.kind==='readable'||def?.kind==='potion';
  const objectAt=t=>G.world.obj[t.i];
  const actionLabel=t=>{
    const farm=G.farmHint(t);
    return G.tileWork(t)||(['收获','浇水','装水'].includes(farm)?farm:'')||actionLabels[G.OBJECTS[objectAt(t)]?.key];
  };
  const berryBush=t=>[bush,G.objectId.snowberry].includes(objectAt(t));
  const ripeBush=t=>berryBush(t)&&(G.world.objData.get(t.i)?.ripeAt??0)<=G.worldTime;
  const natural=t=>t.inside&&(Boolean(actionLabel(t))||ripeBush(t));
  const cellDistance=t=>Math.hypot(t.x+.5-G.player.x,t.y+.5-G.player.y);

  G.syncTouchUI=()=>{
    const visible=G.touchMode&&active();
    if(!visible&&!ui.hidden)G.cancelTouchGestures();
    ui.hidden=!visible;
    G.touchActionTarget=null;
    if(!visible)return;
    const def=G.heldItem(),tool=def?.tool?.type,p=G.player;
    shield.node.hidden=!G.ITEMS[p.equip.off?.id]?.block;
    shield.node.classList.toggle('pressed',!!p.guarding);
    roll.node.hidden=!!p.boat;
    roll.node.disabled=!!p.roll||G.clock<p.rollAt;
    if(p.fishing){
      setLabel(action,p.fishing.stage==='game'?'点！':p.fishing.stage==='bite'?'咬钩！':'收杆');
      setIcon(action,p.fishing.rod);action.node.classList.toggle('danger',p.fishing.stage==='bite');
      action.node.classList.remove('idle');item.node.hidden=true;return;
    }
    const enemy=nearestMob(true);
    const target=G.touchActionTarget=working===null?chooseAction(enemy):actionLock(enemy);
    const picking=target&&!target.mob&&ripeBush(target);
    const toolIcon=(target?.care||target?.mob?tool:target&&['pick','axe','shovel','hoe'].includes(tool))?def.id:'hand';
    setLabel(action,target?.care?'剪毛':target?.mob?(def?.ranged?(def.ranged.mp?'施法':'射击'):'攻击'):picking?(objectAt(target)===bush?'摘浆果':'摘雪莓'):target?actionLabel(target):'——');
    setIcon(action,picking?(objectAt(target)===bush?'berry':'snowberry'):toolIcon);
    action.node.classList.toggle('danger',Boolean(enemy));
    action.node.classList.toggle('idle',!target);
    const itemText=def?.throwable?'投掷':def?.ranged?.healing?'施法':def?.kind==='core'?'嵌入':def?.id==='keeper_lamp'?'点灯':itemLabels[def?.kind];
    item.node.hidden=!itemText;
    if(!item.node.hidden){
      setLabel(item,itemText);
      setIcon(item,def.id);
    }
  };

  function nearestMob(wantHostile){
    const ranged=G.heldItem()?.ranged;
    if(ranged&&!wantHostile)return null;
    let best=null,range=(ranged?9:G.meleeReach())+G.settings.aimRange;
    for(const mob of G.mobs){
      if(mob.hp<=0||hostile(mob)!==wantHostile)continue;
      const d=G.dist(G.player,mob);
      if(d<=range){best=mob;range=d;}
    }
    return best;
  }
  function chooseAction(enemy){
    if(enemy)return {mob:enemy};
    const def=G.heldItem(),rabbit=nearestMob(false);
    const wool=def?.id==='shears'&&G.animals.find(m=>G.dist(G.player,m)<=2&&G.animalHint(m,def)==='剪毛');
    if(wool)return {mob:wool,care:true};
    const p=G.player,[dx,dy]=G.directions[p.facing];
    let target=null,fallback=null,best=Infinity,blocked=Infinity;
    for(let y=Math.floor(p.y-REACH);y<=Math.floor(p.y+REACH);y++){
      for(let x=Math.floor(p.x-REACH);x<=Math.floor(p.x+REACH);x++){
        const t=G.cellTarget(x,y);
        if(!t.near||!natural(t))continue;
        const d=cellDistance(t);
        const action=actionLabel(t),priority=action==='翻地'||action==='浇水'?40:action==='装水'?G.player.inv[G.player.selected]?.dur?5:40:action==='收获'?30:action==='挖宝'?35:action==='挖'?24:ripeBush(t)?0:10;
        const score=d-priority-.8*(dx*(x+.5-p.x)+dy*(y+.5-p.y))/(d||1);
        if(G.requirement(t)){
          if(score<blocked){blocked=score;fallback=t;}
        }else if(score<best){best=score;target=t;}
      }
    }
    return target||(rabbit?{mob:rabbit}:fallback);
  }
  function live(mob){return mob.tame?G.animals.includes(mob):mob.hp>0&&(G.mobs.includes(mob)||mob.parent?.parts?.includes(mob)&&G.mobs.includes(mob.parent));}
  function actionLock(enemy){
    if(enemy&&!hostile(locked?.mob))return {mob:enemy};
    if(locked?.mob){
      if(locked.care&&G.animalHint(locked.mob)==='剪毛')return locked;
      if(live(locked.mob)&&G.dist(G.player,locked.mob)<=(G.heldItem()?.ranged?9:G.meleeReach())+G.settings.aimRange)return locked;
    }else if(locked){
      const t=G.cellTarget(locked.x,locked.y);
      if(t.near&&natural(t)&&objectAt(t)===locked.object)return t;
    }
    return chooseAction(enemy);
  }
  function lockAction(target){
    locked=target&&!target.mob?{...target,object:objectAt(target)}:target;
  }

  function feedback(t,message){
    G.touchFeedback={x:t.mob?.x??t.x+.5,y:t.mob?.y??t.y+.5,message,until:G.clock+1.5};
  }
  function useSelected(){
    const def=G.heldItem();
    if(canHoldUse(def)){G.useItem(def);return;}
    if(def?.kind==='boat'){
      const p=G.player,x=p.x|0,y=p.y|0;
      for(const [dx,dy] of G.directions){
        const t=G.cellTarget(x+dx,y+dy);
        if(G.boatHint(t,def)){G.boatAction(t);return;}
      }
      G.note('在岸边点水面放船');return;
    }
    if(def?.ranged?.healing){G.shoot(G.player.x,G.player.y);return;}
    if(def?.throwable){
      const p=G.player,t=G.touchActionTarget,m=t?.mob;
      const [dx,dy]=G.directions[p.facing];
      G.throwHeld(m?.x??(t?t.x+.5:p.x+dx*4),m?.y??(t?t.y+.5:p.y+dy*4));return;
    }
    if(def?.kind==='core'||def?.id==='keeper_lamp'){
      const p=G.player,r=(G.C.REACH+1)|0,target=def.kind==='core'?G.objectId.star_pillar:G.objectId.altar;
      let near,best=Infinity;
      for(let y=(p.y|0)-r;y<=(p.y|0)+r;y++)for(let x=(p.x|0)-r;x<=(p.x|0)+r;x++){
        const t=G.cellTarget(x,y),d=cellDistance(t);
        if(t.near&&t.inside&&objectAt(t)===target&&d<best){near=t;best=d;}
      }
      if(near)G.interact(near,0);
      return;
    }
    if(!canHoldPlace(def))return;
    const p=G.player,[fx,fy]=G.directions[p.facing],x=Math.floor(p.x),y=Math.floor(p.y);
    const front=G.cellTarget(x+fx,y+fy);
    let target=front,best=G.canPlace(front,def)?0:Infinity;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy)continue;
      const t=G.cellTarget(x+dx,y+dy),d=Math.hypot(dx-fx,dy-fy);
      if(d<best&&G.canPlace(t,def)){target=t;best=d;}
    }
    if(best===Infinity){feedback(front,'这里不能放');return;}
    G.place(target,def);
  }

  function point(screenX,screenY){
    const {left,top,tile}=G.view;
    const x=(screenX+left)/tile,y=(screenY+top)/tile;
    let mob=null,range=.6;
    for(const candidate of [...G.combatTargets(),...G.animals]){
      if(!candidate.tame&&candidate.hp<=0)continue;
      const d=Math.hypot(x-candidate.x,y-candidate.y);
      if(d<=range){mob=candidate;range=d;}
    }
    return mob?{mob}:G.cellTarget(Math.floor(x),Math.floor(y));
  }
  function cancelOrder(){
    if(G.touchOrder){
      G.touchOrder=null;
      if(G.player)G.player.mine=null;
    }
    if(!joystick?.moving)G.input.move=null;
  }
  function startOrder(kind,t,itemId=null){
    cancelOrder();
    G.input.serial++;
    G.touchOrder={kind,target:t,object:t.mob?null:objectAt(t),itemId,
      floor:kind==='harvest'&&!t.mob&&!objectAt(t)?G.world.ground[t.i]:null,
      stalledFor:0,progress:0};
  }
  function issueTap(screenX,screenY){
    cancelOrder();G.touchFeedback=null;
    if(joystick?.moving)return;
    if(G.fishAct())return;
    const tip=G.tipRect;
    if(tip&&screenX>=tip.x&&screenX<=tip.x+tip.w&&screenY>=tip.y&&screenY<=tip.y+tip.h){G.activeTip=null;return;}
    if(G.questAtPoint(screenX,screenY)){G.openQuest();return;}
    const t=point(screenX,screenY),held=G.heldItem();
    if(t.mob&&G.animalHint(t.mob,held)){startOrder('animal',t,held.id);return;}
    if(t.mob?.tame){feedback(t,'拿饲料来喂食');return;}
    if(G.catchFirefly(t))return;
    if(G.fishingWater(t,held)){startOrder('fish',t,held.id);return;}
    if(G.boatHint(t,held)){startOrder('boat',t);return;}
    if(held?.throwable&&(t.mob||t.inside)){startOrder('throw',t,held.id);return;}
    if(t.mob){startOrder(held?.ranged?'shot':'attack',t,held?.ranged?held.id:null);return;}
    if(!t.inside)return;
    const p=G.player,def=G.heldItem(),id=objectAt(t);
    const {left,top,tile}=G.view;
    if(canHoldUse(def)&&Math.hypot((screenX+left)/tile-p.x,(screenY+top)/tile-p.y)<=.5){
      G.useItem(def);return;
    }
    if(G.altarHint(t)||G.farmHint(t,def)||G.buildingHint(t,def)){
      startOrder('interact',t);
    }else if(actionLabel(t)){
      const message=G.requirement(t);
      if(message)feedback(t,message);
      else startOrder('harvest',t);
    }else if(id===bush){
      if(G.world.objData.get(t.i)?.ripeAt>G.worldTime)feedback(t,'浆果还没成熟');
      else startOrder('interact',t);
    }else if(id>=campfire&&id<=bedroll){
      startOrder('interact',t);
    }else if(!id&&canHoldPlace(def)){
      if(G.canPlace({...t,near:true},def))startOrder('place',t,def.id);
      else feedback(t,'这里不能放');
    }else if(!id||id===bag){
      startOrder('walk',t);
    }else{
      feedback(t,canHoldPlace(def)?'这里不能放':'长按可以拆除');
    }
  }

  function aimHold(){
    if(joystick?.moving)return;
    const t=point(scene.x,scene.y),previous=scene.target;
    const identity=t.mob||[t.i,objectAt(t),G.world.ground[t.i]].join(':');
    if(previous===identity)return;
    scene.target=identity;
    cancelOrder();G.touchFeedback=null;
    if(G.absorbingPillar(t)){startOrder('absorb',t);return;}
    if(t.mob){startOrder(G.heldItem()?.ranged?'shot':'attack',t,G.heldItem()?.ranged?G.heldItem().id:null);return;}
    if(!t.mob&&G.boatAt(t.x+.5,t.y+.5)&&!G.player.boat){startOrder('boatRecover',t);return;}
    if(!G.harvestTarget(t)&&!G.tileWork(t))return;
    const message=G.requirement(t);
    if(message)feedback(t,message);
    else startOrder('harvest',t);
  }
  function currentOrderTarget(order){
    if(order.kind==='pickup'){
      if(G.clock>=order.until)return null;
      let closest=null,best=Infinity;
      for(const drop of order.drops){
        if(!G.drops.includes(drop))continue;
        const distance=G.dist(G.player,drop);
        if(distance<best){closest=drop;best=distance;}
      }
      return closest?{drop:closest}:null;
    }
    const t=order.target;
    if(order.itemId&&G.heldItem()?.id!==order.itemId)return null;
    if(t.mob)return live(t.mob)&&G.dist(G.player,t.mob)<=(order.kind==='attack'?10:32)?t:null;
    if(objectAt(t)!==order.object||(order.floor!==null&&G.world.ground[t.i]!==order.floor))return null;
    if((order.kind==='place'||order.kind==='line')&&G.heldItem()?.id!==order.itemId)return null;
    return G.cellTarget(t.x,t.y);
  }
  function orderMotion(order,t){
    const p=G.player;
    const entity=t.mob??t.drop;
    const dx=(entity?.x??t.x+.5)-p.x,dy=(entity?.y??t.y+.5)-p.y;
    const distance=Math.hypot(dx,dy);
    const walkToPoint=order.kind==='walk'||order.kind==='pickup';
    const reach=walkToPoint?(G.world.ground[G.index(p.x|0,p.y|0)]===G.groundId.ice?.8:.3):order.kind==='shot'?9.7:order.kind==='throw'?G.throwRange-.1:order.kind==='fish'?4.8:['boat','boatRecover'].includes(order.kind)?1.4:
      (t.mob?G.meleeReach():REACH)-.3;
    return {x:dx/(distance||1),y:dy/(distance||1),moving:distance>reach};
  }
  G.prepareTouchMove=()=>{
    const order=G.touchOrder;
    if(!active()){cancelOrder();return;}
    if(!order||joystick?.moving)return;
    const t=currentOrderTarget(order);
    if(!t){cancelOrder();return;}
    const {x,y,moving}=orderMotion(order,t);
    G.input.move=moving?{x,y}:null;
  };
  function advanceOrder(dt,oldX,oldY){
    const order=G.touchOrder,t=currentOrderTarget(order);
    if(!t){cancelOrder();return;}
    const motion=orderMotion(order,t),p=G.player;
    if(order.kind==='pickup'&&order.drop!==t.drop){
      order.drop=t.drop;order.progress=order.stalledFor=0;
    }
    if(motion.moving){
      p.mine=null;
      order.progress+=(p.x-oldX)*motion.x+(p.y-oldY)*motion.y;
      order.stalledFor+=dt;
      if(order.progress>=.05){order.progress=0;order.stalledFor=0;}
      if(order.stalledFor+1e-8>=.6){
        if(order.kind!=='pickup')feedback(t,'走不过去');
        cancelOrder();
      }
      return;
    }
    order.progress=order.stalledFor=0;
    if(order.kind==='absorb'){
      if(!scene?.held||!G.breakAbsorption(t,dt)||!G.absorbingPillar(t))cancelOrder();
      return;
    }
    if(order.kind==='pickup')return;
    if(order.kind==='shot'){
      if(G.chargeShot(t,true,true)||!G.heldItem()?.ranged)cancelOrder();
      else if(G.heldItem().ranged.ammo&&G.ammoFor(G.heldItem())<0&&G.player.ammoNote>G.clock)cancelOrder();
      else if(G.heldItem().ranged.mp&&G.player.mana<G.heldItem().ranged.mp&&G.player.ammoNote>G.clock)cancelOrder();
      return;
    }
    if(order.kind==='boatRecover'){
      if(!G.recoverBoat(G.boatAt(t.x+.5,t.y+.5),dt))cancelOrder();return;
    }
    if(order.kind==='boat'){G.boatAction(t);cancelOrder();return;}
    if(order.kind==='animal'){
      G.animalInteract(t.mob);cancelOrder();return;
    }
    if(order.kind==='fish'){
      G.startFishing(t);cancelOrder();return;
    }
    if(order.kind==='throw'){
      G.throwHeld(t.mob?.x??t.x+.5,t.mob?.y??t.y+.5);cancelOrder();return;
    }
    if(order.kind==='harvest'||order.kind==='attack'){
      const message=G.requirement(t);
      if(message){feedback(t,message);cancelOrder();return;}
      const collect=order.kind==='harvest'&&!scene?.held;
      const firstDrop=G.drops.length;
      const land=!!G.tileWork(t);
      G.workTarget(t,dt);
      if(!currentOrderTarget(order)||land&&!p.mine){
        cancelOrder();
        if(collect){
          const drops=G.drops.slice(firstDrop).filter(d=>Math.hypot(d.x-t.x-.5,d.y-t.y-.5)<=2.5);
          if(drops.length)G.touchOrder={kind:'pickup',drops,until:G.clock+3,stalledFor:0,progress:0};
        }
      }
      return;
    }
    if(order.kind==='line'){
      const def=G.heldItem();
      if(G.canPlace(t,def))G.place(t,def);
      if(G.panels.mode)cancelOrder();
      else continueLine(order.line,order.itemId);
      return;
    }
    cancelOrder();
    if(order.kind==='interact'){
      const first=G.drops.length;
      G.interact(t,dt);
      const drops=G.drops.slice(first);
      if(drops.length)G.touchOrder={kind:'pickup',drops,until:G.clock+3,stalledFor:0,progress:0};
    }
    if(order.kind==='place'){
      const def=G.heldItem();
      if(G.canPlace(t,def))G.place(t,def);
      else feedback(t,'这里不能放');
    }
  }
  function continueLine(line,itemId){
    const def=G.heldItem();
    if(def?.id===itemId){
      while(line.length){
        const t=line.shift();
        if(!G.canPlace({...t,near:true},def))continue;
        startOrder('line',t,itemId);G.touchOrder.line=line;return;
      }
    }
    cancelOrder();
  }
  function previewLine(){
    const tip=point(scene.x,scene.y);
    if(!tip.mob)G.touchBuildLine=G.snapBuildLine(scene.origin,tip);
  }
  function runAction(dt){
    lockAction(actionLock(nearestMob(true)));
    if(locked){
      if(locked.care){if(dt===0)G.animalInteract(locked.mob);return;}
      if(G.heldItem()?.ranged){if(locked.mob)G.chargeShot(locked,true,true);return;}
      if(!locked.mob&&G.farmHint(locked)&&!G.tileWork(locked)){
        if(G.clock>=nextBerryAt){G.farmInteract(locked);nextBerryAt=G.clock+.5;}
        return;
      }
      if(!locked.mob&&berryBush(locked)){
        G.player.mine=null;
        if(G.clock+1e-8>=nextBerryAt){G.interact(locked,dt);nextBerryAt=G.clock+.4;}
        return;
      }
      const message=G.requirement(locked);
      if(message&&dt===0)feedback(locked,message);
      G.workTarget(locked,dt);return;
    }
    G.player.mine=null;
    if(G.player.attackAt<=G.clock){G.player.attackAt=G.clock+.4;G.player.swingAt=G.clock;}
  }
  G.updateTouchActions=(dt,oldX,oldY)=>{
    if(!active())return;
    if(working!==null){runAction(dt);return;}
    if(G.touchOrder){advanceOrder(dt,oldX,oldY);return;}
    G.player.mine=null;
  };

  function moveStick(x,y){
    const dx=x-joystick.x,dy=y-joystick.y,d=Math.hypot(dx,dy),radius=G.touchLayout().stickSize*.29;
    const speed=d/radius<=.15?0:.3+.7*G.clamp((d/radius-.15)/.7,0,1);
    joystick.moving=Boolean(speed);
    if(speed){cancelOrder();stopScene();}
    if(speed||!G.touchOrder)G.input.move={x:dx/(d||1)*speed,y:dy/(d||1)*speed};
    const scale=Math.min(1,radius/(d||1));
    thumb.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
  }
  function stopStick(){
    joystick=null;G.input.move=null;
    thumb.style.transform='';
  }
  function stopWork(){
    working=null;locked=null;nextBerryAt=0;if(G.player)G.player.charge=null;action.node.classList.remove('pressed');
  }
  function stopScene(){
    clearTimeout(scene?.timer);scene=null;G.touchBuildLine=null;
  }
  G.cancelTouchGestures=()=>{
    stopStick();stopWork();stopScene();cancelOrder();guardPointer=null;G.touchGuard=false;G.touchFeedback=null;
    clearTimeout(bar?.timer);bar=null;buttons.clear();G.cancelPackGesture?.();
    if(G.player)G.player.mine=null;
  };

  function rememberTouch(event){
    G.input.x=event.clientX;G.input.y=event.clientY;G.updateHand?.();
  }
  window.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch')return;
    G.setTouchMode(true);rememberTouch(event);
  },true);
  action.node.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||working!==null||!active())return;
    event.preventDefault();
    if(G.fishAct())return;
    cancelOrder();stopScene();G.touchFeedback=null;
    working=event.pointerId;G.input.serial++;lockAction(chooseAction(nearestMob(true)));
    action.node.classList.add('pressed');runAction(0);
  });
  canvas.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||!active())return;
    const x=event.clientX,y=event.clientY,id=event.pointerId;
    if(G.statusAtPoint?.(x,y,true)){event.preventDefault();return;}
    const {slot,start,bottom,stickX,stickY,stickSize}=G.touchLayout();
    event.preventDefault();
    const index=Math.floor((x-start)/slot);
    const slotY=bottom-slot-14-(index===G.player.selected%9?4:0);
    if(index>=0&&index<9&&y>=slotY-6&&y<=slotY+slot+6){
      if(bar)return;
      bar={id,x,y,index,timer:setTimeout(()=>{
        if(!active())return;
        G.select(bar.index);G.dropSelected();bar.dropped=true;
      },600)};
    }else if(Math.hypot(x-stickX,y-stickY)<=stickSize/2+18){
      if(joystick)return;
      joystick={id,x:stickX,y:stickY};
      moveStick(x,y);
    }else if(!scene&&working===null){
      const origin=point(x,y);
      scene={id,x,y,origin,startX:x,startY:y,started:performance.now(),timer:setTimeout(()=>{
        if(!active())return;
        const def=G.heldItem();
        scene.held=true;cancelOrder();
        if(!origin.mob&&origin.inside&&!objectAt(origin)&&canHoldPlace(def)){
          scene.drawing=def.id;previewLine();
        }else aimHold();
      },HOLD_MS)};
    }
  });
  window.addEventListener('pointermove',event=>{
    if(event.pointerType!=='touch'||!G.touchMode)return;
    const x=event.clientX,y=event.clientY,id=event.pointerId;
    if(joystick?.id===id)moveStick(x,y);
    if(scene?.id===id){
      scene.x=x;scene.y=y;scene.moved||=Math.hypot(x-scene.startX,y-scene.startY)>=12;
      if(G.player.fishing)return;
      if(scene.drawing)previewLine();
      else if(scene.held)aimHold();
    }
    if(bar?.id===id&&Math.hypot(x-bar.x,y-bar.y)>=12){
      clearTimeout(bar.timer);
      const dx=x-bar.x,dy=y-bar.y;
      if(!bar.dropped&&Math.abs(dx)>25&&Math.abs(dx)>Math.abs(dy)){G.toggleHotbar();bar.dropped=true;}
    }
    if(G.panels.mode==='inventory')rememberTouch(event);
  });
  function release(event){
    if(event.pointerType!=='touch')return;
    const id=event.pointerId,x=event.clientX,y=event.clientY,up=event.type==='pointerup'&&active();
    const button=buttons.get(id);
    if(guardPointer===id){guardPointer=null;G.touchGuard=false;G.setGuard(false);}
    buttons.delete(id);
    if(up&&button?.node.contains(document.elementFromPoint(x,y)))button.action();
    if(joystick?.id===id)stopStick();
    if(working===id){stopWork();G.player.mine=null;}
    if(bar?.id===id){
      clearTimeout(bar.timer);
      if(up&&!bar.dropped&&Math.hypot(x-bar.x,y-bar.y)<12)G.select(bar.index);
      bar=null;
    }
    if(scene?.id===id){
      if(up&&scene.drawing&&G.touchBuildLine)continueLine([...G.touchBuildLine],scene.drawing);
      else if(scene.held)cancelOrder();
      else if(up&&!scene.moved&&performance.now()-scene.started<250&&Math.hypot(x-scene.startX,y-scene.startY)<12)issueTap(x,y);
      stopScene();
    }
  }
  G.drawTouchHold=ctx=>{
    if(!active()||!scene||scene.drawing)return;
    const {safe}=G.touchLayout(),elapsed=performance.now()-scene.started;
    const progress=scene.held?1:G.clamp(elapsed/HOLD_MS,0,1);
    const x=G.clamp(scene.x+22,safe.left+13,G.view.width-safe.right-13);
    const y=G.clamp(scene.y-22,safe.top+13,G.view.height-safe.bottom-13);
    ctx.lineWidth=3;ctx.strokeStyle='#1d2433d9';
    ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#ffd24d';
    ctx.beginPath();ctx.arc(x,y,11,-Math.PI/2,(2*progress-.5)*Math.PI);ctx.stroke();
  };
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  window.addEventListener('blur',()=>{if(G.touchMode)G.cancelTouchGestures();});
  document.addEventListener('gesturestart',event=>{
    if(G.touchMode&&!(event.target instanceof HTMLElement&&event.target.matches('input,textarea,select')))event.preventDefault();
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
