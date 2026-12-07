(() => {
  'use strict';
  const D=G.data,C=G.camera;
  let figures=[];
  let watch=null;
  G.ancient={get list(){return figures;}};
  G.on('world',()=>{
    figures=D.world.ancient.map(entry=>G.entity('ancient',entry.x,entry.y,{
      lesson:entry.kind,seconds:entry.seconds,color:'#e2ba72',cloak:'#ebd29e',cloakShadow:'#ae9c7e',skin:'#efe1ba',h:entry.h
    }));
    watch=null;
  });
  G.on('interactables',items=>items.push(...figures));
  G.resources.on('ancient',item=>{
    if(G.distance(item,G.player)>4)G.resources.approach(G.player,item,()=>true);
    G.hints.show('ancient',item);
  });
  G.on('step',dt=>{
    if(watch&&!figures.includes(watch))watch=null;
    const near=figures.filter(item=>!G.build.unlocked.has(item.lesson)&&G.distance(item,G.player)<=4)
      .sort((a,b)=>G.distance(a,G.player)-G.distance(b,G.player))[0];
    if(near!==watch){
      if(watch)watch.watched=0;
      watch=near;
    }
    if(!watch)return;
    G.hints.show('ancient',watch);
    watch.watched=(watch.watched||0)+dt;
    if(watch.watched>=watch.seconds){
      G.build.unlock(watch.lesson);
      G.say(D.text.learned+D.build[watch.lesson].name,watch,4);
      G.audio.effect('formed');
      watch=null;
    }
  });
  G.on('drawEntity',(g,item)=>{
    if(item.kind!=='ancient')return;
    const t=(G.clock%item.seconds)/item.seconds;
    const point={x:item.x+Math.sin(t*Math.PI*2)*1.05,y:item.y+Math.sin(t*Math.PI*4)*.32,h:item.h};
    G.render.figure(g,item,.48,point);
    const p=C.screen(point.x,point.y,point.h);
    for(let i=0;i<5;i++){
      const f=(G.clock*.7+i*.19)%1;
      G.render.ellipse(g,p.x+(i-2)*4,p.y-4-f*30,1.1,1.4,`rgba(249,210,138,${.5*(1-f)})`);
    }
    const prev=C.screen(item.x,item.y,item.h);
    const scale=C.cell;
    const build=Math.floor(t*5);
    g.save();g.globalAlpha=.2+.3*Math.sin(t*Math.PI);
    g.strokeStyle='#f6daa6';g.lineWidth=2;
    for(let i=0;i<build;i++){
      const x=prev.x+scale*(.5+i*.21);
      const y=prev.y-scale*i*.17;
      g.strokeRect(x,y,scale*.2,scale*.22);
    }
    g.restore();
    if(item.watched&&!G.build.unlocked.has(item.lesson)){
      const ratio=item.watched/item.seconds;
      g.strokeStyle='#f9d698';g.lineWidth=2;g.beginPath();
      g.arc(prev.x,prev.y,scale*.82,-Math.PI/2,(-.5+ratio*2)*Math.PI);g.stroke();
    }
  });
})();
