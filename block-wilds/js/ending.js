(() => {
  const close=()=>G.panels.closePanel();
  G.echoScale=(boss=false)=>G.echo?1+(boss?.3:.5)+(G.echo-1)*.25:1;
  G.echoLabel=level=>level?'回响 '+['','I','II','III','IV','V'][G.clamp(level,1,5)]:'';
  const at=()=>G.regions.main.structures?.ruin??G.regions.main.spawn;
  G.worldStats=(day=G.day)=>{
    const p=G.player,s=p.stats,n=k=>Math.floor(s[k]||0),time=n('playTime');
    const guardians=Object.keys(G.BOSS_DATA).filter(key=>key!=='abyss_eye'&&G.quest.bosses[key]).length;
    return [
      '第 '+day+' 天 · 游玩 '+Math.floor(time/3600)+' 小时 '+Math.floor(time/60)%60+' 分',
      '死亡 '+n('deaths')+' 次 · 击败敌人 '+n('kills')+' 只 · 守护者 '+guardians+'/5',
      '走过 '+Math.floor(p.distance||0)+' 格 · 放置 '+n('placed')+' 块 · 挖掉 '+n('mined')+' 块',
      '钓鱼 '+n('fishCount')+' 条（'+Object.keys(s.fish??{}).length+' 种） · 收获 '+n('harvests')+' 次 · 料理 '+Object.values(s.dishes??{}).reduce((sum,n)=>sum+n,0)+' 道',
      '居民 '+Object.values(G.npcData).filter(n=>n.met).length+'/5 · 图鉴 '+Math.round(G.codexProgress()*100)+'% · 成就 '+G.quest.achievements.length+'/50'
    ];
  };
  function credits(){
    const {element,button,panel}=G.menuUI,node=panel('ending','星海与暗潮');
    const view=element('div','ending-credits'),roll=element('div','ending-roll');
    const residents=Object.keys(G.STORY.endingResidents).filter(key=>G.npcData[key]?.points>=100);
    const lines=['方块荒野 · 星海与暗潮','设计 · 验收　Claude','实现　　　　 Codex','试玩　　　　 每一位守灯人'];
    if(residents.length)lines.push('—— 群岛的居民 ——',...residents.map(key=>
      G.NPC_DATA[key].name+'　「'+G.STORY.endingResidents[key]+'」'));
    lines.push('—— 还有 ——','绒绒兔、影团、幽瞳、石壳虫，','以及所有在夜里出现过的影子。','谢谢你玩到这里。');
    roll.append(...lines.map(line=>element('p','',line)));view.append(roll);
    const animate=()=>{
      const scroll=roll.animate([{transform:'translateY(100%)'},{transform:'translateY(-100%)'}],{duration:30000});
      view.onclick=()=>{scroll.playbackRate=4;};
      scroll.onfinish=()=>{view.hidden=true;};
    };
    node.append(view,button('继续冒险',()=>{
      G.endingScene=null;G.paused=false;close();G.saveGame();
    }),button('回到标题',()=>{
      G.endingScene=null;G.saveGame();G.resetGame(G.makeWorld(G.seedFor('')));G.openTitle();
    }));
    animate();
  }
  function card(){
    G.endingScene={stage:'card'};
    const {element,button,panel}=G.menuUI,node=panel('ending','星海长明');
    node.append(element('h3','earned',G.quest.flags.endingTitle));
    for(const line of G.worldStats(G.clearDay))node.append(element('p','',line));
    node.append(button('观看字幕',credits));
  }
  function intro(){
    const {element,button,panel}=G.menuUI,node=panel('endingIntro','星海与暗潮');
    const lines=G.STORY.ending.map(line=>element('p','',line));
    lines.forEach(line=>line.style.opacity='0');
    node.append(...lines,button('跳到统计',card));
    G.endingScene={stage:'intro',at:performance.now(),lines};G.paused=true;
  }
  function panorama(){
    const w=G.regions.main,canvas=G.canvas(w.w,w.h),ctx=canvas.getContext('2d');
    const terrain=G.GROUNDS.map(tile=>tile.colors[0]);
    const objects=G.OBJECTS.map(tile=>tile?.color);
    for(let i=0;i<w.ground.length;i++){
      ctx.fillStyle=objects[w.obj[i]]??terrain[w.ground[i]];
      ctx.fillRect(i%w.w,Math.floor(i/w.w),1,1);
    }
    return canvas;
  }
  G.drawEndingLandscape=ctx=>{
    const shot=G.endingScene;if(shot?.stage!=='intro'||(shot.zoom??1)>.66)return;
    if(!shot.panorama)shot.panorama=panorama();
    const {width,height}=G.view,alpha=G.clamp((.66-shot.zoom)/.15,0,1);
    const size=Math.min(width,height)*(1.32-(1-shot.zoom)*.59);
    ctx.globalAlpha=alpha;ctx.fillStyle='#193a59';ctx.fillRect(0,0,width,height);
    ctx.drawImage(shot.panorama,(width-size)/2,(height-size)/2,size,size);
    ctx.globalAlpha=1;
  };
  G.endingFrame=now=>{
    const scene=G.endingScene;
    if(scene?.stage!=='intro')return;
    const t=(now-scene.at)/1000;
    for(let n=0;n<scene.lines.length;n++)scene.lines[n].style.opacity=G.clamp((t-n*.78)/.7,0,1);
    scene.zoom=1-.54*G.clamp(t/8,0,1);
    if(t>=8)card();
  };
  G.endingCamera=()=>{
    if(G.endingScene?.stage!=='intro')return null;
    const [x,y]=at(),zoom=G.endingScene.zoom??1;
    return {x:G.player.x+(x-G.player.x)*(1-zoom)*1.7,y:G.player.y+(y-G.player.y-5)*(1-zoom)*1.7,zoom};
  };
  G.winEnding=m=>{
    if(G.cleared)return false;
    const q=G.quest,p=G.player;
    G.cleared=true;G.clearDay=G.day;q.bosses.abyss_eye=true;q.tideReady=true;q.altarLit=true;
    q.flags.raidInterrupted=false;
    p.stats.bossKills=(p.stats.bossKills||0)+1;
    let title=G.difficulty==='hardcore'?'传说中的守灯人':G.clearDay<=20&&p.stats.deaths<=2?'星海守望者':G.clearDay<=30?'群岛的英雄':'坚韧的拓荒者';
    if(G.difficulty==='peaceful')title+='（和平）';
    if(G.codexProgress()>=1)title+=' · 博物学家';
    q.flags.endingTitle=title;G.grantTitle(title);
    G.finishTide();G.clearBoss();
    const [x,y]=at();G.setAltarLight(true);
    for(const [key,count] of G.BOSS_DATA.abyss_eye.drops)G.drop(G.stack(key,count),x,y+2,{force:.5,persistent:true,delay:1});
    p.coins+=1000;
    for(const pet of G.pets)pet.mode='wait';
    G.pets.push({key:'pupil',hp:30,x,y:y+2,region:'main',mode:'follow'});
    p.pet='pupil';
    if(m)G.burst(m.x,m.y,'#ffe692',45);
    [p.x,p.y]=G.regionArrival(G.world,x,y+3);
    G.sound('goal');G.questCheck();G.saveGame();intro();
    if(m){
      const flash=document.querySelector('#region-fade');
      flash.animate([{background:'#fff',opacity:1},{background:'#fff',opacity:0}],{duration:2000});
    }
    return true;
  };
  function launchEcho(s,slot,item){
    G.startWorld('',slot,s.difficulty,'回响世界 '+slot,()=>{
      G.echo=Math.min(5,(s.echo||0)+1);G.echoRecord=s.echoRecord||0;
      G.pastClearDay=s.clearDay??s.pastClearDay??null;
      G.quest.codex=s.quests?.codex??G.quest.codex;
      G.quest.achievements=s.quests?.achievements??[];
      G.quest.titles=s.quests?.titles??[];
      for(const key of s.player.seen??[])if(G.ITEMS[key])G.player.seen.add(key);
      G.player.stats.fish=s.player.stats?.fish??{};
      if(item)G.giveOrDrop({...item,count:1});
    });
  }
  G.openEcho=(source,parent)=>{
    const s=G.readEchoSource(source);if(!s)return;
    const {panel,element,button}=G.menuUI;
    const pick=()=>{
      const node=panel('echo','选择一件随身物品',parent);
      node.append(element('p','hint','新世界保留图鉴、成就和通关记录。'));
      const seen=new Set();
      const items=element('div','pack-actions');
      for(const item of [...s.player.inv,...Object.values(s.player.equip??{})]){
        const def=G.ITEMS[item?.id];
        if(!def||def.keyItem||def.kind==='core'||seen.has(item.id))continue;
        seen.add(item.id);items.append(button(def.name,()=>pickSlot(item)));
      }
      node.append(items,button('空手启程',()=>pickSlot(null)));
    };
    const pickSlot=item=>{
      const node=panel('echo','选择回响存档位',pick);
      for(const slot of [1,2,3]){
        const old=G.saveSummary(slot),start=()=>launchEcho(s,slot,item);
        node.append(button('存档位 '+slot+' · '+(old?.name??(old?'已有存档':'空')),()=>{
          if(!old){start();return;}
          panel('confirm','覆盖存档位 '+slot+'？',()=>pickSlot(item))
            .append(button('覆盖并启程',start),button('取消',()=>pickSlot(item)));
        }));
      }
    };
    pick();
  };
})();
