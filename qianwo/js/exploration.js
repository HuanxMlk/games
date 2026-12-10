(() => {
  'use strict';
  const T=G.terrain,D=G.data,V=D.world,C=G.camera;
  let marks=[];
  let wrecks=[];
  let opened=new Set();
  let next=0;
  let memories=new Set();
  const resources=G.resources;

  function beside(point){
    const h=T.height(point.x,point.y);
    // 优先刻石正前方（画面下方），避开玩家站的格子，免得被人物挡住。
    for(const [dx,dy] of [[0,1],[1,1],[-1,1],[1,0],[-1,0],[0,-1],[1,-1],[-1,-1]]){
      const x=point.x+dx,y=point.y+dy;
      if(x===G.player.gx&&y===G.player.gy)continue;
      if(T.inside(x,y)&&Math.abs(T.height(x,y)-h)<=1&&!G.tide.wet(x,y)&&!G.resourceIndex.at(x,y).length&&
        !G.build.occupied(x,y)&&!G.piles.some(p=>p.x===x&&p.y===y))return {x,y};
    }
    return point;
  }
  function readMemo(index,item){
    const data=V.memories[index];
    if(!data)return false;
    if(index===0&&!G.story.progress.meadow){G.say(D.text.stoneOff,item);return false;}
    if(index===5&&!G.story.progress.claims.south||index===9&&!G.story.progress.northOpen){
      G.say(D.text.stoneOff,item);return false;
    }
    if(index===6&&!G.player.abilities.glide||index===10&&!G.player.abilities.grapple){G.say(D.text.ledge,item);return false;}
    if(G.tide.wet(data.x,data.y) && index!==1){G.say(D.text.stoneOff,item);return false;}
    if(!memories.has(index)){
      memories.add(index);
      if(index===0){
        G.items.add(G.player,'amber',3);
        G.emit('income','meadow',3);
        G.say('+3 雾珀',G.player,2.5,G.build.amberNote());
      }
      // 第一次读到一块刻石：旁边掉 1 颗雾珀碎，要点一下才拾起（§32.3.3）。
      const spot=beside(data);
      G.items.pile('amber',1,spot.x,spot.y,{fragment:true,source:'memory'});
    }
    G.say(data.line,item,4);
    G.emit('readMemory',index);
    return true;
  }
  function unlockWreck(item){
    const tide=G.tide;
    if(opened.has(item.key)||item.phase===0&&tide.prediction().phase!==0||tide.wet(item.x,item.y)){
      G.say('古箱仍在雾下',item);
      return false;
    }
    opened.add(item.key);
    G.items.add(G.player,'amber',item.amount);
    G.emit('income','wreck',item.amount);
    G.items.pile('wood',item.amount>4?3:2,item.x,item.y);
    G.audio.effect('crystal');
    G.say(`+${item.amount} 雾珀`,item,2.5,G.build.amberNote());
    item.open=true;
    return true;
  }
  function addWreck(travel,day){
    const index=next%V.driftingWrecks.length;
    const point=V.driftingWrecks[index];
    const key='moon-'+day;
    wrecks=wrecks.filter(item=>item.phase!==0);
    wrecks.push(G.entity('wreck',point.x,point.y, {key,phase:0,day,position:index,open:opened.has(key),
      amount:4+Math.floor(G.hash(index,day,G.seed)*3)}));
    if(travel)next++;
  }
  function drift(day){
    const rand=G.random(G.seed+day*14027);
    const pool=[];
    const home=G.home;
    for(let y=home.y-35;y<=home.y+35;y++)for(let x=home.x-35;x<=home.x+35;x++){
      if(!T.inside(x,y)||G.distance({x,y},home)>35||G.distance({x,y},home)<7||G.tide.wet(x,y))continue;
      if(T.mat[T.index(x,y)]!==D.materials.sand||T.height(x,y)>Math.ceil(G.tide.level)+1)continue;
      let edge=false;
      T.each4(T.index(x,y),i=>{const p=T.cell(i);if(G.tide.wet(p.x,p.y))edge=true;});
      if(edge)pool.push({x,y});
    }
    const n=3+Math.floor(rand()*3);
    for(let i=0;i<n&&pool.length;i++){
      const p=pool.splice(Math.floor(rand()*pool.length),1)[0];
      const sample=rand();
      const kind=day%4===0&&i===0?'amber':sample<.65?'wood':sample<.91?'stone':'pod';
      const quantity=kind==='wood'?2+Math.floor(rand()*3):kind==='stone'?1+Math.floor(rand()*3):kind==='amber'?2:1;
      G.items.pile(kind,quantity,p.x,p.y,{driftDay:day,source:kind==='amber'?'drift':undefined,wetAge:0});
    }
  }
  G.exploration={
    get memories(){return memories;},
    get wrecks(){return wrecks;},
    get marks(){return marks;},
    get opened(){return opened;},
    grant(n){for(let i=0;i<Math.min(V.memories.length,n);i++)memories.add(i);return memories.size;},
    readMemo
  };
  G.on('world',()=>{
    memories=new Set();opened=new Set();next=0;
    marks=V.memories.map((entry,index)=>G.entity('memory',entry.x,entry.y,{index,hidden:index===0||index===1}));
    wrecks=V.wrecks.map((point,i)=>G.entity('wreck',point.x,point.y,{key:'wreck-'+i,amount:point.amount}));
  });
  G.on('interactables',items=>items.push(...marks,...wrecks));
  resources.on('memory',item=>resources.approach(G.player,item,()=>readMemo(item.index,item)));
  resources.on('wreck',item=>{
    if(item.open){G.say('箱子已经空了',item);return;}
    resources.approach(G.player,item,()=>unlockWreck(item));
  });
  G.on('visitHome',item=>{if(!memories.has(1))readMemo(1,item);});
  G.on('meadowReveal',()=>{marks[0].hidden=false;});
  G.on('dawn',day=>{
    drift(day);
    if(G.tide.prediction(day).phase===0)addWreck(true,day);
  });
  G.on('dusk',()=>{
    for(const item of [...G.piles])if(item.driftDay)G.items.remove(G.piles,item);
  });
  G.on('pack',state=>{
    state.memories=[...memories];
    state.wrecks={ opened:[...opened],next, active:wrecks.find(item=>item.phase===0) };
    state.drift=G.piles.filter(item=>item.driftDay).map(item=>item.id);
  });
  G.on('restore',state=>{
    memories=new Set(state.memories||[]);
    opened=new Set(state.wrecks?.opened||[]);
    next=state.wrecks?.next||0;
    if(state.wrecks?.active){G.reserveId(state.wrecks.active.id);wrecks.push(state.wrecks.active);}
    for(const item of wrecks)item.open=opened.has(item.key);
    marks[0].hidden=!G.story.progress.meadow;
  });
  G.on('drawEntity',(g,item)=>{
    if(item.kind==='wreck'){
      if(item.phase===0&&G.tide.prediction().phase!==0)return;
      const p=C.screen(item.x,item.y),s=C.cell;
      G.render.polygon(g,'#695249',[[p.x-s,p.y-s*.18],[p.x+s*.86,p.y-s*.20],[p.x+s*.5,p.y+s*.28],[p.x-s*.54,p.y+s*.25]]);
      G.render.polygon(g,'#ac8868',[[p.x-s*.93,p.y-s*.22],[p.x+s*.8,p.y-s*.28],[p.x+s*.52,p.y],[p.x-s*.63,p.y]]);
      g.strokeStyle='#5b4541';g.lineWidth=2;g.strokeRect(p.x-s*.19,p.y-s*.75,s*.44,s*.42);
      g.fillStyle=item.open?'#474749':'#d4ab75';g.fillRect(p.x-s*.2,p.y-s*.52,s*.43,s*.25);
    }
    if(item.kind==='memory'){
      const p=C.screen(item.x,item.y),s=C.cell;
      G.render.polygon(g,memories.has(item.index)?'#b2a99c':'#d5c3a9',[[p.x-s*.32,p.y],[p.x-s*.23,p.y-s*.87],[p.x+s*.1,p.y-s*.99],[p.x+s*.3,p.y-s*.71],[p.x+s*.32,p.y]]);
      g.fillStyle='#7e6f68';
      for(let i=0;i<3;i++)g.fillRect(p.x-s*.14,p.y-s*(.28+i*.17),s*(.29-i*.035),s*.04);
    }
    if(item.driftDay&&G.tide.t<60){
      const p=C.screen(item.x,item.y);
      g.strokeStyle='#9dced067';g.lineWidth=1.1;
      g.beginPath();g.ellipse(p.x,p.y,C.cell*.59,C.cell*.28,0,0,Math.PI*2);g.stroke();
    }
  });
})();
