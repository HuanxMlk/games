(() => {
  const item=G.addItem,recipe=G.addRecipe;
  Object.assign(G.ITEMS.wood_bow,{ranged:{damage:3,charge:.6,range:10,speed:14,ammo:'arrow'}});
  Object.assign(G.ITEMS.wood_arrow,{arrow:true,damage:0});
  Object.assign(G.ITEMS.glowcap,{kind:'food',food:1,mana:3});
  G.MOBS.rockshell.armored=true;G.MOBS.rockshell.stone=true;
  G.MOBS.tide_colossus.armored=true;G.MOBS.tide_colossus.elem={star:1.25};
  Object.assign(G.ITEMS.shell_armor,{equip:'body',reduction:.3,set:'shell'});
  G.toolNames.spear='矛';G.toolNames.hammer='锤';
  const materials=[
    ['feather','羽毛','#f7e3d2'],['bone','骨头','#d0c2a0'],['sulfur','硫磺','#f4c952'],
    ['charcoal','木炭','#554c58'],['starsteel','星钢锭','#ebd9ff'],['frost_iron','霜铁锭','#aee5fe'],
    ['ember_crystal','烬晶','#ff934e'],['magma_glass','熔岩玻璃','#984d57'],['pearl','珍珠','#ffdfeb'],
    ['coral','珊瑚','#efadb3'],['leather','皮革','#a47354'],['pelt','毛皮','#c9beac'],
    ['amber','琥珀','#dd9a55'],['thunder_crystal','雷晶','#f6dd72'],['silver','幽银锭','#b1a7da']
  ];
  for(const [id,label,color] of materials)item(id,label,'material',{color});
  for(const [tier,id,label,mat,dur,color,spear,hammer,station] of [
    [1,'wood','木','plank',60,'#c49562',3,0,'workbench'],
    [2,'stone','石','stone',130,'#aeb1ba',4,6,'workbench'],
    [3,'iron','铁','iron',250,'#d8e2eb',6,9,'anvil'],
    [4,'crystal','星晶','crystal',600,'#79e5ff',8,13,'anvil'],
    [5,'star','星钢','starsteel',1200,'#e4ccff',11,18,'starforge']
  ]){
    const add=(type,damage,count,sticks)=>{
      if(!damage)return;
      const key=id+'_'+type;
      item(key,label+G.toolNames[type],'tool',{stack:1,color,tool:{type,tier,dur,dmg:damage}});
      const extra=tier===5?{crystal:1}:tier===4?{gold:1}:{};
      recipe(key,1,{[mat]:count,stick:sticks,...extra},station,'工具');
    };
    add('spear',spear,2,3);add('hammer',hammer,5,2);
  }
  for(const [id,label,type,dmg,dur,color,extra] of [
    ['frost_sword','霜铁剑','sword',8,400,'#b5eaff',{elem:'frost',inflict:['chill',3,1]}],
    ['frost_hammer','霜铁锤','hammer',11,400,'#b5eaff',{elem:'frost',inflict:['chill',3,2]}],
    ['claw_hammer','巨钳锤','hammer',12,500,'#e87f76',{inflict:['armor_break',4,1,.25]}],
    ['coral_spear','珊瑚矛','spear',7,350,'#efa1af',{waterBoost:1.5}],
    ['spore_blade','孢子刃','sword',9,400,'#94d390',{inflict:['poison',6,1,.3]}],
    ['fang_spear','寒牙矛','spear',12,600,'#c4f3ff',{rollBoost:2}],
    ['magma_maul','熔心巨锤','hammer',20,700,'#ff8d47',{elem:'fire',inflict:['burn',3]}],
    ['worm_fang','蠕王牙','sword',13,600,'#c8b29d',{leech:.08}],
    ['blood_blade','血月刃','sword',15,800,'#e77483',{nightBoost:1.3}],
    ['star_sword','星钢剑','sword',14,1200,'#e4ccff',{elem:'star'}]
  ])item(id,label,'tool',{color,stack:1,tool:{type,dmg,dur,tier:4},...extra});
  recipe('frost_sword',1,{frost_iron:3,stick:1},'anvil','工具');
  recipe('frost_hammer',1,{frost_iron:5,stick:2},'anvil','工具');
  recipe('coral_spear',1,{coral:6,pearl:1,stick:3},'anvil','工具');
  recipe('star_sword',1,{starsteel:2,crystal:1,stick:1},'starforge','工具');
  const ranged=(id,name,damage,dur,color,rules,ingredients,station)=>{
    item(id,name,'tool',{stack:1,color,tool:{type:rules.ammo==='stone'?'sling':'bow',tier:1,dur,dmg:damage},
      ranged:{damage,range:10,speed:14,ammo:'arrow',...rules}});
    recipe(id,1,ingredients,station,'工具');
  };
  ranged('slingshot','弹弓',2,150,'#b19061',{ammo:'stone',cooldown:.6,range:7},{stick:2,fiber:3},'workbench');
  ranged('bone_bow','骨弓',4,300,'#e7d9bb',{charge:.55},{bone:6,rope:3,iron:1},'anvil');
  ranged('frost_bow','霜弓',5,400,'#afe9ff',{charge:.55,inflict:['chill',3,1],elem:'frost'},{frost_iron:3,pelt:2,rope:3},'anvil');
  ranged('star_bow','星弓',7,900,'#d9b2ff',{charge:.5,elem:'star',double:true},{starsteel:3,crystal:4,rope:3},'starforge');
  recipe('wood_bow',1,{stick:3,rope:2},'workbench','工具');
  recipe('wood_arrow',4,{stick:1,stone:1},'workbench');
  recipe('wood_arrow',8,{stick:1,stone:1,feather:1},'workbench');
  for(const [id,label,damage,props,ingredients,count,station] of [
    ['iron_arrow','铁箭',2,{color:'#d0dae3'},{stick:1,iron:1,feather:1},10,'anvil'],
    ['fire_arrow','火箭',1,{color:'#f59764',elem:'fire',inflict:['burn',3]},{wood_arrow:5,sulfur:1},5,'workbench'],
    ['crystal_arrow','星晶箭',4,{color:'#92ebff',pierce:2,elem:'star'},{stick:2,crystal:1,feather:2},10,'anvil']
  ]){
    item(id,label,'material',{arrow:true,damage,...props});recipe(id,count,ingredients,station);
  }
  for(const [id,name,damage,mp,cooldown,range,elem,color,extra,ingredients,station] of [
    ['star_staff','星晶法杖',4,3,.5,9,'star','#a5eaff',{homing:true},{crystal:5,gold:2,stick:1},'alchemy'],
    ['frost_staff','霜杖',3,4,.6,9,'frost','#aadfff',{inflict:['chill',3,2],split:true},{frost_iron:4,crystal:3,ice:4},'starforge'],
    ['ember_staff','烬杖',6,6,.9,7,'fire','#ff9164',{inflict:['burn',3],blast:1.2},{ember_crystal:4,crystal:3,charcoal:4},'starforge'],
    ['tide_staff','潮杖',0,10,4,9,'star','#88e7e0',{healing:true},{pearl:4,coral:6,crystal:3},'starforge']
  ]){
    item(id,name,'tool',{color,stack:1,tool:{type:'staff',tier:4,dur:600,dmg:0},
      ranged:{damage,mp,cooldown,range,elem,speed:12,...extra}});
    recipe(id,1,ingredients,station,'工具');
  }
  G.toolNames.staff='杖';G.toolNames.sling='弹弓';G.toolNames.boomerang='回旋镖';
  item('boomerang','回旋镖','tool',{stack:1,color:'#cea271',tool:{type:'boomerang',tier:1,dur:200,dmg:4},throwable:'return'});
  item('bomb','爆裂果','throwable',{color:'#8d577a',throwable:'blast'});
  recipe('boomerang',1,{plank:4,rope:1},'workbench','工具');
  recipe('charcoal',1,{log:2},'furnace');recipe('bomb',2,{sulfur:2,charcoal:1,fiber:1},'workbench');
  G.addObject(93,'alchemy','炼药台',{solid:true,station:true,color:'#957896',shape:'alchemy'});
  G.addObject(95,'starforge','星辉工坊',{solid:true,tall:true,station:true,light:4,color:'#9d83c4',shape:'anvil'});
  item('alchemy','炼药台','place',{place:'alchemy',color:'#957896'});
  item('starforge','星辉工坊','place',{place:'starforge',color:'#9d83c4'});
  for(const [id,label,block,dur,window,ingredients,station] of [
    ['wood_shield','木盾',.6,100,.15,{plank:6,iron:1},'workbench'],
    ['iron_shield','铁盾',.75,300,.15,{iron:6,plank:2},'anvil'],
    ['coral_shield','珊瑚盾',.75,350,.15,{coral:8,pearl:2,iron:2},'anvil'],
    ['star_shield','星钢盾',.9,1000,.25,{starsteel:4,crystal:2},'starforge']
  ]){
    item(id,label,'shield',{equip:'off',stack:1,color:id==='wood_shield'?'#c99563':'#cbbde8',block,parry:window,dur});
    recipe(id,1,ingredients,station,'工具');
  }
  for(const [key,label,color,head,body,dur,headRecipe,bodyRecipe,station] of [
    ['leather','皮革','#a97857',.05,.12,120,{leather:3},{leather:5},'loom'],
    ['shell','甲壳','#b4a383',.10,.30,200,{shell:4,fiber:2},null,'workbench'],
    ['iron','铁','#c1ccd8',.12,.30,300,{iron:5},{iron:8},'anvil'],
    ['coral','珊瑚','#e8a1ac',.10,.26,300,{coral:6,pearl:1},{coral:10,pearl:2},'anvil'],
    ['frost','霜毛','#d2eff9',.10,.26,300,{pelt:4,frost_iron:2},{pelt:6,frost_iron:3},'anvil'],
    ['ember','烬岩','#c3876e',.14,.32,400,{ember_crystal:2,magma_glass:3},{ember_crystal:4,magma_glass:5},'starforge'],
    ['star','星钢','#d7befe',.18,.40,1000,{starsteel:4},{starsteel:7},'starforge']
  ]){
    item(key+'_helmet',label+'盔','armor',{equip:'head',set:key,stack:1,color,dur,reduction:head});
    recipe(key+'_helmet',1,headRecipe,station,'工具');
    if(bodyRecipe){
      item(key+'_armor',label+'护甲','armor',{equip:'body',set:key,stack:1,color,dur,reduction:body});
      recipe(key+'_armor',1,bodyRecipe,station,'工具');
    }
  }
  item('tide_crown','渊瞳之冠','armor',{equip:'head',stack:1,color:'#a393f0',dur:1000,reduction:.18});
  for(const [id,label,color] of [
    ['glow_pendant','萤光吊坠','#8ff4bb'],['wind_feather','疾风羽','#eae9df'],['tide_ring','潮之戒','#81d9df'],
    ['magnet','磁石','#a1b4cb'],['warm_stone','暖炉石','#f4a169'],['cool_jade','凉玉','#81eed6'],
    ['lucky_shell','幸运贝','#f4d5bd'],['night_eye','夜视瞳','#c697f5'],['vamp_fang','吸血牙','#e1c8d4'],
    ['keeper_badge','守灯人徽章','#f2cf83'],['angler_glove','钓手手套','#b59572'],
    ['amber_charm','琥珀护符','#ffcc66'],['thunder_band','雷环','#ffec8d']
  ])item(id,label,'accessory',{equip:'acc',stack:1,color});
  for(const [id,ingredients,station] of [
    ['wind_feather',{feather:8,gold:1,cloth:1},'anvil'],['magnet',{iron:4,thunder_crystal:1},'anvil'],
    ['glow_pendant',{glowcap:6,gold:1},'alchemy'],['night_eye',{eye_shard:10,gold:2},'alchemy'],
    ['amber_charm',{amber:6,gold:2,stardust:2},'starforge'],['thunder_band',{thunder_crystal:3,silver:2},'starforge'],
    ['leather',{pelt:1},'loom']
  ])recipe(id,1,ingredients,station);
  item('life_fruit','生命果','upgrade',{color:'#ff9e92',stack:1});
  G.statusData={
    poison:{name:'中毒',icon:'☠',color:'#94df6d',duration:6,tick:1.5,damage:1,elem:'poison'},
    burn:{name:'燃烧',icon:'火',color:'#fc9d5a',duration:3,tick:.5,damage:1,elem:'fire'},
    chill:{name:'冰冷',icon:'❄',color:'#9edaff',duration:3},
    frozen:{name:'冻结',icon:'冰',color:'#d4f5ff',duration:1.2,stop:true},
    stun:{name:'眩晕',icon:'★',color:'#ffdc79',duration:.5,stop:true},
    armor_break:{name:'破甲',icon:'裂',color:'#f9979d',duration:4},
    tide_slow:{name:'暗星减速',icon:'◒',color:'#c77de3',duration:.65,move:.5},
    dark:{name:'黑暗',icon:'◐',color:'#bd98fc',duration:4},
    regen:{name:'再生',icon:'＋',color:'#a2e895',tick:5,heal:1},
    speed:{name:'迅捷',icon:'»',color:'#88e9d4',move:1.2},
    strength:{name:'力量',icon:'力',color:'#fbb986',attack:1.25},
    toughness:{name:'坚韧',icon:'坚',color:'#bfcce7',armor:.2},
    night_vision:{name:'夜视',icon:'瞳',color:'#b1b9ed'},
    warm:{name:'温暖',icon:'暖',color:'#ffb27d'},cool:{name:'清凉',icon:'凉',color:'#85e8f0'},
    fireproof:{name:'防火',icon:'火',color:'#f1bc81'},antidote:{name:'抗毒',icon:'叶',color:'#bedc92'},
    luck:{name:'幸运',icon:'✦',color:'#ece7a6'},mana:{name:'星能涌动',icon:'✧',color:'#a3e1ff'},
    feast:{name:'盛宴',icon:'宴',color:'#fcbfcb',tick:6,heal:1},comfort:{name:'舒适',icon:'⌂',color:'#dcbbda'},
    star_blessing:{name:'星火祝福',icon:'星',color:'#b4e2ff'}
  };
})();
