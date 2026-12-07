(() => {
  const overlay=document.querySelector('#overlay'), hand=document.querySelector('#hand'),tip=document.querySelector('#item-tip');
  const tipName=document.createElement('strong'),tipDetail=document.createElement('span');
  tip.append(tipName,tipDetail);
  const slotsLabel={head:'头盔',body:'护甲',acc1:'饰品一',acc2:'饰品二',off:'副手'};
  const labels={boat:'船',chart:'海图',core:'星核',shield:'盾牌',accessory:'饰品',throwable:'投掷物',upgrade:'成长道具',material:'材料',tool:'工具',place:'可放置',floor:'地板',food:'食物',heal:'消耗品',armor:'护甲'};
  let mode='',carry=null,chest=null,station=null,category='全部',packView=null,hovered=null;
  let quickMove=false,packGesture=null,handInfo=null;
  const element=(tag,className='',text='')=>{
    const node=document.createElement(tag);node.className=className;node.textContent=text;return node;
  };
  const button=(label,callback,className='')=>{
    const btn=element('button',className,label);btn.type='button';btn.addEventListener('click',callback);return btn;
  };
  const icon=(id,className='slot-icon')=>{
    const box=element('span',className);box.style.backgroundImage='url('+G.sprites.icons[id]+')';return box;
  };
  const tipTarget=node=>node instanceof Element?node.closest('[data-item-tip]'):null;
  function showTip(){
    const focus=document.activeElement;
    const anchor=hovered||(focus?.matches(':focus-visible')?tipTarget(focus):null);
    tip.hidden=true;
    if(G.touchMode||mode!=='inventory'||!anchor?.dataset.itemTip||!anchor.getClientRects().length)return;
    const {left,right,top,bottom}=anchor.getBoundingClientRect();
    const panelBounds=anchor.closest('.panel').getBoundingClientRect();
    const listBounds=anchor.closest('.recipe-list')?.getBoundingClientRect();
    const visibleTop=Math.max(top,panelBounds.top,listBounds?.top??0);
    if(Math.min(bottom,panelBounds.bottom,listBounds?.bottom??innerHeight)<=visibleTop)return;
    const [name,...details]=anchor.dataset.itemTip.split('\n');
    tipName.textContent=name;tipDetail.textContent=details.join('\n');
    tip.hidden=false;
    const x=right+8+tip.offsetWidth<=innerWidth-8?right+8:left-8-tip.offsetWidth;
    tip.style.left=Math.max(8,x)+'px';
    tip.style.top=Math.max(8,Math.min(visibleTop,innerHeight-tip.offsetHeight-8))+'px';
  }
  overlay.addEventListener('pointerover',event=>{hovered=tipTarget(event.target);showTip();});
  overlay.addEventListener('pointerout',event=>{hovered=tipTarget(event.relatedTarget);showTip();});
  overlay.addEventListener('focusin',showTip);
  overlay.addEventListener('focusout',()=>queueMicrotask(showTip));
  overlay.addEventListener('scroll',showTip,true);
  window.addEventListener('resize',showTip);
  function clearPack(){
    G.cancelPackGesture?.();packView=null;handInfo=null;hovered=null;tip.hidden=true;
  }
  function panel(modeName,title,close){
    if(G.touchMode)G.cancelTouchGestures?.();
    if(G.player){G.player.charge=null;G.player.guarding=false;}
    G.input.rightHeld=false;
    clearPack();
    mode=modeName;overlay.dataset.mode=mode;overlay.hidden=false;G.blockPlayer=mode!=='map';G.input.left=G.input.tapLeft=G.input.right=false;
    const node=element('section','panel '+modeName);
    const heading=element('div','panel-head');heading.append(element('h2','',title));
    if(close)heading.append(button('关闭',close));
    node.append(heading);overlay.replaceChildren(node);return node;
  }
  function updateHand(){
    hand.hidden=!carry;
    if(handInfo){handInfo.hidden=!carry;handInfo.firstElementChild.textContent=carry?description(carry).join(' · '):'';}
    if(!carry)return;
    hand.style.left=(G.touchMode?G.clamp(G.input.x-20,0,innerWidth-65):Math.min(G.input.x+13,innerWidth-65))+'px';
    hand.style.top=(G.touchMode?Math.max(0,G.input.y-40):Math.min(G.input.y+13,innerHeight-38))+'px';
    hand.replaceChildren(icon(carry.id,'hand-icon'),document.createTextNode(' ×'+carry.count));
  }
  G.updateHand=updateHand;
  function restoreHand(){
    const stack=carry;carry=null;
    if(stack)G.giveOrDrop(stack);
    updateHand();
  }
  function closePanel(){
    restoreHand();clearPack();mode='';chest=null;station=null;overlay.hidden=true;G.blockPlayer=false;
    G.input.left=G.input.tapLeft=G.input.right=false;
  }
  function description(s){
    const d=G.ITEMS[s.id], max=d.tool?.dur??d.dur;
    return [d.name,labels[d.kind],d.tool?'等级：'+G.tierNames[d.tool.tier]:'',max?'耐久 '+s.dur+'/'+max:'',
      d.food?'饱食 +'+d.food:'',d.heal?'血量 +'+d.heal:'',d.reduction?'伤害减免 '+Math.round(d.reduction*100)+'%':'',d.block?'正面格挡 '+Math.round(d.block*100)+'%':''].filter(Boolean);
  }
  function clickSlot(slots,i,right,shift,group){
    const s=slots[i], p=G.player,equip=group.startsWith('equip:')?group.slice(6):null;
    if(shift&&s&&equip){
      const left=G.store(p.inv,s);p.equip[equip]=left?{...s,count:left}:null;
      G.inventoryChanged();return;
    }
    if(shift&&s){
      const destination=group==='chest'?p.inv:chest!==null?G.world.objData.get(chest)?.items:p.inv;
      if(!destination)return;
      let start=0,end=destination.length;
      if(destination===p.inv&&chest===null){
        if(group==='hotbar')start=p.hotbarRow?18:9;
        if(group==='bag'){start=G.hotbarOffset();end=start+G.C.HOTBAR;}
      }
      const left=G.store(destination,s,start,end);
      if(left)s.count=left;else slots[i]=null;
      if(group==='chest')p.seen.add(s.id);
    }else if(!equip||G.canEquip(equip,carry)){
      if(right){
        if(!carry&&s){
          const n=Math.ceil(s.count/2);carry={...s,count:n};s.count-=n;if(!s.count)slots[i]=null;
        }else if(carry&&(!s||(G.sameStack(s,carry)&&s.count<G.ITEMS[carry.id].stack))){
          if(!s)slots[i]={...carry,count:1};else s.count++;
          if(!--carry.count)carry=null;
        }
      }else if(carry&&s&&G.sameStack(carry,s)&&G.ITEMS[s.id].stack>1){
        const n=Math.min(carry.count,G.ITEMS[s.id].stack-s.count);s.count+=n;carry.count-=n;
        if(!carry.count)carry=null;
      }else{slots[i]=carry;carry=s;}
    }
    if(equip)p.equip[equip]=slots[0];
    else if(slots===p.inv&&slots[i])p.seen.add(slots[i].id);
    G.inventoryChanged();updateHand();
  }
  const touchActions=new WeakMap();
  const fromTouch=event=>G.touchMode&&event.detail>0;
  G.cancelPackGesture=()=>{
    if(!packGesture)return;
    clearTimeout(packGesture.timer);packGesture.node.classList.remove('holding');packGesture=null;
  };
  overlay.addEventListener('pointerdown',event=>{
    if(!G.touchMode||event.pointerType!=='touch'||mode!=='inventory'||packGesture)return;
    const node=event.target.closest('.slot,.recipe'),run=touchActions.get(node);
    if(!run||node.getAttribute('aria-disabled')==='true')return;
    packGesture={node,run,id:event.pointerId,x:event.clientX,y:event.clientY,held:false,timer:setTimeout(()=>{
      if(!G.touchMode||!node.isConnected){G.cancelPackGesture();return;}
      packGesture.held=true;node.classList.remove('holding');run(true);
    },400)};
    node.classList.add('holding');
  });
  const moved=(event,gesture)=>Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>=12;
  window.addEventListener('pointermove',event=>{
    if(packGesture?.id===event.pointerId&&moved(event,packGesture))G.cancelPackGesture();
  });
  window.addEventListener('pointercancel',event=>{
    if(packGesture?.id===event.pointerId)G.cancelPackGesture();
  });
  window.addEventListener('pointerup',event=>{
    const gesture=packGesture;
    if(gesture?.id!==event.pointerId)return;
    G.cancelPackGesture();
    if(!gesture.held&&!moved(event,gesture)&&gesture.node.isConnected)gesture.run(false);
  });
  overlay.addEventListener('scroll',()=>G.cancelPackGesture(),true);
  function grid(readSlots,start,end,group){
    const node=element('div','slot-grid'), updates=[];
    for(let i=start;i<end;i++){
      const hot=group==='hotbar',slot=button('',event=>{
        if(!fromTouch(event))clickSlot(readSlots(),i,false,event.shiftKey,group);
      },'slot');
      touchActions.set(slot,held=>clickSlot(readSlots(),i,held,!held&&quickMove,group));
      slot.dataset.itemTip='';
      slot.addEventListener('contextmenu',event=>{event.preventDefault();if(!G.touchMode)clickSlot(readSlots(),i,true,false,group);});
      const picture=element('span','slot-icon'),count=element('span','slot-count'),bar=element('span','durability');
      if(hot)slot.append(element('span','slot-number',String(i%9+1)));
      slot.append(picture,count,bar);
      node.append(slot);
      updates.push(slots=>{
        const s=slots[i],details=s?description(s):[];
        slot.dataset.itemTip=details.join('\n');
        slot.setAttribute('aria-label',s?details.join(' · '):(group.startsWith('equip:')?slotsLabel[group.slice(6)]:'空格'));
        slot.classList.toggle('active',hot&&G.player.selected===i);
        picture.hidden=!s;count.hidden=!(s?.count>1);bar.hidden=s?.dur==null;
        if(!s)return;
        picture.style.backgroundImage='url('+G.sprites.icons[s.id]+')';
        count.textContent=s.count;
        if(s.dur!==null){
          const d=G.ITEMS[s.id],fraction=s.dur/(d.tool?.dur??d.dur);
          bar.style.width='calc('+fraction*100+'% - '+fraction*6+'px)';
          bar.style.backgroundColor='hsl('+fraction*115+' 65% 57%)';
        }
      });
    }
    return {node,update(){const slots=readSlots();for(const update of updates)update(slots);}};
  }
  function buildRecipes(right){
    const tabs=element('div','tabs'),stationLine=element('p','station-line'),list=element('div','recipe-list');
    const tabButtons=['全部','工具','建筑','物品'].map(tag=>{
      const tab=button(tag,()=>{
        category=tag;
        if(station){
          station=null;
          for(const r of G.RECIPES)list.insertBefore(rows.find(view=>view.r===r).row,empty);
        }
        G.inventoryChanged();
      },'tab');
      tabs.append(tab);
      return tab;
    });
    const recipes=G.RECIPES.slice();
    if(station)recipes.sort((a,b)=>+(b.station===station)-+(a.station===station));
    const rows=recipes.map(r=>{
      const craft=all=>{if(row.getAttribute('aria-disabled')!=='true')G.craft(r,all?5:1);};
      const name=G.ITEMS[r.id].name,row=button('',event=>{if(!fromTouch(event))craft(event.shiftKey);},'recipe');
      touchActions.set(row,craft);
      row.dataset.itemTip=description(G.stack(r.id)).join('\n');
      row.setAttribute('aria-label',name+' ×'+r.count);
      const result=element('span'),materials=element('span','ingredients');
      result.append(icon(r.id,'recipe-icon'),document.createTextNode(name+' ×'+r.count));
      const ingredients=Object.entries(r.ingredients).map(([id,n])=>{
        const ingredient=element('span');
        const def=G.ingredientDef(id);
        ingredient.dataset.itemTip=def.has?def.name:description(G.stack(id)).join('\n');
        ingredient.append(icon(def.has?def.icon:id,'recipe-icon'),document.createTextNode('×'+n));
        materials.append(ingredient);
        return {ingredient,id,n};
      });
      row.append(result,materials);
      const badge=r.station?element('small'):null;
      if(badge)row.append(badge);
      list.append(row);
      return {r,row,ingredients,badge};
    });
    const empty=element('p','hint','采集材料后解锁配方');
    list.append(empty);
    right.append(tabs,stationLine,list);
    return ()=>{
      const stations=G.stations();
      for(const tab of tabButtons)tab.classList.toggle('active',tab.textContent===category);
      const keys=['workbench','furnace','campfire',...['anvil','loom','cookpot','alchemy','starforge'].filter(key=>stations.has(key)||G.player.seen.has(key))];
      stationLine.textContent='附近：'+keys
        .map(key=>G.ITEMS[key].name+' '+(stations.has(key)?'✓':'✗')).join('　');
      let visible=false;
      for(const {r,row,ingredients,badge} of rows){
        row.hidden=!G.unlocks(r)||(category!=='全部'&&r.category!==category);
        if(row.hidden)continue;
        visible=true;
        const available=G.canCraft(r,stations);
        row.setAttribute('aria-disabled',String(!available));
        row.tabIndex=available?0:-1;
        for(const {ingredient,id,n} of ingredients)ingredient.classList.toggle('missing',G.countIngredient(id)<n);
        if(badge)badge.textContent=(stations.has(r.station)?'':'需要靠近')+G.ITEMS[r.station].name;
      }
      empty.hidden=visible;
    };
  }
  function refreshPack(){
    const contents=()=>G.world.objData.get(chest)?.items;
    if(chest!==null&&!contents()){closePanel();return;}
    if(!packView){
      const pack=element('div','pack'+(chest!==null?' chest':'')),left=element('div'),grids=[];
      const addGrid=(label,slots,start,end,group,column=left)=>{
        const view=grid(slots,start,end,group);
        column.append(element('p','slots-label',label),view.node);
        grids.push(view);
      };
      if(chest!==null){
        const column=element('div','chest-slots');
        addGrid('箱子',contents,0,contents().length,'chest',column);
        const actions=element('div','chest-actions');
        actions.append(button('整理',()=>G.sortSlots(contents())),button('存入同类',()=>G.storeMatching([contents()],0)));
        column.append(actions);pack.append(column);
      }
      addGrid('护甲',()=>[G.player.equip.body],0,1,'equip:body');
      if(G.player.hotbarRow){
        addGrid('背包',()=>G.player.inv,0,9,'bag');
        addGrid('',()=>G.player.inv,18,36,'bag');
      }else addGrid('背包',()=>G.player.inv,9,36,'bag');
      const offset=G.hotbarOffset();
      addGrid('物品栏 '+(G.player.hotbarRow+1)+'/2',()=>G.player.inv,offset,offset+9,'hotbar');
      if(chest===null){
        const gear=element('div','gear-grid');
        for(const key of ['head','acc1','acc2','off']){
          const row=element('div');
          addGrid(slotsLabel[key],()=>[G.player.equip[key]],0,1,'equip:'+key,row);gear.append(row);
        }
        left.append(gear);
        const actions=element('div','chest-actions');
        actions.append(button('整理背包',()=>G.sortSlots(G.player.inv,18)),
          button('存入附近箱子',()=>G.storeMatching(G.nearbyChests())));
        left.append(actions);
      }
      pack.append(left);
      let recipes;
      if(chest===null){
        const right=element('div');
        recipes=buildRecipes(right);
        pack.append(right);
      }
      handInfo=element('div','touch-hand-info');handInfo.hidden=true;
      handInfo.append(element('span'),button('丢掉',()=>{
        if(!G.touchMode||!carry)return;
        carry.count=G.dropInFront(carry);
        if(!carry.count)carry=null;else G.note('地上的东西太多了');
        updateHand();
      }));
      overlay.firstElementChild.append(pack,handInfo);
      packView={grids,recipes};
    }
    for(const view of packView.grids)view.update();
    packView.recipes?.();
    packView.x=G.player.x;packView.y=G.player.y;
    showTip();
    G.uiDirty=false;
  }
  G.openInventory=(index=null,filter=null)=>{
    if(G.dead||G.titleMode||G.paused||G.sleepUntil)return;
    chest=index;station=filter;category='全部';quickMove=false;
    const node=panel('inventory',chest===null?'背包与合成':'箱子',closePanel);
    const toggle=button('快速移动',()=>{
      quickMove=!quickMove;toggle.setAttribute('aria-pressed',String(quickMove));
    },'quick-move');
    toggle.setAttribute('aria-pressed','false');node.querySelector('.panel-head').lastElementChild.before(toggle);
    if(chest===null){
      G.packTabs(node,'背包');
      node.append(element('p','coins-readout','金币 '+G.player.coins.toLocaleString('zh-CN')));
    }
    refreshPack();
  };
  G.refreshControlMode=()=>{hovered=null;showTip();updateHand();};
  G.panels={panel,button,element,closePanel,restoreHand,get mode(){return mode;},get carry(){return carry;},overlay};
  G.handleUI=()=>{
    const input=G.input,esc=input.press.delete('Escape'),pack=input.press.delete('KeyE'),map=input.press.delete('KeyM');
    const journal=input.press.delete('KeyJ'),codex=input.press.delete('KeyC');
    if(journal&&(!mode||mode==='quest')){if(mode)closePanel();else G.openQuest();return;}
    if(codex&&(!mode||mode==='codex')){if(mode)closePanel();else G.openCodex();return;}
    if(!mode&&map&&G.openVoyageMap())return;
    if(mode==='inventory'){
      const far=chest!==null&&(!G.OBJECTS[G.world.obj[chest]]?.capacity||Math.hypot(G.player.x-(chest%G.world.w+.5),G.player.y-((chest/G.world.w|0)+.5))>4);
      if(esc||pack||far)closePanel();
      else if(G.uiDirty||G.player.x!==packView.x||G.player.y!==packView.y)refreshPack();
    }else if(!mode&&pack)G.openInventory();
    else G.handleMenus?.({esc,map});
    if(G.blockPlayer||mode==='map'){
      input.right=false;input.wheel=0;input.press.clear();
    }
  };
})();

