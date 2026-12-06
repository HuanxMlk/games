(() => {
  const grounds = [
    ['deep_water','深水','#2a6f9e','#22608a','#5aa0c8'],
    ['water','浅水','#4aa3c9','#3b8db3','#a8e0f0'],
    ['sand','沙滩','#e3cf8f','#d4bd78','#f0e0aa'],
    ['grass','草地','#5fa548','#4e9140','#76bb55','#8fd16a'],
    ['forest','林地','#3f7d3a','#336a30','#7a8f3a','#a0672f'],
    ['dirt','泥地','#8a6a45','#76593a','#a07c52'],
    ['rock_floor','石地','#6b6f77','#5d6168','#7b8088'],
    ['wood_floor','木地板','#b07b45','#8f5f33','#d79b58'],
    ['stone_floor','石砖地','#86858c','#565962','#a4a1aa']
  ];
  G.GROUNDS = grounds.map(([key,name,...colors],id)=>({id,key,name,colors,walk:id!==0,place:id>=2}));
  const objects = [
    ['tree','树',1,0,3,'axe',0,[['log',3],['sapling',1,1,.3]],0,'#235c29'],
    ['bush','浆果丛',1,0,.6,'axe',0,[['fiber',2]],0,'#518730'],
    ['tallgrass','高草',0,0,.2,null,0,[['fiber',1,1,.6]],0,'#78b345'],
    ['pebbles','碎石堆',0,0,.8,'pick',0,[['stone',2]],0,'#a8a5a1'],
    ['stone','岩石',1,1,2.5,'pick',1,[['stone',1]],0,'#9aa0a8'],
    ['coal_ore','煤矿',1,1,3,'pick',1,[['coal',1,2]],0,'#24242a'],
    ['iron_ore','铁矿',1,1,4,'pick',2,[['iron_ore',1]],0,'#d8a27e'],
    ['gold_ore','金矿',1,1,4.5,'pick',3,[['gold_ore',1]],0,'#ffd34d'],
    ['crystal_ore','星晶矿',1,1,6,'pick',3,[['crystal',1,2]],2,'#6fe3ff'],
    ['wood_wall','木墙',1,1,1.5,'axe',0,null,0,'#b07b45'],
    ['stone_wall','石墙',1,1,3,'pick',1,null,0,'#92919b'],
    ['door','木门',1,1,1,'axe',0,null,0,'#ba854d'],
    ['torch','火把',0,0,.1,null,0,null,5.5,'#ffb340'],
    ['campfire','篝火',1,0,1,'axe',0,null,7,'#ff6a2a'],
    ['workbench','工作台',1,1,1,'axe',0,null,0,'#bb854d'],
    ['furnace','熔炉',1,1,2,'pick',1,null,3,'#7d7985'],
    ['chest','箱子',1,1,1,'axe',0,null,0,'#ba914d'],
    ['bedroll','睡袋',0,0,.5,null,0,null,0,'#388288'],
    ['lantern','星光灯',1,0,.5,null,0,null,8,'#92ddff'],
    ['sapling','树苗',0,0,.1,null,0,null,0,'#76bb55'],
    ['bag','遗落包',0,0,0,null,0,[],0,'#ab5361']
  ];
  G.OBJECTS = [null,...objects.map(([key,name,solid,tall,hardness,tool,tier,drops,light,color],i)=>
    ({id:i+1,key,name,solid:!!solid,tall:!!tall,hardness,tool,tier,drops:drops||[[key,1]],light,color}))];
  G.objectId = Object.fromEntries(G.OBJECTS.slice(1).map(o=>[o.key,o.id]));
  G.ITEMS = {};
  function item(id,name,kind,props={}) { G.ITEMS[id]={id,name,kind,stack:64,icon:'item:'+id,...props}; }
  [
    ['log','原木','#846044'],['plank','木板','#c49159'],['stick','木棍','#bb824d'],
    ['stone','石块','#a8abb0'],['coal','煤块','#535461'],['iron_ore','铁矿石','#d8a27e'],
    ['iron','铁锭','#c9cbd5'],['gold_ore','金矿石','#e0a82e'],['gold','金锭','#ffd34d'],
    ['crystal','星晶','#6fe3ff'],['fiber','植物纤维','#9acb64'],['gel','暗凝胶','#9364c8'],
    ['eye_shard','幽瞳碎片','#bd83ff'],['shell','甲壳','#a39176']
  ].forEach(([id,name,color])=>item(id,name,'material',{color}));
  const tiers = [['wood','木',60,[2,3,4],'#c49562'],['stone','石',130,[3,4,5],'#aeb1ba'],
    ['iron','铁',250,[4,5,7],'#e1e7e9'],['crystal','星晶',600,[5,6,10],'#75e4ff']];
  G.tierNames=['徒手',...tiers.map(t=>t[1])];
  G.toolNames={pick:'镐',axe:'斧',sword:'剑'};
  tiers.forEach(([prefix,name,dur,dmgs,color],i)=>Object.entries(G.toolNames).forEach(([type,label],j)=>
    item(prefix+'_'+type,name+label,'tool',{stack:1,tool:{type,tier:i+1,dur,dmg:dmgs[j]},color})));
  G.OBJECTS.slice(10,21).forEach(o=>item(o.key,o.name,'place',{place:o.key,color:o.color}));
  G.GROUNDS.slice(7).forEach(o=>item(o.key,o.name,'floor',{floor:o.key,color:o.colors[0]}));
  item('berry','浆果','food',{food:3,color:'#e65a64'});
  item('raw_meat','生肉','food',{food:2,color:'#ed978f'});
  item('cooked_meat','烤肉','food',{food:8,heal:2,color:'#c57847'});
  item('bandage','绷带','heal',{heal:5,color:'#f4e5c6'});
  item('shell_armor','甲壳护甲','armor',{stack:1,dur:200,color:'#b4a383'});
  const recipes=[];
  function recipe(id,count,ingredients,station=null) {
    const kind=G.ITEMS[id].kind;
    recipes.push({id,count,ingredients,station,category:kind==='tool'?'工具':['place','floor'].includes(kind)?'建筑':'物品'});
  }
  recipe('plank',4,{log:1}); recipe('stick',4,{plank:2}); recipe('workbench',1,{plank:4});
  recipe('torch',4,{stick:1,coal:1}); recipe('torch',2,{stick:1,gel:1});
  recipe('campfire',1,{log:3,stone:3}); recipe('bandage',1,{fiber:3});
  tiers.forEach(([prefix])=>Object.keys(G.toolNames).forEach(type=>{
    const material=prefix==='wood'?'plank':prefix;
    const ingredients={[material]:type==='sword'?2:3,stick:type==='sword'?1:2};
    if(prefix==='crystal') ingredients.gold=1;
    recipe(prefix+'_'+type,1,ingredients,'workbench');
  }));
  recipe('wood_wall',2,{plank:2}); recipe('wood_floor',4,{plank:2});
  recipe('door',1,{plank:4},'workbench'); recipe('stone_wall',2,{stone:2},'workbench');
  recipe('stone_floor',4,{stone:2},'workbench'); recipe('chest',1,{plank:8},'workbench');
  recipe('furnace',1,{stone:8},'workbench'); recipe('bedroll',1,{fiber:6,plank:2},'workbench');
  recipe('lantern',1,{gold:1,eye_shard:2},'workbench'); recipe('shell_armor',1,{shell:6,fiber:4},'workbench');
  recipe('iron',1,{iron_ore:1,coal:1},'furnace'); recipe('gold',1,{gold_ore:1,coal:1},'furnace');
  recipe('cooked_meat',1,{raw_meat:1},'campfire');
  G.RECIPES=recipes;
  G.MOBS={
    fluffbun:{name:'绒绒兔',hp:4,speed:3.5,damage:0,radius:.32,color:'#fff6e6',drops:[['raw_meat',1],['fiber',1,1,.5]]},
    gloomblob:{name:'影团',hp:8,speed:2.2,damage:2,radius:.35,color:'#563d82',drops:[['gel',1,1,.7]]},
    watcher:{name:'幽瞳',hp:6,speed:1.8,damage:3,radius:.32,color:'#2f5694',drops:[['eye_shard',1]]},
    rockshell:{name:'石壳虫',hp:16,speed:1.6,damage:3,radius:.34,color:'#8b7d6b',drops:[['shell',1,2]]}
  };
})();
