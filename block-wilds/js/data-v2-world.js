(() => {
  G.groundId=Object.fromEntries(G.GROUNDS.map(ground=>[ground.key,ground.id]));
  G.addGround=(id,key,name,colors,props={})=>{
    if(G.GROUNDS[id]||Object.hasOwn(G.groundId,key))throw Error('地面编号或名称重复');
    G.GROUNDS[id]={id,key,name,colors,walk:true,place:true,...props};
    G.groundId[key]=id;
  };
  G.addObject=(id,key,name,props={})=>{
    if(G.OBJECTS[id]||Object.hasOwn(G.objectId,key))throw Error('物体编号或名称重复');
    G.OBJECTS[id]={id,key,name,hardness:1,tool:'axe',tier:0,color:'#9b8366',drops:[[key,1]],...props};
    G.objectId[key]=id;
  };
})();
