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
(() => {
  for(const [id,key,name,colors,props] of [
    [17,'tilled','耕地',['#6e4f30','#5c4127','#86613c'],{place:false,pattern:'furrow'}],
    [18,'tilled_wet','湿耕地',['#4c3520','#3e2b19','#6a4c30'],{place:false,pattern:'furrow'}],
    [21,'path','碎石小路',['#a39a8a','#8a8273','#bdb5a5'],{speed:1.2,spawn:false}],
    [22,'brick_floor','红砖地',['#a9573f','#6b3628','#b97257'],{pattern:'brick',spawn:false,housing:true}],
    [23,'carpet_red','红地毯',['#b23a48','#81293a','#e3a35a'],{pattern:'carpet',spawn:false,housing:true}],
    [24,'carpet_blue','蓝地毯',['#3a5fb2','#2e4b8f','#a5bbf2'],{pattern:'carpet',spawn:false,housing:true}],
    [25,'ruin_floor','古代石板',['#8a8fa3','#727789','#b9c4e8'],{pattern:'star'}],
    [26,'meadow','花甸',['#5fa548','#538440','#76bb55'],{pattern:'flowers'}]
  ])G.addGround(id,key,name,colors,props);
  const wall=(hp,repair,extra={})=>({hp,repair,solid:true,tall:true,...extra});
  Object.assign(G.OBJECTS[10],wall(30,'plank',{shape:'wall'}));
  Object.assign(G.OBJECTS[11],wall(80,'stone',{shape:'wall'}));
  Object.assign(G.OBJECTS[12],wall(30,'plank',{door:true,shape:'door'}));
  Object.assign(G.OBJECTS[17],{capacity:18});
  for(const id of [14,15,16])G.OBJECTS[id].station=true;
  const ancient={hardness:0,tier:0,tool:null,drops:[],solid:true};
  const decor={decor:true,solid:true};
  const objects=[
    [22,'driftwood','漂流木','#926140','log',{hardness:.5,drops:[['log',1],['stick',2,2,.3],['wheat_seed',1,1,.1]]}],
    [23,'flower','野花','#ff8fb1','flower',{hardness:.1,tool:null,drops:[]}],
    [24,'wild_hive','野蜂巢','#deb04e','hive',{solid:true,hardness:1.5,drops:[['honey',2],['wax',1]]}],
    [25,'wreck','沉船残骸','#9d6146','wreck',{solid:true,tall:true,hardness:4,tier:1,drops:[['plank',6],['rope',2]]}],
    [26,'urn','陶罐','#bc7950','urn',{solid:true,hardness:.3,tool:null,drops:[]}],
    [27,'ruin_wall','古墙','#8a8fa3','masonry',{solid:true,tall:true,hardness:8,tool:'pick',tier:4,drops:[['ancient_brick',1]]}],
    [28,'star_pillar','星火柱','#959dac','pillar',{...ancient,tall:true}],
    [29,'altar','古坛','#9ea7c5','altar',ancient],
    [30,'stele','石碑','#9096a5','stele',{...ancient,tall:true}],
    [31,'ruin_chest','古代宝箱','#b19753','chest',{...ancient,tall:true}],
    [32,'sentinel','石卫像','#8899af','sentinel',{...ancient,tall:true}],
    [33,'old_shaft','古矿井','#705139','shaft',{...ancient,solid:false}],
    [69,'fence','木栅栏','#b07b45','fence',wall(25,'plank',{tall:false})],
    [70,'fence_gate','栅栏门','#bd8e6b','fence',wall(25,'plank',{tall:false,door:true})],
    [71,'brick_wall','砖墙','#a9573f','masonry',wall(120,'brick',{hardness:3,tool:'pick',tier:1})],
    [72,'glass_wall','玻璃墙','#a8e2eb','glass',wall(20,'glass',{hardness:.7,tool:'pick'})],
    [73,'basalt_wall','玄岩墙','#585566','masonry',wall(160,'basalt',{hardness:4,tool:'pick',tier:2})],
    [74,'frost_wall','霜砖墙','#a9d8f0','masonry',wall(100,'ice',{hardness:3,tool:'pick',tier:1})],
    [75,'iron_door','铁门','#a5aebc','door',wall(200,'iron',{door:true,hardness:4,tool:'pick',tier:2})],
    [76,'window','木窗','#a98762','window',wall(30,'plank')],
    [77,'bed','床','#388288','bed',{solid:true}],
    [78,'table','桌子','#a6774e','table',decor],
    [79,'chair','椅子','#b8855b','chair',{...decor,solid:false}],
    [80,'bookshelf','书架','#775644','shelf',{...decor,tall:true,extraComfort:1}],
    [81,'flowerpot','花盆','#b06e51','pot',decor],
    [82,'easel','画架','#a47b46','easel',decor],
    [83,'banner','旗帜','#b95070','banner',{...decor,solid:false}],
    [84,'sign','木牌','#c29c6b','sign',{...decor,solid:false}],
    [85,'color_lamp','彩灯','#ffe0a0','lamp',{...decor,light:6,extraComfort:1}],
    [86,'statue','星石雕像','#b0a1bc','statue',{...decor,tall:true,extraComfort:2}],
    [87,'snowman','雪人','#e1f2ff','snowman',decor],
    [88,'clock','座钟','#935c41','clock',{...decor,tall:true}],
    [89,'big_chest','大箱子','#936a47','chest',{solid:true,tall:true,capacity:36}],
    [90,'firefly_jar','萤火瓶','#dbfb8d','lamp',{...decor,solid:false,light:3,lightColor:[211,255,106]}],
    [91,'anvil','铁砧','#7a8493','anvil',{solid:true,station:true,hardness:3,tool:'pick',tier:1}],
    [94,'loom','织布机','#a97a5e','loom',{solid:true,tall:true,station:true}],
    [107,'npc_tent','帐篷','#b48574','tent',{solid:true,tall:true,hardness:2,drops:[['cloth',2]]}],
    [108,'campfire_cold','熄灭的篝火','#6b5044','fire',{solid:true,drops:[['log',1]]}]
  ];
  for(const [id,key,name,color,shape,props] of objects)G.addObject(id,key,name,{color,shape,...props});
  G.buildColors={
    flowers:['#ff8fb1','#ffe36a','#b48cff','#fff8dd'],
    beds:['#388288','#b95070','#b98840','#735295'],
    lamps:[[255,208,133],[255,135,173],[120,242,172],[189,134,255]]
  };
})();
