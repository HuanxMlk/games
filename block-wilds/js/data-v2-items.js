(() => {
  G.addItem=(id,name,kind,props={})=>{
    if(Object.hasOwn(G.ITEMS,id))throw Error('物品名称重复');
    G.ITEMS[id]={id,name,kind,stack:64,icon:'item:'+id,...props};
  };
  G.addRecipe=(id,count,ingredients,station=null,category='物品')=>{
    G.RECIPES.push({id,count,ingredients,station,category});
  };
})();
(() => {
  const materials=[
    ['red_flower','红花','#ff8fb1'],['yellow_flower','黄花','#ffe36a'],['purple_flower','紫花','#b48cff'],['white_flower','白花','#fff8dd'],
    ['red_dye','红染料','#e56d87'],['yellow_dye','黄染料','#f6c552'],['purple_dye','紫染料','#aa79df'],['blue_dye','蓝染料','#78badb'],
    ['rope','绳子','#baa56f'],['wax','蜂蜡','#ffd272'],['ancient_brick','古砖','#9894af'],
    ['clay','黏土','#b57259'],['brick','砖','#b46041'],['sand','沙子','#e3cf8f'],['glass','玻璃','#a8e2eb'],
    ['basalt','玄武岩','#585566'],['ice','冰','#a9d8f0'],['paper','纸','#f4e3c0'],['cloth','布','#ead4b1'],
    ['wool','羊毛','#eee9d8'],['snowball','雪球','#d6ebfc'],['stardust','星尘','#d8aaff'],
    ['wheat_seed','小麦种子','#ceae6a'],['wood_arrow','木箭','#ad855d'],['glowcap','萤光菇','#7fffd4'],['firefly','萤火虫','#d7ff77']
  ];
  for(const [id,name,color] of materials)G.addItem(id,name,'material',{color});
  G.addItem('honey','蜂蜜','food',{color:'#e9b852',food:3});
  G.addItem('potato','土豆','food',{color:'#b78a56',food:3});
  G.addItem('wood_bow','木弓','tool',{stack:1,color:'#b89061',tool:{type:'bow',tier:1,dur:150,dmg:3}});
  G.addItem('heal_potion','回复药水','heal',{color:'#eb6888',heal:8});
  G.toolNames.shovel='铲';G.toolNames.hoe='锄';G.toolNames.bow='弓';
  for(const [tier,key,name,dur,material,color] of [
    [1,'wood','木',60,'plank','#c49562'],[2,'stone','石',130,'stone','#aeb1ba'],
    [3,'iron','铁',250,'iron','#e1e7e9'],[4,'crystal','星晶',600,'crystal','#75e4ff']
  ]){
    const id=key+'_shovel';
    G.addItem(id,name+'铲','tool',{stack:1,color,tool:{type:'shovel',tier,dur,dmg:tier}});
    G.addRecipe(id,1,{[material]:2,stick:2,...(tier===4?{gold:1}:{})},tier<3?'workbench':'anvil','工具');
  }
  G.addItem('wood_hoe','木锄','tool',{stack:1,color:'#c49562',tool:{type:'hoe',tier:1,dur:60,dmg:1}});
  G.addRecipe('wood_hoe',1,{plank:2,stick:2},'workbench','工具');
  for(const key of ['fence','fence_gate','brick_wall','glass_wall','basalt_wall','frost_wall','iron_door','window',
    'bed','table','chair','bookshelf','flowerpot','easel','banner','sign','color_lamp','statue','snowman',
    'clock','big_chest','firefly_jar','anvil','loom']){
    const o=G.OBJECTS[G.objectId[key]];
    G.addItem(key,o.name,'place',{place:key,color:o.color});
  }
  for(const key of ['path','brick_floor','carpet_red','carpet_blue']){
    const g=G.GROUNDS[G.groundId[key]];
    G.addItem(key,g.name,'floor',{floor:key,color:g.colors[0]});
  }
  for(const [id,count,ingredients,station='workbench',category='建筑'] of [
    ['rope',1,{fiber:3},'workbench','物品'],['paper',2,{fiber:3},'workbench','物品'],
    ['glass',1,{sand:2},'furnace','物品'],['brick',1,{clay:1},'furnace','物品'],
    ['fence',4,{stick:4,plank:2}],['fence_gate',1,{stick:2,plank:3}],
    ['window',2,{plank:2,glass:1}],['glass_wall',2,{glass:2}],
    ['brick_wall',2,{brick:4}],['frost_wall',2,{ice:2,stone:2}],['basalt_wall',2,{basalt:3}],
    ['iron_door',1,{iron:6},'anvil'],['path',4,{stone:2,sand:1}],['brick_floor',4,{brick:2}],
    ['table',1,{plank:6}],['chair',2,{plank:4,stick:2}],['bookshelf',1,{plank:6,paper:6}],
    ['flowerpot',2,{clay:2,brick:1}],['sign',2,{plank:2,stick:1}],
    ['clock',1,{plank:6,gold:1,glass:1}],['statue',1,{stone:20,stardust:1}],
    ['snowman',1,{snowball:6,stick:2,coal:2}],['big_chest',1,{chest:2,iron:1}],
    ['anvil',1,{iron:5,stone:4}],['loom',1,{plank:6,rope:2}],['cloth',1,{fiber:6},'loom','物品'],
    ['cloth',1,{wool:2},'loom','物品'],['bed',1,{plank:6,cloth:3,wool:2},'loom'],
    ['carpet_red',4,{cloth:2,red_dye:1},'loom'],['carpet_blue',4,{cloth:2,blue_dye:1},'loom']
  ])G.addRecipe(id,count,ingredients,station,category);
  for(const [c,colorName,dye,flower] of [
    [0,'暖黄','yellow_dye','yellow_flower'],[1,'粉色','red_dye','red_flower'],
    [2,'绿色','blue_dye','white_flower'],[3,'紫色','purple_dye','purple_flower']
  ]){
    G.addRecipe(dye,2,{[flower]:2,...(c===2?{stardust:1}:{})},'workbench');
    const rgb=G.buildColors.lamps[c];
    for(const [key,recipe] of [
      ['color_lamp',{glass:1,gold:1,[dye]:1,glowcap:1}],
      ['banner',{cloth:3,stick:1,[dye]:1}],
      ['bed',{bed:1,[dye]:1}]
    ]){
      const base=G.ITEMS[key],id=key+'_'+c;
      G.addItem(id,colorName+base.name,'place',{place:key,color:'rgb('+rgb.join(',')+')',variant:c});
      G.addRecipe(id,1,recipe,key==='color_lamp'?'workbench':'loom','建筑');
    }
    G.addRecipe('easel',1,{stick:4,cloth:1,[dye]:2},'workbench','建筑');
  }
  G.flowerItems=['red_flower','yellow_flower','purple_flower','white_flower'];
})();
