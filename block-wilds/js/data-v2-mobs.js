(() => {
  G.addMob=(key,stats)=>{
    if(Object.hasOwn(G.MOBS,key))throw Error('生物名称重复');
    G.MOBS[key]={radius:.34,kbResist:0,drops:[],...stats};
  };
})();
