(() => {
  const slotIds=[1,2,3];
  G.openSlots=parent=>{
    const {element,button,panel,newWorld}=G.menuUI;
    const open=()=>G.openSlots(parent),node=panel('slots','存档',parent);
    for(const slot of slotIds){
      const summary=G.saveSummary(slot),day=summary?.day;
      const card=element('section','save-slot'),info=element('div'),actions=element('div','save-slot-actions');
      const thumb=summary?.thumb;
      if(typeof thumb==='string'&&/^data:image\/png;base64,[\w+/=]+$/.test(thumb)){
        const image=element('img');image.alt='';image.src=thumb;card.append(image);
      }
      info.append(element('h3','',summary?.name||'存档位 '+slot));
      const difficulty=G.DIFFICULTIES[summary?.difficulty]?.name??'普通';
      const status=summary?.broken?'需要恢复':summary?
        [difficulty,summary.changedDifficulty?'改过难度':null,'第 '+day+' 天',G.REGIONS[summary.region]?.name,
          Math.floor(summary.playTime/60)+' 分钟',G.echoLabel(summary.echo),summary.echoRecord?'最高 '+summary.echoRecord+' 波':null,summary.tomb?'墓碑记录':null].filter(Boolean).join(' · '):'空';
      info.append(element('p','hint',status));
      if(summary){
        actions.append(button(summary.tomb?'查看墓碑':'继续',()=>G.loadGame(slot)),
          button('重命名',()=>rename(slot,summary.name,open)),
          button('导出',()=>exportSave(slot,open)),
          button('删除',()=>confirm('删除存档位 '+slot+'？',open,()=>{G.deleteSlot(slot);open();})));
        if(summary.cleared)actions.append(button('回响',()=>G.openEcho(slot,open)));
      }else actions.append(button('新世界',()=>newWorld(open,slot)));
      card.append(info,actions);node.append(card);
    }
    const actions=element('div','save-slot-actions');
    actions.append(button('导入',()=>importSave(open)));node.append(actions);
  };
  function confirm(title,parent,act){
    const {element,button,panel}=G.menuUI;
    const node=panel('confirm',title,parent),message=element('p','hint');
    node.append(button('确定',()=>{if(act()===false)message.textContent='存档空间不足或不可用';}),
      button('取消',parent),message);
  }
  function rename(slot,name,parent){
    const {element,button,panel}=G.menuUI,node=panel('rename','重命名',parent);
    const field=element('input'),message=element('p','hint');
    field.value=name??'';field.maxLength=32;field.setAttribute('aria-label','世界名称');
    node.append(field,button('保存',()=>{
      if(G.renameSlot(slot,field.value))parent();else message.textContent='请输入名称并检查存档是否可用';
    }),message);
  }
  async function exportSave(slot,parent){
    const {element,button,panel}=G.menuUI,node=panel('transfer','导出存档',parent);
    const field=element('textarea'),message=element('p','hint','正在压缩……');
    field.readOnly=true;field.setAttribute('aria-label','存档导出文本');
    const copy=button('复制',async()=>{
      try{await navigator.clipboard.writeText(field.value);message.textContent='已复制';}
      catch{message.textContent='请长按全选复制';}
    });
    copy.disabled=true;node.append(field,copy,message);
    try{field.value=await G.exportSlot(slot);copy.disabled=false;message.textContent='';}
    catch{message.textContent='导出失败';}
  }
  function importSave(parent){
    const {element,button,panel}=G.menuUI,node=panel('transfer','导入存档',parent);
    const field=element('textarea'),message=element('p','hint');
    field.placeholder='粘贴导出的存档文本';field.setAttribute('aria-label','存档导入文本');
    const validate=button('校验',async()=>{
      validate.disabled=true;message.textContent='正在读取……';
      try{
        const s=await G.parseImport(field.value);
        if(!node.isConnected)return;
        const picker=panel('transfer','选择存档位',parent),status=element('p','hint');
        for(const slot of slotIds){
          const previous=G.saveSummary(slot);
          const write=()=>{
            if(!G.importSlot(slot,s))return false;
            parent();return true;
          };
          const select=()=>{
            if(previous)confirm('覆盖存档位 '+slot+'？',()=>importSave(parent),write);
            else if(!write())status.textContent='存档空间不足或不可用';
          };
          picker.append(button('存档位 '+slot+' · '+(previous?.name||(previous?'已有存档':'空')),select));
        }
        picker.append(status);
      }catch{message.textContent='存档文本无效，检查是否完整复制';}
      finally{validate.disabled=false;}
    });
    node.append(field,validate,message);
  }
  G.openTomb=s=>{
    const {element,panel}=G.menuUI;
    panel('tomb','硬核世界 · 墓碑',G.openTitle).append(
      element('p','',s.title||'荒野记录'),element('p','','第 '+s.day+' 天'),
      element('p','',s.tomb?.cause||'在荒野中倒下'),
      element('p','','击败守护者 '+(s.player?.stats?.bossKills||0)+' 名'));
  };
})();
