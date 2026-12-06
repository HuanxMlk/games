(() => {
  G.stations=()=>{
    const p=G.player,found=new Set(),x=Math.floor(p.x),y=Math.floor(p.y);
    for(let b=y-4;b<=y+4;b++)for(let a=x-4;a<=x+4;a++){
      if(!G.inside(a,b)||Math.hypot(a+.5-p.x,b+.5-p.y)>4)continue;
      const id=G.world.obj[G.index(a,b)];
      if([14,15,16].includes(id))found.add(G.OBJECTS[id].key);
    }
    return found;
  };
  G.unlocks=r=>Object.keys(r.ingredients).some(id=>G.player.seen.has(id));
  G.canCraft=(r,stations=G.stations())=>
    (!r.station||stations.has(r.station))&&Object.entries(r.ingredients).every(([id,n])=>G.count(id)>=n);
  G.craft=(r,times=1)=>{
    if(!G.unlocks(r))return 0;
    let made=0;
    const stations=G.stations();
    while(made<times&&G.canCraft(r,stations)){
      for(const [id,n] of Object.entries(r.ingredients))G.remove(id,n);
      G.giveOrDrop(G.stack(r.id,r.count));
      made++;
    }
    if(made){
      G.sound('craft');
      const p=G.player;
      if(G.ITEMS[r.id].tool?.tier>1&&!p.crafted.has(r.id))G.banner={text:'获得：'+G.ITEMS[r.id].name+'！',until:G.clock+2};
      p.crafted.add(r.id);
    }
    return made;
  };
})();
