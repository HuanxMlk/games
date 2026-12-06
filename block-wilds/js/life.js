(() => {
  let updateAt=0;
  G.resetLife=()=>{updateAt=0;G.stopFishing();};
  G.dawn=()=>{
    G.refreshDriftwood();G.farmDawn(G.world,G.currentRegion);G.animalDawn(G.world,G.currentRegion);
    G.eventDawn();G.onDawn?.();
  };
  G.resumeLife=(world,elapsed)=>{
    updateAt=0;
    if(elapsed>0){G.farmDawn(world,G.currentRegion,true);G.animalDawn(world,G.currentRegion);}
    G.tickHives();
  };
  G.lifeStep=dt=>{
    G.updateFishing();G.updateAnimals(dt);
    if(updateAt>G.clock)return;
    updateAt=G.clock+1;G.tickHives();G.farmNight();G.refreshVines();
  };
})();