(() => {
  const {panel,button,element,closePanel,restoreHand}=G.panels;
  const controls=[
    ['移动','WASD / 方向键'],['采集 / 攻击','按住鼠标左键'],['放置 / 交互 / 吃东西','鼠标右键'],
    ['切换物品','1–9 / 鼠标滚轮'],['背包与合成','E'],['丢弃物品','Q'],['大地图','M'],['暂停','Esc']
  ];
  const touchControls=[
    ['移动','左下摇杆，或点地面'],
    ['采集 / 攻击','点目标，或按住右下动作键（白框是目标）'],
    ['放置','选中物品后点地面，或点「放下」'],
    ['打开箱子 / 工作台','点它'],
    ['吃 / 包扎','点「吃」「包扎」，或点自己'],
    ['拆除建筑','长按自己的建筑'],
    ['切换物品','点物品栏'],
    ['切换物品栏行','在物品栏上左右滑'],
    ['丢弃物品','长按物品栏格子'],
    ['连续建造','长按空地，再拖出一排'],
    ['背包 / 地图 / 暂停','右上「背包」/ 点小地图 / ⏸']
  ];
  const isStandalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  let back=null;
  const titleMenu=()=>{
    const node=panel('title','');
    const summary=G.saveSummary();
    if(summary){
      node.append(button('继续游戏',()=>G.loadGame()));
      if(!summary.broken){
        const mins=Math.max(0,Math.floor((Date.now()-summary.savedAt)/60000));
        node.append(element('p','hint','第 '+summary.day+' 天 · 上次保存'+(mins?' '+mins+' 分钟前':'于刚才')));
      }else node.append(element('p','hint','存档需要恢复'));
    }
    node.append(button('新世界',()=>newWorld(titleMenu)),button('存档',()=>G.openSlots(titleMenu)),button('操作说明',()=>instructions(titleMenu)));
    if(G.migrationMessage)node.append(element('p','hint',G.migrationMessage));
    if(G.storage.unavailable)node.append(element('p','hint','无法存档'));
    if(!isStandalone()){
      node.append(element('p','hint title-install-hint','想全屏玩？Safari 点「分享 → 添加到主屏幕」'));
    }
  };
  G.openTitle=()=>{
    G.titleMode=true;G.paused=false;G.time=377;G.previewAt=G.visualTime||0;
    titleMenu();
  };
  G.previewCamera=()=>{
    const elapsed=(G.visualTime||0)-G.previewAt,[x,y]=G.world.spawn;
    const pan=(t,range)=>range-Math.abs(t%(range*4)-range*2);
    return {x:x+pan(elapsed*.52+12,12),y:y+pan(elapsed*.30+8,8)};
  };
  G.startWorld=(seed,slot=G.activeSlot||1,difficulty='normal',name='',prepare)=>{
    restoreHand();
    const world=G.makeWorld(G.seedFor(seed));
    G.resetGame(world);G.activeSlot=slot;G.difficulty=difficulty;
    G.worldTitle=name||'世界 '+slot;prepare?.();
    closePanel();G.explore();G.saveGame();
  };
  function newWorld(parent,slot){
    slot??=G.freeSlot()||G.activeSlot||1;
    if(G.saveSummary(slot)){
      back=parent;
      const node=panel('confirm','覆盖存档位 '+slot+'？',parent);
      node.append(button('确定',()=>seedMenu(parent,slot)),button('取消',parent));
    }else seedMenu(parent,slot);
  }
  function seedMenu(parent,slot){
    back=parent;
    const node=panel('seed','新世界',parent),form=element('form','seed-form');
    const field=element('input');field.id='seed-input';field.placeholder='留空则随机生成';field.autocomplete='off';
    const label=element('label','','世界种子');label.htmlFor=field.id;
    const start=element('button','','开始');start.type='submit';
    const difficulty=G.difficultyControl('normal');
    form.append(label,field,difficulty.label,start);
    form.addEventListener('submit',event=>{event.preventDefault();G.startWorld(field.value,slot,difficulty.select.value);});
    node.append(form);
    if(!G.touchMode)field.focus();
  }
  function instructions(parent){
    back=parent;
    const node=panel('instructions','操作说明',parent);
    for(const [rows,className] of [[controls,'keyboard-help'],[touchControls,'touch-help']]){
      const section=element('div',className),list=element('dl','control-list');
      for(const [action,keys] of rows){
        const item=element('div','control-item');
        item.append(element('dt','',action),element('dd','',keys));
        list.append(item);
      }
      section.append(list);
      if(rows===touchControls){
        const installHint=isStandalone()?'':'iPhone 上可以用 Safari 的「分享 → 添加到主屏幕」全屏玩。';
        section.append(element('p','hint',installHint+'没有声音时，检查 iPhone 是否开了静音模式。'));
      }
      node.append(section);
    }
  }
  function resume(){
    G.paused=false;closePanel();
  }
  function pauseMenu(){
    if(G.dead||G.titleMode)return;
    G.paused=true;
    const node=panel('pause','暂停',resume);
    const buttons=element('div','menu-buttons');
    buttons.append(button('继续',resume),button('操作说明',()=>instructions(pauseMenu)),button('设置',()=>G.openSettings(pauseMenu)),
      button('音效：'+(G.audio?.muted?'关':'开'),()=>{
        G.audio?.toggle();pauseMenu();
      }),
      button('拍照',()=>{resume();G.takePhoto();}),
      button('重置引导',()=>{G.resetTutorial();resume();}),
      button('保存并回到标题',()=>{
        G.saveGame();G.resetGame(G.makeWorld(G.seedFor('')));G.openTitle();
      }),button('新世界',()=>newWorld(pauseMenu)));
    node.append(buttons);
  }
  function bigMap(){
    const node=panel('map','荒野地图',closePanel),map=G.canvas(512,512);
    map.id='world-map';map.setAttribute('aria-label','已探索的荒野地图');
    const oreLegend=element('p','map-ores');
    for(const [id,color] of Object.entries(G.mapOreColors)){
      const entry=element('span'),swatch=element('span','map-swatch');
      swatch.style.backgroundColor=color;swatch.setAttribute('aria-hidden','true');
      entry.append(swatch,G.OBJECTS[id].name);oreLegend.append(entry);
    }
    node.append(map,element('p','hint','白点：当前位置　绿旗：复活点　红叉：遗落包'),oreLegend);
    G.drawLargeMap(map);
  }
  G.menuUI={element,button,panel(modeName,title,parent){
    back=parent;return panel(modeName,title,parent);
  },newWorld};
  G.openPause=pauseMenu;
  G.openMap=bigMap;
  G.panels.overlay.addEventListener('click',()=>{if(G.touchMode&&G.panels.mode==='map')closePanel();});
  G.openDeath=()=>{
    restoreHand();G.paused=true;
    const node=panel('death','你倒下了');
    node.append(element('p','','第 '+G.day+' 天 · 存活了 '+Math.floor(G.player.stats.playTime/60)+' 分钟'),
      button('复活',()=>{G.paused=false;G.revive();}));
    if(G.difficulty==='hardcore'){
      G.tomb={cause:G.player.deathCause||'在荒野中倒下'};G.saveGame();
      G.openTomb({title:G.worldTitle,day:G.day,tomb:G.tomb,player:G.player});
      return;
    }
    G.saveGame();
  };
  G.handleMenus=({esc,map})=>{
    const mode=G.panels.mode;
    if(mode==='map'){
      if(esc||map)closePanel();
      else G.drawLargeMap(document.querySelector('#world-map'));
    }else if(mode==='pause'&&esc)resume();
    else if(esc&&['slots','settings','transfer','rename','seed','instructions','confirm','reading','sign-edit','merchant','cargo','dialogue','voyage-map','repair','crafting','gear','codex'].includes(mode))back?.();
    else if(mode==='quest'&&esc)closePanel();
    else if(!mode&&!G.sleepUntil){
      if(esc)pauseMenu();
      else if(map)bigMap();
    }
  };
})();
