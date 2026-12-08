(() => {
  'use strict';
  const T=G.terrain;
  const discovered=new Uint8Array(T.count);
  const source=document.createElement('canvas');
  source.width=source.height=T.size;
  const sx=source.getContext('2d');
  const image=sx.createImageData(T.size,T.size);
  const smooth=document.createElement('canvas');
  smooth.width=smooth.height=T.size*2;
  const smoothContext=smooth.getContext('2d');
  const mask=document.createElement('canvas');
  mask.width=mask.height=T.size;
  const mx=mask.getContext('2d');
  const discovery=mx.createImageData(T.size,T.size);
  const water=document.createElement('canvas');
  water.width=water.height=T.size;
  const wx=water.getContext('2d');
  const wetImage=wx.createImageData(T.size,T.size);
  const colors=G.data.palette.map(s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)));
  const mini=document.createElement('canvas');
  mini.width=mini.height=152;
  const button=G.ui.button('',toggle,{id:'map-button'});
  button.setAttribute('aria-label','地图');
  button.append(mini);
  G.hud.root.append(button);
  let pulse;
  let panel;
  let main;
  let zoom=1;
  let offset={x:0,y:0};
  let lastMapTime=-1;
  let changedVisibility=true;
  let mapElevation=-1;
  let terrainAt=-Infinity;
  let waterAt=-Infinity;
  let drawnT=-1;
  const known=(x,y)=>T.inside(x,y)&&discovered[T.index(x,y)];
  const markers={ruin:'◇',wreck:'▱',remnant:'✧',trial:'≈',rumor:'？',trap:'!'};

  function reveal(cx,cy,radius) {
    for(let y=Math.max(0,cy-radius);y<=Math.min(T.size-1,cy+radius);y++)for(let x=Math.max(0,cx-radius);x<=Math.min(T.size-1,cx+radius);x++){
      if((x-cx)**2+(y-cy)**2>radius**2)continue;
      const i=T.index(x,y);
      if(!discovered[i]){discovered[i]=1;changedVisibility=true;}
    }
  }
  function refresh(now) {
    if(mapElevation!==T.elevationVersion&&now-terrainAt>=2000){
      terrainAt=now;
      mapElevation=T.elevationVersion;
      for(let i=0;i<T.count;i++){
        image.data.set(colors[T.h[i]-G.data.minHeight],i*4);
        image.data[i*4+3]=255;
      }
      sx.putImageData(image,0,0);
      smoothContext.drawImage(source,0,0,smooth.width,smooth.height);
      smoothContext.save();
      smoothContext.translate(1,1);
      smoothContext.scale(2,2);
      for(let level=-6;level<=12;level+=3){
        const line=new Path2D();
        G.renderTerrain.contour(T.height,level-.001,0,0,T.size-1,T.size-1,line);
        smoothContext.strokeStyle=level===0?'#f8edda':'#1629444d';
        smoothContext.lineWidth=level===0?.75:.5;
        smoothContext.stroke(line);
      }
      smoothContext.restore();
    }
    if(changedVisibility){
      changedVisibility=false;
      for(let i=0;i<T.count;i++){
        const j=4*i;
        discovery.data[j]=21;
        discovery.data[j+1]=34;
        discovery.data[j+2]=47;
        discovery.data[j+3]=discovered[i]?0:255;
      }
      mx.putImageData(discovery,0,0);
    }
    if(drawnT===G.tide.floodVersion||now-waterAt<500)return;
    waterAt=now;drawnT=G.tide.floodVersion;
    for(let i=0;i<T.count;i++){
      const j=4*i;
      const wet=G.tide.connected[i]||G.tide.pools[i]>T.h[i];
      wetImage.data[j]=156;
      wetImage.data[j+1]=135;
      wetImage.data[j+2]=211;
      wetImage.data[j+3]=wet?96:0;
    }
    wx.putImageData(wetImage,0,0);
  }

  function mark(g,v,item,kind,done,small) {
    const x=v.x+(item.x+.5)*v.scale,y=v.y+(item.y+.5)*v.scale;
    g.font=(small?'bold 13px':'bold 15px')+' system-ui';
    g.textAlign='center';
    g.textBaseline='middle';
    g.lineWidth=2.5;
    g.strokeStyle='#162944';
    const icon=done?({ruin:'◆',wreck:'▰',trial:'≋'}[kind]||markers[kind]):markers[kind];
    g.strokeText(icon,x,y);
    g.fillStyle=done?'#f9edcb':kind==='remnant'?'#a0fff9':'#dfc2f5';
    g.fillText(icon,x,y);
  }

  function view(canvas,small) {
    const scale=small?canvas.width/38:Math.min(canvas.width,canvas.height)*zoom/T.size;
    return {
      x:canvas.width/2-(G.player.x+.5)*scale+(small?0:offset.x),
      y:canvas.height/2-(G.player.y+.5)*scale+(small?0:offset.y),
      scale
    };
  }
  function draw(canvas,small) {
    refresh(performance.now());
    const context=canvas.getContext('2d');
    const v=view(canvas,small);
    context.fillStyle='#15222f';context.fillRect(0,0,canvas.width,canvas.height);
    context.imageSmoothingEnabled=true;
    context.drawImage(smooth,v.x,v.y,v.scale*T.size,v.scale*T.size);
    context.drawImage(water,v.x,v.y,v.scale*T.size,v.scale*T.size);
    context.drawImage(mask,v.x,v.y,v.scale*T.size,v.scale*T.size);
    for(const site of ['south','west','north']){
      const ruin=G.data.places[site+'Entry'];
      if(known(ruin.x,ruin.y))mark(context,v,ruin,'ruin',G.story.progress.claims[site],small);
    }
    for(const item of G.exploration.wrecks)if(known(item.x,item.y))mark(context,v,item,'wreck',item.open,small);
    for(const item of G.echoes.remnants)if(!item.hidden&&known(item.x,item.y))mark(context,v,item,'remnant',false,small);
    for(const item of G.trials?.sites||[]){
      if(item.found||item.rumor)mark(context,v,item,item.found?'trial':'rumor',item.open,small);
    }
    if(pulse&&pulse.until>performance.now()){
      const {item}=pulse;
      if(known(item.gx,item.gy)){
        const f=1-(pulse.until-performance.now())/pulse.duration;
        const x=v.x+(item.gx+.5)*v.scale,y=v.y+(item.gy+.5)*v.scale;
        context.strokeStyle=`rgba(255,223,165,${1-f})`;context.lineWidth=2;
        context.beginPath();context.arc(x,y,4+f*12,0,2*Math.PI);context.stroke();
        mark(context,v,item,'trap',false,small);
      }
    }
    const dots=[
      ...G.structs.map(item=>[item,item.ringUntil>G.clock?'#fff4b9':'#d0a977',small?2:3]),
      ...[G.data.places.peak,G.data.places.abyssGate].map(item=>[item,'#ebd4a0',small?2:4]),
      ...G.echoes.list.map(item=>[item,item.danger?(Math.sin(performance.now()*.01)>0?'#dba8ff':'#603d8a'):
        ({waiting:'#ecd582',lost:'#a6a3ad',paused:'#fff'}[item.state]||'#83e7e3'),3]),
      [G.player,'#fff3d8',small?5:4]
    ];
    for (const [item,color,r] of dots) {
      if(!T.inside(Math.round(item.x),Math.round(item.y))||!discovered[T.index(Math.round(item.x),Math.round(item.y))])continue;
      const x=v.x+(item.x+.5)*v.scale,y=v.y+(item.y+.5)*v.scale;
      G.render.ellipse(context,x,y,r,r,'#162944');
      G.render.ellipse(context,x,y,r*.72,r*.72,color);
    }
  }
  function drawMain() {
    const dpr=G.render.dpr;
    const w=Math.round(main.clientWidth*dpr),h=Math.round(main.clientHeight*dpr);
    if(!w||!h)return;
    if(main.width!==w||main.height!==h){main.width=w;main.height=h;}
    draw(main,false);
  }
  function toggle() {
    if(panel?.isConnected){G.ui.closePanel();return;}
    if(G.paused)return;
    panel=G.ui.card();
    panel.id='map-panel';
    main=document.createElement('canvas');
    main.setAttribute('aria-label','全岛地图');
    panel.append(main,G.ui.button('关闭',G.ui.closePanel));
    G.ui.panel(panel);
    offset={x:0,y:0};zoom=1;
    drawMain();
    const pointers=new Map();
    let several=false;
    const span=()=>{
      const [a,b]=pointers.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,gap:G.distance(a,b)};
    };
    main.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      main.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,x0:event.clientX,y0:event.clientY});
      if(pointers.size>1)several=true;
    });
    main.addEventListener('pointermove',event=>{
      const p=pointers.get(event.pointerId);
      if(!p)return;
      const before=pointers.size>1?span():p;
      pointers.set(event.pointerId,{...p,x:event.clientX,y:event.clientY});
      const after=pointers.size>1?span():pointers.get(event.pointerId);
      const dpr=G.render.dpr;
      offset.x+=(after.x-before.x)*dpr;
      offset.y+=(after.y-before.y)*dpr;
      if(before.gap&&after.gap)zoom=G.clamp(zoom*after.gap/before.gap,1,5);
    });
    main.addEventListener('pointerup',event=>{
      const p=pointers.get(event.pointerId);
      pointers.delete(event.pointerId);
      if(!p||several){if(!pointers.size)several=false;return;}
      if(Math.hypot(p.x0-event.clientX,p.y0-event.clientY)>10)return;
      const rect=main.getBoundingClientRect();
      const v=view(main,false);
      const point={x:Math.floor(((event.clientX-rect.left)*main.width/rect.width-v.x)/v.scale),
        y:Math.floor(((event.clientY-rect.top)*main.height/rect.height-v.y)/v.scale)};
      if(!T.inside(point.x,point.y))return;
      G.ui.closePanel();
      G.cancelMove('tap');
      if(!G.actor.route(G.player,point))G.say(G.data.text.ledge);
    });
    main.addEventListener('pointercancel',event=>{pointers.delete(event.pointerId); if(!pointers.size)several=false;});
    main.addEventListener('wheel',event=>{
      event.preventDefault();
      zoom=G.clamp(zoom*Math.exp(-event.deltaY*.0015),1,5);
    },{passive:false});
  }
  G.map={toggle,pulse(item,duration){pulse={item,duration,until:performance.now()+duration};},revealAll(){discovered.fill(1);changedVisibility=true;}};
  G.on('world',()=>{pulse=undefined;discovered.fill(0);changedVisibility=true;mapElevation=drawnT=-1;terrainAt=waterAt=-Infinity;reveal(G.player.gx,G.player.gy,16);});
  G.on('arrive',actor=>{if(actor===G.player)reveal(actor.gx,actor.gy,14);});
  G.on('shortcut',action=>{if(action==='map'||action==='pause'&&panel?.isConnected)toggle();});
  G.on('pack',state=>{state.discovered=btoa(String.fromCharCode(...discovered));});
  G.on('restore',state=>{
    if(typeof state.discovered==='string'){
      const raw=atob(state.discovered); for(let i=0;i<Math.min(T.count,raw.length);i++)discovered[i]=raw.charCodeAt(i);
    }
    changedVisibility=true;
  });
  G.on('frame',()=>{
    if(performance.now()-lastMapTime<96)return;
    lastMapTime=performance.now();
    if(panel?.isConnected)drawMain();
    else draw(mini,true);
  });
})();
