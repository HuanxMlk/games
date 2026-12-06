(() => {
  const item=G.addItem,recipe=G.addRecipe;
  const add=(id,name,color,food=0,props={})=>{
    const data={color,...props};
    if(food)data.food=food;
    if(G.ITEMS[id])Object.assign(G.ITEMS[id],data,food?{kind:'food'}:{});
    else item(id,name,food?'food':'material',data);
  };
  G.CROPS={};
  for(const [id,name,color,food,seed,days,count,extra] of [
    ['wheat','小麦','#e8c16b',0,'wheat_seed',1.5,[2,2],{fertile:['main','reef','marsh'],banned:['ash'],sell:3}],
    ['carrot','胡萝卜','#f49759',3,'carrot',2,[2,3],{fertile:['main','marsh'],banned:['ash'],sell:4}],
    ['potato','土豆','#cda777',1,'potato',2,[2,4],{banned:['ash'],sell:3}],
    ['tomato','番茄','#e96b65',3,'tomato_seed',2.5,[2,2],{repeat:1,fertile:['main','reef'],banned:['frost','ash'],heal:1,sell:5}],
    ['corn','玉米','#ffd577',2,'corn_seed',3,[2,2],{fertile:['main','reef'],banned:['frost','ash'],sell:6}],
    ['pumpkin','南瓜','#fa9a56',4,'pumpkin_seed',3,[1,1],{fertile:['main','marsh'],banned:['frost','ash'],sell:15}],
    ['pepper','火椒','#e65c59',2,'pepper_seed',2,[2,2],{repeat:1,fertile:['main','ash'],banned:['frost'],buff:['warm',60],sell:6}],
    ['snow_radish','雪萝卜','#e2eaf7',3,'snow_radish',2,[2,3],{fertile:['main','frost'],banned:['ash'],buff:['cool',60],sell:5}],
    ['star_herb','星露草','#91deff',0,'star_herb_seed',3,[1,1],{starLight:true,sell:30}]
  ]){
    const {heal,buff,sell}=extra;
    add(id,name,color,food,{heal,buff,sell,plant:true});
    if(seed!==id&&!G.ITEMS[seed])add(seed,name+'种子',color,0,{plant:true});
    G.ITEMS[seed].crop=id;
    G.CROPS[id]={name,color,seed,days,count,...extra};
  }
  for(const [id,name,color,food,props] of [
    ['honey','蜂蜜','#e9b852',4,{heal:2}],['egg','蛋','#ffedd0',0,{}],['rabbit_fur','兔毛','#e2d5c6',0,{}],
    ['compost_soil','腐殖土','#977054',0,{plant:true}],['seaweed','海藻','#77b38a',0,{plant:true}],
    ['bottle','漂流瓶','#a1cfb6',0,{}],['mushroom','蘑菇','#dbc5ad',2,{foodStatus:['poison',4,1,.2]}],
    ['coconut','椰子','#b49770',3,{heal:1}],['snowberry','雪莓','#b98ae4',3,{}],['reed','芦苇','#9ea762',0,{plant:true}]
  ])add(id,name,color,food,props);
  G.WATERING={
    wood_can:{name:'木水壶',uses:10,size:1,ingredients:{plank:4,wax:1},station:'workbench'},
    iron_can:{name:'铁水壶',uses:30,size:3,ingredients:{iron:3},station:'anvil'}
  };
  G.toolNames.watering='水壶';G.toolNames.rod='钓竿';G.toolNames.shears='剪刀';
  for(const [id,w] of Object.entries(G.WATERING)){
    item(id,w.name,'tool',{stack:1,color:'#83b4c9',water:w,tool:{type:'watering',tier:1,dur:w.uses}});
    recipe(id,1,w.ingredients,w.station,'工具');
  }
  item('iron_hoe','铁锄','tool',{stack:1,color:'#e4ebef',tool:{type:'hoe',tier:3,dur:250,dmg:2},tilledSize:3});
  item('star_hoe','星锄','tool',{stack:1,color:'#e3b9fe',tool:{type:'hoe',tier:5,dur:1200,dmg:3},tilledSize:9});
  recipe('iron_hoe',1,{iron:2,stick:2},'anvil','工具');recipe('star_hoe',1,{starsteel:1,stick:2},'starforge','工具');
  item('shears','剪刀','tool',{stack:1,color:'#d1dae7',tool:{type:'shears',tier:2,dur:160,dmg:1}});
  recipe('shears',1,{iron:2},'anvil','工具');
  for(const [id,name,dur,mult,color,ingredients,station] of [
    ['wood_rod','木钓竿',150,1,'#ac7a54',{stick:3,rope:2},'workbench'],
    ['iron_rod','铁钓竿',350,1.15,'#d4dce3',{iron:2,rope:2,stick:2},'anvil'],
    ['star_rod','星晶钓竿',700,1.3,'#9ddfff',{crystal:3,gold:1,rope:2},'starforge']
  ]){
    item(id,name,'tool',{stack:1,color,rod:mult,tool:{type:'rod',tier:1,dur}});
    recipe(id,1,ingredients,station,'工具');
  }
  G.FISH={};
  for(const [key,name,region,condition,difficulty,weight,sell,color,cm] of [
    ['silverfin','银鳞鱼','sea',null,1,40,4,'#b9dcea',18],
    ['striped_bass','斑纹鲈','main','day',1,25,6,'#8bb291',27],
    ['moon_catfish','月光鲶','main','night',2,20,10,'#8797db',31],
    ['gold_carp','金鳞鲤','main','rain',3,6,60,'#ffca63',35],
    ['reef_fish','珊瑚鱼','reef','day',1,35,6,'#ffb29a',16],
    ['bubble_puffer','气泡鲀','reef',null,2,15,12,'#f3d37c',19],
    ['reef_eel','礁鳗','reef','night',3,10,20,'#c0a2dd',60],
    ['starray','星点鳐','reef','noon',4,3,90,'#d2a4f5',38],
    ['mud_whisker','泥须鱼','marsh',null,1,35,5,'#b0997b',24],
    ['mist_scale','雾鳞鱼','marsh','fog',2,20,14,'#bacad3',20],
    ['lantern_fish','萤灯鱼','marsh','night',3,10,22,'#adf1c4',23],
    ['icefin','冰鳍鱼','frost',null,2,35,8,'#c0edf7',16],
    ['snow_trout','雪鳟','frost','snow',2,20,14,'#f8cbdb',28],
    ['aurora_fish','极光鱼','frost','aurora',5,4,200,'#93efcc',40],
    ['magma_scale','熔鳞鱼','ash','lava',3,30,30,'#f3997b',32],
    ['ember_eel','烬尾鳗','ash','lava_night',4,8,80,'#e97858',72],
    ['blind_fish','盲眼鱼','cavern',null,2,40,10,'#e9b1c0',12],
    ['crystal_bone','晶骨鱼','cavern',null,4,6,100,'#a8c9ff',36],
    ['abyss_shade','渊影鱼','main','abyss',5,2,500,'#67649c',80]
  ]){
    add(key,name,color,2,{fish:true,sell});G.FISH[key]={key,name,region,condition,difficulty,weight,sell,color,cm};
  }
  G.fishingPace=[[.3,1.6,2],[.24,1.3,3],[.18,1,3],[.14,.8,4],[.1,.7,5]];
  G.fishingJunk=[[['seaweed',1],40],[['log',1],30],[['fiber',2],20],[['bottle',1],10]];
  G.fishingTreasure=[[['pearl',1],15],[['wheat_seed',3],20],[['stardust',1],10],[['iron',3],15],
    [['lucky_shell',1],3],[['angler_glove',1],2]];
  G.ITEM_GROUPS={fish:{name:'任意鱼',icon:'silverfin',has:id=>!!G.ITEMS[id]?.fish},fuel:{name:'煤块或木炭',icon:'coal',has:id=>id==='coal'||id==='charcoal'}};
  for(const [id,key,name,color,shape,props] of [
    [63,'crop','作物','#77b459','crop',{hardness:0,drops:[]}],
    [64,'scarecrow','稻草人','#bd9666','scarecrow',{solid:true}],
    [65,'beehive','蜂箱','#daad5d','apiary',{solid:true,tall:true}],
    [66,'feeder','饲料槽','#b88860','feeder',{solid:true,capacity:6}],
    [67,'rain_barrel','雨水桶','#787ba1','barrel',{solid:true,tall:true}],
    [68,'compost','堆肥箱','#917853','compost',{solid:true,tall:true}],
    [92,'cookpot','灶台','#82889c','stove',{solid:true,tall:true,light:2.5,station:true}]
  ]){
    G.addObject(id,key,name,{color,shape,...props});
    if(key!=='crop')item(key,name,'place',{place:key,color});
  }
  for(const [id,ingredients,station='workbench'] of [
    ['scarecrow',{stick:3,wheat:4,cloth:1}],['beehive',{plank:8,wax:2}],['beehive',{plank:8,honey:1}],
    ['feeder',{plank:6}],['rain_barrel',{plank:6,iron:1}],['compost',{plank:8}],['cookpot',{stone:8,iron:2,coal:1}]
  ])recipe(id,1,ingredients,station,'建筑');
  for(const [id,name,ingredients,food,heal,buff,station='cookpot',extra={}] of [
    ['grilled_fish','烤鱼',{fish:1},6,1,null,'campfire'],
    ['baked_potato','烤土豆',{potato:1},6,0,null,'campfire'],
    ['grilled_corn','烤玉米',{corn:1},5,0,null,'campfire'],
    ['fried_egg','煎蛋',{egg:1},5,1,null,'campfire'],
    ['grilled_mushroom','烤蘑菇',{mushroom:1},4,0,null,'campfire'],
    ['grilled_coconut','烤椰子',{coconut:1},5,2,null,'campfire'],
    ['roast_pumpkin','烤南瓜',{pumpkin:1},8,0,null,'campfire'],
    ['bread','面包',{wheat:3},8,0],
    ['fish_soup','鱼汤',{fish:2},10,4],
    ['mushroom_soup','蘑菇汤',{mushroom:3},9,2,null,'cookpot',{cleanse:'poison'}],
    ['veggie_stew','蔬菜炖锅',{carrot:1,potato:1,tomato:1},12,3,['regen',240]],
    ['honey_bread','蜂蜜面包',{wheat:2,honey:1},10,4],
    ['pumpkin_pie','南瓜派',{pumpkin:1,wheat:1,egg:1},14,2,['luck',300]],
    ['berry_pie','浆果派',{berry:4,wheat:1,egg:1},12,2,['speed',180]],
    ['bun_stew','炖兔肉',{raw_meat:2,carrot:1},14,6,['toughness',180]],
    ['power_skewer','力量烤串',{raw_meat:1,pepper:1,corn:1},10,2,['strength',180]],
    ['seafood_rice','海鲜烩',{fish:2,tomato:1,wheat:1},16,4,['regen',300]],
    ['night_bento','守夜便当',{cooked_meat:1,bread:1,glowcap:1},14,4,['night_vision',300]],
    ['hot_cocoa','寒冬热饮',{pepper:1,honey:1,snowberry:1},6,2,['warm',400]],
    ['shaved_ice','冰沙',{ice:1,snowberry:1,honey:1},6,2,['cool',400]],
    ['lava_sauce','熔岩辣酱',{pepper:3,tomato:1},4,0,['fireproof',240]],
    ['star_candy','星光糖',{star_herb:1,honey:1},4,0,['mana',240]],
    ['coconut_jelly','椰汁冻',{coconut:1,ice:1,honey:1},8,3,['cool',240]],
    ['swamp_gumbo','沼泽杂烩',{mushroom:1,raw_meat:1,reed:1},12,3,['antidote',300]],
    ['corn_chowder','玉米浓汤',{corn:2,potato:1,egg:1},13,3,['toughness',240]],
    ['carrot_salad','胡萝卜沙拉',{carrot:2,tomato:1},9,2,['speed',120]],
    ['omelette','蘑菇蛋饼',{egg:2,mushroom:1},10,3],
    ['feast','节日大餐',{cooked_meat:1,pumpkin_pie:1,veggie_stew:1,honey_bread:1},20,20,['feast',600]]
  ]){
    add(id,name,buff?'#f3bd7f':'#da996a',food,{heal,buff,dish:true,...extra});
    recipe(id,1,ingredients,station,'物品');
  }
  G.ANIMALS={
    fluffbun:{food:['carrot'],product:[['rabbit_fur',.25]]},
    peepbird:{food:['wheat','wheat_seed'],product:[['egg',.5],['feather',.2]]},
    hornwool:{food:['wheat'],product:[],shorn:true}
  };
  G.addMob('peepbird',{name:'咕咕雀',hp:4,speed:2.7,damage:0,color:'#eab56e',drops:[['raw_meat',1],['feather',1,2]]});
  G.addMob('hornwool',{name:'毛角羊',hp:9,speed:2.4,damage:0,color:'#e8decc',drops:[['wool',1],['raw_meat',1,2]]});
  G.addMob('night_rat',{name:'夜啮鼠',hp:7,speed:2.7,damage:1,color:'#7d6d8d',drops:[['fiber',1]]});
  G.addMob('bees',{name:'野蜂群',hp:2,speed:3.1,damage:1,radius:.22,color:'#edc05d',drops:[]});
  G.OBJECTS[G.objectId.tallgrass].drops.push(['wheat_seed',1,1,.08]);
})();
