(() => {
  const p=()=>G.player,s=()=>p().stats,q=()=>G.quest;
  const crafted=id=>p().crafted.has(id),seen=id=>p().seen.has(id);
  const boss=id=>!!q().bosses[id],fish=id=>!!s().fish?.[id];
  const homes=()=>Object.values(G.npcData);
  const numbers=[
    ['第一块木头',()=>seen('log')],['石器时代',()=>[...p().crafted].some(id=>id.startsWith('stone_')&&G.ITEMS[id]?.tool)],
    ['炼铁',()=>crafted('iron')],['星晶在手',()=>[...p().crafted].some(id=>id.startsWith('crystal_')&&G.ITEMS[id]?.tool)],
    ['星钢铸成',()=>crafted('starsteel')],['熬过第一夜',()=>G.day>=2],['一周生存',()=>G.day>=7],
    ['月相轮回',()=>G.day>=9],['血月幸存者',()=>s().bloodMoons],['血月猎手',()=>s().defeats?.crimson_walker],
    ['出海',()=>s().voyages],['群岛旅人',()=>q().visited.length>=6],['地底探险家',()=>q().visited.includes('cavern')],
    ['潮汐终结者',()=>boss('coral_king')],['掘地者',()=>boss('worm_king')],['驱雾者',()=>boss('mushroom_mother')],
    ['破冰者',()=>boss('frost_fang')],['熄火者',()=>boss('ember_colossus')],['守灯人',()=>G.cleared],
    ['无伤守护',()=>s().flawlessBoss,true],['农夫',()=>s().harvests],['大丰收',()=>s().harvests>=100],
    ['星露',()=>s().crops?.star_herb],['牧场主',()=>Object.values(G.regions).reduce((n,w)=>n+w.animals.length,0)>=10],
    ['甜蜜',()=>s().honey],['第一条鱼',()=>s().fishCount],['渔夫',()=>Object.keys(s().fish??{}).length>=10],
    ['钓鱼大师',()=>Object.keys(G.FISH).every(fish)],['传说之影',()=>fish('abyss_shade'),true],
    ['厨师',()=>Object.keys(s().dishes??{}).length>=5],['盛宴',()=>crafted('feast')],
    ['药剂师',()=>Object.keys(s().potions??{}).length>=5],['第一位邻居',()=>homes().some(n=>n.home)],
    ['热闹的小镇',()=>homes().every(n=>n.home)],['挚友',()=>homes().some(n=>n.points>=100)],
    ['跑腿专家',()=>s().commissions>=30],['小富翁',()=>p().coins>=1000],['建筑师',()=>s().placed>=500],
    ['温馨小屋',()=>s().comfortLevel>=3],['要塞',()=>Object.values(G.regions)
      .reduce((n,w)=>n+[...w.objData.keys()].filter(i=>[100,101].includes(w.obj[i])).length,0)>=4],
    ['寻宝者',()=>s().treasures],['流星',()=>s().meteors],['漂流瓶',()=>G.events.letters.length>=8],
    ['考古学家',()=>q().steles.length>=4&&q().diaries.length>=5],['伙伴',()=>G.pets.length],
    ['百战',()=>s().kills>=500],['炸山',()=>s().maxBlast>=6,true],['完美弹反',()=>s().parries>=10],
    ['图鉴收藏家',()=>G.codexProgress()>=1],['星海长明',()=>q().done.includes(28)]
  ];
  G.ACHIEVEMENTS=numbers.map(([name,check,hidden],i)=>({id:i+1,name,check,hidden:!!hidden}));
  G.STORY.questSteps.push(
    ['点亮遗迹的四根星火柱','main','ruin'],['在星辉工坊做出守灯人之灯','main'],
    ['把守灯人之灯放上古坛','main','ruin'],['准备迎战暗潮','main','ruin'],
    ['守住古坛，击败渊瞳','main','ruin'],['和五位居民聊聊守灯之后的日子','main']
  );
  G.QUEST_NEEDS={
    14:[13],15:[13],16:[15],17:[16],18:[15],19:[18],20:[18],21:[20],22:[21],23:[14,17,19,22]
  };
  G.CODEX_PLANTS=['tree','bush','tallgrass','flower','palm','willow','reed','lilypad','giant_mushroom','glowcap','pine','snowberry'];
  G.CODEX_BLURBS={
    fluffbun:'耳朵太短，总是听不清远处的动静。',
    gloomblob:'从夜里漏下来的一小团影子。',
    watcher:'在海面升起时，它的眼睛亮得像颗星。',
    sidecrab:'遇到危险时反而横着跑。',
    finback:'浪尖上露出的鳍，比船桨还快。',
    marsh_wisp:'雾里有光的地方，未必更安全。',
    frost_hyena:'冰川的风也追不上它。',
    basalt_guard:'火山沉睡时，它一直守着岩桥。',
    coral_king:'钳子比身子大，背上长着一片礁。',
    worm_king:'石头会碎，饥饿却没有尽头。',
    mushroom_mother:'它每一次做梦，土里都会冒出蘑菇。',
    frost_fang:'雪落了三天，仍然盖不住它的獠牙。',
    ember_colossus:'胸口封着一颗曾照亮群岛的火种。'
  };
  G.relationshipRewards={
    ige:{gift:'spyglass',furniture:'ige_picture',title:'海图的朋友'},
    lin:{gift:'lucky_shell',furniture:'lin_aquarium',title:'潮汐同行者'},
    yue:{gift:'iron_shield',furniture:'yue_rack',title:'铁与火的朋友'},
    tai:{gift:'potion_heal2',count:3,furniture:'tai_herbs',title:'苔屋的来客'},
    rin:{gift:'frost_bow',furniture:'rin_rug',title:'踏雪同行者'}
  };
  for(const [id,name,place,color] of [
    ['ige_picture','伊格的星图挂画','easel','#baa9e9'],['lin_aquarium','小鳞的鱼缸','flowerpot','#83c3d9'],
    ['yue_rack','岳铁的武器架','bookshelf','#baaaa5'],['tai_herbs','苔婆的药草架','bookshelf','#87a58c'],
    ['rin_rug','凛的毛皮地毯','chair','#eee6da']
  ])G.addItem(id,name,'place',{place,color,uniqueDecor:true});
  G.addObject(105,'dig_spot','藏宝点',{hardness:0,drops:[]});
  G.addItem('compass','罗盘','tool',{color:'#d8b377',stack:1});
  G.addItem('spyglass','望远镜','tool',{color:'#ba987c',stack:1,spyglass:true});
  G.addRecipe('compass',1,{iron:2,crystal:1},'workbench','工具');
  G.addRecipe('spyglass',1,{glass:2,gold:1,iron:1},'anvil','工具');
})();
