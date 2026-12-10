(() => {
  'use strict';
  const T=G.terrain;
  const discovered=new Uint8Array(T.count);
  const atlasScale=3;
  function sheet(size) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    return canvas;
  }
  let atlas=sheet(T.size*atlasScale);
  let draft=sheet(atlas.width);
  const mask=sheet(T.size), mx=mask.getContext('2d');
  const discovery=mx.createImageData(T.size,T.size);
  const distance=new Float32Array(T.count);
  const water=sheet(T.size*2), wx=water.getContext('2d');
  const mini=sheet(152);
  const compass=sheet(72);
  {
    const g=compass.getContext('2d');
    g.setTransform(3,0,0,3,36,37);
    const rose=new Path2D();
    rose.arc(0,0,6.1,0,Math.PI*2);
    rose.moveTo(0,-8);rose.lineTo(1.7,0);rose.lineTo(0,8);rose.lineTo(-1.7,0);rose.closePath();
    rose.moveTo(-8,0);rose.lineTo(8,0);
    rose.moveTo(-1.3,-8.8);rose.lineTo(-.8,-11);rose.lineTo(.7,-9);rose.lineTo(1.1,-11.2);
    g.strokeStyle='#354652';
    g.lineWidth=.36;
    g.stroke(rose);
  }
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
  let painting, atlasReady=false, safe;
  const icons={
    ruin: new Path2D('M-5 4V-2L0-6L5-2V4H2V1H-2V4Z'),
    wreck: new Path2D('M-6 0H6L3 5H-3ZM-1 0V-6L4-1H-1'),
    remnant: new Path2D('M0-6L2-2L6 0L2 2L0 6L-2 2L-6 0L-2-2Z'),
    trial: new Path2D('M-5-3L0-5L5-3V3L0 5L-5 3ZM-4 0Q-2-2 0 0T4 0'),
    rumor: new Path2D('M0-5L5 0L0 5L-5 0Z'),
    box: new Path2D('M-4-4H4V4H-4Z'),
    trap: new Path2D('M0-6L6 4H-6ZM0-2V1M0 2.9v.1'),
    lamp: new Path2D('M-2 5L-1 0L-3-2V-4L0-6L3-4V-2L1 0L2 5Z'),
    peak: new Path2D('M-6 4L0-5L6 4ZM-2-1L0 1L2-1'),
    figure: new Path2D('M0-6A2 2 0 1 1 0-2A2 2 0 1 1 0-6ZM-1-1H1L4 5H-4Z')
  };

  function reveal(cx,cy,radius) {
    for(let y=Math.max(0,cy-radius);y<=Math.min(T.size-1,cy+radius);y++)for(let x=Math.max(0,cx-radius);x<=Math.min(T.size-1,cx+radius);x++){
      if((x-cx)**2+(y-cy)**2>radius**2)continue;
      const i=T.index(x,y);
      if(!discovered[i]){discovered[i]=1;changedVisibility=true;}
    }
  }
  function revealMask(){
    for(let i=0;i<T.count;i++)distance[i]=discovered[i]?0:3;
    for(const step of [1,-1]){
      for(let i=step===1?0:T.count-1;i>=0&&i<T.count;i+=step){
        if(!distance[i])continue;
        const x=i%T.size, near=i-step, row=i-step*T.size;
        const prev=step===1?x>0:x<T.size-1;
        if(prev)distance[i]=Math.min(distance[i],1+distance[near]);
        if(row<0||row>=T.count)continue;
        distance[i]=Math.min(distance[i],1+distance[row]);
        if(x>0)distance[i]=Math.min(distance[i],1.414+distance[row-1]);
        if(x<T.size-1)distance[i]=Math.min(distance[i],1.414+distance[row+1]);
      }
    }
    for(let i=0;i<T.count;i++){
      const j=i*4,f=G.clamp((distance[i]-.22)/1.5,0,1);
      const grain=(G.hash(i%T.size,Math.floor(i/T.size),219)-.5)*8;
      discovery.data[j]=241+grain;
      discovery.data[j+1]=235+grain;
      discovery.data[j+2]=220+grain;
      discovery.data[j+3]=Math.round(f*233);
    }
    mx.putImageData(discovery,0,0);
  }

  function refresh(now,finishNow=false) {
    if(!painting&&mapElevation!==T.elevationVersion&&now-terrainAt>=2000){
      terrainAt=now;
      mapElevation=T.elevationVersion;
      const g=draft.getContext('2d');
      g.setTransform(atlasScale,0,0,atlasScale,atlasScale/2,atlasScale/2);
      const heights = T.h.slice();
      painting=G.paper.chart(g,(x,y)=>T.inside(x,y)?heights[T.index(x,y)]:G.data.minHeight);
    }
    if(painting){
      const start=performance.now();
      do {
        if(!painting.next().done)continue;
        [atlas,draft]=[draft,atlas];
        atlasReady=true;
        painting=null;
        break;
      }while(finishNow||performance.now()-start<1.2);
    }
    if(changedVisibility){
      changedVisibility=false;
      revealMask();
    }
    if(drawnT===G.tide.floodVersion||now-waterAt<500)return;
    waterAt=now;drawnT=G.tide.floodVersion;
    wx.setTransform(2,0,0,2,1,1);
    wx.clearRect(-1,-1,T.size+2,T.size+2);
    wx.fillStyle='#9478bf5e';
    wx.fill(G.paper.trace((x,y)=>T.inside(x,y)&&G.tide.wet(x,y),-4,-4,T.size+3,T.size+3,
      {low:true,complement:true}).path);
  }

  function mark(g,v,item,kind,done,small,tint){
    const x=v.x+(item.x+.5)*v.scale,y=v.y+(item.y+.5)*v.scale;
    if(x<0||y<0||x>g.canvas.width||y>g.canvas.height)return;
    const dpr=small?2:G.render.dpr;
    g.save();
    g.translate(x,y);
    g.scale(dpr*(small?.53:.72),dpr*(small?.53:.72));
    g.lineWidth=1.5/(small?.53:.72);
    g.lineJoin='round';g.lineCap='round';
    g.strokeStyle='#283849';
    g.fillStyle=tint || '#f7efd5';
    if(done)g.fill(icons[kind]);
    else {
      g.strokeStyle='#f7efd5';
      g.globalAlpha=kind==='rumor'?.68:.96;
    }
    g.stroke(icons[kind]);
    g.restore();
  }

  function label(g,v,item,text){
    const dpr=G.render.dpr;
    const x=v.x+(item.x+.5)*v.scale+7*dpr,y=v.y+(item.y+.5)*v.scale;
    if(x<0||y<0||x>g.canvas.width||y>g.canvas.height)return;
    g.save();
    g.font=`${12*dpr}px -apple-system, sans-serif`;
    g.textBaseline='middle';
    g.lineWidth=3*dpr;g.strokeStyle='#283849';g.lineJoin='round';
    g.strokeText(text,x,y);
    g.fillStyle='#f7efd5';
    g.fillText(text,x,y);
    g.restore();
  }
  function view(canvas,small,at=zoom) {
    if(small){
      const scale=canvas.width/38;
      return {x:canvas.width/2-(G.player.x+.5)*scale,y:canvas.height/2-(G.player.y+.5)*scale,scale};
    }
    const dpr=G.render.dpr;
    const left=(safe.left+24)*dpr, right=canvas.width-(safe.right+24)*dpr;
    const top=(safe.top+24)*dpr, bottom=canvas.height-(safe.bottom+24)*dpr;
    const span=Math.min(right-left,bottom-top)*at;
    const scale=span/T.size;
    const x=(left+right)/2-(G.player.x+.5)*scale+offset.x;
    const y=(top+bottom)/2-(G.player.y+.5)*scale+offset.y;
    const clamp=(n,a,b)=>G.clamp(n,Math.min(a,b),Math.max(a,b));
    return {x:clamp(x,left,right-span),y:clamp(y,top,bottom-span),scale};
  }
  const edge=G.paper.tornEdge();
  function draw(canvas,small) {
    const g=canvas.getContext('2d');
    const v=view(canvas,small);
    const desk=g.createLinearGradient(0,0,canvas.width,canvas.height);
    desk.addColorStop(0,'#203541');
    desk.addColorStop(1,'#101e2a');
    g.fillStyle=desk;
    g.fillRect(0,0,canvas.width,canvas.height);
    g.save();
    if(small){
      g.beginPath();
      g.arc(canvas.width/2,canvas.height/2,canvas.width/2-1.8,0,Math.PI*2);
      g.clip();
    }
    g.translate(v.x,v.y);
    g.scale(v.scale,v.scale);
    if(!small){
      g.save();
      g.shadowColor='#0b1724';
      g.shadowBlur=16*G.render.dpr;
      g.shadowOffsetY=5*G.render.dpr;
      g.fillStyle='#e2ddc6';
      g.fill(edge);
      g.restore();
    }
    g.clip(edge);
    if(atlasReady)g.drawImage(atlas,0,0,T.size,T.size);
    g.drawImage(water,0,0,T.size,T.size);
    g.drawImage(mask,0,0,T.size,T.size);
    if(!small)g.drawImage(compass,T.size-25,T.size-25,23,23);
    g.resetTransform();
    for(const site of ['south','west','north']){
      const ruin=G.data.places[site+'Entry'];
      if(known(ruin.x,ruin.y))mark(g,v,ruin,'ruin',G.story.progress.claims[site],small);
    }
    for(const item of G.exploration.wrecks)if(known(item.x,item.y))mark(g,v,item,'wreck',item.open,small);
    for(const item of G.echoes.remnants)if(!item.hidden&&known(item.x,item.y))mark(g,v,item,'remnant',true,small,'#b2eee5');
    // 到了解锁天数、还没完成的试炼：小方框加名字（§32.3.2）。
    for(const item of G.trials?.sites||[]){
      if(!item.open&&G.tide.day>=item.day){
        // 深色描边 + 浅色底：在没走过的浅色纸面和走过的深色地形上都看得见。
        mark(g,v,item,'box',true,small);
        if(!small)label(g,v,item,item.name);
      }else if(item.found||item.rumor)mark(g,v,item,item.found?'trial':'rumor',item.open,small);
    }
    if(pulse&&pulse.until>performance.now()){
      const {item}=pulse;
      if(known(item.gx,item.gy)){
        const f=1-(pulse.until-performance.now())/pulse.duration;
        g.strokeStyle=`rgba(255,223,165,${1-f})`;g.lineWidth=2;
        g.beginPath();g.arc(v.x+(item.gx+.5)*v.scale,v.y+(item.gy+.5)*v.scale,4+f*12,0,2*Math.PI);g.stroke();
        mark(g,v,item,'trap',false,small);
      }
    }
    for(const item of G.structs)if(known(item.x,item.y))mark(g,v,item,'lamp',true,small);
    for(const item of [G.data.places.peak,G.data.places.abyssGate])if(known(item.x,item.y))mark(g,v,item,'peak',true,small);
    for(const item of G.echoes.list)if(known(Math.round(item.x),Math.round(item.y))){
      const tint=item.danger?'#dfb8f0':({waiting:'#eed79c',lost:'#bfbac7',paused:'#fff4db'}[item.state]||'#a3e2dc');
      mark(g,v,item,'figure',true,small,tint);
    }
    mark(g,v,G.player,'figure',true,small,'#fffaf0');
    g.restore();
    if(small){
      g.beginPath();g.arc(canvas.width/2,canvas.height/2,canvas.width/2-2.2,0,Math.PI*2);
      g.lineWidth=3;g.strokeStyle='#f3eee2';g.stroke();
    }else{
      g.save();
      g.translate(v.x,v.y);g.scale(v.scale,v.scale);
      g.strokeStyle='#f3eee282';g.lineWidth=G.render.dpr/v.scale;g.stroke(edge);
      g.restore();
    }
  }
  function drawMain() {
    const dpr=G.render.dpr;
    const w=Math.round(main.clientWidth*dpr),h=Math.round(main.clientHeight*dpr);
    if(!w||!h)return;
    if(main.width!==w||main.height!==h){main.width=w;main.height=h;}
    safe=G.ui.insets();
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
    refresh(performance.now(),true);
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
      if(before.gap&&after.gap)zoomAt(zoom*after.gap/before.gap,after.x,after.y);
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
    function zoomAt(next,x,y) {
      const old=view(main,false);
      zoom=G.clamp(next,1,5);
      const now=view(main,false),rect=main.getBoundingClientRect(),dpr=G.render.dpr;
      offset.x+=(x-rect.left)*dpr-(now.x+((x-rect.left)*dpr-old.x)*now.scale/old.scale);
      offset.y+=(y-rect.top)*dpr-(now.y+((y-rect.top)*dpr-old.y)*now.scale/old.scale);
      if(zoom===1)offset={x:0,y:0};
    }
    main.addEventListener('wheel',event=>{
      event.preventDefault();
      zoomAt(zoom*Math.exp(-event.deltaY*.0015),event.clientX,event.clientY);
    },{passive:false});
  }
  G.map={toggle, get sheetBytes(){return (atlas.width**2+draft.width**2+mask.width**2+water.width**2+mini.width**2+compass.width**2+(main?main.width*main.height:0))*4;},pulse(item,duration){pulse={item,duration,until:performance.now()+duration};},revealAll(){discovered.fill(1);changedVisibility=true;}};
  G.on('world',()=>{pulse=undefined;discovered.fill(0);changedVisibility=true;mapElevation=drawnT=-1;terrainAt=waterAt=-Infinity;painting=null;atlasReady=false;reveal(G.player.gx,G.player.gy,16);});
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
    if(G.ui.title?.active||G.cinema?.active)return;
    const now=performance.now();
    refresh(now);
    if(now-lastMapTime<96)return;
    lastMapTime=performance.now();
    if(panel?.isConnected)drawMain();
    else draw(mini,true);
  });
})();
