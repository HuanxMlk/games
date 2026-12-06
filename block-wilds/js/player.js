(() => {
  const C=G.C;
  G.makePlayer=([x,y])=>({x,y,radius:C.PLAYER_RADIUS,hp:20,maxHp:20,food:20,mana:0,maxMana:0,heat:0,status:Object.create(null),coins:0,respawn:{region:G.currentRegion,x,y},
    facing:0,distance:0,walking:false,selected:0,inv:Array(C.INV_SIZE).fill(null),equip:{head:null,body:null,acc1:null,acc2:null,off:null},hotbarRow:0,
    seen:new Set(),placed:new Set(),crafted:new Set(),collected:{},tutorial:0,
    stats:{playTime:0,deaths:0},mine:null,attackAt:0,swingAt:-10,invUntil:0,foodDebt:0,regen:0,starve:0});
  G.target=()=>G.pointTarget(G.input.x,G.input.y);
  G.cellTarget=(x,y)=>({x,y,i:G.index(x,y),inside:G.inside(x,y),
    near:Math.hypot(x+.5-G.player.x,y+.5-G.player.y)<=C.REACH});
  G.pointTarget=(screenX,screenY)=>{
    const {left,top,tile}=G.view,x=(screenX+left)/tile,y=(screenY+top)/tile;
    const t=G.cellTarget(Math.floor(x),Math.floor(y));
    t.mob=[...G.combatTargets(),...G.animals].find(m=>(m.tame||m.hp>0)&&Math.hypot(x-m.x,y-m.y)<=m.radius+.12);
    return t;
  };
  G.updatePlayer=dt=>{
    const p=G.player,input=G.input;
    if(G.blockPlayer||G.dead||G.sleepUntil){p.mine=p.charge=null;p.guarding=false;p.walking=false;return;}
    const isDown=(...keys)=>keys.some(k=>input.keys.has(k));
    if(G.touchMode)G.prepareTouchMove();
    const move=G.touchMode?input.move:null;
    let dx=move?.x??(+isDown('KeyD','ArrowRight')-isDown('KeyA','ArrowLeft'));
    let dy=move?.y??(+isDown('KeyS','ArrowDown')-isDown('KeyW','ArrowUp'));
    if(G.updateCombat(dt,dx,dy)){p.walking=false;return;}
    const movement=G.statusMove(p);
    const here=G.index(Math.floor(p.x),Math.floor(p.y)),tile=G.world.ground[here];
    const set=G.armorSet(),wet=G.isWet(p);
    const terrain=set==='coral'&&wet?1:G.world.obj[here]===G.objectId.lilypad?.8:G.GROUNDS[tile]?.speed??(tile===1?.5:1);
    const speed=C.PLAYER_SPEED*terrain*G.coldSpeed()*(p.bandage?.4:1)*(p.guarding?.5:1)*movement*(G.WEATHER[G.weather.key].move??1)*
      (set==='leather'?1.05:1)*(G.hasAccessory('wind_feather')?1.1:1);
    const oldX=p.x,oldY=p.y;
    if(p.boat)G.moveBoat(dx,dy,dt);
    else if(tile===G.groundId.ice)G.iceStep(p,dx,dy,speed,dt);
    else if(dx||dy){
      p.seated=null;
      const len=move?1:Math.hypot(dx,dy);
      G.move(p,dx/len*speed*dt,dy/len*speed*dt,C.PLAYER_RADIUS,'player');
    }
    if(tile!==G.groundId.ice)p.iceV=null;
    const moved=Math.hypot(p.x-oldX,p.y-oldY);
    p.walking=moved>0;p.distance+=moved;G.walkPrint(tile,p.x,p.y,p.x-oldX,p.y-oldY,moved);
    const viewingMap=G.panels.mode==='map';
    if(!G.touchMode&&!viewingMap&&G.clock-input.mouseAt<1){
      dx=(input.x+G.view.left)/G.view.tile-p.x;dy=(input.y+G.view.top)/G.view.tile-p.y;
    }
    if(dx||dy){const length=Math.hypot(dx,dy);G.faceDirection(dx/length,dy/length);}
    if(viewingMap||!movement)p.mine=null;
    else if(G.touchMode)G.updateTouchActions(dt,oldX,oldY);
    else G.playerActions?.(dt);
  };
})();

