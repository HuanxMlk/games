(() => {
  const tasks=[
    ['用 WASD 四处走走',p=>p.distance>=5, '用左下角的摇杆走走，或点一下地面走过去'],
    ['对着树按住左键，砍下 3 块原木',()=>G.count('log')>=3, '点一下树，砍下 3 块原木'],
    ['按 E 打开背包，把原木做成木板',()=>G.count('plank')>=1, '点「背包」，把原木做成木板'],
    ['做一个工作台，右键放在地上',p=>p.placed.has('workbench'), '做一个工作台，选中它，再点一下地面放下'],
    ['靠近工作台，做一把木镐',()=>G.count('wood_pick')>=1, '靠近工作台，做一把木镐'],
    ['去灰色的山里挖 5 块石头',p=>(p.collected.stone||0)>=5, '去灰色的山里挖 5 块石头'],
    ['挖到黑色的煤矿，做几支火把',()=>G.count('torch')>=1, '挖到黑色的煤矿，做几支火把'],
    ['天黑前在家门口插上火把（夜里怪物怕光）',p=>p.placed.has('torch'), '选中火把，点一下家门口的地面插上（夜里怪物怕光）'],
    ['做一把石镐，去山的深处找铁矿',()=>G.count('iron_ore')>=1, '做一把石镐，去山的深处找铁矿'],
    ['造一个熔炉，把铁矿石炼成铁锭',()=>G.count('iron')>=1, '造一个熔炉，把铁矿石炼成铁锭']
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
