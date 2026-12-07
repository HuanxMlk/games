(() => {
  'use strict';
  const D=G.data,C=G.camera;
  let watcher=null;
  let stars=0;
  const endingLabels=D.ending;
  const stamps=endingLabels.stamps;
  let subtitleRun=0;

  function duskColors(){
    for(const actor of G.echoes.list) {
      actor.color='#e1ba77';
      actor.cloak='#d9bf8a';
      actor.cloakShadow='#9a815d';
      if(actor.state==='lost')G.echoPlayback.restart(actor);
    }
  }
  function apply(){
    const value=G.story.progress.ending;
    if(value===1)duskColors();
    if(value===3&&!watcher){
      const home=G.home;
      watcher=G.actor.create('watcher',home.x,home.y,{
        color:'#e7bc72',cloak:'#dbc795',cloakShadow:'#a38961',skin:'#f5dfb4',speed:4,
        targetIndex:0,patrolDay:G.tide.day,abilities:{glide:true,grapple:true,tidewalk:true}
      });
    }
    if(!value)return;
    G.tide.level=G.tide.lock??G.tide.at(G.tide.t);
    G.tide.recalculate(true);
  }
  function statsUI(value){
    const run=++subtitleRun;
    const panel=G.ui.card(endingLabels.epilogues[value-1]);
    panel.classList.add('ending-card');
    const line=document.createElement('p');
    const finish=G.ui.button('回到岛上',()=>{subtitleRun++;G.ui.closePanel();G.save?.write();});
    panel.append(line,finish);
    const report=()=>{
      line.textContent=`你一共留下了 ${G.stats.echoTotal||0} 个自己。`;
      const detail=document.createElement('p');
      detail.className='ending-stats';
      detail.textContent=`第 ${G.tide.day} 日 · 抬高 ${G.stats.raised||0} 格 · 挖低 ${G.stats.dug||0} 格 · 结晶 ${G.stats.crystallized||0} 只`;
      panel.insertBefore(detail,finish);
    };
    if(value===3){
      let index=0;
      const say=()=>{
        if(run!==subtitleRun||!panel.isConnected)return;
        const memory=D.world.memories[index++];
        if(memory){line.textContent=memory.line;setTimeout(say,1500);}
        else report();
      };
      line.textContent=D.world.memories[index++].line;
      setTimeout(say,1500);
    } else report();
    G.ui.panel(panel,{dismiss:false,locked:true});
  }
  function commit(value,{summary=true}={}){
    if(value===3&&G.exploration.memories.size<12||value<1||value>3)return false;
    if(G.story.progress.ending)return false;
    G.story.progress.ending=value;
    G.story.progress.bossWon=true;
    if(value===2){
      stars=G.echoes.list.length;
      for(const actor of [...G.echoes.list])G.echoes.remove(actor);
    }
    apply();
    G.emit('ending',value);
    G.save?.write();
    if(summary)statsUI(value);
    else G.ui.closePanel();
    return true;
  }
  function choose(){
    if(G.story.progress.ending)return;
    const panel=G.ui.card(endingLabels.words);
    panel.classList.add('ending-card');
    const options=document.createElement('div');
    for(const [index,label] of endingLabels.labels.entries()){
      if(index===2&&G.exploration.memories.size<12)continue;
      options.append(G.ui.button(label,()=>commit(index+1)));
    }
    panel.append(options);
    G.ui.panel(panel,{dismiss:false,locked:true});
  }
  function patrol(dt){
    if(!watcher)return;
    G.actor.move(watcher,dt);
    if(watcher.nextCheck>G.clock)return;
    watcher.nextCheck=G.clock+.65;
    for(const lamp of G.structs)if(G.distance(lamp,watcher)<3&&lamp.kind==='lamp')lamp.darkUntil=0;
    if(!watcher.motion&&!watcher.route.length){
      const points=[G.home,D.places.westEntry,D.places.abyssGate,D.places.peak,D.places.northEntry,D.places.shelf,D.places.southEntry];
      const destination=points[watcher.targetIndex++%points.length];
      G.actor.route(watcher,destination);
    }
    if(watcher.lastRepair&&G.clock-watcher.lastRepair<5)return;
    for(const [dx,dy]of G.path.directions){
      const x=watcher.gx+dx,y=watcher.gy+dy;
      if(!G.terrain.inside(x,y))continue;
      const i=G.terrain.index(x,y), flags=G.terrain.flags[i];
      if(flags&D.flags.BUILT&&!(flags&D.flags.STRUCT)&&G.terrain.h[i]<G.tide.prediction().high&&
        G.terrain.mat[i]!==D.materials.ancient){
        G.terrain.setHeight(x,y,G.terrain.h[i]+1,D.materials.earth);
        watcher.lastRepair=G.clock;
        break;
      }
    }
  }
  G.ending={choose,commit,stamps,get watcher(){return watcher;}};
  G.on('step',patrol);
  G.on('world',()=>{watcher=null;stars=0;subtitleRun++;});
  G.on('interactables',items=>{if(watcher)items.push(watcher);});
  G.on('drawEntity',(g,item)=>{if(item.kind==='watcher')G.render.figure(g,item,.85);});
  G.on('drawFeedback',g=>{
    if(stars===0||G.tide.darkness<.38)return;
    for(let i=0;i<stars;i++){
      const x=C.w*(.15+.7*G.hash(i,11,G.seed));
      const y=C.h*(.14+.22*G.hash(i,34,G.seed));
      const length=2.5+Math.sin(G.clock*2+i);
      g.strokeStyle='#fff3bdc9';g.lineWidth=1;
      g.beginPath();g.moveTo(x-length,y);g.lineTo(x+length,y);g.moveTo(x,y-length);g.lineTo(x,y+length);g.stroke();
    }
  });
  G.on('pack',state=>{state.stars=stars;});
  G.on('restore',state=>{stars=state.stars||0;apply();});
})();
