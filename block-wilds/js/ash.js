(() => {
  const o=G.objectId,g=G.groundId;
  G.diaryAt=t=>t.inside&&G.world.obj[t.i]===o.bottle?G.world.objData.get(t.i)?.diary:undefined;
  G.takeDiary=(t,read=true)=>{
    const page=G.diaryAt(t);
    if(!t.near||!Number.isInteger(page)||!G.STORY.diaries[page])return false;
    const q=G.quest;
    if(!q.diaries.includes(page))q.diaries.push(page);
    G.setObject(t.i,0);G.sound('pickup');G.note('拾到守灯人日记 · '+q.diaries.length+'/5');
    if(read){
      const {element,panel}=G.menuUI;
      panel('reading','守灯人日记 · 第 '+(page+1)+' 页',G.panels.closePanel)
        .append(element('p','',G.STORY.diaries[page]));
    }
    G.saveGame();
    return true;
  };
  G.extendQuestPanel=node=>{
    if(!G.quest.diaries.length)return;
    const {element}=G.menuUI;node.append(element('h3','','守灯人日记'));
    for(const page of G.quest.diaries.slice().sort())node.append(element('p','hint',G.STORY.diaries[page]));
  };
  G.geyserStep=()=>{
    if(G.currentRegion!=='ash'||(G.geyserAt??0)>G.clock)return;
    G.geyserAt=G.clock+.2;
    for(const [i,state] of G.world.objData){
      if(G.world.obj[i]!==o.geyser)continue;
      if(!state.at)state.at=G.worldTime+12+G.hash2(i,G.day,G.seed)*8;
      if(G.worldTime>=state.at+2){state.at=G.worldTime+12+Math.random()*8;state.hit=false;}
      const x=i%G.world.w+.5,y=Math.floor(i/G.world.w)+.5;
      if(G.worldTime<state.at||state.hit||Math.hypot(x-G.player.x,y-G.player.y)>=1.15)continue;
      state.hit=G.damagePlayer(3,{x,y})||state.hit;
    }
  };
  G.drawAsh=ctx=>{
    if(G.currentRegion!=='ash'||G.titleMode)return;
    const {tile,left,top,width,height}=G.view;
    ctx.fillStyle='#fd552d0e';ctx.fillRect(0,0,width,height);
    if(G.weather.key==='heat'){
      ctx.fillStyle='#ffcf8632';
      for(let i=0;i<8;i++){
        const y=height*(i+.6)/9;
        for(let x=0;x<width;x+=20)ctx.fillRect(x,y+Math.sin(x*.018+G.visualTime*2+i)*2,18,1);
      }
    }
    for(const [i,state] of G.world.objData){
      if(G.world.obj[i]!==o.geyser||!state.at||state.at-G.worldTime>1)continue;
      const x=(i%G.world.w+.5)*tile-left,y=(Math.floor(i/G.world.w)+.5)*tile-top;
      if(x<-tile||x>width+tile||y<-tile||y>height+tile)continue;
      const steam=G.worldTime>=state.at?Math.sin(G.visualTime*10)*5+30:10;
      ctx.fillStyle='#f2e6d985';ctx.fillRect(x-4,y-steam,8,steam);
      ctx.fillStyle='#e5d9cc64';ctx.fillRect(x-8,y-steam-5,16,8);
    }
  };
  const gatePoint=(id,w,i)=>({region:id,x:i%w.w+.5,y:Math.floor(i/w.w)+.5});
  function gateState(point){
    const w=G.regions[point?.region];if(!w||!G.inside(point.x,point.y,w))return null;
    const i=G.index(point.x|0,point.y|0,w);
    return w.obj[i]===o.star_gate?w.objData.get(i):null;
  }
  function setGate(point,state){
    const w=G.regions[point.region],i=G.index(point.x|0,point.y|0,w);
    w.objData.set(i,state);
  }
  G.linkGate=t=>{
    const here=gatePoint(G.currentRegion,G.world,t.i),state={};
    for(const [id,w] of Object.entries(G.regions)){
      for(const [i,s] of w.objData){
        if(w.obj[i]!==o.star_gate||id===G.currentRegion&&i===t.i||gateState(s.link))continue;
        const there=gatePoint(id,w,i);
        state.link=there;setGate(there,{...s,link:here});setGate(here,state);
        G.note('两扇星门已经相连');return;
      }
    }
    setGate(here,state);G.note('再放一扇星门来配对');
  };
  G.stepGate=()=>{
    const p=G.player,i=G.index(p.x|0,p.y|0);
    if(G.world.obj[i]!==o.star_gate){p.gateAt=null;p.gateLock=false;return;}
    if(p.gateLock||G.activeBoss||G.regionTransition)return;
    const link=G.world.objData.get(i)?.link;
    if(!gateState(link))return;
    p.gateAt??=G.clock+1;
    if(p.gateAt>G.clock)return;
    p.gateAt=null;p.gateLock=true;
    if(link.region!==G.currentRegion)G.enterRegion(link.region,link.x,link.y);
    else{p.x=G.view.x=link.x;p.y=G.view.y=link.y;}
    G.sound('cast');G.saveGame();
  };
  const count=key=>G.mobs.reduce((sum,m)=>sum+Number(m.key===key),0);
  G.nextRegionSpawn=(x,y,ground)=>{
    if(G.currentRegion!=='ash'||!G.difficultyRules().night)return null;
    if(ground===g.basalt_floor&&count('basalt_guard')<2&&Math.random()<.38)return 'basalt_guard';
    if(count('slagworm')<5&&Math.random()<.62)return 'slagworm';
    if(!G.isNight())return null;
    if(count('ember_bat')<9&&Math.random()<.45)return 'ember_bat';
    if(count('ash_blob')+count('watcher')>=Math.min(5+G.day,14))return null;
    return Math.random()<.18?'watcher':'ash_blob';
  };
  G.nextRegionBehavior=(m,dt,move,path,wander)=>{
    const p=G.player,def=G.MOBS[m.key],dx=p.x-m.x,dy=p.y-m.y,d=G.dist(m,p)||1;
    if(m.key==='slagworm'||m.key==='ash_blob'){
      const [a,b]=path(m,m.key==='ash_blob');move(m,a,b,def.speed,dt,m.key==='ash_blob');
      if(m.key==='slagworm'&&(m.trailAt??0)<=G.clock){
        G.createField('lava',m.x,m.y,.5,4,m);m.trailAt=G.clock+.8;
      }
      if(d<.87&&m.attackAt<=G.clock){
        m.attackAt=G.clock+1.2;if(G.damagePlayer(def.damage,m))G.applyStatus(p,'burn',m.key==='slagworm'?3:1);
      }
    }else if(m.key==='ember_bat'){
      const strike=Math.sin(G.clock*2+m.phase)>.65,radial=strike?1:(d-5)*.2;
      move(m,dx*radial+dy*.45,dy*radial-dx*.45,strike?4:2.6,dt,false,true);
      if(d<.7&&m.attackAt<=G.clock){m.attackAt=G.clock+1;G.damagePlayer(def.damage,m);}
    }else if(m.key==='basalt_guard'){
      m.stompAt??=G.clock+6;
      if(m.warning?.until<=G.clock){
        if(d<2.1)G.damagePlayer(def.damage,m);
        m.warning=null;m.stompAt=G.clock+6;
      }else if(!m.warning&&d<3&&m.stompAt<=G.clock){
        m.warning={x:m.x,y:m.y,radius:2,until:G.clock+.8,duration:.8};
      }else if(!m.warning){
        const [a,b]=path(m,false);move(m,a,b,def.speed,dt);
        if(d<.85&&m.attackAt<=G.clock){m.attackAt=G.clock+1.5;G.damagePlayer(def.damage,m);}
      }
    }else return false;
    return true;
  };
})();