(() => {
  const speed=[1,2,3,4.5,7,9];
  const held=G.heldItem=()=>G.ITEMS[G.player.inv[G.player.selected]?.id];
  const harvest=G.harvestTarget=target=>{
    if(!target.inside)return null;
    const id=G.world.obj[target.i];
    if(G.world.objData.get(target.i)?.fixed)return null;
    if(id)return G.OBJECTS[id].hardness?G.OBJECTS[id]:null;
    const floor=G.GROUNDS[G.world.ground[target.i]]?.key;
    return G.ITEMS[floor]?.kind==='floor'?{key:floor,hardness:.8,tier:0,drops:[[floor,1]],color:G.ITEMS[floor].color,floor:true}:null;
  };
  G.requirement=t=>{
    const o=harvest(t),tool=held()?.tool;
    if(o?.tier&&(tool?.type!==o.tool||tool.tier<o.tier)){
      const name=G.toolNames[o.tool];
      return '需要'+G.tierNames[o.tier]+name+'或更好的'+name;
    }
    return '';
  };
  function mine(t,dt){
    const p=G.player,o=harvest(t);
    if(!o||!t.near||G.requirement(t)){p.mine=null;return;}
    const key=t.i+':'+o.key+':'+p.selected+':'+(held()?.id||'')+':'+G.input.serial;
    if(p.mine?.key!==key)p.mine={key,i:t.i,progress:0,elapsed:0,nextHit:.25};
    const m=p.mine,tool=held()?.tool,matchingTool=tool&&tool.type===o.tool;
    m.elapsed+=dt;
    m.progress+=dt*(matchingTool?speed[tool.tier]:1)/o.hardness;
    if(m.elapsed>=m.nextHit){
      m.nextHit+=.25;G.sound('hit');G.burst?.(t.x+.5,t.y+.5,o.color,3);
    }
    if(m.progress+1e-8<1)return;
    const state=G.world.objData.get(t.i);
    const x=t.x+.5,y=t.y+.5;
    G.rollDrops(state?.item&&G.ITEMS[state.item]?[[state.item,1]]:o.drops,x,y);
    if(o.key==='tallgrass'&&G.world.ground[t.i]===G.groundId.meadow&&Math.random()<.06)
      G.drop(G.stack('carrot'),x,y);
    if(o.key==='wild_hive'&&G.difficultyRules().night){
      G.sound('bees');for(let k=0;k<3;k++)G.createMob('bees',x+Math.sin(k)*.4,y+Math.cos(k)*.4);
    }
    if(o.key==='bush'&&!(state?.ripeAt>G.worldTime))G.drop(G.stack('berry',2),x,y);
    if(o.capacity)for(const s of state?.items||[])if(s)G.drop(s,x,y);
    if(o.key==='flower')G.drop(G.stack(G.flowerItems[state?.c??0]),x,y);
    if(o.key==='meteor')p.stats.meteors=(p.stats.meteors||0)+1;
    if(o.key==='urn')for(const s of G.structureLoot('urnLoot',4,G.seed^t.i))if(s)G.drop(s,x,y);
    if(o.floor){
      G.world.ground[t.i]=G.world.bridges.delete(t.i)?G.world.bridgeFrom.get(t.i)??1:5;
      G.world.bridgeFrom.delete(t.i);
    }else if(G.world.obj[t.i]>=5&&G.world.obj[t.i]<=9)G.world.ground[t.i]=6;
    G.setObject(t.i,0);p.stats.mined=(p.stats.mined||0)+1;
    if(matchingTool)G.wearTool();
    G.sound('break');G.burst?.(x,y,o.color,10);
    G.shake={power:.5,until:G.clock+.12};p.mine=null;
  }
  G.canPlace=(t,def)=>{
    const g=G.world.ground[t.i],id=G.objectId[def.place];
    const floor=def.kind==='floor';
    const o=G.OBJECTS[id];
    return t.inside&&t.near&&!G.world.obj[t.i]&&
      (floor?(G.GROUNDS[g]?.swim&&!G.GROUNDS[g].deep||G.GROUNDS[g]?.place&&G.ITEMS[G.GROUNDS[g].key]?.kind!=='floor'):((G.GROUNDS[g]?.place||id===G.objectId.lilypad&&G.GROUNDS[g]?.swim&&!G.GROUNDS[g].deep)&&
        (id!==G.objectId.lilypad||G.GROUNDS[g]?.swim)&&
        (id!==20||[3,4,5,G.groundId.coral_sand,G.groundId.snow].includes(g))&&
        (id!==G.objectId.rope_ladder||[G.groundId.rock_floor,G.groundId.cave_floor].includes(g))&&(!o.solid||!G.occupied(t.x,t.y))));
  };
  const place=G.place=(t,def)=>{
    if(!G.canPlace(t,def)){G.player.placeError=G.clock+.6;return;}
    const g=G.world.ground[t.i],id=G.objectId[def.place],floor=def.kind==='floor';
    if(floor){
      if(G.GROUNDS[g].swim){G.world.bridges.add(t.i);G.world.bridgeFrom.set(t.i,g);}
      G.world.ground[t.i]=G.groundId[def.floor];G.invalidateRooms();G.paintMapCell?.(t.i);
    }else{
      let data=id===20?{growAt:G.worldTime+180+Math.random()*120,growInto:def.growInto}:G.initialBuildingState(t,def,id);
      if(G.OBJECTS[id].light&&G.hasAccessory('keeper_badge'))data={...data,keeper:true};
      G.setObject(t.i,id,data);
    }
    const stats=G.player.stats;
    stats.placed=(stats.placed||0)+1;stats.constructions??={};
    stats.constructions[def.id]=(stats.constructions[def.id]||0)+1;
    G.player.placed.add(def.id);G.consumeSelected();
    G.sound('place');G.burst?.(t.x+.5,t.y+.5,'#dbc59c',5);
    if(!floor)G.onBuildingPlaced(t,id);
  };
  G.interact=(t,dt)=>{
    const id=t.near&&t.inside?G.world.obj[t.i]:0,def=held();
    if(G.boatAction(t))return;
    const npc=G.residentAt(t.x+.5,t.y+.5);
    if(npc&&t.near){G.openResident(npc);return;}
    if(G.altarAction(t,def)||G.pillarInteract(t,def)||G.petInteract(t)||G.takeDiary(t))return;
    if(G.player.boat){if(def)G.useItem(def);return;}
    if(id===2||id===G.objectId.snowberry){
      const state=G.world.objData.get(t.i);
      if(state?.ripeAt>G.worldTime){G.note('浆果还没成熟');return;}
      G.world.objData.set(t.i,{ripeAt:G.worldTime+120});
      const berry=id===2?'berry':'snowberry';
      G.giveOrDrop(G.stack(berry,2));G.note('+2 '+G.ITEMS[berry].name);G.sound('pickup');return;
    }
    const merchant=G.eventNPC(t.x+.5,t.y+.5);
    if(merchant&&G.openMerchant(merchant))return;
    if(G.defenseInteract(t))return;
    if(t.mob&&G.animalInteract(t.mob,def)||G.farmInteract(t,def)||G.buildingInteract(t,def))return;
    if(id===18){G.useBed?.(t);return;}
    if(def?.kind==='place'||def?.kind==='floor'){place(t,def);return;}
    if(def)G.useItem?.(def,dt);
  };
  G.dropInFront=stack=>{
    const p=G.player,[dx,dy]=G.directions[p.facing];
    return G.drop(stack,p.x,p.y,{angle:Math.atan2(dy,dx),force:1.5,delay:1,laid:stack.id==='egg'&&G.lightAt(p.x,p.y)>.28,persistent:!!G.ITEMS[stack.id].keyItem});
  };
  G.dropSelected=()=>{
    const s=G.player.inv[G.player.selected];
    if(!s)return;
    if(!G.dropInFront({...s,count:1}))G.consumeSelected();
    else G.note('地上的东西太多了');
  };
  G.workTarget=(t,dt)=>{
    const p=G.player;
    if(p.guarding||p.windup){p.mine=null;return;}
    if(t.mob){p.mine=null;if(!t.mob.tame)G.melee(t);return;}
    if(p.boat){p.mine=null;G.melee(t,true);return;}
    const boat=G.boatAt(t.x+.5,t.y+.5);
    if(boat&&G.recoverBoat(boat,dt))return;
    if(G.takeDiary(t)||G.digTreasure(t)||G.iceHole(t)||G.catchFirefly(t)||G.farmInteract(t,held(),true)){p.mine=null;return;}
    if(!G.useLandTool(t,dt)){
      if(harvest(t))mine(t,dt);
      else{p.mine=null;G.melee(t,true);}
    }
  };
  G.playerActions=dt=>{
    const input=G.input,p=G.player;
    const t=G.target(),left=input.left||input.tapLeft;
    input.tapLeft=false;
    for(let n=1;n<=9;n++)if(input.press.delete('Digit'+n))G.select(n-1);
    if(input.press.delete('Tab'))G.toggleHotbar();
    if(input.wheel){G.select(p.selected+Math.sign(input.wheel));input.wheel=0;}
    if(input.press.delete('KeyQ'))G.dropSelected();
    if(input.press.delete('KeyR'))G.quickHeal();
    const def=held();
    if(p.fishing){
      if(input.serial!==p.fishing.serial){p.fishing.serial=input.serial;G.fishAct();}
      if(input.right){input.right=false;G.stopFishing('收起了鱼竿');}
      p.mine=null;return;
    }
    if(input.rightHeld&&G.absorbingPillar(t)){input.right=false;G.breakAbsorption(t,dt);return;}
    p.tideAssist=0;
    if(def?.ranged)G.chargeShot(t,left);
    else p.charge=null;
    if(input.right){
      input.right=false;input.buildCell=t;
      if(def?.throwable)G.throwHeld(t.x+.5,t.y+.5);
      else if(!G.startFishing(t,def))G.interact(t,dt);
    }else if(input.rightHeld&&input.buildCell&&t.i!==input.buildCell.i){
      const def=held(),previous=input.buildCell;
      input.buildCell=t;
      if(def?.kind==='place'||def?.kind==='floor')G.traceBuildLine(previous,t,cell=>{
        if(G.blockPlayer||held()!==def)return false;
        if(cell.i!==previous.i&&G.canPlace(cell,def))place(cell,def);
      });
    }
    if(G.blockPlayer||G.sleepUntil||!left||def?.ranged||def?.throwable){p.mine=null;return;}
    G.workTarget(t,dt);
  };
})();

