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
  let designTimer=0;
  let showcased;
  let textured;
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
    updateTexture();
    G.audio.volume();
    document.getElementById('performance').hidden=!settings.fps;
    remember();
  }
  function updateTexture(){
    const texture=G.paper.texture();
    if (textured===texture) return;
    textured=texture;
    document.documentElement.style.setProperty('--paper-grain', 'url('+texture.toDataURL()+')');
  }
  G.on('world', updateTexture);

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
      const hint=document.createElement('small');
      hint.className='memory-hint';
      hint.textContent=G.data.objective.memoryHint;
      note.append(hint);
      panel.append(note);
    }
    panel.append(pane.button('继续',resume));
    if (G.escape.visible()) {
      const row=document.createElement('div');
      row.className='camp-option';
      const back=pane.button(D.escape.camp,()=>{
        const confirm=pane.card(D.escape.confirm);
        menu='returnHome';
        confirm.append(pane.button('确认',()=>{resume();G.escape.goHome();}),
          pane.button('返回',()=>pause(false)));
        pane.panel(confirm,{dismiss:false});
      });
      const reason=document.createElement('small');
      reason.textContent=D.escape.wait;
      row.append(back,reason);
      const update=()=>{
        const available=G.escape.available();
        back.disabled=available!==true;
        reason.hidden=available!==false;
      };
      update();
      const unsubscribe=G.on('frame',()=>{
        if (!row.isConnected) unsubscribe();
        else update();
      });
      panel.append(row);
    }
    panel.append(pane.button('设置',settingsPanel),pane.button('回到标题',()=>open(true)));
    pane.panel(panel,{dismiss:false});
  }

  function resume(){
    menu='';
    pane.closePanel();
  }
  function beginPlay(slot, origin, fresh = false){
    homeScreen=false;
    menu='';
    G.save.active=slot;
    showcased=slot;
    meta.last=slot;
    remember();
    document.body.classList.remove('on-title');
    G.hud.root.hidden=true;
    pane.overlay.classList.remove('title-overlay');
    pane.closePanel();
    G.audio.unlock();
    G.cinema.begin(origin, fresh);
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
      const origin=G.cinema.capture();
      G.save.active=0;
      G.clock=0;
      G.tide.diff=difficulty;
      G.worldgen.generate(seedOf(seed.value,difficulty));
      beginPlay(slot, origin, true);
    });
    start.className='start-island';
    const actions=document.createElement('div');
    actions.append(pane.button('返回',()=>open(false)),more,start);
    panel.append(row,seedWrap,actions);
    pane.panel(panel,{dismiss:false});
  }
  function thumbnail(data,canvas){
    canvas.width = 156;
    canvas.height = 76;
    const ctx = canvas.getContext('2d');
    const raw = typeof data?.h === 'string' ? atob(data.h) : null;
    const height = (x, y) => {
      if (!raw || !T.inside(x, y)) return D.minHeight;
      const byte = raw.charCodeAt(T.index(x,y));
      return byte > 127 ? byte - 256 : byte;
    };
    const size = canvas.width / 146;
    ctx.setTransform(size, 0, 0, size, canvas.width / 2 - 80 * size, canvas.height / 2 - 80 * size);
    for (const _ of G.paper.chart(ctx, height, { thumbnail: true, seed: data?.seed || D.initialSeed })) { /* draw the thumbnail */ }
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
      const origin=G.cinema.capture();
      if(data.broken||!G.save.load(slot)){deleteIsland(slot,titleData.broken);return;}
      beginPlay(slot, origin);
    });
    button.className='island-card';
    button.dataset.slot=slot;
    button.style.setProperty('--slant',(G.hash(slot,9,data.seed || D.initialSeed)*2-1)+'deg');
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
  function showcase() {
    const slot = [meta.last, 1, 2, 3].find(slot => {
      const data = G.save.read(slot);
      return data && !data.broken;
    }) || 0;
    if (slot === showcased) return;
    if (slot) G.save.load(slot);
    else if (G.seed !== D.initialSeed || showcased) {
      G.clock = 0;
      G.worldgen.generate(D.initialSeed);
    }
    showcased = slot;
  }

  function open(fromGame){
    if(fromGame){
      if(G.echoes.recording)G.echoes.finish();
      G.save.write();
    }
    showcase();
    G.save.active=0;
    homeScreen=true;
    menu='title';
    G.hud.root.hidden=true;
    document.body.classList.add('on-title');
    G.tide.stopWait();
    G.buildUI.close();
    const root=document.createElement('section');
    root.className='title';
    const title=document.createElement('h1');title.textContent=titleData.name;
    title.dataset.cut=titleData.name;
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
    add.style.setProperty('--slant', (G.hash(71, 8, G.seed)*2-1)+'deg');
    islands.append(add);
    const settings=pane.button('设置',settingsPanel,{className:'title-settings'});
    root.append(title,english,islands,settings);
    pane.panel(root,{dismiss:false});
    pane.overlay.classList.add('title-overlay');
  }

  function drawTitle(now){
    G.cinema.title(now);
    G.render.frame(1);
  }

  G.on('ready',()=>{
    apply();
    if(G.debug)return;
    open(false);
  });
  G.handleEscape=()=>{
    if(!canOpen())return;
    if(homeScreen){if(menu!=='title')open(false);return;}
    if(menu==='settings'||menu==='returnHome'){pause(false);return;}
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
