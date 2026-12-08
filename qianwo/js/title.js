(() => {
  'use strict';
  const D=G.data;
  const titleData=D.title;
  const T=G.terrain;
  const metaKey='qianwo.meta';
  const pane=G.ui;
  const pauseButton=pane.button('Ⅱ',pause,{id:'pause-button'});
  pauseButton.setAttribute('aria-label','暂停');
  G.hud.root.append(pauseButton);
  let homeScreen=false;
  let menu='';
  let meta;
  let background;
  let designTimer=0;
  let titleSeed;
  let nextDisplay=0;
  G.on('frame',()=>{
    if(performance.now()<nextDisplay||G.debug||!settings.fps||homeScreen)return;
    nextDisplay=performance.now()+220;
    document.getElementById('performance').value=G.metrics.fps.toFixed(0)+' 帧';
  });
  let qualityNotice=false;

  try{meta=JSON.parse(localStorage.getItem(metaKey)||'{}')||{};}
  catch{meta={};}
  const defaults=D.settings;
  const settings=G.settings=Object.fromEntries(Object.entries(defaults).map(([key,value])=>{
    const stored=meta.settings?.[key];
    let validated=typeof stored===typeof value;
    if(key==='quality')validated=['high','low'].includes(stored);
    if(key==='movement')validated=['follow','joystick'].includes(stored);
    if(key==='buttons')validated=Object.hasOwn(titleData.buttons,stored);
    return [key,validated?(typeof value==='number'?G.clamp(stored,0,1):stored):value];
  }));
  function remember(){
    try{localStorage.setItem(metaKey,JSON.stringify({...meta,settings}));}
    catch{}
  }
  function apply(){
    document.body.classList.toggle('left-handed',settings.left);
    document.body.dataset.buttons=settings.buttons;
    document.body.dataset.quality=settings.quality;
    G.audio.volume();
    document.getElementById('performance').hidden=!settings.fps;
    remember();
  }
  const canOpen=()=>!G.ui.overlay.locked;

  function segments(title, choices, get, set) {
    const label=document.createElement('fieldset');
    const legend=document.createElement('legend');
    legend.textContent=title;
    label.append(legend);
    const row=document.createElement('div');row.className='segments';
    for(const [key,text] of choices){
      const button=pane.button(text,()=>{
        set(key);
        for(const node of row.children)node.setAttribute('aria-pressed',String(node.dataset.value===String(get())));
      });
      button.dataset.value=String(key);
      button.setAttribute('aria-pressed',String(key===get()));
      row.append(button);
    }
    label.append(row);
    return label;
  }
  function slider(label, key){
    const group=document.createElement('label');
    group.className='volume';
    const span=document.createElement('span');span.textContent=label;
    const input=document.createElement('input');
    input.type='range';input.min=0;input.max=100;input.value=Math.round(settings[key]*100);
    input.addEventListener('input',()=>{settings[key]=Number(input.value)/100;apply();});
    group.append(span,input);
    return group;
  }
  function settingsPanel(){
    menu='settings';
    const panel=pane.card('设置');
    panel.classList.add('settings-panel');
    const grid=document.createElement('div');
    grid.className='settings-grid';
    const updater=key=>value=>{settings[key]=value;apply();};
    grid.append(
      slider('音乐音量','music'),slider('音效音量','sfx'),
      segments('惯用手',[[false,'右手'],[true,'左手']],()=>settings.left,updater('left')),
      segments('移动方式',[['follow','跟手'],['joystick','摇杆']],()=>settings.movement,updater('movement')),
      segments('按钮大小',Object.entries(titleData.buttons),()=>settings.buttons,updater('buttons')),
      segments('画质',[['high','高'],['low','低']],()=>settings.quality,updater('quality')),
      segments('显示帧率',[[false,'关闭'],[true,'开启']],()=>settings.fps,updater('fps'))
    );
    const tip=document.createElement('small');tip.textContent='没有声音时，检查 iPhone 是否开了静音模式。';
    panel.append(grid,tip,pane.button('返回',()=>homeScreen?open(false):pause(false)));
    pane.panel(panel,{dismiss:false});
  }

  function pause(toggle=true){
    if(homeScreen||!canOpen())return;
    if(toggle&&menu==='pause'){resume();return;}
    if(toggle&&!pane.overlay.hidden&&menu!=='settings'){pane.closePanel();return;}
    G.buildUI.close();
    if(G.mode==='terraform'&&!G.paused)G.terraform.toggle();
    menu='pause';
    const panel=pane.card('暂停');
    if(G.exploration.memories.size){
      const note=document.createElement('p');
      note.textContent=`记忆 ${G.exploration.memories.size}/12`;
      panel.append(note);
    }
    panel.append(pane.button('继续',resume),pane.button('设置',settingsPanel),
      pane.button('回到标题',()=>open(true)));
    pane.panel(panel,{dismiss:false});
  }

  function resume(){
    menu='';
    pane.closePanel();
  }
  function beginPlay(slot){
    homeScreen=false;
    menu='';
    G.save.active=slot;
    meta.last=slot;
    remember();
    document.body.classList.remove('on-title');
    G.hud.root.hidden=false;
    pane.overlay.classList.remove('title-overlay');
    pane.closePanel();
    G.audio.unlock();
    G.emit('playing');
  }
  function seedOf(text,difficulty){
    if(text.trim()){
      if(/^[-+]?\d+$/.test(text.trim()))return (Number(text)|0) ^ (difficulty==='thousand'?0x5c2b0:0);
      let value=2166136261;
      for(const char of text.trim())value=Math.imul(value^char.codePointAt(0),16777619);
      return (value|0) ^ (difficulty==='thousand'?0x5c2b0:0);
    }
    const bits=new Int32Array(1);
    if(window.crypto?.getRandomValues)crypto.getRandomValues(bits);
    else bits[0]=Date.now()|0;
    return bits[0];
  }
  function newIsland(slot){
    if(!slot){
      const panel=pane.card(titleData.noSpace);
      panel.append(pane.button('返回',()=>open(false)));
      pane.panel(panel,{dismiss:false});
      menu='new';
      return;
    }
    menu='new';
    let difficulty='high';
    const panel=pane.card('新的岛');
    panel.classList.add('new-island');
    const options=new Map(Object.entries(D.tide.difficulties));
    if(![1,2,3].some(i=>G.save.read(i)?.ending))options.delete('thousand');
    const row=document.createElement('div');
    row.className='difficulty-cards';
    for(const [key,value] of options){
      const option=pane.button('',()=>{
        difficulty=key;
        for(const button of row.children)button.setAttribute('aria-pressed',String(button.dataset.diff===key));
      });
      option.dataset.diff=key;
      option.setAttribute('aria-pressed',String(key===difficulty));
      const name=document.createElement('strong');name.textContent=value.name;
      const note=document.createElement('small');note.textContent=titleData.difficulties[key];
      option.append(name,note);row.append(option);
    }
    const seedWrap=document.createElement('div');seedWrap.hidden=true;
    const seed=document.createElement('input');
    seed.type='text';seed.maxLength=24;seed.placeholder='种子（可留空）';seed.setAttribute('aria-label','种子');
    seed.autocomplete='off';seedWrap.append(seed);
    const more=pane.button('更多',()=>{seedWrap.hidden=!seedWrap.hidden;more.setAttribute('aria-expanded',String(!seedWrap.hidden));});
    more.setAttribute('aria-expanded','false');
    const start=pane.button('出发',()=>{
      G.save.active=0;
      G.clock=0;
      G.tide.diff=difficulty;
      G.worldgen.generate(seedOf(seed.value,difficulty));
      beginPlay(slot);
      if(!G.save.write())G.say(titleData.noSave);
      G.hints.show('walk');
    });
    start.className='start-island';
    const actions=document.createElement('div');
    actions.append(pane.button('返回',()=>open(false)),more,start);
    panel.append(row,seedWrap,actions);
    pane.panel(panel,{dismiss:false});
  }
  function thumbnail(data,canvas){
    canvas.width=156;canvas.height=76;
    const ctx=canvas.getContext('2d');
    const raw=typeof data?.h==='string'?atob(data.h):null;
    const pixels=ctx.createImageData(canvas.width,canvas.height);
    const pal=D.palette.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const mx=Math.floor((x-canvas.width/2)*1.65+80);
      const my=Math.floor(y*1.9+8);
      const index=T.index(mx,my);
      const byte=raw&&T.inside(mx,my)?raw.charCodeAt(index):undefined;
      const h=byte===undefined?-8:byte>127?byte-256:byte;
      const rgb=pal[h-D.minHeight]||pal[0];
      const i=(y*canvas.width+x)*4;
      pixels.data.set([...rgb,255],i);
    }
    ctx.putImageData(pixels,0,0);
  }
  function deleteIsland(slot,label){
    menu='delete';
    const panel=pane.card(label);
    panel.append(pane.button('删除',()=>{G.save.remove(slot);open(false);}),
      pane.button('返回',()=>open(false)));
    pane.panel(panel,{dismiss:false});
  }
  function islandCard(data,slot){
    const button=pane.button('',()=>{
      if(button.longPressed)return;
      if(data.broken||!G.save.load(slot)){deleteIsland(slot,titleData.broken);return;}
      beginPlay(slot);
    });
    button.className='island-card';
    button.dataset.slot=slot;
    const canvas=document.createElement('canvas');thumbnail(data,canvas);
    const label=document.createElement('span');
    const echoes=data.echoes?.length || 0;
    label.textContent=data.broken?titleData.broken:`第 ${data.day} 日${echoes?` · ${echoes} 个我`:''}`;
    button.append(canvas,label);
    const stamp=G.ending.stamps[data.ending-1];
    if(stamp){
      const icon=document.createElement('span');
      icon.className='island-stamp';
      icon.textContent=stamp;
      button.append(icon);
    }
    let timer;
    button.addEventListener('pointerdown',()=>{
      button.longPressed=false;
      timer=setTimeout(()=>{button.longPressed=true;deleteIsland(slot,data.broken?titleData.broken:'删除这座岛？');},450);
    });
    for(const event of ['pointerup','pointerleave','pointercancel'])button.addEventListener(event,()=>clearTimeout(timer));
    button.addEventListener('contextmenu',e=>{e.preventDefault();deleteIsland(slot,data.broken?titleData.broken:'删除这座岛？');});
    return button;
  }
  function open(fromGame){
    if(fromGame){
      if(G.echoes.recording)G.echoes.finish();
      G.save.write();
    }
    G.save.active=0;
    homeScreen=true;
    menu='title';
    G.hud.root.hidden=true;
    document.body.classList.add('on-title');
    G.tide.stopWait();
    G.buildUI.close();
    const root=document.createElement('section');
    root.className='title';
    const title=document.createElement('h1');title.textContent='千我';
    const english=document.createElement('p');english.className='wordmark';english.textContent=titleData.brand;
    const islands=document.createElement('div');islands.className='islands';
    let available;
    for(const slot of [1,2,3]){
      const data=G.save.read(slot);
      if(data)islands.append(islandCard(data,slot));
      else available??=slot;
    }
    const add=pane.button('＋ 新的岛',()=>newIsland(available));
    add.className='island-card new-card';
    islands.append(add);
    const settings=pane.button('设置',settingsPanel,{className:'title-settings'});
    root.append(title,english,islands,settings);
    pane.panel(root,{dismiss:false});
    pane.overlay.classList.add('title-overlay');
  }

  function prepareBackground(){
    const {w,h}=G.camera;
    const dpr=G.render.dpr;
    const key=[w,h,dpr,G.seed].join(',');
    if(background?.key===key&&titleSeed===G.seed)return;
    titleSeed=G.seed;
    const paper=document.createElement('canvas');
    paper.width=Math.round(w*dpr);paper.height=Math.round(h*dpr);
    const ctx=paper.getContext('2d');
    const cell=Math.max(1.5,Math.min(w/119,h/114));
    ctx.setTransform(cell*dpr,0,0,cell*dpr,paper.width/2-80*cell*dpr,paper.height*.53-76*cell*dpr);
    for(let k=-7;k<=D.maxHeight;k++){
      const path=G.renderTerrain.contour(T.height,k-.5,6,6,153,153);
      ctx.save();
      ctx.translate(.55,-k*.41+.55);ctx.fillStyle='#16293264';ctx.fill(path);
      ctx.translate(-.55,-.5);ctx.fillStyle=D.palette[k-D.minHeight];ctx.fill(path);
      ctx.restore();
    }
    for(const item of G.trees)if(item.kind==='tree'){
      const h=T.height(item.x,item.y);
      G.render.ellipse(ctx,item.x,item.y-h*.41,.34,.30,'#214e4690');
    }
    background={paper,key};
  }
  function drawTitle(time){
    prepareBackground();
    const {w,h}=G.camera;
    const ctx=G.render.context;
    const color=ctx.createLinearGradient(0,0,0,h);
    color.addColorStop(0,'#183139');color.addColorStop(.54,'#274751');color.addColorStop(1,'#132a36');
    ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
    ctx.drawImage(background.paper,0,0,w,h);
    const clock=time/1000;
    for(let i=0;i<32;i++){
      const x=((G.hash(i,2,37)*1.24+clock*(.002+i%5*.0007))%1.24-.12)*w;
      const y=(.12+G.hash(i,5,71)*.73)*h;
      const width=(.04+G.hash(i,3,86)*.26)*w;
      const opacity=.032+.026*(.5+.5*Math.sin(clock*.22+i));
      G.render.ellipse(ctx,x,y,width,1.2+width*.034,`rgba(212,204,241,${opacity})`);
    }
  }

  G.on('ready',()=>{
    apply();
    if(G.debug)return;
    const last=G.save.read(meta.last);
    if(last&&!last.broken&&last.seed!==G.seed)G.worldgen.generate(last.seed);
    open(false);
  });
  G.handleEscape=()=>{
    if(!canOpen())return;
    if(homeScreen){if(menu!=='title')open(false);return;}
    if(menu==='settings'){pause(false);return;}
    if(G.mode==='terraform'&&!G.paused){G.terraform.toggle();return;}
    if(G.mode==='blueprint'||!document.getElementById('blueprint-bar').hidden){G.buildUI.close();return;}
    if(!document.getElementById('ring').hidden){pane.closeRing();return;}
    if(menu==='pause'){resume();return;}
    if(!pane.overlay.hidden){pane.closePanel();return;}
    if(G.tide.waitUntil!==null){G.tide.stopWait();return;}
    pause();
  };
  G.ui.title={open,get active(){return homeScreen;},draw:drawTitle,apply};
  G.on('frame',(dt,elapsed=dt)=>{
    if(homeScreen||G.paused||document.hidden||!elapsed){designTimer=0;return;}
    if(settings.quality==='high'&&G.metrics.fps<45)designTimer+=elapsed;
    else designTimer=0;
    if(designTimer>=5){
      designTimer=0;
      settings.quality='low';apply();
      if(!qualityNotice){
        qualityNotice=true;
        G.say(titleData.feedback);
      }
    }
  });
})();
