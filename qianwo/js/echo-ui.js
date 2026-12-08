(() => {
  'use strict';
  const C=G.camera, E=G.data.echo;
  const button=G.ui.button('录',G.echoes.toggle,{id:'record-button'});
  const badge=document.createElement('small');
  badge.id='record-badge';
  button.append(badge);
  const status=document.createElement('div');
  status.id='record-status';
  const edge=document.createElement('div');
  edge.id='record-edge';
  const live=document.createElement('div');
  live.id='echo-live';
  const undo=G.ui.button('撤销',G.echoes.undoLast);
  const message=document.createElement('span');
  live.append(message,undo);
  G.hud.root.append(edge,button,status,live);
  const timer=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
  G.on('frame',()=>{
    const rec=G.echoes.recording;
    const temporary=!!G.boss?.recording;
    const count=G.echoes.list.filter(actor=>actor.temporary===temporary).length;
    const text=`${count}/${temporary?2:G.echoes.capacity}`;
    if(badge.textContent!==text)badge.textContent=text;
    button.setAttribute('aria-pressed',String(!!rec));
    edge.hidden=status.hidden=!rec;
    if(rec){
      const age=G.echoes.recordTime();
      status.textContent=`● 录制中 ${timer(age)} / ${timer(rec.max)}`;
      button.style.setProperty('--recorded',Math.min(1,age/rec.max)*360+'deg');
    }
    const last=G.echoes.undo;
    live.hidden=!last;
    if(last){
      const actor=G.echoes.list.find(item=>item.id===last.id);
      message.textContent=actor?actor.name+' 开始干活了':'';
      live.hidden=!actor;
    }
  });

  const stroke=(g,point,radius,color,width=1.3)=>{
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();
    g.ellipse(point.x,point.y,radius,radius*.5,0,0,Math.PI*2);g.stroke();
  };
  function drawEcho(g,actor){
    if(actor.state==='shattered')return;
    const alpha=actor.state==='paused'?.34:.72;
    const f=G.clamp((G.clock-actor.formedAt)/.55,0,1);
    for(let i=actor.trail.length-1;i>=1;i--) G.render.figure(g,actor,(4-i)*.07*f,actor.trail[i]);
    G.render.figure(g,actor,alpha*f);
    const p=C.screen(actor.x,actor.y,actor.h);
    if(G.feedback.glowing(actor)){
      G.render.ellipse(g,p.x,p.y-C.cell*.59,C.cell*.64,C.cell*.85,'#f9ffff67');
    }
    if(f<1)stroke(g,p,12+22*f,actor.color);
    const warning=actor.danger?'≈':actor.state==='waiting'?'…':actor.state==='lost'?'?':
      actor.state==='sentinel'?'∼':actor.state==='shelter'?'≈':actor.state==='guard'?'⚑':actor.lookoutUntil>G.clock?'◉':'';
    if(warning){
      g.font='bold 14px -apple-system, sans-serif';
      g.textAlign='center';
      g.fillStyle=actor.danger?'#ecb9f9':'#e4f4ec';
      g.strokeStyle='#153942';g.lineWidth=3;
      g.strokeText(warning,p.x,p.y-C.cell*1.43);
      g.fillText(warning,p.x,p.y-C.cell*1.43);
    }
    if(actor.state==='ready'){
      const command=G.echoPlayback.command;
      const f=command?.countdown?G.clamp((command.countdown-G.clock)/E.bellAction,0,1):1;
      stroke(g,p,C.cell*(.35+f*.84),actor.color,2);
      const top=p.y-C.cell;
      g.strokeStyle=actor.color;g.beginPath();
      g.moveTo(p.x-5,top+5);g.lineTo(p.x-13,top-4);g.moveTo(p.x+5,top+5);g.lineTo(p.x+13,top-4);g.stroke();
    }
    if(actor.preview){
      const target=actor.preview.target;
      const position=C.screen(target.x,target.y,target.h);
      const f=G.clamp((actor.preview.until-G.clock)/E.warn,0,1);
      stroke(g,position,C.cell*(.25+f*.72),'#90e9ed',1.8);
    }
  }
  G.on('drawEntity',(g,actor)=>{
    if(actor.kind==='echo')drawEcho(g,actor);
    if(actor.kind==='remnant'){
      const p=C.screen(actor.x,actor.y);
      const s=C.cell;
      const base=.68+Math.sin(G.clock*3+actor.id)*.12;
      g.save();g.globalAlpha=base;
      G.render.ellipse(g,p.x,p.y-4,s*.52,s*.46,'#84e9f148');
      G.render.ellipse(g,p.x,p.y-6,s*.37,s*.28,'#74cbd0');
      G.render.ellipse(g,p.x+1,p.y-7,s*.15,s*.14,'#285c66');
      g.restore();
    }
  });
  G.on('drawWorld',g=>{
    const rec=G.echoes.recording;
    if(rec){
      const p=C.screen(rec.startCell.x,rec.startCell.y);
      stroke(g,p,16+Math.sin(G.clock*4)*2,'#a9eced',2);
    }
    const actor=G.echoes.route;
    if(!actor||actor.hidden)return;
    const start=C.screen(actor.startCell.x,actor.startCell.y);
    g.save();
    g.strokeStyle=actor.color;g.lineWidth=2;g.setLineDash([6,5]);
    g.beginPath();g.moveTo(start.x,start.y);
    const events=[];
    for(const step of actor.steps){
      if(!Number.isFinite(step.x))continue;
      const point=C.screen(step.x,step.y);
      g.lineTo(point.x,point.y);
      if(step.type!=='move'&&step.type!=='wait')events.push([point,step]);
    }
    g.stroke();g.restore();
    for(const [p,step] of events){
      G.render.ellipse(g,p.x,p.y,5,5,actor.color);
      g.font='bold 8px sans-serif';g.textAlign='center';g.fillStyle='#1a2c35';
      g.fillText({take:'↑',put:'↓',hold:'•',use:'◇',act:'✦'}[step.type],p.x,p.y+3);
    }
  });
  const lights=G.lights;
  G.lights=()=>[...lights(),...G.echoes.list.filter(actor=>actor.state!=='shattered').map(actor=>({...actor,radius:1.2}))];
})();
