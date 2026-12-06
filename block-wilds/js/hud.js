(() => {
  const {W,H}=G.C, map=G.canvas(W,H), mc=map.getContext('2d');
  const largeMap=G.canvas(W*2,H*2), lc=largeMap.getContext('2d'), exploredOres=new Map();
  let lastCell=-1,mapRevision=0,largeRevision=-1,largePoint='';
  const oreColors=G.mapOreColors={6:'#373742',7:'#d8a27e',8:'#ffd34d',9:'#6fe3ff'};
  const colors={1:'#235c29',2:'#477531',4:'#a8a5a1',5:'#9aa0a8',...oreColors};
  G.paintMapCell=i=>{
    const w=G.world,id=w.obj[i];
    const explored=w.explored[i];
    if(explored&&oreColors[id])exploredOres.set(i,oreColors[id]);
    else exploredOres.delete(i);
    mc.fillStyle=explored?(colors[id]||(id>=10&&id<=20?'#ad794f':G.GROUNDS[w.ground[i]].colors[0])):'#080c14';
    mc.fillRect(i%W,i/W|0,1,1);mapRevision++;
  };
  G.resetMap=()=>{
    exploredOres.clear();
    mc.fillStyle='#080c14';mc.fillRect(0,0,W,H);lastCell=-1;mapRevision++;largeRevision=-1;
    for(let i=0;i<W*H;i++)if(G.world.explored[i])G.paintMapCell(i);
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
    const p=G.player, x=a=>sx+(a-ox)*scale,y=b=>sy+(b-oy)*scale;
    for(const [i] of G.world.objData)if(G.world.obj[i]===21&&G.world.explored[i]){
      const px=x(i%W+.5),py=y((i/W|0)+.5);
      ctx.strokeStyle='#ff5661';ctx.lineWidth=2;ctx.beginPath();
      ctx.moveTo(px-3,py-3);ctx.lineTo(px+3,py+3);ctx.moveTo(px+3,py-3);ctx.lineTo(px-3,py+3);ctx.stroke();
    }
    const [rx,ry]=p.respawn;
    if(G.world.explored[G.index(rx|0,ry|0)]){
      ctx.fillStyle='#78e89e';ctx.fillRect(x(rx),y(ry)-6,1,8);ctx.fillRect(x(rx)+1,y(ry)-6,5,3);
    }
    ctx.fillStyle=Math.floor(G.visualTime*3)%2?'#fff':'#b5dfee';ctx.fillRect(x(p.x)-2,y(p.y)-2,4,4);
  }
  function paintLargeMap(){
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
    const p=G.player,point=[p.x,p.y,...p.respawn].join(',');
    if(largeRevision===mapRevision&&largePoint===point&&canvas.dataset.drawn)return;
    if(largeRevision!==mapRevision)paintLargeMap();
    largeRevision=mapRevision;largePoint=point;canvas.dataset.drawn='1';
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.drawImage(largeMap,0,0);marks(ctx,0,0,2,0,0);
  };
  function box(ctx,x,y,w,h,selected=false){
    ctx.fillStyle='#1d2433e8';ctx.fillRect(x,y,w,h);
    ctx.strokeStyle='#0d1018';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
    ctx.strokeStyle=selected?'#ffc857':'#3a4560';ctx.lineWidth=selected?3:1;
    ctx.strokeRect(x+2,y+2,w-4,h-4);
  }
  function label(ctx,text,x,y,size=14,color='#fff5e7',align='left'){
    ctx.font='700 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle='#0d1018';ctx.fillText(text,x,y+1);
    ctx.fillStyle=color;ctx.fillText(text,x,y);
  }
  function bars(ctx,p,dt){
    p.hpGhost??=p.hp;
    p.hpGhost=p.hp>p.hpGhost?p.hp:Math.max(p.hp,p.hpGhost-dt*2);
    const sets=[['血量',p.hp,p.hpGhost,'#e5484d','#3a1214'],['饱食',p.food,p.food,'#f59f3a','#3a2410']];
    sets.forEach(([name,value,ghost,color,back],i)=>{
      const y=14+i*26;
      box(ctx,14,y,180,22);
      ctx.fillStyle=back;ctx.fillRect(17,y+3,174,16);
      ctx.fillStyle='#fff1d1';ctx.fillRect(17,y+3,174*ghost/20,16);
      ctx.fillStyle=color;ctx.fillRect(17,y+3,174*value/20,16);
      label(ctx,name,22,y+11,12);label(ctx,Math.ceil(value)+'/20',185,y+11,12,'#fff5e7','right');
    });
    if(p.armor){
      const c='#b5c6d2';
      ctx.fillStyle=c;ctx.fillRect(204,16,12,8);ctx.fillRect(206,24,8,4);ctx.fillRect(208,28,4,2);
    }
    const minutes=(360+Math.floor(G.time*2.4))%1440;
    const clock=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    const moon=G.darkness()>.44;
    ctx.fillStyle=moon?'#bcd5fc':'#ffc857';ctx.fillRect(17,70,10,10);
    ctx.fillRect(15,73,14,4);
    if(moon){ctx.fillStyle='#273348';ctx.fillRect(23,69,6,6);}
    else {ctx.fillStyle='#ffe39b';ctx.fillRect(20,73,4,4);}
    label(ctx,'第 '+G.day+' 天　'+clock,37,75);
  }
  function mini(ctx){
    const {width}=G.view,p=G.player,size=150,x=width-size-15,y=15,sx=(p.x|0)-37,sy=(p.y|0)-37;
    box(ctx,x-3,y-3,size+6,size+6);
    ctx.save();ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
    ctx.fillStyle='#080c14';ctx.fillRect(x,y,size,size);
    ctx.drawImage(map,x-sx*2,y-sy*2,W*2,H*2);
    ctx.fillStyle='rgba(8,10,30,'+G.darkness()*.42+')';ctx.fillRect(x,y,size,size);
    marks(ctx,x,y,2,sx,sy);ctx.restore();
    if(G.savedUntil>G.clock)label(ctx,'已保存',x+size,y+size+14,12,'#d1deb5','right');
  }
  function hotbar(ctx,p){
    const {width,height}=G.view,slot=Math.min(48,Math.floor((width-18)/9));
    const start=Math.round((width-9*slot)/2);
    for(let i=0;i<9;i++){
      const selected=i===p.selected,x=start+i*slot,y=height-slot-14-(selected?4:0),s=p.inv[i];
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
    const selected=p.inv[p.selected],remaining=1.5-(G.clock-p.selectedAt);
    if(selected&&remaining>0){ctx.globalAlpha=Math.min(1,remaining*3);label(ctx,G.ITEMS[selected.id].name,width/2,height-slot-32,15,'#ffc857','center');ctx.globalAlpha=1;}
  }
  function objective(ctx,p){
    const tasks=G.tutorialTasks,done=p.tutorial===tasks.length;
    if(done&&!(p.tutorialDoneUntil>G.clock))return;
    const checking=p.tutorialUntil>G.clock&&!done;
    const message=done?'你已经学会了基本生存！':tasks[p.tutorial-(checking?1:0)][0];
    const {width,height}=G.view,w=Math.min(218,width-28),lines=[];
    const y=width<=640?(width<400?182:94):Math.round(height*.39);
    for(let i=0;i<message.length;i+=14)lines.push(message.slice(i,i+14));
    box(ctx,14,y,w,36+lines.length*19);
    label(ctx,checking||done?'✓ 目标':'目标',26,y+17,14,'#ffc857');
    lines.forEach((line,i)=>label(ctx,line,26,y+38+i*19,13,checking?'#a2e67e':'#fff5e7'));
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
      const size=Math.min(88,width*.17),y=height*.24;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineJoin='round';ctx.lineWidth=6;ctx.strokeStyle='#121525';ctx.strokeText('方块荒野',width/2,y);
      ctx.fillStyle='#b47b3b';ctx.fillText('方块荒野',width/2,y+3);ctx.fillStyle='#ffdb92';ctx.fillText('方块荒野',width/2,y);
      label(ctx,'Block Wilds',width/2,y+size*.68,18,'#ffdb92','center');return;
    }
    bars(ctx,p,dt);mini(ctx);hotbar(ctx,p);objective(ctx,p);
    const visible=G.notes.filter(n=>G.clock-n.at<4);
    visible.forEach(({message,at},i)=>{
      ctx.globalAlpha=Math.min(1,(4-(G.clock-at))*2);label(ctx,message,17,height-81-(visible.length-1-i)*21,14);
    });ctx.globalAlpha=1;
    if(p.bandage){
      box(ctx,width/2-70,height*.65,140,25);
      ctx.fillStyle='#7fb99b';ctx.fillRect(width/2-67,height*.65+18,134*G.clamp(1-p.bandage.until+G.clock,0,1),3);
      label(ctx,'正在使用绷带',width/2,height*.65+11,13,'#fff5e7','center');
    }
    if(!G.blockPlayer&&!G.dead&&G.panels.mode!=='map'){
      const {x,y}=G.input,t=G.target(),err=p.placeError>G.clock?'这里不能放':t.near&&!t.mob?G.requirement(t):'';
      if(err)label(ctx,err,Math.min(x+13,width-172),Math.min(y+22,height-12),13,'#ff8585');
      if(p.mine){
        ctx.fillStyle='#141927';ctx.fillRect(x-22,y+14,44,6);
        ctx.fillStyle='#ffc857';ctx.fillRect(x-20,y+16,40*p.mine.progress,2);
      }
    }
    if(G.banner?.until>G.clock){
      box(ctx,width/2-130,height*.35,260,38);
      label(ctx,G.banner.text,width/2,height*.35+19,20,'#ffc857','center');
    }
    if(G.debug){
      const debug='帧率 '+Math.round(G.fps||0)+' · 坐标 '+p.x.toFixed(1)+', '+p.y.toFixed(1);
      ctx.font='700 12px "PingFang SC","Microsoft YaHei",sans-serif';
      const slot=Math.min(48,Math.floor((width-18)/9)),hotbarStart=(width-9*slot)/2;
      const y=hotbarStart>ctx.measureText(debug).width+26?height-21:height-95-visible.length*21;
      label(ctx,debug,16,y,12,'#b9d1da');
    }
    effects(ctx,p);
  };
})();
