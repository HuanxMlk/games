(() => {
  const definitions=G.BOATS;
  const g=G.groundId,o=G.objectId,pointer=()=>G.player;
  let sequence=0;
  const button=document.createElement('button');
  button.id='sail-map';button.type='button';button.textContent='打开航海图';button.hidden=true;
  button.addEventListener('click',()=>G.openVoyageMap());document.body.append(button);
  const water=(w,x,y)=>G.inside(x,y,w)&&!!G.GROUNDS[w.ground[G.index(x|0,y|0,w)]]?.swim;
  const walk=(w,x,y)=>G.inside(x,y,w)&&!water(w,x,y)&&
    !!G.GROUNDS[w.ground[G.index(x|0,y|0,w)]]?.walk&&!G.OBJECTS[w.obj[G.index(x|0,y|0,w)]]?.solid;
  const dockable=(w,x,y)=>water(w,x,y)&&G.directions.some(([dx,dy])=>walk(w,x+dx,y+dy));
  G.onDeepWater=()=>!!G.GROUNDS[G.world.ground[G.index(G.player.x|0,G.player.y|0)]]?.deep;
  G.boatAt=(x,y)=>G.boats.find(b=>Math.hypot(b.x-x,b.y-y)<=.7);
  function findDock(w,x,y){
    for(let r=0;r<Math.max(w.w,w.h);r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
      const a=Math.floor(x)+dx+.5,b=Math.floor(y)+dy+.5;
      if(dockable(w,a,b)&&!G.OBJECTS[w.obj[G.index(a|0,b|0,w)]]?.solid)return [a,b];
    }
    return null;
  }
  const landAt=t=>t.inside&&walk(G.world,t.x+.5,t.y+.5);
  G.boatHint=(t,def=G.heldItem())=>{
    if(!t.inside)return '';
    const p=pointer(),boat=G.boatAt(t.x+.5,t.y+.5);
    if(p.boat){
      if(landAt(t))return '下船';
      if(boat===p.boat&&definitions[p.boat.type].capacity)return '储物';
      return '';
    }
    if(boat)return '上船';
    if(def?.kind==='boat'&&dockable(G.world,t.x+.5,t.y+.5))return '放船';
    return '';
  };
  function board(boat){
    const p=pointer();
    p.boat=boat;p.x=boat.x;p.y=boat.y;boat.vx=boat.vy=0;
    G.stopFishing();G.sound('board');
  }
  function disembark(t){
    const p=pointer();
    if(!landAt(t)||Math.hypot(p.x-t.x-.5,p.y-t.y-.5)>1.65||!G.canMove(t.x+.5,t.y+.5,p.radius,'player'))return false;
    p.boat.lastMoor=[p.boat.x,p.boat.y];p.boat.vx=p.boat.vy=0;
    p.x=t.x+.5;p.y=t.y+.5;p.boat=null;G.stopFishing();G.saveGame();
    return true;
  }
  function storeBoat(b){
    const {element,button,panel}=G.menuUI;
    const repaint=()=>{
      const node=panel('cargo','帆船储物',G.panels.closePanel);
      for(let index=0;index<b.inv.length;index++){
        const s=b.inv[index];if(!s)continue;
        node.append(button('取出 '+G.ITEMS[s.id].name+' ×'+s.count,()=>{
          const count=G.acquire(s);
          b.inv[index]=count?{...s,count}:null;repaint();
        }));
      }
      const p=pointer(),held=p.inv[p.selected];
      const action=button(held?'存入 '+G.ITEMS[held.id].name:'选择物品后可存入',()=>{
        if(!held)return;
        const count=G.store(b.inv,held);p.inv[p.selected]=count?{...held,count}:null;G.inventoryChanged();repaint();
      });
      action.disabled=!held;node.append(action,element('p','hint','已用 '+b.inv.filter(Boolean).length+' / 9 格'));
    };
    repaint();
  }
  G.boatAction=t=>{
    const p=pointer(),def=G.heldItem();
    if(!t.inside)return false;
    const existing=G.boatAt(t.x+.5,t.y+.5);
    if(p.boat&&landAt(t)){
      if(!disembark(t))G.note('靠近岸边再下船');return true;
    }
    if(existing&&G.dist(p,existing)<=1.55){
      if(!p.boat)board(existing);
      else if(existing===p.boat&&definitions[existing.type].capacity)storeBoat(existing);
      return true;
    }
    if(def?.kind==='boat'){
      if(t.near&&!existing&&dockable(G.world,t.x+.5,t.y+.5)&&!G.world.obj[t.i]){
        const type=def.id,stack=p.inv[p.selected],d=definitions[type],x=t.x+.5,y=t.y+.5;
        G.boats.push({type,x,y,id:String(Date.now())+'-'+sequence++,dur:stack.dur,
          inv:Array(d.capacity).fill(null),lastMoor:[x,y],facing:p.facing});
        p.stats.launched=(p.stats.launched||0)+1;G.consumeSelected();G.sound('water');
      }else G.note('把船放在紧邻陆地的水面');
      return true;
    }
    return false;
  };
  G.recoverBoat=(boat,dt)=>{
    const p=pointer();if(p.boat||!boat||G.dist(p,boat)>1.6)return false;
    if(boat.inv.some(Boolean)){G.note('先清空船的储物');return false;}
    const key='boat:'+boat.id;
    if(p.mine?.key!==key)p.mine={key,progress:0,i:G.index(boat.x|0,boat.y|0)};
    p.mine.progress+=dt;
    if(p.mine.progress>=1){
      G.giveOrDrop(G.stack(boat.type,1,boat.dur));
      G.boats.splice(G.boats.indexOf(boat),1);p.mine=null;
      G.sound('board');
    }
    return true;
  };
  function stepBoat(boat,dx,dy){
    const tx=boat.x+dx,ty=boat.y+dy;
    const move=(x,y)=>water(G.world,x,y)&&!G.OBJECTS[G.world.obj[G.index(x|0,y|0)]]?.solid;
    if(move(tx,boat.y))boat.x=tx;else boat.vx=0;
    if(move(boat.x,ty))boat.y=ty;else boat.vy=0;
  }
  G.moveBoat=(dx,dy,dt)=>{
    const p=pointer(),b=p.boat,d=definitions[b.type];
    if(!d)return;
    const scale=Math.max(1,Math.hypot(dx,dy)),speed=d.speed*(G.hasAccessory('tide_ring')?1.25:1);
    const change=speed*dt/((dx||dy) ? .4 : .8);
    const approach=(a,n)=>a+G.clamp(n-a,-change,change);
    b.vx=approach(b.vx||0,dx/scale*speed);b.vy=approach(b.vy||0,dy/scale*speed);
    const nx=b.vx*dt,ny=b.vy*dt;
    const i=G.index(Math.floor(b.x+nx),Math.floor(b.y+ny));
    if(G.world.obj[i]===o.coral&&(b.bumpAt??0)<=G.clock){b.bumpAt=G.clock+1;G.hitBoat(1);}
    if(!p.boat)return;
    stepBoat(b,nx,ny);p.x=b.x;p.y=b.y;
    if((dx||dy)&&(b.soundAt??0)<=G.clock){b.soundAt=G.clock+(b.type==='raft'?.75:1.35);G.sound(b.type==='raft'?'oar':'sail');}
    if(dx||dy)b.facing=Math.abs(dx)>Math.abs(dy)?(dx>0?2:1):(dy>0?0:3);
  };
  G.hitBoat=amount=>{
    const p=pointer(),b=p.boat;if(!b)return false;
    b.dur-=amount;
    if(b.dur>0)return true;
    for(const s of b.inv)if(s)G.drop(s,b.x,b.y,{force:0});
    G.drop(G.stack('plank',3),b.x,b.y,{force:0});
    G.boats.splice(G.boats.indexOf(b),1);p.boat=null;
    const last=findDock(G.world,b.x,b.y);
    if(last){
      const near=G.directions.map(([dx,dy])=>[last[0]+dx,last[1]+dy]).find(([x,y])=>walk(G.world,x,y));
      [p.x,p.y]=near??G.world.spawn;G.damagePlayer(4,null);
    }else [p.x,p.y]=G.world.spawn;
    G.note('船散了，海浪把你送回岸边');G.stopFishing();
    return true;
  };
  G.canVoyage=()=>{
    const p=pointer(),w=G.world;
    return !G.titleMode&&!G.activeBoss&&!!p.boat&&G.onDeepWater()&&Math.min(p.x,p.y,w.w-p.x,w.h-p.y)<=10;
  };
  G.syncBoatButton=()=>{button.hidden=!G.canVoyage()||!!G.panels.mode||G.paused||G.touchPortrait;};
  const events=['漂流物','海雾','暗流','鱼群','影潮袭船','守灯人的灯光'];
  const eventFor=()=>{
    if(Math.random()>=(G.isNight()?.4:.25))return null;
    const options=[[0,30],[1,20],[2,15],[3,15],...(G.isNight()?[[4,15]]:[]),...(G.litPillarCount()>=2?[[5,5]]:[])];
    let roll=Math.random()*options.reduce((sum,[,weight])=>sum+weight,0);
    return options.find(([,w])=>(roll-=w)<0)?.[0]??0;
  };
  function depart(target,distance){
    const event=eventFor(),p=pointer(),ship=p.boat;
    if(!ship||!G.canVoyage())return;
    G.saveGame();G.paused=true;G.stopFishing();
    const {element,button,panel}=G.menuUI,scene=panel('voyage','驶向'+G.REGIONS[target].name,null);
    const mode={target,distance,event,scale:1,durLoss:0,started:performance.now(),finish:performance.now()+4000};
    G.voyage=mode;
    const skip=button('跳过航行',()=>{mode.finish=Math.min(mode.finish,performance.now()+1000);});
    scene.append(skip);
    if(event!==null)scene.append(element('p','',events[event]));
    if(event===2){
      skip.disabled=true;mode.finish=Infinity;
      const choose=(factor,loss)=>{mode.scale=factor;mode.durLoss=loss;mode.finish=performance.now()+2000;scene.replaceChildren(skip);skip.disabled=false;};
      scene.append(button('顺着暗流',()=>choose(.6,15)),button('绕开暗流',()=>choose(1.3,0)));
    }
  }
  G.openVoyageMap=()=>{
    if(!G.canVoyage())return false;
    const {element,button,panel}=G.menuUI,node=panel('voyage-map','群岛航海图',G.panels.closePanel);
    const map=element('div','sea-chart');node.append(map);
    const card=element('p','hint','选择目的地');
    let selected=null;
    const go=button('出发',()=>{if(selected)depart(...selected);});go.disabled=true;node.append(card,go);
    for(const [id,pos] of [['frost','north'],['marsh','west'],['main','home'],['ash','east'],['reef','south']]){
      const def=G.REGIONS[id],known=!def.chart||G.count(def.chart)>0||id===G.currentRegion;
      const distance=Math.max(def.dist??1,G.REGIONS[G.currentRegion].dist??1),ship=definitions[pointer().boat.type],okay=ship.maxDist>=distance;
      const pick=button(known?def.name:'？ 未知海域',()=>{
        card.textContent=id===G.currentRegion?'当前位置':!okay?'木筏太小，需要帆船':def.name+' · 距离 '+distance+' · 航行 '+Math.round(distance*(ship===definitions.raft?60:40))+' 秒';
        go.disabled=id===G.currentRegion||!okay;
        selected=[id,distance];
      },'sea-'+pos);
      pick.disabled=!known;map.append(pick);
    }
    return true;
  };
  G.voyageFrame=now=>{
    const mode=G.voyage;if(!mode||now<mode.finish)return;
    const p=pointer(),ship=p.boat,prior=G.world;
    G.voyage=null;G.paused=false;
    prior.lastSail=ship.lastMoor??findDock(prior,ship.x,ship.y);
    const elapsed=mode.distance*(ship.type==='raft'?60:40)*mode.scale*(mode.event===1?1.5:1);
    G.worldTime+=elapsed;G.updateTime(elapsed);
    const from=G.currentRegion;
    if(!G.enterRegion(mode.target,undefined,undefined,{instant:true,save:false})){G.panels.closePanel();return;}
    const index=prior.boats.indexOf(ship);
    if(index>=0)prior.boats.splice(index,1);
    const [x,y]=G.world.dock?.boat??G.world.lastSail??findDock(G.world,G.player.x,G.player.y)??G.world.spawn;
    ship.x=x;ship.y=y;ship.lastMoor=[x,y];
    G.boats.push(ship);board(ship);G.view.x=x;G.view.y=y;
    p.stats.voyages=(p.stats.voyages||0)+1;
    if(mode.durLoss)G.hitBoat(mode.durLoss);
    if(mode.event===0)G.giveOrDrop(G.stack(['log','wheat_seed','rope','bottle'][Math.floor(Math.random()*4)],2));
    if(mode.event===1)G.setWeather('fog',130,true);
    if(mode.event===3)G.giveOrDrop(G.stack('silverfin',3));
    if(mode.event===4){for(let i=0;i<4;i++)G.spawnNear('tide_shade',4+i*.3);G.hitBoat(20);}
    if(mode.event===5){G.giveOrDrop(G.stack('stardust',3));G.setWeather('clear',180,true);}
    G.onVoyage?.(from,G.currentRegion);G.saveGame();
  };
  G.drawBoat=(ctx,b,x,y,tile)=>{
    ctx.save();ctx.translate(x,y+Math.sin(G.visualTime*4+b.x)*1.5);
    const radius=tile*.72;
    ctx.fillStyle='#d8f7fa62';
    if(Math.hypot(b.vx||0,b.vy||0)>.3)ctx.fillRect(-radius,4,radius*2,7);
    ctx.fillStyle='#704f3c';ctx.fillRect(-radius,-tile*.20,radius*2,tile*.5);
    for(let i=0;i<4;i++){ctx.fillStyle=i%2?'#a87651':'#bd8d62';ctx.fillRect(-radius+2,-tile*.18+i*tile*.11,radius*2-4,tile*.08);}
    if(b.type==='sailboat'){
      ctx.fillStyle='#8d6e53';ctx.fillRect(-2,-tile*.9,4,tile);
      ctx.fillStyle='#f0e6c9';ctx.beginPath();ctx.moveTo(2,-tile*.88);
      ctx.lineTo(tile*.55,-tile*.13);ctx.lineTo(2,-tile*.13);ctx.fill();
      ctx.fillStyle='#ffe2a2';ctx.fillRect(radius-7,1,5,5);
    }
    ctx.restore();
  };
  G.drawVoyage=ctx=>{
    if(!G.voyage)return;
    const {width,height,tile}=G.view,t=performance.now()/1000;
    ctx.fillStyle='#20364f';ctx.fillRect(0,0,width,height);
    for(let k=0;k<3;k++){
      ctx.fillStyle=['#35618b','#3f82a0','#457998'][k];ctx.beginPath();
      ctx.moveTo(0,height);ctx.lineTo(0,height*.37+k*42);
      for(let x=0;x<=width+10;x+=8)ctx.lineTo(x,height*.37+k*42+Math.sin(x*.012+t*(k+2))*8);
      ctx.lineTo(width,height);ctx.fill();
    }
    G.drawBoat(ctx,pointer().boat,width/2,height*.58,tile*1.6);
  };
})();
