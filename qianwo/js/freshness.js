(() => {
  'use strict';
  if(!G.debug)return;
  const D=G.data;
  const silence=300;
  const time=()=>Math.max(0,(G.tide.day-1)*D.tide.length+G.tide.t);
  const clock=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
  let started,events,seen,high,low,next;

  function reset(start=time()) {
    started=start;events=[];seen=new Set();high=-Infinity;low=Infinity;next=start;
  }
  function note(kind,key,label) {
    const signature=kind+'/'+key;
    if(seen.has(signature))return;
    seen.add(signature);
    const second=Math.round(time()*100)/100;
    events.push({second,day:G.tide.day,time:clock(second),kind,label});
  }
  G.on('world',()=>reset());
  G.on('pack',state=>{
    state.freshness={started,events,seen:[...seen],high,low};
  });
  G.on('restore',state=>{
    reset();
    if(!state.freshness)return;
    ({started,events,high,low}=state.freshness);
    high??=-Infinity;
    low??=Infinity;
    seen=new Set(state.freshness.seen);
  });

  G.on('hintShown',(id,text)=>note('提示',id,text));
  G.on('learned',kind=>note('蓝图',kind,D.build[kind].name));
  G.on('built',item=>{
    const slots=G.build.capacity;
    if(item.kind==='monument'&&slots>1)note('能力','echo-slots-'+slots,`回声位增至 ${slots}`);
  });
  G.on('discoverTrial',site=>note('地点',site.key,site.name));
  G.on('trialOpened',site=>note('古潮台',site.key,site.name));
  G.on('readTrial',site=>note('刻字',site.key,site.line));
  G.on('trialWater',(site,event)=>{
    if(!G.player.dead&&G.distance(site,G.player)<=12){
      note('潮位',site.key+'/'+event,event==='flood'?'池内首次进雾':'池内首次留雾');
    }
  });
  G.on('readMemory',index=>note('刻石',index,D.world.memories[index].line));
  G.on('relic',site=>{
    const names={south:'羽披',west:'钩索',north:'潮行'};
    note('能力',site,names[site]);
  });
  G.on('specialNight',kind=>note('特殊夜',G.tide.day,D.nights[kind].name));
  G.on('step',()=>{
    if(time()<next)return;
    next=time()+.5;
    const player=G.player;
    const level=G.tide.level;
    const crest=Math.floor(level+1e-6);
    const ebb=Math.ceil(level-1e-6);
    if(crest>high){high=crest;note('潮位','high'+crest,`最高潮 ${crest} 层`);}
    if(ebb<low){low=ebb;note('潮位','low'+ebb,`最低潮 ${ebb} 层`);}
    for(const [key,p] of Object.entries(D.places)){
      if(G.distance(p,player)<6)note('地点',key,p.name);
    }
    for(const item of G.exploration.wrecks){
      if(G.distance(item,player)<6)note('地点',item.key,item.phase===0?'退潮露出的古箱':'沉船');
    }
    for(const item of G.beasts.list){
      if(G.distance(item,player)<18)note('雾兽',item.species,D.beasts[item.species].name);
    }
  });

  G.debug.freshness=()=>{
    const gaps=[];
    const ordered=events.slice().sort((a,b)=>a.second-b.second);
    let last={second:started,label:'开始巡检'};
    for(const event of [...ordered,{second:time(),label:'当前'}]){
      const seconds=Math.round(event.second-last.second);
      if(event.second-last.second>silence){
        gaps.push({from:clock(last.second),to:clock(event.second),seconds,after:last.label,before:event.label});
      }
      last=event;
    }
    console.table(ordered);
    if(gaps.length)console.table(gaps);
    return {start:started,end:time(),events:ordered,gaps};
  };
})();
