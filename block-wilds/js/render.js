(() => {
  const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d',{alpha:false});
  const view=G.view={width:0,height:0,tile:32,x:128,y:128,left:0,top:0};
  const pixelRatio=()=>G.touchMode?Math.min(window.devicePixelRatio||1,2):window.devicePixelRatio||1;
  const viewWidth=()=>Math.max(1,G.touchMode?canvas.clientWidth:innerWidth);
  const viewHeight=()=>Math.max(1,G.touchMode?canvas.clientHeight:innerHeight);
  const resize=G.resizeGame=()=>{
    view.width=viewWidth();
    view.height=viewHeight();
    view.dpr=pixelRatio();
    const width=Math.round(view.width*view.dpr),height=Math.round(view.height*view.dpr);
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    ctx.setTransform(canvas.width/view.width,0,0,canvas.height/view.height,0,0);
    view.zoom=G.clamp(Math.round(Math.min(view.width,view.height)/300),2,4);
    view.tile=view.zoom*16;ctx.imageSmoothingEnabled=false;
    G.refreshSettingsLayout?.();
    G.touchResized?.();
  };
  const viewport=window.visualViewport;
  function resizeViewport(){
    if(G.touchMode&&G.panels?.mode==='seed'&&viewport&&innerHeight-viewport.height>80)return;
    resize();
  }
  resize();window.addEventListener('resize',resizeViewport);
  viewport?.addEventListener('resize',()=>{if(G.touchMode)resizeViewport();});
  for(const event of ['orientationchange','pageshow']){
    window.addEventListener(event,()=>requestAnimationFrame(resizeViewport));
  }
  const sprite=(key,x,y,m=1)=>G.sprites.draw(ctx,key,x,y,view.zoom*m);
  function shadow(x,y,r){
    ctx.fillStyle='#171c2860';ctx.beginPath();ctx.ellipse(x,y,r,r*.37,0,0,Math.PI*2);ctx.fill();
  }
  function ground(i,x,y,sx,sy,tile){
    const id=G.world.ground[i],z=view.zoom,{w:W,h:H}=G.world;
    const frame=id===G.groundId.lava?Math.floor(G.visualTime*4+x+y)%4:G.hash2(x,y,1)*4|0;
    sprite('g'+id+':'+frame,sx,sy);
    if(id<2){
      sprite('water'+id+':'+(Math.floor(G.visualTime*4)+((x+y)&3))%4,sx,sy);
      if(id===1){
        ctx.fillStyle='#a8e0f0';
        if(x&&G.world.ground[i-1]>=2)ctx.fillRect(sx,sy,z,tile);
        if(x<W-1&&G.world.ground[i+1]>=2)ctx.fillRect(sx+tile-z,sy,z,tile);
        if(y&&G.world.ground[i-W]>=2)ctx.fillRect(sx,sy,tile,z);
        if(y<H-1&&G.world.ground[i+W]>=2)ctx.fillRect(sx,sy+tile-z,tile,z);
      }
    }
    if(id===G.groundId.marsh_water){
      const dry=cell=>cell!==undefined&&cell!==id&&cell>=2;
      ctx.fillStyle=Math.floor(G.visualTime*3+x+y)%4?'#5d8b72':'#6e9d83';
      if(x&&dry(G.world.ground[i-1]))ctx.fillRect(sx,sy,z,tile);
      if(x<W-1&&dry(G.world.ground[i+1]))ctx.fillRect(sx+tile-z,sy,z,tile);
      if(y&&dry(G.world.ground[i-W]))ctx.fillRect(sx,sy,tile,z);
      if(y<H-1&&dry(G.world.ground[i+W]))ctx.fillRect(sx,sy+tile-z,tile,z);
    }
    if(id===3&&G.world.ground[i+W]===2){ctx.fillStyle='#4e9140';ctx.fillRect(sx,sy+tile-z,tile,z);}
  }
  function object(i,id,sx,sy,tile){
    if(!id)return;
    if(id===G.objectId.dig_spot){
      if(!G.count('treasure_chart'))return;
      ctx.strokeStyle='#fff0b0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx+tile*.35,sy+tile*.35);
      ctx.lineTo(sx+tile*.65,sy+tile*.65);ctx.moveTo(sx+tile*.65,sy+tile*.35);
      ctx.lineTo(sx+tile*.35,sy+tile*.65);ctx.stroke();return;
    }
    const z=view.zoom,o=G.OBJECTS[id], state=G.world.objData.get(i), age=G.visualTime,W=G.world.w;
    let f=0;
    if(id===2||id===G.objectId.snowberry)f=+(state?.ripeAt>G.worldTime);
    if(id===3)f=(Math.floor(age*3)+i)%2;
    if(id===9||id===13||id===14)f=(Math.floor(age*8)+i)%3;
    if(Number.isInteger(state?.diary)){
      const light=Math.floor(G.visualTime*4)%3;
      ctx.fillStyle='#caab8b';ctx.fillRect(sx+5*z,sy+5*z,7*z,8*z);
      ctx.fillStyle='#fff0b7';ctx.fillRect(sx+4*z,sy+3*z,7*z,8*z);
      ctx.fillStyle='#bd9d80';ctx.fillRect(sx+5*z,sy+5*z,4*z,1*z);
      if(light===1){ctx.fillStyle='#fffadb';ctx.fillRect(sx+10*z,sy+2*z,z,z*3);}
      return;
    }
    if(o.shape==='easel')f=state?.p??0;
    if(['flower','bed','banner','lamp'].includes(o.shape))f=state?.c??0;
    if(o.shape==='pot')f=Number.isInteger(state?.c)?state.c+1:0;
    if(o.shape==='pillar'||o.shape==='altar')f=+!!state?.lit;
    if(['pillar','lamp','torch','campfire','lantern'].includes(o.shape??o.key)&&G.tideUnlit(i,i%W+.5,(i/W|0)+.5)){
      ctx.fillStyle='#242333';ctx.fillRect(sx+6*z,sy+2*z,4*z,7*z);return;
    }
    if(o.door)f=+(Math.hypot(G.player.x-(i%W+.5),G.player.y-((i/W|0)+.5))<1);
    if(o.tall) {
      ctx.fillStyle='#0000002e';
      if(i%W&&!G.world.obj[i-1])ctx.fillRect(sx-2*z,sy,2*z,tile);
      if(i%W<W-1&&!G.world.obj[i+1])ctx.fillRect(sx+tile,sy,2*z,tile);
    }
    if(id===G.objectId.crop&&G.CROPS[state?.crop]){
      const stage=G.cropStage(state);
      sprite('crop:'+state.crop+':'+(state.wilted?4:stage),sx,sy);
      if(stage===3&&!state.wilted&&Math.floor(G.visualTime*4+i)%12===0){
        ctx.fillStyle='#fff2ba';ctx.fillRect(sx+7*z,sy+3*z,z*2,z*2);
      }
      return;
    }
    if(id===G.objectId.beehive&&state?.honey)f=1;
    const offset=o.shape==='altar'?tile:o.shape==='wreck'?tile*.5:0;
    sprite('o'+id+':'+f,sx-offset,sy-(o.shape==='wreck'?tile*.25:offset));
    if(o.shape==='pillar'&&f){ctx.fillStyle=G.pillarColors[state.core]??'#abe7ff';ctx.fillRect(sx+7*z,sy+4*z,z*2,z*2);}
    const mark=G.oreSymbols?.[o.key];
    if(mark&&G.settings.oreMarks&&!G.photoMode){
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.round(7*z)+'px sans-serif';
      ctx.lineWidth=2;ctx.strokeStyle='#0c1322';ctx.strokeText(mark,sx+tile/2,sy+tile*.54);
      ctx.fillStyle='#fff3c1';ctx.fillText(mark,sx+tile/2,sy+tile*.54);
    }
    if(o.hp||o.shape==='table')drawJoins(i,o,sx,sy,tile);
    if(o.hp&&state?.hp<o.hp)sprite('crack'+Math.min(3,Math.floor(4*(1-state.hp/o.hp))),sx,sy);
    if(o.tall&&!G.OBJECTS[G.world.obj[i+W]]?.tall){
      const width=o.door&&f?5*z:tile;
      ctx.fillStyle=o.repair==='plank'||[15,17].includes(id)?'#795234':'#5c616b';
      ctx.fillRect(sx,sy+tile,width,6*z);
      ctx.fillStyle='#28273578';ctx.fillRect(sx,sy+tile+5*z,width,z);
      if(id===16){ctx.fillStyle='#38343d';ctx.fillRect(sx+4*z,sy+tile,8*z,5*z);
        ctx.fillStyle='#f48245';ctx.fillRect(sx+6*z,sy+tile+z,4*z,3*z);}
    }
  }
  function drawJoins(i,o,x,y,tile){
    const {w,obj}=G.world,a=i%w,b=Math.floor(i/w),z=view.zoom,mid=tile/2;
    const fence=o.shape==='fence';
    const table=o.shape==='table';
    ctx.fillStyle=o.color;
    for(const [dx,dy] of G.directions){
      if(!G.inside(a+dx,b+dy,G.world))continue;
      const other=G.OBJECTS[obj[i+dx+dy*w]];
      if(!other||(table?other.shape!=='table':!other.hp))continue;
      if(fence){
        if(dx){ctx.fillRect(x+(dx>0?mid:0),y+5*z,mid,2*z);ctx.fillRect(x+(dx>0?mid:0),y+9*z,mid,2*z);}
        else ctx.fillRect(x+7*z,y+(dy>0?mid:0),2*z,mid);
      }else if(dx)ctx.fillRect(x+(dx>0?tile-z:0),y+(table?3*z:0),z,table?7*z:tile);
      else if(!table)ctx.fillRect(x,y+(dy>0?tile-z:0),tile,z);
    }
  }
  function entity(e,kind){
    const {tile,left,top}=view,x=e.x*tile-left,y=e.y*tile-top;
    if(kind==='projectile'){
      if(e.bullet==='throw'){
        const phase=G.clamp(e.age/(e.fuse*.6),0,1),lift=Math.sin(phase*Math.PI)*tile*.7;
        sprite(G.ITEMS[e.item].icon,x-tile*.22,y-tile*.22-lift,.45);return;
      }
      if(e.bullet==='arrow'||e.bullet==='return'){
        ctx.save();ctx.translate(x,y);
        ctx.rotate(e.bullet==='return'?G.clock*22:Math.atan2(e.vy,e.vx));
        ctx.fillStyle=e.color??'#d7b58b';ctx.fillRect(-7,-2,14,3);
        ctx.fillStyle='#fff3d0';ctx.fillRect(4,-3,4,5);ctx.restore();return;
      }
      ctx.fillStyle=e.color??(e.ours?'#a4ecff':'#c06bff');ctx.fillRect(x-4,y-5,8,8);
      ctx.fillStyle='#f4eaff';ctx.fillRect(x-2,y-4,4,4);return;
    }
    shadow(x,y+tile*.23,tile*(kind==='drop'?.17:.27));
    if(kind==='guardianStatue'){
      sprite('guardianStatue:'+e.key,x-tile*.375,y-tile*.5,.75);return;
    }
    if(kind==='drop'){
      const bounce=e.age<.3?Math.sin(e.age/.3*Math.PI)*9:Math.sin(G.visualTime*5+e.phase)*3;
      sprite(G.ITEMS[e.stack.id].icon,x-tile*.25,y-tile*.27-bounce,.5);return;
    }
    if(kind==='ally'){
      sprite('sentinel:0',x-tile*.5,y-tile*.63);
      ctx.fillStyle='#78e8cb';ctx.fillRect(x-3,y-tile*.34,6,3);return;
    }
    if(kind==='pet'){sprite('pet:'+e.key,x-tile*.31,y-tile*.36,.62);return;}
    if(kind==='boat'){G.drawBoat(ctx,e,x,y,tile);return;}
    if(kind==='resident'){
      sprite('npc:'+e.key,x-tile/2,y-tile*.63);
      ctx.textAlign='center';ctx.font='bold 12px sans-serif';ctx.fillStyle='#ffde9e';
      ctx.fillText(e.sleeping?'Zz':!e.state.rescued?'？':!e.state.met?'！':G.NPC_DATA[e.key].name,x,y-tile*.7);
      return;
    }
    if(kind==='merchant'){
      ctx.fillStyle='#56404e';ctx.fillRect(x-8,y+6,16,5);
      sprite('merchant',x-tile/2,y-tile*.63);return;
    }
    if(kind==='player'){
      const f=e.walking?Math.floor(G.visualTime*10)%3:0;
      const frame='p'+e.facing+':'+f;
      if(e.roll){
        for(const [i,mark] of e.roll.trail.entries()){
          ctx.globalAlpha=.12+i*.1;sprite(frame,mark.x*tile-left-tile/2,mark.y*tile-top-tile*.63);
        }
        ctx.globalAlpha=1;ctx.save();ctx.translate(x,y);
        ctx.rotate((1-(e.roll.until-G.clock)/.35)*Math.PI*2);ctx.scale(1,.66);
        sprite(frame,-tile/2,-tile*.63);ctx.restore();return;
      }
      ctx.globalAlpha=e.invUntil>G.clock&&Math.floor(G.clock*16)%2?.55:1;
      sprite(frame,x-tile/2,y-tile*.63);
      const head=G.ITEMS[e.equip.head?.id],body=G.ITEMS[e.equip.body?.id];
      if(head){ctx.fillStyle=head.color;ctx.fillRect(x-tile*.22,y-tile*.55,tile*.44,tile*.15);}
      if(body){
        ctx.fillStyle=body.color;ctx.fillRect(x-tile*.23,y-tile*.14,tile*.46,tile*.23);
        ctx.fillStyle='#ffffff47';ctx.fillRect(x-tile*.25,y-tile*.14,tile*.5,tile*.06);
      }
      const off=G.ITEMS[e.equip.off?.id],direction=[Math.PI/2,Math.PI,0,-Math.PI/2][e.facing];
      if(off){
        const dir=e.guarding?direction:direction+Math.PI/2;
        sprite(off.icon,x+Math.cos(dir)*tile*.43-tile*.25,y+Math.sin(dir)*tile*.34-tile*.26,.5);
      }
      ctx.globalAlpha=1;
      if(e.charge){
        ctx.beginPath();ctx.strokeStyle='#ffe292';ctx.lineWidth=2;
        const until=G.clamp((G.clock-e.charge.at)/e.charge.seconds,0,1);
        ctx.arc(x,y,tile*.5,-Math.PI/2,-Math.PI/2+until*2*Math.PI);ctx.stroke();
      }
      statusVisual(e,x,y);
      const progress=(G.clock-e.swingAt)/.2, held=e.inv[e.selected];
      if((held&&(e.mine||e.charge||e.windup||progress<1||['torch','lantern'].includes(held.id)))||(G.touchMode&&(e.mine||progress<1))){
        const direction=[Math.PI/2,Math.PI,0,-Math.PI/2][e.facing];
        const swing=e.mine?(G.clock*5)%1:Math.min(1,progress);
        const arc=e.mine||progress<1?direction+(swing-.5)*Math.PI/2:direction;
        ctx.save();ctx.translate(x+Math.cos(arc)*tile*.42,y+Math.sin(arc)*tile*.42);
        ctx.rotate(arc+Math.PI/4);sprite(held?G.ITEMS[held.id].icon:'hand',-tile*.26,-tile*.32,.55);ctx.restore();
      }
      return;
    }
    let f=Math.floor(G.visualTime*8+(e.phase??0))%3,offset=0;
    if(e.key==='watcher'){f=e.shotAt-G.clock<=.5?2:f%2;offset=6+Math.sin(G.visualTime*5)*3;}
    if(e.key==='gloomblob')offset=Math.sin(G.clamp((G.clock-e.hopAt)/.35,0,1)*Math.PI)*8;
    if(e.key==='rockshell')f=e.shellUntil>G.clock?2:f%2;
    if(e.underground){ctx.fillStyle='#af8d70';ctx.fillRect(x-4,y+2,8,3);return;}
    const windingUp=!!e.melee;
    if(e.key==='marsh_wisp'&&!(e.visibleUntil>G.clock)&&!windingUp){
      ctx.globalAlpha=.4;sprite(e.key+':'+f,x-tile*.31,y-tile*.46,.62);ctx.globalAlpha=1;return;
    }
    if(windingUp)f=0;
    const baseScale=e.key==='abyss_eye'?3:e.boss?(e.mode==='sleep'?1.48:2):e.grownAt?.6:1;
    const scale=baseScale*(windingUp?.82:1);
    sprite(e.key+':'+f,x-tile*scale/2,y-tile*.65*scale-offset,scale);
    if(e.key==='abyss_eye'&&!G.eyeOpen(e)){ctx.fillStyle='#552e75';ctx.fillRect(x-tile*.65,y-tile*.55-offset,tile*1.3,tile*.12);}
    if(e.tame){ctx.fillStyle='#94ea92';ctx.fillRect(x-3,y+2,6,3);}
    if(e.birthAt>G.worldTime){ctx.fillStyle='#f48ba7';ctx.fillRect(x-2,y-tile*.72,4,3);}
    if(e.flashUntil>G.clock||windingUp){
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=windingUp?1:.75;
      sprite(e.key+':'+f,x-tile*scale/2,y-tile*.65*scale-offset,scale);
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    }
    statusVisual(e,x,y-offset);
    if(G.bloodMoon&&G.MOBS[e.key]?.damage){
      ctx.fillStyle='#fd4b5c';ctx.fillRect(x-5,y-offset-7,3,3);ctx.fillRect(x+3,y-offset-7,3,3);
    }
  }
  function statusVisual(e,x,y){
    const size=view.zoom;
    if(G.hasStatus(e,'poison')||G.hasStatus(e,'burn')){
      ctx.fillStyle=G.hasStatus(e,'burn')?'#ffae71':'#a9e976';
      for(let i=0;i<3;i++)ctx.fillRect(x+(i-1)*4*size,y-((Math.floor(G.visualTime*10)+i*4)%13)*size,size,size*2);
    }
    if(G.hasStatus(e,'frozen')||G.hasStatus(e,'chill')){
      ctx.fillStyle=G.hasStatus(e,'frozen')?'#91dcff78':'#a2e8ff2b';
      ctx.fillRect(x-5*size,y-7*size,10*size,12*size);
    }
    if(G.hasStatus(e,'stun')){
      ctx.fillStyle='#ffd681';
      for(let i=0;i<3;i++)ctx.fillRect(x+Math.sin(G.visualTime*6+i*2)*10*size,y-10*size,size,size);
    }
  }
  function touchOutline(t,ordered){
    if(!t)return;
    const {tile,left,top}=view;
    const x=(t.mob?.x??t.x+.5)*tile-left,y=(t.mob?.y??t.y+.5)*tile-top;
    const radius=Math.round(tile/2)+(ordered?3:-2);
    ctx.lineWidth=2;ctx.strokeStyle=ordered?'#ffd24d':'#fff';
    ctx.beginPath();
    if(t.mob)ctx.arc(x,y,radius,0,Math.PI*2);
    else ctx.rect(x-radius,y-radius,2*radius,2*radius);
    ctx.stroke();
    if(ordered){
      const tip=y-radius-3;
      ctx.fillStyle='#ffd24d';ctx.beginPath();
      ctx.moveTo(x-5,tip-7);ctx.lineTo(x+5,tip-7);ctx.lineTo(x,tip);ctx.fill();
    }
  }
  G.render=dt=>{
    if(!G.world)return;
    if(view.dpr!==pixelRatio()||view.width!==viewWidth()||view.height!==viewHeight())resize();
    const camera=G.endingCamera();
    view.zoom=G.clamp(Math.round(Math.min(view.width,view.height)/300),2,4)*(camera?.zoom??1);
    view.tile=view.zoom*16;
    const {width,height,tile}=view,p=G.player,{w:W,h:H}=G.world;
    G.visualTime=(G.visualTime||0)+(G.paused||G.touchPortrait?0:dt);
    const target=camera??(G.titleMode?G.previewCamera():p);
    view.x+=(target.x-view.x)*Math.min(1,dt*10);
    view.y+=(target.y-view.y)*Math.min(1,dt*10);
    const shake=G.settings.shake&&G.shake?.until>G.clock?G.shake.power:0;
    view.left=Math.round(G.clamp(view.x*tile-width/2,0,Math.max(0,W*tile-width))+Math.sin(G.visualTime*115)*shake);
    view.top=Math.round(G.clamp(view.y*tile-height/2,0,Math.max(0,H*tile-height))+Math.cos(G.visualTime*99)*shake);
    const x0=Math.max(0,Math.floor(view.left/tile)-2),y0=Math.max(0,Math.floor(view.top/tile)-2);
    const x1=Math.min(W,Math.ceil((view.left+width)/tile)+2),y1=Math.min(H,Math.ceil((view.top+height)/tile)+2);
    ctx.fillStyle='#22608a';ctx.fillRect(0,0,width,height);
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)ground(G.index(x,y),x,y,x*tile-view.left,y*tile-view.top,tile);
    G.drawFootprints(ctx);
    const rows=Array.from({length:y1-y0},()=>[]);
    function add(e,kind){
      const row=rows[Math.floor(e.y)-y0];
      if(row&&e.x>=x0&&e.x<x1)row.push([e,kind]);
    }
    if(!G.titleMode){
      const arena=G.world.arena;
      if(arena&&G.quest.bosses[arena.key])add(arena,'guardianStatue');
      for(const e of G.boats)add(e,'boat');
      if(!G.dead)add(p,'player');
      for(const e of G.npcs)add(e,'resident');
      for(const e of G.allies.slice(0,G.litPillarCount()))add(e,'ally');
      for(const e of G.pets)if(e.region===G.currentRegion&&e.hp>0)add(e,'pet');
      for(const e of G.drops)add(e,'drop');
      for(const e of G.mobs){
        if(e.key==='watcher'&&G.events.active.fog_night&&G.dist(p,e)>6&&e.shotAt-G.clock>.5)continue;
        add(e,'mob');
      }
      const merchant=G.events.merchant;
      if(merchant?.region===G.currentRegion)add(merchant,'merchant');
      for(const e of G.animals)add(e,'mob');
      for(const e of G.projectiles)add(e,'projectile');
    }
    const trees=[];
    for(let y=y0;y<y1;y++){
      for(let x=x0;x<x1;x++){
        const i=G.index(x,y),id=G.world.obj[i];
        object(i,id,x*tile-view.left,y*tile-view.top,tile);
        if(id===1)trees.push([x,y]);
      }
      rows[y-y0].sort((a,b)=>a[0].y-b[0].y).forEach(([e,kind])=>entity(e,kind));
    }
    for(const [x,y] of trees){
      if(!G.titleMode&&Math.abs(p.x-x-.5)<.75&&p.y>y-.75&&p.y<y+.55)ctx.globalAlpha=.5;
      sprite('crown',(x-.25)*tile-view.left,(y-.75)*tile-view.top);
      ctx.globalAlpha=1;
    }
    const showTarget=!G.photoMode&&!G.titleMode&&!G.blockPlayer&&!G.dead&&G.panels.mode!=='map';
    if(showTarget&&!G.touchMode){
      const t=G.target(),x=t.x*tile-view.left,y=t.y*tile-view.top;
      if(p.mine)sprite('crack'+Math.min(3,Math.floor(p.mine.progress*4)),x,y);
      ctx.lineWidth=2;ctx.strokeStyle=t.near&&!G.requirement?.(t)?'rgba(255,255,255,'+(.76+Math.sin(G.visualTime*4)*.19)+')':'#ff6869a6';
      if(t.mob){
        const mx=t.mob.x*tile-view.left,my=t.mob.y*tile-view.top;
        ctx.strokeStyle='#ff6869';ctx.beginPath();ctx.arc(mx,my,8,0,Math.PI*2);
        ctx.moveTo(mx-12,my);ctx.lineTo(mx+12,my);ctx.moveTo(mx,my-12);ctx.lineTo(mx,my+12);ctx.stroke();
      } else if(t.inside)ctx.strokeRect(x+1,y+1,tile-2,tile-2);
    }
    if(showTarget&&G.touchMode&&p.mine){
      const i=p.mine.i;
      sprite('crack'+Math.min(3,Math.floor(p.mine.progress*4)),(i%W)*tile-view.left,Math.floor(i/W)*tile-view.top);
    }
    if(!G.titleMode&&!G.photoMode){
      const throwDef=!G.touchMode&&!G.blockPlayer&&G.heldItem()?.throwable;
      if(throwDef){
        const t=G.target(),p=G.throwPoint(t.x+.5,t.y+.5);
        G.drawWarning(ctx,{x:p.x,y:p.y,radius:throwDef==='return'?.35:1.5},.12);
      }
      for(const shot of G.projectiles)if(shot.bullet==='throw')
        G.drawWarning(ctx,{x:shot.tx,y:shot.ty,radius:shot.radius},shot.age/shot.fuse);
      for(const m of G.mobs)if(m.warning)
        G.drawWarning(ctx,m.warning,1-(m.warning.until-G.clock)/m.warning.duration);
    }
    G.drawFields(ctx);G.drawWormParts(ctx);G.drawEffects?.(ctx);
    G.drawLighting?.(ctx);
    if(!G.titleMode){
      for(const [i,state] of G.world.objData)if(state.t&&G.world.obj[i]===G.objectId.sign){
        const x=i%W+.5,y=Math.floor(i/W)+.5;
        if(Math.hypot(x-p.x,y-p.y)>3)continue;
        ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
        const px=x*tile-view.left,py=y*tile-view.top-21,w=Math.min(200,ctx.measureText(state.t).width+12);
        ctx.fillStyle='#192133eb';ctx.fillRect(px-w/2,py-10,w,20);
        ctx.fillStyle='#fff0cf';ctx.fillText(state.t,px,py,w-6);
      }
      if(G.touchBuildLine)G.drawBuildLine(ctx,G.touchBuildLine);
    }
    if(showTarget&&G.touchMode&&!G.touchPortrait){
      touchOutline(G.touchActionTarget,false);
      touchOutline(G.touchOrder?.target,true);
    }
    G.drawDefenses(ctx);G.drawEvents(ctx);G.drawWeather(ctx);G.drawAsh(ctx);if(!G.titleMode)G.drawClimate(ctx);G.drawBossExtras(ctx);G.drawEmberAttack(ctx);G.drawFishing(ctx);G.drawRegionalEffects(ctx);
    if(G.endingScene){G.drawEndingLandscape(ctx);return;}
    if(G.photoMode)return;
    if(G.settings.pickupRange&&!G.dead&&!G.titleMode){
      ctx.strokeStyle='#ffdfa379';ctx.lineWidth=1.2;
      ctx.setLineDash([4,5]);ctx.beginPath();
      ctx.arc(p.x*tile-view.left,p.y*tile-view.top,G.pickupRadius(false)*tile,0,2*Math.PI);
      ctx.stroke();ctx.setLineDash([]);
    }
    G.drawHud?.(ctx,dt);
    G.drawRaid(ctx);G.drawEyeExtras(ctx);
    G.drawQuestArrow(ctx);G.drawPinnedRecipe(ctx);G.drawProgress(ctx);G.drawVoyage(ctx);
  };
})();

