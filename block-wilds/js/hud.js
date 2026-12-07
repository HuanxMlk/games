(() => {
  const map=G.canvas(1,1), mc=map.getContext('2d');
  const largeMap=G.canvas(1,1), lc=largeMap.getContext('2d'), exploredOres=new Map();
  let lastCell=-1,mapRevision=0,largeRevision=-1,largePoint='';
  G.oreSymbols={coal_ore:'●',iron_ore:'▲',gold_ore:'◆',crystal_ore:'✦',frost_ore:'❄',silver_ore:'◇',ember_ore:'✹'};
  const oreColors=G.mapOreColors={6:'#373742',7:'#d8a27e',8:'#ffd34d',9:'#6fe3ff',[G.objectId.frost_ore]:'#a5d9ed',[G.objectId.silver_ore]:'#c3c9ec',[G.objectId.ember_ore]:'#df8557'};
  const colors={1:'#235c29',2:'#477531',4:'#a8a5a1',5:'#9aa0a8',...oreColors};
  G.paintMapCell=i=>{
    const w=G.world,id=w.obj[i],W=w.w;
    const explored=w.explored[i];
    if(explored&&oreColors[id])exploredOres.set(i,oreColors[id]);
    else exploredOres.delete(i);
    mc.fillStyle=explored?(colors[id]||(id>=10&&id<=20?'#ad794f':G.GROUNDS[w.ground[i]].colors[0])):'#080c14';
    mc.fillRect(i%W,i/W|0,1,1);mapRevision++;
  };
  G.resetMap=()=>{
    const {w:W,h:H}=G.world;
    map.width=W;map.height=H;largeMap.width=W*2;largeMap.height=H*2;
    exploredOres.clear();
    mc.fillStyle='#080c14';mc.fillRect(0,0,W,H);lastCell=-1;mapRevision++;largeRevision=-1;
    for(let i=0;i<W*H;i++)if(G.world.explored[i])G.paintMapCell(i);
  };
  G.mapThumbnail=()=>{
    const thumb=G.canvas(64,64),ctx=thumb.getContext('2d');
    ctx.imageSmoothingEnabled=false;ctx.drawImage(map,0,0,64,64);
    return thumb.toDataURL('image/png');
  };
  G.explore=()=>{
    const x=G.player.x|0,y=G.player.y|0,i=G.index(x,y);
    if(i===lastCell)return;
    lastCell=i;
    for(let dy=-10;dy<=10;dy++)for(let dx=-10;dx<=10;dx++){
      if(dx*dx+dy*dy>100||!G.inside(x+dx,y+dy))continue;
      const j=G.index(x+dx,y+dy);
      if(!G.world.explored[j]){G.world.explored[j]=1;G.paintMapCell(j);}
    }
  };
  function marks(ctx,sx,sy,scale,ox,oy){
    const p=G.player,W=G.world.w, x=a=>sx+(a-ox)*scale,y=b=>sy+(b-oy)*scale;
    for(const [i] of G.world.objData)if(G.world.obj[i]===21&&G.world.explored[i]){
      const px=x(i%W+.5),py=y((i/W|0)+.5);
      ctx.strokeStyle='#ff5661';ctx.lineWidth=2;ctx.beginPath();
      ctx.moveTo(px-3,py-3);ctx.lineTo(px+3,py+3);ctx.moveTo(px+3,py-3);ctx.lineTo(px-3,py+3);ctx.stroke();
    }
    const {x:rx,y:ry,region}=p.respawn;
    if(region===G.currentRegion&&G.world.explored[G.index(rx|0,ry|0)]){
      ctx.fillStyle='#78e89e';ctx.fillRect(x(rx),y(ry)-6,1,8);ctx.fillRect(x(rx)+1,y(ry)-6,5,3);
    }
    ctx.fillStyle=Math.floor(G.visualTime*3)%2?'#fff':'#b5dfee';ctx.fillRect(x(p.x)-2,y(p.y)-2,4,4);
  }
  function paintLargeMap(){
    const {w:W,h:H}=G.world;
    lc.imageSmoothingEnabled=false;
    lc.drawImage(map,0,0,W*2,H*2);
    // Lay down the outlines first so adjacent outlines never cover ore colors.
    lc.fillStyle='#0d1018';
    for(const i of exploredOres.keys())lc.fillRect(i%W*2-2,(i/W|0)*2-2,6,6);
    for(const [i,color] of exploredOres){
      lc.fillStyle=color;lc.fillRect(i%W*2-1,(i/W|0)*2-1,4,4);
    }
  }
  G.drawLargeMap=canvas=>{
    const p=G.player,point=[p.x,p.y,p.respawn.region,p.respawn.x,p.respawn.y,G.day>=4,p.tutorial>=10,G.events.merchant?.i].join(',');
    if(largeRevision===mapRevision&&largePoint===point&&canvas.dataset.drawn)return;
    if(largeRevision!==mapRevision)paintLargeMap();
    largeRevision=mapRevision;largePoint=point;canvas.dataset.drawn='1';
    canvas.width=largeMap.width;canvas.height=largeMap.height;
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.drawImage(largeMap,0,0);marks(ctx,0,0,2,0,0);
    G.structureMarks(ctx,2);
    ctx.fillStyle='#9eeac5';
    for(const npc of G.npcs)ctx.fillRect(npc.x*2-2,npc.y*2-2,4,4);
    ctx.fillStyle='#c79569';
    for(const boat of G.boats)ctx.fillRect(boat.x*2-2,boat.y*2-1,5,3);
    const merchant=G.events.merchant;
    if(merchant?.region===G.currentRegion){
      ctx.fillStyle='#ffe4a3';ctx.font='11px sans-serif';ctx.fillText('阿蔓',merchant.x*2+4,merchant.y*2);
    }
    for(const [i] of G.world.objData)if(G.world.obj[i]===G.objectId.meteor){
      ctx.fillStyle='#eac1ff';ctx.font='12px sans-serif';
      ctx.fillText('✦',(i%G.world.w)*2,Math.floor(i/G.world.w)*2);
    }
    for(const [i,state] of G.world.objData)if(state.t&&G.world.obj[i]===G.objectId.sign&&G.world.explored[i]){
      const x=i%G.world.w*2,y=Math.floor(i/G.world.w)*2;
      ctx.fillStyle='#fff1cd';ctx.fillRect(x-2,y-2,5,4);
      ctx.font='11px sans-serif';ctx.fillText(state.t.slice(0,7),x+6,y+2);
    }
  };
  function box(ctx,x,y,w,h,selected=false){
    ctx.fillStyle='#1d2433e8';ctx.fillRect(x,y,w,h);
    ctx.strokeStyle='#0d1018';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
    ctx.strokeStyle=selected?'#ffc857':'#3a4560';ctx.lineWidth=selected?3:1;
    ctx.strokeRect(x+2,y+2,w-4,h-4);
  }
  const labelFont=size=>'700 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  function label(ctx,text,x,y,size=14,color='#fff5e7',align='left',maxWidth=undefined){
    ctx.font=labelFont(size);
    ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle='#0d1018';ctx.fillText(text,x,y+1,maxWidth);
    ctx.fillStyle=color;ctx.fillText(text,x,y,maxWidth);
  }
  function labelBackdrop(ctx,x,y,w,h){
    ctx.fillStyle='#1d2433e8';ctx.beginPath();ctx.roundRect(x,y,w,h,4);ctx.fill();
  }
  function bars(ctx,p,dt,safe){
    const left=safe?.left||0,top=safe?.top||0;
    p.hpGhost??=p.hp;
    p.hpGhost=p.hp>p.hpGhost?p.hp:Math.max(p.hp,p.hpGhost-dt*2);
    const maxMana=p.maxMana+(p.maxMana&&G.armorSet()==='star'?10:0);
    const sets=[
      ['血量',p.hp,p.hpGhost,'#e5484d','#3a1214',p.maxHp,Math.min(290,180+(p.maxHp-20)*2)],
      ['饱食',p.food,p.food,'#f59f3a','#3a2410',20,180]
    ];
    if(maxMana)sets.push(['星能',p.mana,p.mana,'#5aa8ff','#14233a',maxMana,137]);
    const extra=maxMana?21:0;
    sets.forEach(([name,value,ghost,color,back,max,w],i)=>{
      const y=top+14+i*26,height=i===2?17:22;
      if(safe&&i===0&&max>20)w=Math.round(w*.85);
      box(ctx,left+14,y,w,height);
      ctx.fillStyle=back;ctx.fillRect(left+17,y+3,w-6,height-6);
      ctx.fillStyle='#fff1d1';ctx.fillRect(left+17,y+3,(w-6)*ghost/max,height-6);
      ctx.fillStyle=color;ctx.fillRect(left+17,y+3,(w-6)*value/max,height-6);
      label(ctx,name,left+22,y+height/2,12);
      label(ctx,Math.ceil(value)+'/'+max,left+w+5,y+height/2,12,'#fff5e7','right');
    });
    if(p.heat){
      const color=p.heat<0?'#9bd7ff':'#ffc281';
      const x=safe&&G.settings.leftHand?left-43:left+204;
      labelBackdrop(ctx,x-4,top+42,55,27);
      label(ctx,'温',x,top+51,12,color);ctx.fillStyle=color;
      ctx.fillRect(x+14,top+48,Math.abs(p.heat)*.32,5);
      label(ctx,Math.round(p.heat),x+17,top+62,10,color);
    }
    const minutes=(360+Math.floor(G.time*2.4))%1440;
    const clock=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    const weather=G.WEATHER[G.weather.key],date='第 '+G.day+' 天 '+clock+' '+weather.icon;
    ctx.font=labelFont(14);
    const dateWidth=Math.ceil(ctx.measureText(date).width),noteX=left+Math.max(145,49+dateWidth);
    labelBackdrop(ctx,left+12,top+65+extra,dateWidth+30,20);
    const moon=G.time>374&&G.time<585;
    ctx.fillStyle=moon?G.bloodMoon?'#ff666d':'#bcd5fc':'#ffc857';ctx.fillRect(left+17,top+70+extra,10,10);
    ctx.fillRect(left+15,top+73+extra,14,4);
    if(moon&&G.moonPhase()!==4&&!G.bloodMoon){
      const phase=G.moonPhase();
      ctx.fillStyle='#273348';
      if(!phase)ctx.fillRect(left+15,top+69+extra,14,11);
      else ctx.fillRect(left+(phase<4?20:14),top+69+extra,Math.abs(4-phase)*2,10);
    }
    if(!moon){ctx.fillStyle='#ffe39b';ctx.fillRect(left+20,top+73+extra,4,4);}
    label(ctx,date,left+37,top+75+extra);
    if(G.echo)label(ctx,G.echoLabel(G.echo),noteX,top+75+extra,11,'#d7a0ff');
    else if(G.debug)label(ctx,weather.name+' · '+G.moonNames[G.moonPhase()],noteX,top+75+extra,10,'#cfdef0');
  }
  let statusHits=[],statusHint=null;
  G.statusAtPoint=(x,y,tap=false)=>{
    if(G.titleMode||G.panels.mode)return false;
    const hit=statusHits.find(t=>x>=t.x&&x<=t.x+22&&y>=t.y&&y<=t.y+18);
    if(hit&&tap)statusHint={key:hit.key,until:G.clock+2};
    return hit;
  };
  function drawStatuses(ctx,p,layout){
    const x=(layout?.safe.left??0)+14,y=(layout?.safe.top??0)+88+(p.maxMana?21:0);
    statusHits=[];
    for(const [key,status] of Object.entries(p.status)){
      const def=G.statusData[key],seconds=Math.ceil(status.until-G.worldTime);
      if(!def||seconds<1)continue;
      const left=x+statusHits.length*34;
      statusHits.push({x:left,y,key});box(ctx,left,y,22,18);
      ctx.globalAlpha=seconds<=10&&Math.floor(G.visualTime*4)%2?.58:1;
      label(ctx,def.icon,left+11,y+9,12,def.color,'center');
      label(ctx,Math.min(99,seconds),left+23,y+10,9,def.color);
      if(status.stacks>1)label(ctx,status.stacks,left+3,y+3,8);
      ctx.globalAlpha=1;
    }
    const hover=layout?statusHint?.until>G.clock&&statusHint.key:G.statusAtPoint(G.input.x,G.input.y)?.key;
    if(hover&&G.hasStatus(p,hover)){
      box(ctx,x,y+21,112,20);label(ctx,G.statusData[hover].name,x+8,y+31,12,G.statusData[hover].color);
    }
    return (p.maxMana?21:0)+(statusHits.length?24:0)+(hover&&G.hasStatus(p,hover)?20:0);
  }
  function mini(ctx,layout){
    const {width}=G.view,p=G.player,{w:W,h:H}=G.world;
    const {x,y,width:size}=layout?.mini??{x:width-165,y:15,width:150};
    const radius=Math.floor(size/4),sx=(p.x|0)-radius,sy=(p.y|0)-radius;
    box(ctx,x-3,y-3,size+6,size+6);
    ctx.save();ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
    ctx.fillStyle='#080c14';ctx.fillRect(x,y,size,size);
    ctx.drawImage(map,x-sx*2,y-sy*2,W*2,H*2);
    ctx.fillStyle='rgba(8,10,30,'+G.darkness()*.42+')';ctx.fillRect(x,y,size,size);
    marks(ctx,x,y,2,sx,sy);ctx.restore();
    label(ctx,G.REGIONS[G.currentRegion].name,x+size/2,y+size+14,12,'#e5efe1','center');
    if(G.savedUntil>G.clock)label(ctx,'已保存',x+size,y+size+29,12,'#d1deb5','right');
  }
  function hotbar(ctx,p,layout){
    const {width,height}=G.view,slot=layout?.slot??Math.min(48,Math.floor((width-18)/9));
    const start=layout?.start??Math.round((width-9*slot)/2),bottom=layout?.bottom??height;
    for(let i=0;i<9;i++){
      const selected=i===p.selected%9,x=start+i*slot,y=bottom-slot-14-(selected?4:0),s=p.inv[G.hotbarOffset()+i];
      box(ctx,x,y,slot,slot,selected);
      if(s){
        const iconSize=Math.min(32,slot-10);
        G.sprites.draw(ctx,G.ITEMS[s.id].icon,x+(slot-iconSize)/2,y+(slot-iconSize)/2,iconSize/16);
        if(s.count>1)label(ctx,String(s.count),x+slot-5,y+slot-9,12,'#fff5e7','right');
        if(s.dur!==null){
          const d=G.ITEMS[s.id],f=s.dur/(d.tool?.dur??d.dur);
          ctx.fillStyle='#10151b';ctx.fillRect(x+6,y+slot-5,slot-12,2);
          ctx.fillStyle='hsl('+f*115+' 65% 53%)';ctx.fillRect(x+6,y+slot-5,(slot-12)*f,2);
        }
      }
      label(ctx,String(i+1),x+5,y+8,10,'#c6d0e0');
    }
    label(ctx,(p.hotbarRow+1)+'/2',start-6,bottom-22,10,'#dbd9c5','right');
    const selected=p.inv[p.selected],remaining=1.5-(G.clock-p.selectedAt);
    if(selected&&remaining>0){ctx.globalAlpha=Math.min(1,remaining*3);label(ctx,G.ITEMS[selected.id].name,layout?start+slot*4.5:width/2,bottom-slot-32,15,'#ffc857','center');ctx.globalAlpha=1;}
  }
  let questBox=null;
  G.questAtPoint=(x,y)=>!!questBox&&x>=questBox.x&&x<=questBox.x+questBox.w&&y>=questBox.y&&y<=questBox.y+questBox.h;
  function objective(ctx,p,layout,extra){
    questBox=null;
    const tasks=G.tutorialTasks,story=G.quest.active,done=p.tutorial===tasks.length;
    if(!story&&done&&!(p.tutorialDoneUntil>G.clock))return;
    const checking=!story&&p.tutorialUntil>G.clock&&!done;
    const task=tasks[p.tutorial-(checking?1:0)];
    const message=story?(G.questLine()?.[0]??'伊格在等你继续探索。'):done?'你已经学会了基本生存！':layout?task[2]:task[0];
    const {width,height}=G.view,w=Math.min(218,width-28),lines=[];
    const x=(layout?.safe.left||0)+14;
    const y=layout?layout.safe.top+91+extra:width<=640?(width<400?182:94+extra):Math.round(height*.39);
    for(let i=0;i<message.length;i+=14)lines.push(message.slice(i,i+14));
    const h=36+lines.length*19;
    if(story)questBox={x,y,w,h};
    box(ctx,x,y,w,h);label(ctx,story?'星海日志':checking||done?'✓ 目标':'目标',x+12,y+17,14,'#ffc857');
    lines.forEach((line,i)=>label(ctx,line,x+12,y+38+i*19,13,checking?'#a2e67e':'#fff5e7'));
  }
  function bossHud(ctx,layout){
    const m=G.activeBoss;if(!m)return;
    const width=G.view.width,w=Math.max(150,Math.min(480,width-420)),x=(width-w)/2,y=(layout?.safe.top??0)+12;
    const fraction=Math.max(0,m.hp/m.maxHp),def=G.BOSS_DATA[m.key];
    box(ctx,x,y,w,39);label(ctx,def.name+' · '+def.title,width/2,y+11,12,'#fff0cf','center');
    ctx.fillStyle='#582342';ctx.fillRect(x+5,y+23,w-10,10);
    ctx.fillStyle='#d87185';ctx.fillRect(x+5,y+23,(w-10)*fraction,10);
    ctx.fillStyle='#f5d0b9';ctx.fillRect(width/2,y+23,1,10);
  }
  function effects(ctx,p){
    const {width,height}=G.view;
    if(p.food===0||p.flashUntil>G.clock){
      const g=ctx.createRadialGradient(width/2,height/2,Math.min(width,height)*.28,width/2,height/2,Math.hypot(width,height)*.54);
      g.addColorStop(0,'transparent');g.addColorStop(1,p.flashUntil>G.clock?'#e73a55a8':'#9e7211a6');
      ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
    }
    if(G.sleepUntil){
      ctx.fillStyle='rgba(7,10,21,'+G.clamp(1-(G.sleepUntil-G.clock)/1.5,0,1)+')';ctx.fillRect(0,0,width,height);
    }
  }
  G.drawHud=(ctx,dt)=>{
    const {width,height}=G.view,p=G.player;
    if(G.titleMode){
      if(G.panels.mode!=='title')return;
      const compact=G.touchMode&&height<=500;
      const size=Math.min(88,width*.17,compact?height*.15:Infinity);
      const y=compact?G.touchLayout().safe.top+height*.13:height*.24;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineJoin='round';ctx.lineWidth=6;ctx.strokeStyle='#121525';ctx.strokeText('方块荒野',width/2,y);
      ctx.fillStyle='#b47b3b';ctx.fillText('方块荒野',width/2,y+3);ctx.fillStyle='#ffdb92';ctx.fillText('方块荒野',width/2,y);
      label(ctx,'Block Wilds',width/2,y+size*.68+(compact?3:0),compact?14:18,'#ffdb92','center');return;
    }
    let layout=G.touchMode?G.touchLayout():null;
    if(layout&&G.settings.leftHand){
      const left=width-layout.safe.right-Math.max(230,Math.min(310,200+(p.maxHp-20)*1.7));
      layout={...layout,safe:{...layout.safe,left}};
    }
    bars(ctx,p,dt,layout?.safe);const extra=drawStatuses(ctx,p,layout);mini(ctx,layout);hotbar(ctx,p,layout);objective(ctx,p,layout,extra);
    bossHud(ctx,layout);
    const visible=G.notes.filter(n=>G.clock-n.at<4);
    visible.forEach(({message,at},i)=>{
      ctx.globalAlpha=Math.min(1,(4-(G.clock-at))*2);
      if(layout){
        const left=layout.safe.left+224,right=layout.mini.x-61;
        label(ctx,message,(left+right)/2,layout.safe.top+18+i*19,13,'#fff5e7','center',Math.max(36,right-left));
      }else label(ctx,message,17,height-81-(visible.length-1-i)*21,14);
    });ctx.globalAlpha=1;
    const card=G.eventCard;
    if(card?.until>G.clock){
      const event=G.EVENT_DATA[card.key],x=(layout?.safe.left??0)+14;
      const y=layout?(layout.safe.top+175+extra):height*.68;
      box(ctx,x,y,218,53);
      label(ctx,event.icon+' '+event.name,x+11,y+14,13,'#ffe4a3');
      label(ctx,event.text,x+11,y+34,11,'#e8e6f2','left',198);
    }
    if(p.homeCast){
      box(ctx,width/2-70,height*.65,140,25);
      label(ctx,'正在使用归巢瓶',width/2,height*.65+11,13,'#ded2f8','center');
    }
    if(p.bandage){
      box(ctx,width/2-70,height*.65,140,25);
      ctx.fillStyle='#7fb99b';ctx.fillRect(width/2-67,height*.65+18,134*G.clamp(1-p.bandage.until+G.clock,0,1),3);
      label(ctx,'正在使用绷带',width/2,height*.65+11,13,'#fff5e7','center');
    }
    if(!G.blockPlayer&&!G.dead&&G.panels.mode!=='map'){
      let {x,y}=G.input;
      if(layout){
        const {tile,left,top}=G.view,notice=G.touchFeedback;
        if(notice?.until>G.clock){
          ctx.font='700 13px "PingFang SC","Microsoft YaHei",sans-serif';
          const textWidth=ctx.measureText(notice.message).width;
          const cellX=notice.x*tile-left,right=width-layout.safe.right;
          const noticeY=G.clamp(notice.y*tile-top+22,layout.safe.top+12,layout.bottom-12);
          const avoidButtons=cellX+13+textWidth>right-200&&noticeY>layout.bottom-230;
          const edge=avoidButtons?right-200:right;
          const noticeX=avoidButtons?cellX-13-textWidth:cellX+13;
          label(ctx,notice.message,G.clamp(noticeX,layout.safe.left,edge-textWidth),noticeY,13,'#ff8585');
        }
        if(p.mine){
          x=(p.mine.i%G.world.w+.5)*tile-left;
          y=(Math.floor(p.mine.i/G.world.w)+.5)*tile-top;
        }
        G.drawTouchHold(ctx);
      }else{
        const t=G.target(),failed=p.placeError>G.clock;
        const err=failed?'这里不能放':t.near&&!t.mob?G.requirement(t):'';
        if(err)label(ctx,err,Math.min(x+13,width-172),Math.min(y+22,height-12),13,'#ff8585');
      }
      if(p.mine){
        ctx.fillStyle='#141927';ctx.fillRect(x-22,y+14,44,6);
        ctx.fillStyle='#ffc857';ctx.fillRect(x-20,y+16,40*p.mine.progress,2);
      }
    }
    if(G.banner?.until>G.clock){
      box(ctx,width/2-130,height*.35,260,38);
      label(ctx,G.banner.text,width/2,height*.35+19,20,'#ffc857','center');
      if(G.banner.sub)label(ctx,G.banner.sub,width/2,height*.35+48,13,'#fff5e7','center');
    }
    if(G.showPerf){
      const m=G.metrics,pad=layout?.safe.left&&G.settings.leftHand?22:(layout?.safe.left??0)+12;
      const bottom=(layout?.bottom??height)-(layout?.slot??48)-31;
      const lines=[
        '生物 '+(G.mobs.length+G.animals.length)+' · 掉落 '+G.drops.length+' · 投射 '+G.projectiles.length+' · 地面 '+G.effects.length,
        '光源 '+m.lights+' · 粒子 '+m.particles+' · 音乐 '+G.music.voices+' · 存档 '+Math.round(m.saveSize/1024)+' KiB',
        '写入 '+m.saveMs.toFixed(1)+' ms · 区域 '+m.regionMs.toFixed(1)+' ms · 生成 '+m.generationMs.toFixed(1)+' ms',
        G.WEATHER[G.weather.key].name+' · '+G.moonNames[G.moonPhase()]+' · 体温 '+Math.round(p.heat)
      ];
      box(ctx,pad,bottom-68,305,71);
      lines.forEach((text,i)=>label(ctx,text,pad+7,bottom-57+i*16,11,'#c8deef'));
    }
    if(G.debug||G.settings.showFps){
      const debug='帧率 '+Math.round(G.fps||0)+(G.debug?' · '+G.currentRegion+' · '+p.x.toFixed(1)+', '+p.y.toFixed(1)+' · 世界秒 '+Math.floor(G.worldTime):'');
      if(layout)label(ctx,debug,layout.start+layout.slot*4.5,layout.bottom-7,12,'#b9d1da','center');
      else{
        ctx.font='700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        const slot=Math.min(48,Math.floor((width-18)/9)),hotbarStart=(width-9*slot)/2;
        const y=hotbarStart>ctx.measureText(debug).width+26?height-21:height-95-visible.length*21;
        label(ctx,debug,16,y,12,'#b9d1da');
      }
    }
    effects(ctx,p);
  };
})();
