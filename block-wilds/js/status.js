(() => {
  const data=G.statusData;
  G.hasStatus=(entity,key)=>entity.status?.[key]?.until>G.worldTime;
  G.hasAccessory=key=>G.player.equip.acc1?.id===key||G.player.equip.acc2?.id===key;
  G.armorSet=()=>{
    const {head,body}=G.player.equip,set=G.ITEMS[head?.id]?.set;
    return set&&set===G.ITEMS[body?.id]?.set?set:null;
  };
  G.isWet=e=>{
    const tile=G.GROUNDS[G.world.ground[G.index(Math.floor(e.x),Math.floor(e.y))]];
    return tile?.key==='water'||tile?.key==='marsh_water';
  };
  G.applyStatus=(entity,key,seconds=data[key]?.duration,stacks=1)=>{
    const def=data[key];if(!def||!Number.isFinite(seconds)||seconds<=0)return false;
    if(entity===G.player){
      const set=G.armorSet();
      if((key==='burn'&&(G.isWet(entity)||set==='ember'||G.hasStatus(entity,'fireproof')))||
        ((key==='chill'||key==='frozen')&&(set==='frost'||G.hasStatus(entity,'warm')))||
        (key==='poison'&&G.hasStatus(entity,'antidote')))return false;
    }
    const time=G.worldTime,status=entity.status??=Object.create(null),prior=status[key];
    if(key==='frozen'&&entity.boss){
      if(entity.freezeAt>time)return false;
      entity.freezeAt=time+10;seconds=Math.min(.4,seconds);
    }
    const count=key==='chill'?(G.hasStatus(entity,key)?prior.stacks:0)+stacks:stacks;
    if(key==='chill'&&count>=3){delete status.chill;return G.applyStatus(entity,'frozen');}
    status[key]={until:Math.max(time+seconds,prior?.until??0),stacks:count,next:prior?.next??time+(def.tick??0)};
    return true;
  };
  G.statusMove=entity=>{
    if(G.hasStatus(entity,'frozen')||G.hasStatus(entity,'stun'))return 0;
    const slow=G.hasStatus(entity,'chill')?1-.15*entity.status.chill.stacks:1;
    return slow*(G.hasStatus(entity,'tide_slow')?data.tide_slow.move:1)*(G.hasStatus(entity,'speed')?data.speed.move:1)*(G.hasStatus(entity,'swift')?data.swift.move:1)*(G.hasStatus(entity,'feast')?1.1:1);
  };
  G.tickStatuses=entity=>{
    if(!entity.status)return;
    for(const [key,state] of Object.entries(entity.status)){
      const def=data[key];
      if(!def||key==='burn'&&G.isWet(entity)){delete entity.status[key];continue;}
      if(def.tick&&state.next<=G.worldTime&&state.next<=state.until+1e-5){
        state.next+=def.tick;
        if(def.heal&&entity===G.player)G.changeHp(def.heal);
        if(def.damage){
          if(entity===G.player)G.damagePlayer(def.damage,null,{periodic:true});
          else G.attackMob(entity,def.damage,{elem:def.elem,quiet:true,knockback:0});
        }
      }
      if(state.until<=G.worldTime)delete entity.status[key];
    }
  };
  G.storeStatuses=entity=>Object.entries(entity.status??{})
    .filter(([key,state])=>state.until>G.worldTime).map(([key,s])=>[key,s.until,s.stacks,s.next]);
  G.loadStatuses=(entries,time)=>{
    const status=Object.create(null);
    for(const entry of entries??[]){
      if(!Array.isArray(entry))continue;
      const [key,until,stacks,next]=entry;
      if(!Object.hasOwn(data,key)||!(until>time)||!Number.isFinite(until))continue;
      status[key]={until,stacks:Math.max(1,Number(stacks)||1),next:Number.isFinite(next)?next:time+(data[key].tick??0)};
    }
    return status;
  };
})();