(() => {
  const C=G.C;
  const changeHp=G.changeHp=amount=>{
    const p=G.player,before=p.hp;
    p.hp=G.clamp(p.hp+amount,0,p.maxHp);
    if(p.hp>before)G.floatText?.(p.x,p.y,'+'+(p.hp-before).toFixed(1).replace(/\.0$/,''),'#a2e67e');
  };
  G.quickHeal=()=>{
    const p=G.player;
    let best=null,amount=0,slot=-1;
    for(const [i,stack] of p.inv.entries()){
      const def=G.ITEMS[stack?.id];
      const heal=def?.heal??def?.potion?.heal??0;
      const usable=(def?.kind!=='potion'||(p.potionAt??0)<=G.worldTime)&&
        (def?.kind!=='food'||p.food<G.C.MAX_FOOD||def.buff||def.mana);
      if(usable&&heal>amount){best=def;amount=heal;slot=i;}
    }
    if(!best||p.hp>=p.maxHp)return;
    const before=p.selected;
    p.selected=slot;G.useItem(best,true);p.selected=before;G.inventoryChanged();
  };
  G.useItem=(def,confirmed=false)=>{
    const p=G.player;
    if(def.id==='bottle'){G.readBottle();return;}
    if(def.kind==='potion'){G.usePotion(def);return;}
    if(def.kind==='upgrade'){
      const n=def.id==='star_heart'?10:5;
      if(def.id==='star_heart'){p.maxMana=(p.maxMana||20)+10;p.mana=Math.min(p.maxMana,(p.mana||0)+10);}
      p.maxHp=Math.min(55,p.maxHp+n);p.hp=Math.min(p.maxHp,p.hp+n);
      G.consumeSelected();G.sound('goal');G.note('生命上限 '+p.maxHp);return;
    }
    if(def.kind==='food'){
      if(def.fish&&def.sell>=60&&!confirmed){
        const {button,panel}=G.menuUI,close=G.panels.closePanel;
        panel('confirm','这条鱼能卖 '+def.sell+' 金币，确定吃吗？',close)
          .append(button('吃掉',()=>{close();if(G.heldItem()===def)G.useItem(def,true);}),button('取消',close));
        return;
      }
      if(p.food>=C.MAX_FOOD&&!def.mana&&!def.buff&&!def.cleanse){G.note('吃不下了');return;}
      const before=p.food;p.food=Math.min(C.MAX_FOOD,p.food+def.food);
      G.floatText?.(p.x,p.y,'+'+(p.food-before)+' 饱食','#a2e67e');
      if(def.heal)changeHp(def.heal);
      if(def.mana){p.maxMana||=20;p.mana=Math.min(p.maxMana,p.mana+def.mana);}
      if(def.cleanse)delete p.status[def.cleanse];
      if(def.buff){
        if(p.foodBuff&&p.foodBuff!==p.potionBuff)delete p.status[p.foodBuff];
        G.applyStatus(p,...def.buff);p.foodBuff=def.buff[0];
      }
      if(def.foodStatus){
        const [key,time,stacks,chance]=def.foodStatus;
        if(Math.random()<chance)G.applyStatus(p,key,time,stacks);
      }
      G.consumeSelected();G.sound('pickup');
    }else if(def.kind==='heal'&&!p.bandage){
      if(p.hp>=p.maxHp){G.note('血量已满');return;}
      G.consumeSelected();p.bandage={until:G.clock+1,heal:def.heal};
    }
  };
  G.damagePlayer=(amount,source,{periodic=false}={})=>{
    const p=G.player;
    if(G.dead||G.sleepUntil||G.rollInvulnerable()||!periodic&&p.invUntil>G.clock||G.godMode)return false;
    if(p.boat&&source?.key&&!source.enemyShot){G.hitBoat(source.key==='finback'?5:1);return true;}
    const set=G.armorSet();
    if(source){
      if(G.MOBS[source.key]?.damage||source.enemyShot)amount*=G.difficultyRules().damage*G.echoScale(!!source.boss)*(source.boss?1:1+.02*Math.min(G.day-1,20));
      amount=G.guardDamage(amount,source);
      if(!amount)return false;
      amount=G.equipmentDamage(amount,source);
    }
    amount=Math.round(amount*10)/10;
    p.hp=Math.max(0,Math.round((p.hp-amount)*10)/10);
    if(!p.hp&&G.hasAccessory('amber_charm')&&p.charmDay!==G.day){
      p.hp=1;p.charmDay=G.day;p.invUntil=G.clock+2;G.note('琥珀护符挡住了致命伤害');
    }else if(!periodic)p.invUntil=G.clock+.6;
    p.stats.damageTaken=(p.stats.damageTaken||0)+amount;
    p.flashUntil=G.clock+.15;p.homeCast=null;p.bandage=null;p.windup=null;p.charge=null;
    G.shake={power:2,until:G.clock+.15};
    G.floatText?.(p.x,p.y,'−'+amount,'#ff686d');G.sound('hurt');
    if(source){
      const dx=p.x-source.x,dy=p.y-source.y,d=Math.hypot(dx,dy)||1;
      for(let i=0;i<(set==='iron'?0:set==='shell'?2:4);i++)G.move(p,dx/d*.1,dy/d*.1,C.PLAYER_RADIUS,'player');
    }
    if(!p.hp){
      p.deathCause=G.MOBS[source?.key]?.name??(source?'被法球击中':'饥饿');
      die();
    }
    return true;
  };
  function dropBag(p){
    let index=-1;
    const x=Math.floor(p.x),y=Math.floor(p.y);
    for(let r=0;r<Math.max(G.world.w,G.world.h)&&index<0;r++){
      let best=Infinity;
      for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
        if(Math.max(Math.abs(dx),Math.abs(dy))!==r||!G.inside(x+dx,y+dy))continue;
        const i=G.index(x+dx,y+dy),d=dx*dx+dy*dy;
        if(d<best&&G.world.ground[i]!==0&&(!G.world.obj[i]||G.world.obj[i]===21)){index=i;best=d;}
      }
    }
    const items=[];
    const split=s=>{
      if(!s)return null;
      const n=s.count===1&&(G.ITEMS[s.id].tool||G.ITEMS[s.id].equip)?+(Math.random()<.5):Math.floor(s.count/2);
      if(n)items.push({...s,count:n});
      s.count-=n;return s.count?s:null;
    };
    p.inv=p.inv.map(split);for(const slot of Object.keys(p.equip))p.equip[slot]=split(p.equip[slot]);
    if(index>=0){
      const previous=G.world.objData.get(index)?.items||[];
      G.setObject(index,21,{items:[...previous,...items]});
    }
  }
  function die(){
    const p=G.player;
    G.panels?.restoreHand();if(!G.raidDeath())G.clearBoss();p.boat=null;
    p.stats.deaths++;p.bandage=null;p.mine=null;p.walking=false;
    if(G.difficultyRules().drop)dropBag(p);
    G.dead=true;G.openDeath?.();
  }
  G.revive=()=>{
    const p=G.player,{region,x,y}=p.respawn,world=G.regions[region];
    if(![G.objectId.bedroll,G.objectId.bed].includes(world?.obj[G.index(Math.floor(x),Math.floor(y),world)])){
      const [sx,sy]=G.regions.main.spawn;p.respawn={region:'main',x:sx,y:sy};
    }
    const spawn=G.raidRespawn()??p.respawn;
    if(spawn.region!==G.currentRegion)G.enterRegion(spawn.region,spawn.x,spawn.y,{instant:true,save:false});
    [p.x,p.y]=G.regionArrival(G.world,spawn.x,spawn.y);G.view.x=p.x;G.view.y=p.y;
    p.hp=p.maxHp;p.food=12;p.status=Object.create(null);p.invUntil=G.isNight()?G.clock+3:0;
    p.regen=p.starve=p.foodDebt=0;G.dead=false;
    G.panels?.closePanel();G.saveGame?.();
  };
  G.useBed=(t,bed=false,skipHousing=false)=>{
    if(G.raid||G.activeBoss){G.note(G.raid?'暗潮之夜无法入睡':'首领战中无法入睡');return;}
    if(bed&&!skipHousing&&G.offerHousing(t))return;
    if(G.bloodMoon){G.note('血月之下无法入眠');return;}
    if(G.isNight()&&G.mobs.some(m=>G.MOBS[m.key].damage&&G.dist(m,G.player)<12)){
      G.note('附近有怪物，睡不着');return;
    }
    G.player.respawn={region:G.currentRegion,x:t.x+.5,y:t.y+.5};
    if(bed){
      const room=G.roomAt(t.x,t.y);
      G.player.stats.comfortLevel=Math.max(G.player.stats.comfortLevel||0,room?.level??0);
      G.note(room?'舒适度 '+room.level+' 级（'+room.points+' 分）':'这里还没有围成房间');
      if(G.isNight())G.player.sleepBed={level:room?.level??0};
    }
    if(G.isNight())G.sleepUntil=G.clock+1.5;
    else G.note('复活点已设置');
  };
  function pickupBag(){
    const p=G.player,i=G.index(Math.floor(p.x),Math.floor(p.y));
    if(G.world.obj[i]!==21||i===p.fullBag&&p.fullBagAt>G.clock)return;
    const items=G.world.objData.get(i)?.items||[],leftovers=[];
    for(const stack of items){
      const left=G.acquire(stack);
      if(left)leftovers.push({...stack,count:left});
    }
    if(leftovers.length){G.world.objData.set(i,{items:leftovers});p.fullBag=i;p.fullBagAt=G.clock+3;G.note('背包满了');}
    else{G.setObject(i,0);G.note('已取回遗落包');G.sound('pickup');}
  }
  G.updateSurvival=dt=>{
    if(G.dead)return;
    const p=G.player;p.stats.playTime+=dt;
    if(G.sleepUntil){
      if(G.sleepUntil<=G.clock){
        G.sleepUntil=0;G.worldTime+=C.DAY_LENGTH-G.time;G.time=0;G.day++;G.dawn();p.food=Math.max(0,p.food-4);
        if(p.sleepBed){
          p.hp=p.maxHp;
          const level=p.sleepBed.level;
          if(level)p.comfort={until:G.worldTime+150+150*level,interval:7-level,next:G.worldTime+7-level};
          p.sleepBed=null;
        }
        G.note('天亮了');G.saveGame?.();
      }
      return;
    }
    pickupBag();G.eventPickup();
    if(G.armorSet()==='coral'&&G.isWet(p)&&(p.gearHealAt??0)<=G.worldTime){p.gearHealAt=G.worldTime+3;changeHp(1);}
    if(G.armorSet()==='star'&&G.lightAt(p.x,p.y)>=.5&&(p.gearHealAt??0)<=G.worldTime){p.gearHealAt=G.worldTime+4;changeHp(1);}
    if(p.seated&&p.seated.next<=G.clock){
      p.seated.next=G.clock+2;changeHp(1);
    }
    if(p.comfort?.until>G.worldTime&&p.comfort.next<=G.worldTime){
      p.comfort.next=G.worldTime+p.comfort.interval;changeHp(1);
    }
    if(p.bandage?.until<=G.clock){changeHp(p.bandage.heal);p.bandage=null;G.sound('pickup');}
    p.foodDebt+=dt*G.difficultyRules().hunger*(p.heat>50?1.5:1)/(p.walking?18:25);
    if(p.foodDebt+1e-8>=1){p.foodDebt--;p.food=Math.max(0,p.food-1);}
    if(p.food>=16){
      p.regen+=dt;
      if(p.regen+1e-8>=3){p.regen=0;changeHp(1);}
    }else p.regen=0;
    if(!p.food){
      p.starve+=dt;
      if(p.starve+1e-8>=4){p.starve=0;G.note('你很饿');G.damagePlayer(1);}
    }else p.starve=0;
  };
})();
