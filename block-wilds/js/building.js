(() => {
  const o=G.objectId,g=G.groundId;
  const mineSoils=new Set([g.grass,g.forest,g.dirt,g.meadow]);
  const tillSoils=new Set([...mineSoils,g.mud,g.snow,g.ash]);
  const shovelSoils=new Set([g.sand,g.mud,g.snow,g.coral_sand,...mineSoils]);
  const roomCache=new Map();
  G.invalidateRooms=()=>roomCache.clear();
  const tileDef=t=>G.OBJECTS[G.world.obj[t.i]];
  const tileState=t=>G.world.objData.get(t.i);
  G.tileWork=(t,def=G.heldItem())=>{
    if(!t.inside)return '';
    const obj=G.world.obj[t.i],ground=G.world.ground[t.i],tool=def?.tool?.type;
    if(tool==='shovel'&&obj===o.dig_spot&&G.count('treasure_chart'))return '挖宝';
    if(tool==='pick'&&!obj&&ground===g.ice)return '凿冰洞';
    if(tool==='hoe'&&(obj===0||obj===o.tallgrass)&&tillSoils.has(ground))return '翻地';
    if(tool==='shovel'&&!obj&&shovelSoils.has(ground))return '挖';
    return '';
  };
  G.useLandTool=(t,dt)=>{
    const action=G.tileWork(t);
    if(!action||!t.near)return false;
    const p=G.player,key='ground:'+t.i+':'+G.heldItem().id+':'+G.input.serial;
    if(p.mine?.key!==key)p.mine={key,i:t.i,progress:0};
    p.mine.progress+=dt/(action==='翻地'?.4:.5);
    if(p.mine.progress+1e-8<1)return true;
    const ground=G.world.ground[t.i];
    if(action==='翻地'){
      const size=G.heldItem().tilledSize??1,[dx,dy]=G.directions[G.player.facing];
      for(let k=0;k<size;k++){
        const a=size===9?k%3-1:size===3?dy*(k-1):0;
        const b=size===9?Math.floor(k/3)-1:size===3?dx*(k-1):0;
        const next=G.cellTarget(t.x+a,t.y+b);
        if(G.tileWork(next)==='翻地')G.markTilled(next);
      }
    }
    else if(mineSoils.has(ground))G.world.ground[t.i]=g.path;
    else{
      const item=ground===g.snow?'snowball':ground===g.mud?'clay':'sand';
      if(item!=='clay'||Math.random()<.2)G.giveOrDrop(G.stack(item));
    }
    if(action!=='翻地')G.setObject(t.i,0);
    G.wearTool();G.sound(action==='翻地'?'hoe':'break');p.mine=null;
    return true;
  };
  G.isDamagedWall=t=>{
    const hp=tileDef(t)?.hp;
    return !!hp&&(tileState(t)?.hp??hp)<hp;
  };
  G.canRepair=(t,def=G.heldItem())=>G.isDamagedWall(t)&&def?.id===tileDef(t).repair;
  G.damageWall=(i,amount)=>{
    const id=G.world.obj[i],def=G.OBJECTS[id];
    if(!def?.hp)return false;
    const state=G.world.objData.get(i)??{},hp=(state.hp??def.hp)-amount;
    const x=i%G.world.w+.5,y=Math.floor(i/G.world.w)+.5;
    if(hp<=0){
      G.setObject(i,0);
      if(Math.random()<.5)G.drop(G.stack(def.repair),x,y);
      G.burst(x,y,def.color,12);G.sound('break');
    }else{
      G.world.objData.set(i,{...state,hp});
      G.burst(x,y,def.color,5);G.sound('hit');
    }
    return true;
  };
  function repair(t){
    const state=tileState(t);
    delete state.hp;
    if(!Object.keys(state).length)G.world.objData.delete(t.i);
    G.consumeSelected();G.sound('craft');G.burst(t.x+.5,t.y+.5,'#fff3df',9);
    G.note('已修好'+tileDef(t).name);
  }
  function boundary(i){
    const def=G.OBJECTS[G.world.obj[i]];
    return def?.hp||def?.tall&&!def.decor;
  }
  G.roomAt=(x,y)=>{
    if(!G.inside(x,y))return null;
    const start=G.index(x,y);
    if(roomCache.has(start))return roomCache.get(start);
    if(boundary(start))return null;
    const inside=new Set([start]),edge=new Set(),queue=[start];
    const {w,ground,obj,objData}=G.world;
    const register=result=>{
      // Cache valid rooms by every interior tile, and failed searches only by origin.
      if(result)for(const i of inside)roomCache.set(i,result);
      else roomCache.set(start,null);
      return result;
    };
    for(let next=0;next<queue.length;next++){
      const i=queue[next];
      if(queue.length>120||!G.GROUNDS[ground[i]].walk)return register(null);
      for(const [dx,dy] of G.directions){
        const a=i%w+dx,b=Math.floor(i/w)+dy;
        if(!G.inside(a,b))return register(null);
        const j=G.index(a,b);
        if(inside.has(j)||edge.has(j))continue;
        if(boundary(j))edge.add(j);
        else{inside.add(j);queue.push(j);}
      }
    }
    const furniture=new Map();
    let floor=false,bed=false,light=false,carpet=false,flower=false;
    for(const i of inside){
      const def=G.OBJECTS[obj[i]],type=ground[i];
      if(def?.decor){
        const special=G.ITEMS[objData.get(i)?.item]?.uniqueDecor;
        furniture.set(special?objData.get(i).item:def.key,1+(def.extraComfort||0)+Number(!!special));
      }
      light||=!!def?.light;bed||=obj[i]===o.bed;
      floor||=type===g.wood_floor||type===g.stone_floor||!!G.GROUNDS[type].housing;
      carpet||=type===g.carpet_red||type===g.carpet_blue;
      flower||=obj[i]===o.flowerpot&&Number.isInteger(objData.get(i)?.c);
    }
    const door=[...edge].some(i=>G.OBJECTS[obj[i]]?.door);
    const points=[...furniture.values()].reduce((a,b)=>a+b,0)+Number(carpet)+Number(flower);
    return register({inside,edge,door,bed,light,floor,points,level:Math.min(3,Math.floor(points/3)),
      housing:door&&bed&&light&&floor});
  };
  function read(title,text){
    const {element,panel}=G.menuUI;
    panel('reading',title,G.panels.closePanel).append(element('p','',text));
  }
  function editSign(t){
    const {element,panel}=G.menuUI;
    const node=panel('sign-edit','木牌',G.panels.closePanel),form=element('form','seed-form');
    const field=element('input');field.maxLength=16;field.setAttribute('aria-label','木牌文字');
    field.value=tileState(t)?.t??'';field.placeholder='最多 16 个字';
    const save=element('button','','写下');save.type='submit';
    form.append(field,save);node.append(form);
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(G.world.obj[t.i]===o.sign)G.world.objData.set(t.i,{t:field.value.trim().slice(0,16)});
      G.panels.closePanel();G.resetMap();G.saveGame();
    });
  }
  G.buildingHint=(t,held=G.heldItem())=>{
    if(!t.inside)return '';
    const def=tileDef(t);
    if(G.altarHint(t))return G.altarHint(t);
    if(Number.isInteger(G.diaryAt(t)))return '阅读日记';
    if(G.eventNPC(t.x+.5,t.y+.5))return '与阿蔓交易';
    if(G.residentAt(t.x+.5,t.y+.5))return '对话';
    if(G.petNear(t.x+.5,t.y+.5))return '伙伴';
    if(def?.key==='star_pillar')return '星火柱';
    if(def?.key==='snowberry')return '摘雪莓';
    if(def?.key==='lightning_rod')return '收集雷晶';
    if(!def)return '';
    if(G.canRepair(t,held))return '修理';
    if(def.capacity||def.station||def.key==='ruin_chest')return '打开';
    if(['sign','stele'].includes(def.key))return '阅读';
    if(def.key==='chair')return '坐下';
    if(def.key==='bed')return '睡觉';
    if(def.key==='old_shaft'||def.key==='rope_ladder')return '使用绳梯';
    if(def.key==='flowerpot'&&G.flowerItems.includes(held?.id))return '插花';
    if(def.key==='campfire_cold'&&held?.id==='torch')return '点燃';
    return '';
  };
  G.buildingInteract=(t,held)=>{
    if(!t.near||!t.inside)return false;
    const def=tileDef(t),state=tileState(t);
    if(!def)return false;
    if(G.canRepair(t,held)){repair(t);return true;}
    switch(def.key){
      case 'sign':editSign(t);return true;
      case 'board':G.openCommission();return true;
      case 'stele':G.questReadStele(state?.page??0);read('古代石碑',G.steleText(state?.page??0));return true;
      case 'chair':
        G.player.seated=G.player.seated?null:{x:G.player.x,y:G.player.y,next:G.clock+2};
        G.note(G.player.seated?'坐下来歇一会儿':'站起来了');return true;
      case 'bed':G.useBed(t,true);return true;
      case 'old_shaft':
      case 'rope_ladder':return G.useShaft(t);
      case 'ruin_chest': {
        const loot=G.structureLoot(state?.loot||'ancientLoot',G.C.CHEST_SIZE,G.seed^t.i);
        for(const item of loot)if(item)G.giveOrDrop(item);
        G.setObject(t.i,o.chest,{items:Array(G.C.CHEST_SIZE).fill(null)});
        G.sound('craft');G.note('找到了古代宝箱里的物资');G.saveGame();return true;
      }
      case 'flowerpot':
        if(G.flowerItems.includes(held?.id)){
          if(Number.isInteger(state?.c))G.giveOrDrop(G.stack(G.flowerItems[state.c]));
          G.setObject(t.i,o.flowerpot,{c:G.flowerItems.indexOf(held.id)});
          G.consumeSelected();return true;
        }
        break;
      case 'campfire_cold':
        if(held?.id==='torch'){G.setObject(t.i,o.campfire);G.consumeSelected();G.sound('place');return true;}
        break;
    }
    if(def.capacity){G.openInventory(t.i);return true;}
    if(def.station){G.openInventory(null,def.key);return true;}
    return false;
  };
  G.initialBuildingState=(t,def,id)=>{
    const object=G.OBJECTS[id],life=G.lifeBuildingState(t,id)??G.defenseState(id);
    if(id===G.objectId.shell_egg)return G.eggState(t);
    if(life)return life;
    if(object.capacity)return {items:Array(object.capacity).fill(null)};
    if(def.uniqueDecor)return {item:def.id,p:4};
    if(def.variant!=null)return {c:def.variant,item:def.id};
    if(id===o.easel)return {p:Math.floor(G.hash2(t.x,t.y,G.seed)*6)};
    return null;
  };
  G.onBuildingPlaced=(t,id)=>{
    if(id===o.sign)editSign(t);
    if(id===o.star_gate)G.linkGate(t);
  };
  G.snapBuildLine=(a,b)=>{
    const dx=b.x-a.x,dy=b.y-a.y;
    if(!dx&&!dy)return [a];
    const angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4;
    const sx=Math.round(Math.cos(angle)),sy=Math.round(Math.sin(angle));
    const count=Math.round((dx*sx+dy*sy)/(sx*sx+sy*sy));
    const line=[];
    for(let n=0;n<=count;n++)line.push(G.cellTarget(a.x+n*sx,a.y+n*sy));
    return line;
  };
  G.traceBuildLine=(a,b,visit)=>{
    const n=Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y));
    for(let step=0;step<=n;step++){
      const t=n?step/n:0;
      if(visit(G.cellTarget(Math.round(a.x+(b.x-a.x)*t),Math.round(a.y+(b.y-a.y)*t)))===false)break;
    }
  };
  G.drawBuildLine=(ctx,line)=>{
    const {tile,left,top}=G.view,def=G.heldItem();
    if(!def)return;
    let count=G.player.inv[G.player.selected].count;
    for(const t of line){
      const pass=G.canPlace({...t,near:true},def),active=pass&&count>0;
      const x=t.x*tile-left,y=t.y*tile-top;
      ctx.fillStyle=active?'#79dcb47c':pass?'#92a1b665':'#e9697678';
      ctx.fillRect(x+1,y+1,tile-2,tile-2);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 16px sans-serif';
      ctx.fillStyle='#fff';ctx.fillText(active?'✓':pass?'·':'×',x+tile/2,y+tile/2);
      if(pass)count--;
    }
  };
  G.sortSlots=(slots,start=0)=>{
    const sorted=slots.slice(start).filter(Boolean).sort((a,b)=>{
      const A=G.ITEMS[a.id],B=G.ITEMS[b.id];
      return A.kind.localeCompare(B.kind)||A.name.localeCompare(B.name,'zh-CN')||
        a.id.localeCompare(b.id)||(b.dur??0)-(a.dur??0);
    });
    const result=Array(slots.length-start).fill(null);
    for(const item of sorted)G.store(result,item);
    slots.splice(start,result.length,...result);G.inventoryChanged();
  };
  G.storeMatching=(containers,start=18)=>{
    const inv=G.player.inv;
    for(const slots of containers){
      const keys=new Set(slots.filter(Boolean).map(item=>item.id));
      for(let i=start;i<inv.length;i++){
        const item=inv[i];
        if(!item||!keys.has(item.id))continue;
        const count=G.store(slots,item);inv[i]=count?{...item,count}:null;
      }
    }
    G.inventoryChanged();
  };
  G.nearbyChests=()=>{
    const p=G.player,chests=[];
    for(const [i,state] of G.world.objData){
      if(!G.OBJECTS[G.world.obj[i]]?.capacity)continue;
      const distance=Math.hypot(i%G.world.w+.5-p.x,Math.floor(i/G.world.w)+.5-p.y);
      if(distance<=6)chests.push({distance,items:state.items});
    }
    return chests.sort((a,b)=>a.distance-b.distance).map(c=>c.items);
  };
  G.wallAttack=(mob,dt,move,player=G.player)=>{
    const {x,y}=mob;
    const dx=player.x-x,dy=player.y-y,distance=Math.hypot(dx,dy);
    if(distance<1||distance>22)return false;
    for(let d=.5;d<distance;d+=.35){
      const a=Math.floor(x+dx*d/distance),b=Math.floor(y+dy*d/distance);
      if(!G.blocked(a,b,'mob'))continue;
      const i=G.index(a,b);
      if(!G.inside(a,b)||!G.OBJECTS[G.world.obj[i]]?.hp)return false;
      if(d>1.1)move(mob,a+.5-x,b+.5-y,G.MOBS[mob.key].speed,dt);
      else if(mob.attackAt<=G.clock){
        mob.attackAt=G.clock+1.4;G.sound(G.OBJECTS[G.world.obj[i]].repair==='plank'?'wallWood':'wallStone');G.damageWall(i,G.MOBS[mob.key].wallDamage);
      }
      return true;
    }
    return false;
  };
})();
