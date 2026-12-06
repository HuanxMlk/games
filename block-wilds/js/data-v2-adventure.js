(() => {
  const o=G.objectId;
  G.addGround(16,'coral_sand','珊瑚沙',['#f2d3c4','#e3b9a6','#fff0e6']);
  for(const [id,key,name,color,shape,props] of [
    [35,'palm','椰子树','#64974e','palm',{solid:true,hardness:3,drops:[['log',2],['coconut',1,2],['palm_sapling',1,1,.2]]}],
    [36,'coral','珊瑚丛','#dd87a1','coral',{solid:true,hardness:1.5,tool:'pick',tier:1,drops:[['coral',1,2]]}],
    [37,'shell_pile','贝壳堆','#ecb298','shell_pile',{hardness:.4,tool:null,drops:[['seashell',2],['pearl',1,1,.05]]}],
    [96,'board','委托板','#bf986e','sign',{solid:true,tall:true}],
    [109,'brazier','古火盆','#a293a6','urn',{solid:true,hardness:0,drops:[]}],
    [110,'boss_seal','封印石','#876289','pillar',{solid:true,tall:true,hardness:0,drops:[]}]
  ])G.addObject(id,key,name,{color,shape,...props});
  G.BOATS={
    raft:{name:'木筏',speed:3.2,dur:120,maxDist:2,capacity:0,color:'#ae8058'},
    sailboat:{name:'帆船',speed:5.5,dur:400,maxDist:3,capacity:9,color:'#eadfca'}
  };
  for(const [id,def] of Object.entries(G.BOATS))G.addItem(id,def.name,'boat',{stack:1,dur:def.dur,color:def.color});
  const addRecipe=(id,count,ingredients,station,category,quest)=>{
    G.addRecipe(id,count,ingredients,station,category);
    if(quest)G.RECIPES.at(-1).quest=quest;
  };
  addRecipe('raft',1,{log:12,rope:4},'workbench','建筑',5);
  addRecipe('sailboat',1,{plank:30,cloth:8,rope:6,iron:4},'anvil','建筑',13);
  G.addItem('board','委托板','place',{place:'board',color:'#bf986e'});
  addRecipe('board',1,{plank:8,paper:3,stick:2},'workbench','建筑','neighbors');
  G.addItem('seashell','贝壳','material',{color:'#e8c1a7',sell:2});
  G.addItem('palm_sapling','椰苗','place',{place:'sapling',growInto:o.palm,color:'#8eb975'});
  const charts={reef:'萤光礁',marsh:'雾沼岛',frost:'霜牙岛',ash:'烬火岛'};
  for(const [id,name] of Object.entries(charts))G.addItem('chart_'+id,name+'海图','chart',{stack:1,color:'#e9cba3',keyItem:true});
  for(const [id,name,color] of [
    ['core_tide','潮之星核','#81d8ed'],['core_mist','雾之星核','#dbadf4'],
    ['core_frost','霜之星核','#d2f2ff'],['core_ember','烬之星核','#ffad71']
  ])G.addItem(id,name,'core',{stack:1,color,keyItem:true});
  Object.assign(G.GROUNDS[1],{swim:true});
  Object.assign(G.GROUNDS[0],{swim:true,deep:true});
  G.addMob('sentinel',{name:'石卫',hp:30,speed:1.6,damage:4,color:'#96a5bb',armored:true,stone:true,drops:[['ancient_brick',2],['stardust',1]]});
  G.addMob('sidecrab',{name:'钳步蟹',hp:10,speed:2.6,damage:2,color:'#e88468',drops:[['seashell',1,2],['bone',1,1,.5]]});
  G.addMob('puffer',{name:'刺鲀',hp:6,speed:1.5,damage:3,color:'#edc67c',drops:[['silverfin',1],['pearl',1,1,.1]]});
  G.addMob('reef_gull',{name:'礁鸥',hp:3,speed:3.5,damage:0,color:'#e7e8de',drops:[['feather',1,2]]});
  G.addMob('tide_shade',{name:'潮影',hp:10,speed:2.4,damage:3,color:'#70bac6',drops:[['gel',1],['pearl',1,1,.3]]});
  G.addMob('finback',{name:'棘鳍鱼',hp:14,speed:4,damage:3,color:'#8eabbd',drops:[['silverfin',2],['bone',1]]});
  G.BOSS_DATA={
    coral_king:{name:'珊瑚钳王',title:'潮汐的看守',line:'沙子在震动……',region:'reef',hp:220,radius:.9,color:'#e9997d',arena:8,
      stages:[{at:.5,speed:1.8},{at:0,speed:2.2}],coins:150,
      drops:[['core_tide',1],['life_fruit',1],['claw_hammer',1],['pearl',5],['coral',8]],
      attacks:[
        {key:'charge',weight:3,cooldown:3,windup:1,range:20,damage:6,length:15,width:1.8,speed:13,shape:'line'},
        {key:'claw',weight:4,cooldown:1.5,windup:.5,range:2.4,damage:4,radius:1.8,arc:2.1,shape:'fan',hits:2},
        {key:'bubbles',weight:3,cooldown:2,windup:.6,range:12,damage:2,count:5,speed:3,shape:'fan',radius:5,arc:1.6},
        {key:'burrow',weight:2,cooldown:4,windup:1,range:12,damage:6,radius:1.2,shape:'circle',target:true},
        {key:'surge',weight:3,cooldown:5,windup:1.2,range:20,damage:4,shape:'circle',radius:8,stage:1}
      ]}
  };
  G.addMob('coral_king',{name:'珊瑚钳王',hp:220,speed:1.8,damage:6,radius:.9,kbResist:1,drops:[],color:'#e9997d'});
  G.NPC_DATA={
    ige:{name:'伊格',role:'学者',region:'main',counts:2,guard:'sentinel',liked:['paper','stardust','ancient_brick','bookshelf'],
      hated:['gel'],color:'#b4916b',stock:[['paper',5,20],['bookshelf',1,120],['sign',5,20],['chart_reef',1,100]],
      help:'那两尊石像醒了！能帮我赶走它们吗？',rescue:'有趣！我叫伊格。看看遗迹里的石碑吧。',
      chat:['石碑的字，我只读懂了一半。','我需要有门、有灯、有床的房间。','四根石柱都亮起来，会发生什么？','书架终于能放下我的笔记了。']},
    lin:{name:'小鳞',role:'渔娘',region:'reef',counts:4,guard:'sidecrab',liked:['pearl','coconut_jelly'],likesFish:true,hated:['snowball'],
      color:'#5bb6c1',stock:[['wood_rod',1,30],['iron_rod',1,150],['angler_glove',1,400],['tomato_seed',3,30],['seaweed',5,10],['coconut_jelly',1,40]],
      help:'嘿！这些螃蟹把我围住了！',rescue:'谢啦！我是小鳞。鱼咬钩时，别犹豫！',
      chat:['下雨鱼最多，可我不爱淋雨。','这里的珍珠像月亮一样亮。','你猜没月亮的晚上会钓到什么？','海够大，才装得下这么多岛。']}
  };
  G.STORY.reefLoot=[['pearl',3],['gold',3],['tide_ring',1]];
  G.STORY.questSteps=[
    ['去寻找古代遗迹','main','ruin'],['打败两尊石卫','main','ruin'],['跟学者伊格聊聊','main','ige'],
    ['读完遗迹的三块石碑','main','ruin'],['给伊格盖一间有床的房子','main','ige'],
    ['在工作台造一只木筏','main'],['乘木筏远航，前往萤光礁','reef','dock'],
    ['救出渔娘小鳞','reef','lin'],['用钓竿钓到一条鱼','reef'],['击败珊瑚钳王','reef','arena'],
    ['把潮之星核嵌入星火柱','main','ruin']
  ];
})();
