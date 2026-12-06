(() => {
  const tasks=[
    ['用 WASD 四处走走',p=>p.distance>=5],
    ['对着树按住左键，砍下 3 块原木',()=>G.count('log')>=3],
    ['按 E 打开背包，把原木做成木板',()=>G.count('plank')>=1],
    ['做一个工作台，右键放在地上',p=>p.placed.has('workbench')],
    ['靠近工作台，做一把木镐',()=>G.count('wood_pick')>=1],
    ['去灰色的山里挖 5 块石头',p=>(p.collected.stone||0)>=5],
    ['挖到黑色的煤矿，做几支火把',()=>G.count('torch')>=1],
    ['天黑前在家门口插上火把（夜里怪物怕光）',p=>p.placed.has('torch')],
    ['做一把石镐，去山的深处找铁矿',()=>G.count('iron_ore')>=1],
    ['造一个熔炉，把铁矿石炼成铁锭',()=>G.count('iron')>=1]
  ];
  G.tutorialTasks=tasks;
  G.updateTutorial=()=>{
    const p=G.player,task=tasks[p.tutorial];
    if(!task||G.dead||p.tutorialUntil>G.clock||!task[1](p))return;
    p.tutorial++;p.tutorialUntil=G.clock+.85;G.sound('goal');
    if(p.tutorial===tasks.length)p.tutorialDoneUntil=G.clock+4;
  };
  G.resetTutorial=()=>{
    const p=G.player;
    p.tutorial=0;p.distance=0;p.placed.clear();p.collected={};p.tutorialUntil=0;p.tutorialDoneUntil=0;
    G.note('引导已重置');
  };
})();
