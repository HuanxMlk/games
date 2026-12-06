(() => {
  const o=G.objectId,g=G.groundId;
  const offsets=r=>Array.from({length:r*2+1},(_,i)=>i-r);
  const coords=(w,x,y)=>G.index(Math.floor(x),Math.floor(y),w);
  const cavernNatural=new Set([0,o.stone,o.coal_ore,o.iron_ore,o.gold_ore,o.crystal_ore,o.stalagmite,o.silver_ore,o.crystal_cluster,o.amber_rock,o.cave_mushroom,o.old_root,o.urn,o.shell_egg,o.pebbles]);
  const surfaceNatural=new Set([0,o.tree,o.bush,o.tallgrass,o.pebbles,o.stone,o.coal_ore,o.iron_ore,o.gold_ore,o.crystal_ore]);
  function workable(w,x,y,main,r){
    const natural=main?surfaceNatural:cavernNatural;
    return offsets(r).every(dy=>offsets(r).every(dx=>{
      if(!G.inside(x+dx,y+dy,w))return false;
      const i=coords(w,x+dx,y+dy),type=w.ground[i];
      const protectedFloor=[g.wood_floor,g.stone_floor,g.tilled,g.tilled_wet,g.ruin_floor].includes(type);
      return !protectedFloor&&natural.has(w.obj[i])&&!w.objData.has(i)&&(!main||type>=g.sand);
    }));
  }
  function site(w,point,main,r){
    const [cx,cy]=point;
    for(let radius=0;radius<=30;radius++)for(const dy of offsets(radius))for(const dx of offsets(radius)){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
      const x=cx+dx,y=cy+dy;
      if(workable(w,x,y,main,r))return [x,y];
    }
    return null;
  }
  function createLink(w,point,main,source,fixed){
    const [x,y]=point,r=main?1:2,ground=main?null:g.cave_floor,center=coords(w,x,y);
    for(const b of offsets(r))for(const a of offsets(r)){
      const i=coords(w,x+a,y+b);
      w.obj[i]=fixed&&Math.abs(a)===2&&Math.abs(b)===2?o.torch:0;
      if(ground!==null)w.ground[i]=ground;
      w.objData.delete(i);
    }
    w.obj[center]=o.rope_ladder;w.objData.set(center,{link:source,fixed});
  }
  G.useShaft=t=>{
    if(G.activeBoss){G.note('战斗结束后才能离开');return true;}
    const region=G.currentRegion,up=region==='cavern';
    if(!up&&region!=='main'){G.note('这座岛没有通向地底的矿道');return true;}
    const id=up?'main':'cavern',world=G.ensureRegion(id),w=G.world;
    const fixed=w.obj[t.i]===o.old_shaft;
    let link=w.objData.get(t.i)?.link;
    if(!link||link.region!==id||![o.old_shaft,o.rope_ladder].includes(world.obj[coords(world,link.x,link.y)])){
      const target=G.cavePoint(t.x+.5,t.y+.5,up),point=site(world,target,up,up?1:2);
      if(!point){G.note('找不到安全的绳梯落脚点');return true;}
      const [x,y]=point;
      if(x!==target[0]||y!==target[1])G.note('绳梯偏移到了附近');
      createLink(world,point,up,{region,x:t.x+.5,y:t.y+.5},fixed);
      link={region:id,x,y};w.objData.set(t.i,{...w.objData.get(t.i),link});
    }
    G.enterRegion(id,link.x,link.y);
    return true;
  };
  G.cavernSpawn=(x,y,terrain)=>{
    if(G.currentRegion!=='cavern'||G.mobs.filter(m=>!m.story).length>=12||!G.difficultyRules().night)return null;
    const keys=['blind_bat','burrow_worm','crystal_shell','rust_miner','rockshell'],caps=[6,3,3,3,4],start=Math.floor(Math.random()*5);
    for(let n=0;n<keys.length;n++){
      const k=(start+n)%keys.length,key=keys[k];
      if(key==='crystal_shell'&&terrain!==g.moss)continue;
      if(G.mobs.filter(m=>m.key===key).length<caps[k])return key;
    }
    return null;
  };
  const nearby=(m,p,d)=>G.dist(m,p)<=d;
  G.cavernBehavior=(m,dt,move,path,wander)=>{
    const p=G.player,def=G.MOBS[m.key],dx=p.x-m.x,dy=p.y-m.y,d=G.dist(m,p)||1;
    if(m.key==='blind_bat'){
      m.rush??=G.clock+3;
      const heard=p.mine||p.roll||m.rush<=G.clock;
      const [a,b]=heard?[dx,dy]:wander(m);
      move(m,a,b,def.speed,dt,false,true);
      if(nearby(m,p,.72)&&m.attackAt<=G.clock){m.attackAt=G.clock+1;G.damagePlayer(def.damage,m);m.rush=G.clock+3;}
    }else if(m.key==='burrow_worm'){
      if(m.warning){
        if(m.warning.until>G.clock)return true;
        if(nearby(m.warning,p,1.1))G.damagePlayer(def.damage,m.warning);
        m.warning=null;m.underground=false;m.surfaceUntil=G.clock+2;
      }else if(!(m.surfaceUntil>G.clock)){
        m.underground=true;
        G.move(m,dx/d*dt*def.speed,dy/d*dt*def.speed,m.radius,'fly');
        if(nearby(m,p,.9))m.warning={x:p.x,y:p.y,radius:1.1,until:G.clock+.8,duration:.8};
      }
    }else if(m.key==='crystal_shell'){
      if(m.shellUntil<=G.clock){
        const [a,b]=path(m,false);move(m,a,b,def.speed,dt);
        if(d<.85&&m.attackAt<=G.clock){m.attackAt=G.clock+1.2;G.damagePlayer(def.damage,m);}
      }
    }else if(m.key==='rust_miner'){
      const sign=d>6?1:d<4?-1:0;
      move(m,dx*sign,dy*sign,def.speed,dt);
      if(m.warning?.until<=G.clock){
        if(nearby(m.warning,p,1.3))G.damagePlayer(def.damage,m.warning);
        G.burst(m.warning.x,m.warning.y,'#adb69e',8);m.warning=null;
      }
      if(!m.warning&&m.shotAt<=G.clock&&d<=10){
        m.shotAt=G.clock+2.6;m.warning={x:p.x,y:p.y,radius:1.25,until:G.clock+.6,duration:.6};
      }
    }else return false;
    return true;
  };
  G.repairTabs=(parent)=> {
    const {element,button,panel}=G.menuUI;
    const redraw=()=>{
      const node=panel('repair','铁砧修理',parent);
      const gear=[...G.player.inv,...Object.values(G.player.equip),G.player.boat].filter(s=>s&&s.dur!=null);
      let available=0;
      for(const s of gear){
        const def=G.ITEMS[s.id??s.type],max=def?.tool?.dur??def?.dur;
        if(!max||s.dur>=max||def.water)continue;
        available++;
        const yue=G.npcData.yue,free=yue?.points>=50&&!yue.freeRepairUsed;
        const price=free?0:Math.max(1,Math.ceil(1.2*G.sellPrice(def.id)*(1-s.dur/max)));
        const repair=button(def.name+' '+Math.floor(s.dur)+' / '+max+' · '+price+' 金币',()=>{
          if(G.player.coins<price)return;
          G.player.coins-=price;if(free)yue.freeRepairUsed=true;s.dur=max;G.inventoryChanged();G.sound('craft');G.saveGame();redraw();
        });
        repair.disabled=G.player.coins<price;node.append(repair);
      }
      node.append(element('p','hint',available?'余额 '+G.player.coins+' 金币':'装备无需修理'));
    };
    redraw();
  };
  G.residentSpecial=(key,state)=>{
    if(key==='yue'&&G.world.rubble?.every(i=>G.world.obj[i]!==o.rubble))state.rescued=true;
    if(key==='tai'&&!state.rescued){
      if(G.count('mushroom_soup')){G.remove('mushroom_soup',1);state.rescued=true;}
      else if(!state.ingredientGift){state.ingredientGift=true;G.giveOrDrop(G.stack('mushroom',3));G.giveOrDrop(G.stack('cookpot'));}
    }
  };
  G.residentExtraReward=key=>{
    if(key==='tai'){G.giveOrDrop(G.stack('alchemy'));return;}
    if(key==='rin'){G.giveOrDrop(G.stack('chart_ash'));G.giveOrDrop(G.stack('potion_fire',2));return;}
    if(key!=='yue')return;
    for(const id of ['anvil','chart_marsh','chart_frost'])G.giveOrDrop(G.stack(id));
  };
  G.npcServices=(key,state,actions)=>{
    if(key==='rin')actions.append(G.menuUI.button('狩猎委托',G.openCommission));
    if(key==='yue')actions.append(G.menuUI.button('修理',()=>G.repairTabs(()=>G.openResident(G.npcs.find(n=>n.key===key)))));
  };
})();
