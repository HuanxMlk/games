(() => {
  const key='blockwilds.settings';
  const options=[
    ['sound','音效音量',70,'range'],['music','音乐音量',45,'range'],
    ['shake','屏幕震动',true],['damageNumbers','伤害数字',true],
    ['scale','界面大小',100,[[90,'90%'],[100,'100%'],[115,'115%'],[130,'130%']]],
    ['nightBrightness','夜晚亮度',0,[[0,'标准'],[.08,'亮一些'],[.15,'更亮']]],
    ['oreMarks','矿石标记',false],['pickupRange','自动拾取范围显示',false],['showFps','显示帧率',false],
    ['leftHand','触屏左手模式',false],['stickSize','触屏摇杆大小',112,[[96,'小'],[112,'中'],[132,'大']]],
    ['buttonOpacity','触屏按钮透明度',55,[[30,'30%'],[55,'55%'],[80,'80%']]],
    ['aimRange','触屏自动瞄准范围',0,[[0,'标准'],[1,'大']]],
    ['autosave','自动存档间隔',30,[[30,'30 秒'],[60,'60 秒'],[120,'2 分钟']]]
  ];
  G.DIFFICULTIES={
    peaceful:{name:'和平',damage:1,hp:1,night:0,extra:0,hunger:.7,drop:false},
    easy:{name:'轻松',damage:.6,hp:.8,night:.7,extra:0,hunger:.8,drop:false},
    normal:{name:'普通',damage:1,hp:1,night:1,extra:0,hunger:1,drop:true},
    hard:{name:'困难',damage:1.4,hp:1.2,night:1,extra:4,hunger:1.2,drop:true},
    hardcore:{name:'硬核',damage:1.5,hp:1.3,night:1,extra:4,hunger:1.2,drop:true}
  };
  G.difficultyRules=()=>G.DIFFICULTIES[G.difficulty]??G.DIFFICULTIES.normal;
  G.settings=Object.fromEntries(options.map(([id,,value])=>[id,value]));
  let scaleChosen=false;
  const refreshLayout=G.refreshSettingsLayout=()=>{
    const compact=G.touchMode&&innerHeight<=500&&!scaleChosen;
    document.documentElement.style.setProperty('--ui-scale',compact ? .9 : G.settings.scale/100);
  };
  function apply(){
    refreshLayout();
    G.audio.updateVolume();G.touchResized?.();
  }
  G.loadSettings=()=>{
    try{
      const data=JSON.parse(G.storage.get(key))??{};
      scaleChosen=[90,100,115,130].includes(data.scale)&&data.scaleChosen!==false;
      for(const [id,,fallback,choices] of options){
        const value=data[id];
        if(choices==='range'&&Number.isFinite(value))G.settings[id]=G.clamp(value,0,100);
        else if(choices?.some?.(([v])=>v===value)||!choices&&typeof value===typeof fallback)G.settings[id]=value;
      }
    }catch{}
    apply();
  };
  const choose=(labelText,value,choices)=>{
    const {element}=G.menuUI,label=element('label','setting-row',labelText),select=element('select');
    for(const [key,text] of choices){const opt=element('option','',text);opt.value=key;select.append(opt);}
    select.value=value;label.append(select);return {label,select};
  };
  G.difficultyControl=value=>choose('难度',value,Object.entries(G.DIFFICULTIES).map(([id,d])=>[id,d.name]));
  G.openSettings=parent=>{
    const {element,panel}=G.menuUI,node=panel('settings','设置',parent);
    if(!G.titleMode){
      const {label,select}=G.difficultyControl(G.difficulty);
      select.disabled=G.difficulty==='hardcore';
      if(!select.disabled)select.querySelector('[value="hardcore"]').disabled=true;
      select.addEventListener('change',()=>{
        const old=G.difficultyRules();
        G.difficulty=select.value;G.changedDifficulty=true;
        const rules=G.difficultyRules();
        if(!rules.night)G.mobs=G.mobs.filter(m=>!G.MOBS[m.key].damage||m.boss||m.story);
        for(const m of G.mobs)if(G.MOBS[m.key].damage){m.maxHp*=rules.hp/old.hp;m.hp*=rules.hp/old.hp;}
        G.saveGame();
      });
      node.append(label);
    }
    for(const [id,title,defaultValue,choices] of options){
      const value=G.settings[id];
      let label,control;
      if(Array.isArray(choices))({label,select:control}=choose(title,value,choices));
      else{
        label=element('label','setting-row',title);control=element('input');
        if(choices==='range'){
          control.type='range';control.min=0;control.max=100;control.value=value;
          const output=element('output','',value);label.append(output);
          control.addEventListener('input',()=>{output.textContent=control.value;});
        }else{control.type='checkbox';control.checked=value;}
        label.append(control);
      }
      control.addEventListener(choices==='range'?'input':'change',()=>{
        G.settings[id]=typeof defaultValue==='boolean'?control.checked:Number(control.value);
        if(id==='scale')scaleChosen=true;
        apply();G.storage.set(key,JSON.stringify({...G.settings,scaleChosen}));
      });
      node.append(label);
    }
  };
})();
