(() => {
  const data=G.WEATHER;
  const weighted=(table,filter)=>{
    const entries=Object.entries(table).filter(([key])=>filter(key));
    let roll=Math.random()*entries.reduce((a,[,n])=>a+n,0);
    return entries.find(([,w])=>(roll-=w)<0)?.[0]??entries.at(-1)?.[0]??'clear';
  };
  G.moonPhase=()=>G.moonOverride??(G.day-1)%8;
  G.weatherReset=()=>{
    G.weather={key:'clear',until:G.worldTime+180,at:G.worldTime-15};
    G.moonOverride=null;G.bloodMoon=false;G.lastBloodMoon=-10;
    G.thunder=null;G.thunderSoundAt=null;G.lastFlash=0;G.weatherWaterAt=0;G.nextLightning=G.worldTime+12;
  };
  G.setWeather=(key,seconds=120+Math.random()*180,instant=false)=>{
    if(!Object.hasOwn(data,key))return false;
    const previous=G.weather?.key;
    const repeated=previous===key?(G.weather.repeated??1)+1:1;
    G.weather={key,until:G.worldTime+seconds,at:G.worldTime-(instant?15:0),previous,repeated,region:G.currentRegion};
    G.thunder=null;G.thunderSoundAt=null;G.lastFlash=0;
    G.nextLightning=G.worldTime+(instant?2:10+Math.random()*15);
    if(data[key].rain){G.rainOnFarm();G.tip('rain','下雨会灌溉耕地，夜里的影团也会变多。');}
    return true;
  };
  G.chooseWeather=(instant=false)=>{
    const old=G.weather,table=G.weatherWeights[G.currentRegion];
    const key=weighted(table,id=>(id!==old.key||old.repeated<2||Object.keys(table).length===1)&&(!data[id].night||G.isNight()));
    G.setWeather(key,undefined,instant);
  };
  G.farmRainChance=(region,day,seed)=>{
    const table=G.weatherWeights[region];
    return G.hash2(day,19,seed)<((table.rain??0)+(table.storm??0))/100;
  };
  G.weatherNightFactor=()=>{
    if(G.bloodMoon)return 2;
    if(G.events?.active.fireflies)return .7;
    return data[G.weather.key]?.rain?1.2:1;
  };
  G.nightPalette=()=>G.raid?'23,7,38':G.bloodMoon?'40,4,8':
    ({reef:'6,16,34',marsh:'10,18,14',frost:'12,18,36',ash:'30,8,4'})[G.currentRegion]??'8,10,30';
  G.maxDarkness=()=>G.bloodMoon?.96:G.weather.key==='aurora'?.8:G.moonPhase()===4?.88:G.moonPhase()===0?.96:.93;
  G.foggy=()=>G.weather.key==='fog'||!!G.events?.active.fog_night;
  function chooseLightning(){
    const p=G.player,r=4+Math.random()*8,a=Math.random()*2*Math.PI;
    let x=Math.floor(p.x+r*Math.cos(a))+.5,y=Math.floor(p.y+r*Math.sin(a))+.5,rod=null,best=8;
    if(!G.inside(x,y))return;
    const w=G.world.w,ox=x,oy=y;
    for(const [i] of G.world.objData){
      if(G.world.obj[i]!==G.objectId.lightning_rod)continue;
      const rx=i%w+.5,ry=Math.floor(i/w)+.5,d=Math.hypot(rx-ox,ry-oy);
      if(d<best){rod=i;best=d;x=rx;y=ry;}
    }
    G.thunder={x,y,rod,at:G.worldTime,until:G.worldTime+1,region:G.currentRegion};
  }
  function strike(s){
    const {x,y,rod}=s,p=G.player,i=G.index(Math.floor(x),Math.floor(y));
    G.lastFlash=G.clock+.1;G.thunderSoundAt=G.clock+.5+Math.random()*1.5;
    G.burst(x,y,'#fff1c5',20);
    if(rod!=null&&G.world.obj[rod]===G.objectId.lightning_rod){
      const state=G.world.objData.get(rod);state.charge=Math.min(3,state.charge+1);return;
    }
    if(G.dist(p,s)<=1)G.damagePlayer(6,null);
    for(const m of G.mobs.slice())if(G.dist(m,s)<=1)G.attackMob(m,6,{elem:'star',knockback:0});
    if(G.world.obj[i]===G.objectId.tree)G.setObject(i,G.objectId.ash_tree);
  }
  G.weatherStep=()=>{
    if(G.weather.until<=G.worldTime)G.chooseWeather();
    const def=data[G.weather.key];
    if(def.rain&&G.weatherWaterAt<=G.worldTime){G.weatherWaterAt=G.worldTime+4;G.rainOnFarm();}
    if(G.weather.key==='storm'&&G.nextLightning<=G.worldTime&&!G.thunder){
      chooseLightning();G.nextLightning=G.worldTime+10+Math.random()*15;
    }
    if(G.thunder?.until<=G.worldTime){const s=G.thunder;G.thunder=null;strike(s);}
    if(G.thunderSoundAt!==null&&G.thunderSoundAt<=G.clock){G.sound('thunder');G.thunderSoundAt=null;}
  };
  const mod=(x,d)=>((x%d)+d)%d;
  G.drawWeather=ctx=>{
    if(G.titleMode)return;
    const {width,height,left,top,tile}=G.view,def=data[G.weather.key],previous=data[G.weather.previous];
    const fade=G.clamp((G.worldTime-G.weather.at)/15,0,1),t=G.visualTime,slow=G.lowWeatherDetail?.5:1;
    const shade=(def.shade??0)*fade+(previous?.shade??0)*(1-fade);
    if(shade){ctx.fillStyle='rgba(35,58,88,'+shade+')';ctx.fillRect(0,0,width,height);}
    const fog=(def.fog??0)*fade+(previous?.fog??0)*(1-fade);
    if(fog||G.weather.key==='cloud'){
      for(let i=0;i<8;i++){
        const x=mod(i*width*.39+t*(8+i%3),width+320)-160,y=mod(i*height*.22,height+80);
        const r=width*.26,radial=ctx.createRadialGradient(x,y,0,x,y,r);
        radial.addColorStop(0,fog?'rgba(178,191,205,'+fog+')':'#202d3e21');
        radial.addColorStop(1,'transparent');ctx.fillStyle=radial;ctx.fillRect(x-r,y-r,r*2,r*2);
      }
    }
    const amount=key=>Math.round(((def[key]??0)*fade+(previous?.[key]??0)*(1-fade))*slow);
    if(amount('rain')){
      ctx.beginPath();ctx.strokeStyle='#a8d2f09a';ctx.lineWidth=1;
      for(let i=0;i<amount('rain');i++){
        const x=mod(i*123.418+t*(146+i%44)-left*.12,width+26);
        const y=mod(i*81.75+t*(470+i%63)-top*.12,height+32)-15;
        ctx.moveTo(x,y);ctx.lineTo(x-6,y+17);
      }
      ctx.stroke();
    }
    for(const kind of ['snow','ash'])if(amount(kind)){
      for(let i=0;i<amount(kind);i++){
        const x=mod(i*135.31+t*(G.weather.key==='blizzard'?125:9)+Math.sin(t+i)*9,width+12);
        const y=mod(i*88.9+t*(24+i%21),height+12);
        ctx.fillStyle=kind==='snow'?'#f2f7fbbf':i%8?'#a78f8f90':'#ffc17c';
        ctx.fillRect(x,y,2+i%3,2+i%2);
      }
    }
    if(G.weather.key==='aurora'){
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(let k=0;k<3;k++){
        ctx.strokeStyle=k%2?'#b783ff24':'#82ffe02a';ctx.lineWidth=20+k*5;ctx.beginPath();
        for(let x=0;x<=width;x+=12)ctx.lineTo(x,height*.2+k*12+Math.sin(x*.008+t*.3+k)*25);
        ctx.stroke();
      }
      ctx.restore();
    }
    if(G.thunder){
      const s=G.thunder,x=s.x*tile-left,y=s.y*tile-top,r=tile*(.45+(1-s.until+G.worldTime)*.4);
      ctx.strokeStyle=Math.floor(t*12)%2?'#fff':'#ffffaf';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
    }
    if(G.lastFlash>G.clock){ctx.fillStyle='#fff9d2a3';ctx.fillRect(0,0,width,height);}
  };
})();
