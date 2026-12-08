(() => {
  'use strict';
  const D=G.data,R=D.nights,T=G.terrain;
  let calendar=new Map();
  let seed;
  let thousand;
  let through=0;
  let forced;
  let active;
  let nextDays;
  const phase=day=>(day+1)%8;
  const permitted=day=>phase(day)!==0&&phase(day)!==4;
  const random=(day,salt)=>G.hash(day,salt,G.seed);
  function schedule(day) {
    const loop=G.tide.diff==='thousand';
    if(seed!==G.seed||thousand!==loop||!nextDays){
      seed=G.seed;thousand=loop;through=0;
      nextDays={firefly:R.firefly.start,hunt:loop?R.hunt.thousandStart:R.hunt.start};
      calendar=new Map();
    }
    for(let d=through+1;d<=day;d++){
      if(!permitted(d))continue;
      const choices=Object.keys(nextDays).filter(kind=>d>=nextDays[kind]&&(kind!=='hunt'||loop||d<=R.hunt.end));
      if(!choices.length)continue;
      const kind=choices.sort((a,b)=>nextDays[a]-nextDays[b])[0];
      calendar.set(d,kind);
      const offset=Math.floor(random(d,kind.length*19)*3)-1;
      nextDays[kind]=d+R[kind].period+offset;
    }
    through=Math.max(through,day);
    return calendar.get(day);
  }

  function kind(day=G.tide.day) {
    const result=forced?.day===day?forced.kind:schedule(day);
    return result==='hunt'&&G.story.progress.ending?null:result||null;
  }
  function forecast(day) {
    const tide=G.tide;
    const firstVisible=tide.day+(tide.t>=D.tide.riseAt?1:0);
    return day>=tide.day&&day<=firstVisible?kind(day):null;
  }
  function force(value) {
    if(value!==null&&!Object.hasOwn(R,value))return false;
    const tide=G.tide;
    let day=tide.day+(tide.t>=D.tide.riseAt?1:0);
    if(value)while(!permitted(day))day++;
    forced={day,kind:value};
    G.emit('nightForecast');
    return day;
  }
  G.specialNights={kind,forecast,force,get active(){return active;}};
  G.on('world',()=>{seed=undefined;forced=undefined;active=null;});
  G.on('dusk',(day,waiting)=>{
    active=kind(day);
    G.emit('nightForecast');
    if(!active)return;
    const night=R[active];
    G.hints.show(active,G.player,night.hint);
    if(waiting){
      const message='今夜'+night.name;
      if(G.tide.waitUntil===null)G.say(message);
      else G.tide.stopWait(message);
    }
    G.emit('specialNight',active);
  });

  function shoreNear(origin,high,day) {
    const sites=[];
    const tide=G.tide;
    for(let y=Math.max(1,origin.y-30);y<Math.min(T.size-1,origin.y+31);y++){
      for(let x=Math.max(1,origin.x-30);x<Math.min(T.size-1,origin.x+31);x++){
        const i=T.index(x,y);
        const h=T.h[i];
        if(h<high-2||h>high||tide.wet(x,y)||G.build.occupied(x,y))continue;
        let shoreline=false;
        T.each4(i,j=>{if(T.h[j]<high&&tide.spill[j]<high)shoreline=true;});
        if(!shoreline)continue;
        sites.push({x,y,score:G.distance(origin,{x,y})+random(i,day)*16});
      }
    }
    return sites;
  }
  function strand(day) {
    const high=G.tide.prediction(day-1).high;
    const sites=shoreNear({x:G.player.gx,y:G.player.gy},high,day);
    if(sites.length<32){
      for(const site of shoreNear(G.home,high,day))sites.push({...site,score:site.score+64});
    }
    sites.sort((a,b)=>a.score-b.score);
    const [min,max]=R.firefly.fragments;
    const amount=min+Math.floor(random(day,113)*(max-min+1));
    const used=[];
    for(const site of sites){
      if(used.some(other=>G.distance(other,site)<2))continue;
      G.items.pile('amber',1,site.x,site.y,{source:'firefly',fragment:true,driftDay:day});
      used.push(site);
      if(used.length>=amount)break;
    }
  }

  G.on('income',source=>{if(source==='firefly')G.hints.show('shoreGlow');});
  G.on('highTide',()=>{
    for(const pile of [...G.piles])if(pile.source==='firefly')G.items.remove(G.piles,pile);
  });
  G.on('dawn',day=>{
    if(active==='firefly')strand(day);
    active=null;
    if(forced?.day<day)forced=undefined;
  });
  G.on('pack',state=>{state.specialNights={forced,active};});
  G.on('restore',state=>{
    forced=state.specialNights?.forced;
    active=state.specialNights?.active??(G.tide.t>=D.tide.riseAt?kind():null);
  });
})();
