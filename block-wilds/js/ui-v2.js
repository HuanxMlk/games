(() => {
  const parents=()=>({element:G.menuUI.element,button:G.menuUI.button,panel:G.menuUI.panel});
  G.packTabs=(node,active,close)=>{
    const {element,button}=parents(),tabs=element('div','tabs pack-tabs');
    const links=[['背包',()=>G.openInventory()],['合成',()=>G.openCrafting()],['装备',()=>G.openGear()],
      ['图鉴',()=>G.openCodex('mobs',()=>G.openInventory())],['日志',()=>G.openQuest()]];
    if(G.stations().has('anvil'))links.push(['修理',()=>G.repairTabs(()=>G.openInventory())]);
    for(const [name,action] of links){
      const b=button(name,()=>{G.panels.restoreHand();action();},'tab');
      b.classList.toggle('active',name===active);tabs.append(b);
    }
    node.querySelector('.panel-head').after(tabs);
  };
  G.openCrafting=()=>{
    const {element,button,panel}=parents(),node=panel('crafting','合成',G.panels.closePanel);
    G.packTabs(node,'合成');
    const search=element('input'),layout=element('div','craft-columns'),list=element('div','craft-options'),details=element('div','craft-details');
    search.type='search';search.placeholder='搜索配方';search.setAttribute('aria-label','搜索配方');
    layout.append(list,details);node.append(search,layout);
    const categories=element('div','tabs');
    node.insertBefore(categories,layout);
    let category='全部',selected=null;
    for(const key of ['全部','工具','建筑','物品']){
      categories.append(button(key,()=>{category=key;rebuild();},'tab'));
    }
    function show(index){
      const r=G.RECIPES[index],def=G.ITEMS[r.id],status=G.stations();
      details.replaceChildren();selected=index;
      details.append(element('h3','',def.name+' ×'+r.count));
      if(r.station)details.append(element('p','hint','工作站 · '+G.ITEMS[r.station].name));
      for(const [id,count] of Object.entries(r.ingredients)){
        const owned=G.countIngredient(id);
        details.append(element('p',owned<count?'missing':'',G.ingredientDef(id).name+' '+owned+' / '+count));
      }
      const pin=button(G.quest.flags.pinned===index?'取消钉住':'钉住配方',()=>{
        G.quest.flags.pinned=G.quest.flags.pinned===index?null:index;show(index);
      });
      details.append(pin);
      for(const [name,count] of [['做 1 个',1],['做 5 个',5],['做最多',64]]){
        const action=button(name,()=>{G.craft(r,count);show(index);});
        action.disabled=!G.canCraft(r,status);details.append(action);
      }
    }
    function rebuild(){
      list.replaceChildren();let first=null;
      const filter=search.value.trim().toLowerCase();
      for(let i=0;i<G.RECIPES.length;i++){
        const r=G.RECIPES[i],def=G.ITEMS[r.id];
        if(!G.unlocks(r)||category!=='全部'&&r.category!==category||filter&&!def.name.toLowerCase().includes(filter))continue;
        list.append(button(def.name+' ×'+r.count,()=>show(i)));
        first??=i;
      }
      for(const b of categories.children)b.classList.toggle('active',b.textContent===category);
      if(first!==null)show(first);
      else{selected=null;details.replaceChildren(element('p','hint','没有匹配的配方'));}
    }
    search.addEventListener('input',rebuild);rebuild();
  };
  G.openGear=()=>{
    const {element,button,panel}=parents(),node=panel('gear','装备',G.panels.closePanel),p=G.player;
    G.packTabs(node,'装备');
    for(const [key,name] of [['head','头盔'],['body','护甲'],['acc1','饰品一'],['acc2','饰品二'],['off','副手']]){
      const group=element('section','gear-choice'),held=p.equip[key];
      group.append(element('h3','',name+' · '+(held?G.ITEMS[held.id].name:'空')));
      if(held)group.append(button('卸下',()=>{
        const left=G.acquire(held);p.equip[key]=left?{...held,count:left}:null;G.openGear();
      }));
      for(const [i,s] of p.inv.entries())if(s&&G.canEquip(key,s)){
        group.append(button('装备 '+G.ITEMS[s.id].name,()=>{p.inv[i]=p.equip[key];p.equip[key]=s;G.inventoryChanged();G.openGear();}));
      }
      node.append(group);
    }
    const pets=element('section','gear-choice');pets.append(element('h3','','伙伴'));
    for(const pet of G.pets){
      const def=G.PETS[pet.key];if(!def)continue;
      pets.append(button(def.name+' · '+(pet.mode==='follow'?'跟随':'等待'),()=>{
        const follow=pet.mode!=='follow';
        for(const other of G.pets)other.mode='wait';
        if(follow){pet.mode='follow';p.pet=pet.key;G.followPet();}
        else p.pet=null;
        G.openGear();G.saveGame();
      }));
    }
    if(!G.pets.length)pets.append(element('p','hint','还没有伙伴'));
    node.append(pets);
  };
  G.drawPinnedRecipe=ctx=>{
    const index=G.quest.flags.pinned,r=Number.isInteger(index)?G.RECIPES[index]:null;
    if(!r||G.panels.mode||G.titleMode)return;
    const x=14+(G.touchMode?G.touchLayout().safe.left:0),y=Math.round(G.view.height*.48);
    const text=Object.entries(r.ingredients).map(([id,n])=>G.ingredientDef(id).name+' '+Math.min(n,G.countIngredient(id))+'/'+n).join('　');
    ctx.fillStyle='#203047ed';ctx.fillRect(x,y,218,44);
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='bold 12px sans-serif';ctx.fillStyle='#ffd18e';
    ctx.fillText(G.ITEMS[r.id].name,x+7,y+15,204);
    ctx.fillStyle='#e3e0d4';ctx.fillText(text,x+7,y+33,204);
  };
})();
