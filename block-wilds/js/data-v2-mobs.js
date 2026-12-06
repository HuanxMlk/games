(() => {
  G.addMob=(key,stats)=>{
    if(Object.hasOwn(G.MOBS,key))throw Error('生物名称重复');
    G.MOBS[key]={radius:.34,kbResist:0,drops:[],...stats};
  };
})();
G.addMob('tide_colossus',{name:'暗潮巨像',hp:48,speed:1.2,damage:6,color:'#5f4e78',wallDamage:10,drops:[['stardust',1]]});