(() => {
  let particles=[],letters=[],lastSparks=-1;
  G.resetEffects=()=>{particles=[];letters=[];lastSparks=-1;};
  G.burst=(x,y,color,n,kind='chip')=>{
    for(let i=0;i<n&&particles.length<360;i++){
      const a=Math.random()*Math.PI*2,s=.65+Math.random()*1.8;
      particles.push({x,y,z:.12,vx:Math.cos(a)*s,vy:Math.sin(a)*s,vz:1.4+Math.random()*2,
        color,kind,age:0,life:kind==='smoke'?.65:.4,size:1+Math.random()*2});
    }
  };
  G.floatText=(x,y,text,color)=>{
    if(G.settings.damageNumbers||!text.startsWith("−"))letters.push({x,y,text,color,age:0});
  };
  G.pickupTrail=e=>{
    if(Math.random()<.27&&particles.length<360)particles.push({
      x:e.x,y:e.y,z:.1,vx:0,vy:0,vz:-.2,color:'#ffe7a1',kind:'trail',age:0,life:.18,size:1
    });
  };
  function sparks(){
    const {left,top,width,height,tile}=G.view;
    const x0=Math.max(0,Math.floor(left/tile)),y0=Math.max(0,Math.floor(top/tile));
    const x1=Math.min(G.world.w,Math.ceil((left+width)/tile)),y1=Math.min(G.world.h,Math.ceil((top+height)/tile));
    const quarter=Math.floor(G.clock*4);
    if(quarter===lastSparks)return;
    lastSparks=quarter;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const i=G.index(x,y),id=G.world.obj[i];
      if(id!==14&&(id!==13||(i+quarter)%4!==0)||particles.length>=360)continue;
      particles.push({x:x+.46+Math.random()*.13,y:y+.46,z:.04,
        vx:(Math.random()-.5)*.4,vy:(Math.random()-.5)*.4,vz:.8+Math.random()*.5,
        color:'#ffc273',kind:'spark',age:0,life:.65,size:1+Math.random()});
    }
  }
  G.updateEffects=dt=>{
    sparks();
    for(const p of particles){
      p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
      if(p.kind==='chip')p.vz-=dt*12;
    }
    for(const l of letters)l.age+=dt;
    particles=particles.filter(p=>p.age<p.life);letters=letters.filter(l=>l.age<.85);
  };
  G.drawEffects=ctx=>{
    G.metrics.particles=particles.length;
    const {tile,left,top,zoom}=G.view;
    for(const p of particles){
      const life=p.age/p.life,x=Math.round(p.x*tile-left),y=Math.round((p.y-p.z*.45)*tile-top);
      ctx.globalAlpha=(1-life)*.88;
      ctx.fillStyle=p.kind==='spark'&&life>.48?'#ac463f':p.color;
      if(p.kind==='smoke'){
        ctx.strokeStyle=p.color;ctx.lineWidth=zoom;ctx.beginPath();ctx.arc(x,y,(2+life*6)*zoom,0,Math.PI*2);ctx.stroke();
      } else ctx.fillRect(x,y,Math.ceil(p.size*zoom),Math.ceil(p.size*zoom));
    }
    ctx.font='700 14px "PingFang SC","Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const l of letters){
      const x=l.x*tile-left,y=(l.y-.5-l.age*.84)*tile-top;
      ctx.globalAlpha=Math.min(1,(.85-l.age)*4);ctx.fillStyle='#161223';ctx.fillText(l.text,x,y+1);
      ctx.fillStyle=l.color;ctx.fillText(l.text,x,y);
    }
    ctx.globalAlpha=1;
  };
})();
