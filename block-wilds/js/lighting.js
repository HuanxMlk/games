(() => {
  const BW=16;
  const hexRGB=color=>[1,3,5].map(n=>parseInt(color.slice(n,n+2),16));
  const columns=()=>Math.ceil(G.world.w/BW);
  const halos=new Map();
  let buckets=new Map(),mask,mc,glow,gc;
  G.rebuildLights=()=>{
    buckets=new Map();
    const clusters=new Map(),W=G.world.w;
    for(let i=0;i<G.world.obj.length;i++)if(G.world.ground[i]===G.groundId.lava){
      const x=i%W,y=Math.floor(i/W),key=Math.floor(y/4)*Math.ceil(W/4)+Math.floor(x/4);
      const entry=clusters.get(key)??{x:0,y:0,n:0};
      entry.x+=x+.5;entry.y+=y+.5;entry.n++;clusters.set(key,entry);
    }
    for(const [i,entry] of clusters){
      const x=entry.x/entry.n,y=entry.y/entry.n,key=(y/BW|0)*columns()+(x/BW|0);
      if(!buckets.has(key))buckets.set(key,new Map());
      buckets.get(key).set('lava'+i,{x,y,r:3+entry.n*.2,color:[255,133,51]});
    }
    for(let i=0;i<G.world.obj.length;i++)if(G.OBJECTS[G.world.obj[i]]?.light||G.world.objData.get(i)?.lit)G.updateLightCell(i);
  };
  G.updateLightCell=i=>{
    const W=G.world.w,x=i%W,y=i/W|0,key=(y/BW|0)*columns()+(x/BW|0);
    const o=G.OBJECTS[G.world.obj[i]],state=G.world.objData.get(i);
    if((!o?.light&&!state?.lit)||state?.dark){buckets.get(key)?.delete(i);return;}
    if(!buckets.has(key))buckets.set(key,new Map());
    buckets.get(key).set(i,{x:x+.5,y:y+.5,r:(state?.lit?(o.key==='star_pillar'?7:o.key==='altar'?12:5):o.light)+(state?.keeper?2:0),color:o.key==='star_pillar'?hexRGB(G.pillarColors[state?.core]??'#a4d9ff'):o.key==='color_lamp'?G.buildColors.lamps[state?.c??0]:o.lightColor,kind:o.key,i,cold:o.id===9||o.id===19,flicker:o.id===13||o.id===14,phase:i%19});
  };
  function nearby(x0,y0,x1,y1,visit){
    const bx0=Math.max(0,Math.floor(x0/BW)), by0=Math.max(0,Math.floor(y0/BW));
    const cols=columns();
    const bx1=Math.min(cols-1,Math.floor(x1/BW)), by1=Math.min(Math.ceil(G.world.h/BW)-1,Math.floor(y1/BW));
    for(let y=by0;y<=by1;y++)for(let x=bx0;x<=bx1;x++){
      const bucket=buckets.get(y*cols+x);
      if(bucket)for(const l of bucket.values())if(l.x>=x0&&l.x<=x1&&l.y>=y0&&l.y<=y1)visit(l);
    }
  }
  const fogRadius=l=>{
    const radius=G.tideLight(l);
    if(G.currentRegion!=='marsh')return radius;
    return G.mobs.some(m=>m.key==='marsh_wisp'&&G.dist(m,l)<4)?radius*.5:radius;
  };
  function heldLight(){
    const p=G.player,key=['torch','lantern','firefly_jar'].includes(p.equip.off?.id)?p.equip.off.id:p.inv[p.selected]?.id;
    if(G.dead||!(key==='torch'||key==='lantern'||key==='firefly_jar'))return null;
    return {x:p.x,y:p.y,held:true,r:key==='torch'?4:key==='firefly_jar'?3:5,cold:key==='lantern',flicker:key==='torch',phase:0};
  }
  const shipLight=()=>G.player.boat?.type==='sailboat'?{x:G.player.x,y:G.player.y,r:3}:null;
  G.lightAt=(x,y)=>{
    let value=0;
    const check=l=>{const r=fogRadius(l);if(r>0)value=Math.max(value,1-Math.hypot(x-l.x,y-l.y)/r);};
    nearby(x-12,y-12,x+12,y+12,check);
    const held=heldLight(),ship=shipLight();if(held)check(held);if(ship)check(ship);
    for(const pet of G.pets)if(pet.key==='fox'&&pet.region===G.currentRegion&&pet.hp>0)check({...pet,r:3});
    return value;
  };
  G.darkness=(time=G.time)=>G.currentRegion==='cavern'?.97:(G.maxDarkness()-(G.currentRegion==='frost'?.05:0))*(time<360?0:time<390?(time-360)/30:time<570?1:(600-time)/30);
  G.isNight=()=>G.time>=390&&G.time<570;
  G.updateTime=dt=>{
    if(G.raid){G.time=450;return;}
    const old=G.time;G.time+=dt;
    if(old<330&&G.time>=330)G.note('太阳快落山了，准备火把和住处');
    if(old<360&&G.time>=360){G.note('天快黑了，点起火把！');G.sound('dusk');G.eventDusk();}
    if(G.time>=600){G.time-=600;G.day++;G.dawn();G.note('天亮了');}
  };
  function circle(c,x,y,r,color){
    if(r<=0)return;
    let halo=halos.get(color);
    if(!halo){
      const size=64,half=size/2;
      halo=G.canvas(size,size);
      const painter=halo.getContext('2d'),ramp=painter.createRadialGradient(half,half,0,half,half,half);
      ramp.addColorStop(0,color);ramp.addColorStop(1,'transparent');
      painter.fillStyle=ramp;painter.fillRect(0,0,size,size);halos.set(color,halo);
    }
    c.drawImage(halo,x-r,y-r,r*2,r*2);
  }
  G.drawLighting=ctx=>{
    G.metrics.lights=0;
    const {width,height,left,top,tile,dpr}=G.view, dark=Math.max(0,G.darkness()-G.settings.nightBrightness-((G.hasAccessory('night_eye')||G.hasStatus(G.player,'night_vision')||G.player.equip.head?.id==='tide_crown')?.23:0));
    if(!dark&&!G.hasStatus(G.player,'dark')&&!G.hasAccessory('glow_pendant'))return;
    const w=Math.max(1,Math.ceil(width*dpr/4)),h=Math.max(1,Math.ceil(height*dpr/4));
    if(!mask||mask.width!==w||mask.height!==h){
      mask=G.canvas(w,h);mc=mask.getContext('2d');
      glow=G.canvas(w,h);gc=glow.getContext('2d');
    }
    mc.resetTransform();
    mc.globalCompositeOperation='source-over';mc.clearRect(0,0,w,h);
    mc.fillStyle='rgba('+(G.currentRegion==='cavern'?'6,12,20':G.nightPalette())+','+dark+')';mc.fillRect(0,0,w,h);
    mc.globalCompositeOperation='destination-out';
    mc.setTransform(w/width,0,0,h/height,0,0);
    const visible=[];
    nearby(left/tile-9,top/tile-9,(left+width)/tile+9,(top+height)/tile+9,l=>visible.push(l));
    if(!G.titleMode&&!G.dead){
      const held=heldLight(),ship=shipLight();if(held)visible.push(held);if(ship)visible.push(ship);
      for(const pet of G.pets)if(pet.key==='fox'&&pet.region===G.currentRegion&&pet.hp>0)
        visible.push({...pet,r:3,color:[160,243,144]});
      circle(mc,G.player.x*tile-left,G.player.y*tile-top,1.6*tile,'#ffffff80');
    }
    const shimmer=l=>fogRadius(l)*(l.flicker?1+Math.sin(G.visualTime*12+l.phase)*.05:1)*tile;
    if(visible.length>64){
      const x=(left+width/2)/tile,y=(top+height/2)/tile;
      visible.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y));visible.length=64;
    }
    G.metrics.lights=visible.length;
    gc.resetTransform();gc.clearRect(0,0,w,h);
    gc.setTransform(w/width,0,0,h/height,0,0);gc.globalCompositeOperation='lighter';
    gc.globalAlpha=dark*.20;
    for(const l of visible){
      const x=l.x*tile-left,y=l.y*tile-top,r=shimmer(l);
      if(r<=0)continue;
      circle(mc,x,y,r,'#fff');
      circle(gc,x,y,r,'rgb('+(l.color??(l.cold?[120,200,255]:[255,150,60])).join(',')+')');
    }
    ctx.imageSmoothingEnabled=true;ctx.drawImage(mask,0,0,width,height);
    ctx.globalCompositeOperation='lighter';ctx.drawImage(glow,0,0,width,height);
    ctx.globalCompositeOperation='source-over';ctx.imageSmoothingEnabled=false;
    if(G.hasAccessory('glow_pendant'))circle(ctx,G.player.x*tile-left,G.player.y*tile-top,3*tile,'#8fffbd2b');
    if(G.hasStatus(G.player,'dark')||G.activeBoss?.key==='mushroom_mother'&&G.activeBoss.hp/G.activeBoss.maxHp<.5){
      const x=G.player.x*tile-left,y=G.player.y*tile-top;
      const shade=ctx.createRadialGradient(x,y,2*tile,x,y,5*tile);
      shade.addColorStop(0,'transparent');shade.addColorStop(1,'#110c23ed');
      ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
    }
    if(G.time>=360&&G.time<390){ctx.fillStyle='rgba(255,120,40,'+Math.sin((G.time-360)/30*Math.PI)*.15+')';ctx.fillRect(0,0,width,height);}
    if(G.time>=570){ctx.fillStyle='rgba(255,190,140,'+Math.sin((G.time-570)/30*Math.PI)*.10+')';ctx.fillRect(0,0,width,height);}
  };
})();
