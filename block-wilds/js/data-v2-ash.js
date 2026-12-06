(() => {
  G.addGround(13,'ash','灰烬地',['#5a5452','#454049','#77706c']);
  G.addGround(14,'basalt_floor','玄武岩地',['#3d3a40','#34303b','#57535b']);
  for(const [id,key,name,color,shape,props] of [
    [50,'sulfur','硫磺堆','#e1b85e','mineral',{hardness:1.2,tool:'pick',tier:1,drops:[['sulfur',2]]}],
    [51,'ember_ore','烬晶矿','#df8557','mineral',{solid:true,tall:true,hardness:7,tool:'pick',tier:4,light:2,lightColor:[255,117,68],drops:[['ember_crystal',1,2]]}],
    [52,'lavaglass_ore','熔岩玻璃矿','#984d57','mineral',{solid:true,tall:true,hardness:5,tool:'pick',tier:3,drops:[['magma_glass',1]]}],
    [53,'basalt','玄武岩','#625966','masonry',{solid:true,tall:true,hardness:3,tool:'pick',tier:2,drops:[['basalt',1]]}],
    [54,'geyser','间歇泉','#99a9a9','shaft',{hardness:0,drops:[]}],
    [97,'star_gate','星门','#ae91e7','gate',{light:3,lightColor:[188,143,252],tool:'pick',tier:1}]
  ])G.addObject(id,key,name,{color,shape,...props});
  G.addItem('star_gate','星门','place',{color:'#b6a0e8',place:'star_gate'});
  G.addItem('keeper_lamp','守灯人之灯','quest',{color:'#ffdea3',stack:1,keyItem:true});
  G.addRecipe('starforge',1,{silver:4,crystal:6,gold:4,magma_glass:2},'anvil','建筑');
  G.addRecipe('starforge',1,{silver:4,crystal:6,gold:4,glass:6},'anvil','建筑');
  G.addRecipe('starsteel',1,{silver:1,frost_iron:1,ember_crystal:1,crystal:1},'starforge');
  G.addRecipe('star_gate',2,{starsteel:2,crystal:4,stardust:4},'starforge','建筑');
  G.addRecipe('keeper_lamp',1,{ancient_wick:1,starsteel:2,crystal:8,gold:4},'starforge');
  G.RECIPES.at(-1).quest=23;
  G.tierNames[5]='星钢';
  for(const [type,dmg,required] of [['pick',7,3],['axe',8,3],['shovel',5,2]]){
    const id='star_'+type;
    G.addItem(id,'星钢'+G.toolNames[type],'tool',{stack:1,color:'#e2d7fb',tool:{type,dur:1200,tier:5,dmg}});
    G.addRecipe(id,1,{starsteel:required,crystal:1,stick:2},'starforge','工具');
  }
  for(const [id,name,hp,speed,damage,color,props] of [
    ['slagworm','熔渣虫',18,1.4,3,'#a47863',{elem:{frost:1.5},drops:[['sulfur',1],['ember_crystal',1,1,.2]]}],
    ['ember_bat','烬蝠',5,4,2,'#b07167',{drops:[['bone',1],['sulfur',1,1,.3]]}],
    ['basalt_guard','玄岩卫',50,1,6,'#86737e',{wallDamage:10,armored:true,stone:true,elem:{physical:.7,frost:1.5},drops:[['basalt',4],['ember_crystal',1,1,.3]]}],
    ['ash_blob','烬影团',8,2.2,2,'#a15d62',{drops:[['gel',1],['sulfur',1,1,.3]]}],
    ['ember_colossus','熔心巨像',380,1.4,6,'#c08369',{radius:1.3,kbResist:1,elem:{frost:1.5}}]
  ])G.addMob(id,{name,hp,speed,damage,color,...props});
  G.BOSS_DATA.ember_colossus={
    name:'熔心巨像',title:'沉睡的火山',line:'沉睡的火山睁开了眼睛。',region:'ash',hp:380,radius:1.3,color:'#d79771',arena:11,
    coins:260,stages:[{speed:1.35},{speed:1.6}],
    drops:[['core_ember',1],['life_fruit',1],['magma_maul',1],['ember_crystal',6],['magma_glass',8]],
    attacks:[
      {key:'shockwave',weight:5,cooldown:4,windup:.9,range:22,damage:6,radius:11,shape:'circle'},
      {key:'lava_drop',weight:4,cooldown:3,windup:.6,range:15,damage:2,radius:1.4,shape:'circle',target:true},
      {key:'flamestream',weight:3,cooldown:4,windup:1,range:7.5,damage:3,radius:7,arc:2*Math.PI/3,shape:'fan'},
      {key:'grab_throw',weight:2,cooldown:5,windup:.6,range:2.1,damage:5,radius:2,shape:'circle'}
    ]
  };
  G.STORY.diaries=[
    '第一天。火山醒了，我们在灰里找到了第四颗星核。它烫得像一颗心脏。',
    '巨像是我们造的。为了守住星核，我们把熔岩封进了石头里。现在它不认得我们了。',
    '暗潮一年比一年近。古坛的灯芯开始发暗。老师说，要同时点亮四颗星核。',
    '我们把星核分开藏好。等有一天，有人能找回它们。',
    '如果你读到这里，说明你走了很远。别怕黑。只要灯亮着，我们就还有办法找到彼此。'
  ];
  G.STORY.ashLoot=[['ember_crystal',4],['magma_glass',6],['cool_jade',1],['potion_fire',3]];
  G.STORY.questSteps.push(
    ['去烬火岛，找到守灯人的日记','ash','diary1'],['找齐五页守灯人日记','ash'],
    ['击败烬火岛的守护者','ash','arena']
  );
})();
