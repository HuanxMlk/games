(() => {
  G.stations=()=>{
    const p=G.player,found=new Set(),x=Math.floor(p.x),y=Math.floor(p.y);
    for(let b=y-4;b<=y+4;b++)for(let a=x-4;a<=x+4;a++){
      if(!G.inside(a,b)||Math.hypot(a+.5-p.x,b+.5-p.y)>4)continue;
      const id=G.world.obj[G.index(a,b)];
      if(G.OBJECTS[id]?.station)found.add(G.OBJECTS[id].key);
    }
    return found;
  };
  const group=(id,value)=>G.ITEM_GROUPS[id]?.has(value)??id===value;
  G.ingredientDef=id=>G.ITEM_GROUPS[id]??G.ITEMS[id];
  G.countIngredient=id=>G.player.inv.reduce((sum,s)=>sum+(s&&group(id,s.id)?s.count:0),0);
  const removeIngredient=(id,count)=>{
    if(!G.ITEM_GROUPS[id]){G.remove(id,count);return;}
    for(let i=0;i<G.player.inv.length&&count>0;i++){
      const s=G.player.inv[i];
      if(!s||!group(id,s.id))continue;
      const n=Math.min(s.count,count);
      s.count-=n;count-=n;if(!s.count)G.player.inv[i]=null;
    }
    G.inventoryChanged();
  };
  for(const recipe of G.RECIPES)if(recipe.ingredients.coal){
    recipe.ingredients.fuel=recipe.ingredients.coal;delete recipe.ingredients.coal;
  }
  G.unlocks=r=>(!r.quest||(r.quest==='neighbors'?Object.values(G.npcData).filter(n=>n.home).length>=2:G.quest.done.includes(r.quest)))&&
    Object.keys(r.ingredients).some(id=>[...G.player.seen].some(key=>group(id,key)));
  G.canCraft=(r,stations=G.stations())=>
    (!r.station||stations.has(r.station))&&Object.entries(r.ingredients).every(([id,n])=>G.countIngredient(id)>=n);
  G.craft=(r,times=1)=>{
    if(!G.unlocks(r))return 0;
    let made=0;
    const stations=G.stations();
    while(made<times&&G.canCraft(r,stations)){
      for(const [id,n] of Object.entries(r.ingredients))removeIngredient(id,n);
      G.giveOrDrop(G.stack(r.id,r.count));
      made++;
    }
    if(made){
      G.sound('craft');
      const p=G.player;
      if(G.ITEMS[r.id].tool?.tier>1&&!p.crafted.has(r.id))G.banner={text:'获得：'+G.ITEMS[r.id].name+'！',until:G.clock+2};
      p.crafted.add(r.id);
      if(G.ITEMS[r.id].kind==='potion'){
        p.stats.potions??={};p.stats.potions[r.id]=(p.stats.potions[r.id]||0)+made;
      }
      if(G.ITEMS[r.id].dish){
        p.stats.dishes??={};p.stats.dishes[r.id]=(p.stats.dishes[r.id]||0)+made;
      }
    }
    return made;
  };
})();
