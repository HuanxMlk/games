(() => {
  let ctx,master,noise,ambient,ambientGain,ambientFilter,ambientKey;
  const key='blockwilds.audio.muted';
  const cues={
    oar:[[[645,240,.22,.06,'sine']],.22,390,.16],
    sail:[[[133,155,.26,.06,'triangle']],.28,630,.07],
    board:[[[245,130,.14,.15,'triangle'],[130,83,.15,.08,'sine',.04]]],
    bobber:[[[570,260,.12,.11,'sine']],.16,355,.16],
    fishCatch:[[[288,570,.14,.14,'triangle'],[568,1100,.22,.12,'sine',.11]],.25,850,.13],
    fishHit:[[[440,750,.11,.12,'sine']]],
    fishMiss:[[[200,110,.2,.12,'triangle']]],
    hoe:[[[120,49,.13,.09,'triangle']],.19,540,.15],
    sheep:[[[177,152,.15,.08,'triangle'],[200,150,.16,.08,'triangle',.10]]],
    bird:[[[410,377,.09,.07,'sine'],[402,280,.11,.06,'triangle',.06]]],
    rabbit:[[[176,92,.1,.07,'sine']],.05,660,.04],
    bees:[[[180,190,.38,.06,'sawtooth']]],
    npc_ige:[[[240,310,.055,.045,'square']]],
    npc_lin:[[[351,380,.055,.043,'triangle']]],
    npc_yue:[[[145,191,.06,.05,'square']]],
    npc_tai:[[[275,241,.06,.04,'triangle']]],
    npc_rin:[[[416,433,.045,.05,'sine']]],
    coin:[[[932,1137,.09,.12,'sine'],[1398,1250,.14,.09,'triangle',.065]]],
    arrowHit:[[[171,75,.105,.1,'triangle']],.08,460,.1],
    castFrost:[[[1004,720,.18,.075,'triangle'],[1476,1104,.21,.07,'sine',.045]],.17,2200,.11],
    castEmber:[[[270,91,.28,.21,'triangle']],.25,460,.14],
    bossAwake:[[[65,62,.7,.17,'triangle'],[98,95,.72,.14,'triangle'],[147,131,.6,.10,'sine',.12]]],
    pillar:[[[330,330,.46,.13,'sine'],[415,440,.51,.085,'sine',.04],[493,494,.27,.09,'triangle',.12]]],
    altar:[[[130,261,.8,.16,'sine'],[392,392,.62,.085,'triangle',.18],[523,523,.5,.09,'sine',.26]]],
    achievement:[[[392,392,.14,.14,'sine'],[494,494,.14,.12,'sine',.12],[587,587,.16,.11,'sine',.24],[784,784,.26,.13,'triangle',.36]]],
    tip:[[[450,680,.09,.055,'sine']],.14,980,.10],
    meteor:[[[900,80,.5,.13,'triangle']],.3,930,.125],
    wallWood:[[[156,65,.17,.13,'triangle']],.14,480,.15],
    wallStone:[[[94,39,.22,.17,'sine']],.22,230,.12],
    geyser:[[[195,115,.32,.19,'triangle']],.25,720,.2],
    roll:[[[140,70,.13,.07,'triangle']],.16,600,.1],
    guard:[[[270,155,.09,.08,'triangle']]],
    parry:[[[880,1130,.16,.14,'sine'],[1320,1130,.26,.09,'sine',.065]]],
    windup:[[[80,105,.24,.12,'triangle']]],
    draw:[[[270,350,.42,.06,'triangle']],.11,480,.06],
    shoot:[[[360,110,.12,.08,'triangle']],.12,1040,.08],
    cast:[[[480,920,.16,.09,'sine'],[660,1250,.2,.08,'triangle',.04]]],
    blast:[[[97,35,.38,.24,'sine']],.28,240,.22],
    water:[[[320,180,.13,.09,'sine']],.15,640,.14],
    harvest:[[[460,780,.12,.10,'sine']]],
    bite:[[[250,120,.16,.17,'sine']],.16,470,.18],
    thunder:[[[77,30,.9,.26,'sine']],.24,310,.22],
    heartbeat:[[[66,44,.27,.18,'sine'],[65,41,.34,.16,'sine',.35]]],
    alarm:[[[590,430,.38,.16,'triangle'],[590,410,.5,.11,'sine',.24]]],
    hit:[[[105,64,.075,.13,'triangle']],.09,450,.16],
    break:[[[135,56,.14,.17,'triangle']],.18,760,.24],
    place:[[[118,47,.13,.46,'sine']],.054,280,.07],
    pickup:[[[470,910,.11,.24,'sine']]],
    craft:[[[392,392,.19,.19,'triangle'],[587,659,.26,.14,'sine',.06]]],
    hurt:[[[210,69,.24,.25,'triangle']],.11,520,.12],
    mob:[[[163,45,.28,.22,'triangle']],.15,330,.15],
    dusk:[[[109,68,.85,.26,'sine'],[165,111,.63,.10,'sine',.13]]],
    goal:[[[784,784,.23,.22,'sine'],[1175,1175,.22,.13,'sine',.085]]]
  };
  function activate(){
    if(ctx){if(ctx.state==='suspended')ctx.resume().catch(()=>{});return;}
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try{
      ctx=new Audio();G.music.init(ctx);master=ctx.createGain();G.audio.updateVolume();master.connect(ctx.destination);
      noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.25),ctx.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }catch{ctx=null;}
  }
  function ambience(){
    if(!ctx||ctx.state!=='running'||document.hidden)return;
    const key=G.titleMode?'':G.WEATHER[G.weather?.key]?.rain?'rain':
      ['snow','blizzard'].includes(G.weather?.key)?'snow':G.currentRegion==='ash'?'lava':G.player?.boat?'sea':'';
    if(key===ambientKey)return;
    ambientKey=key;
    const now=ctx.currentTime;
    if(ambient){
      const previous=ambient,filter=ambientFilter,gain=ambientGain;
      gain.gain.setTargetAtTime(.0001,now,.18);previous.stop(now+.9);
      previous.onended=()=>{previous.disconnect();filter.disconnect();gain.disconnect();};
    }
    ambient=null;
    if(!key)return;
    ambient=ctx.createBufferSource();ambientFilter=ctx.createBiquadFilter();ambientGain=ctx.createGain();
    ambient.buffer=noise;ambient.loop=true;
    ambientFilter.type=key==='rain'?'highpass':'lowpass';
    ambientFilter.frequency.value=({rain:730,snow:510,lava:130,sea:270})[key];
    ambientGain.gain.value=.0001;ambientGain.gain.setTargetAtTime(key==='rain'?.046:.061,now,.45);
    ambient.connect(ambientFilter);ambientFilter.connect(ambientGain);ambientGain.connect(master);ambient.start(now);
  }
  function envelope(source,start,dur,volume){
    const gain=ctx.createGain();gain.gain.setValueAtTime(.001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+.008);
    gain.gain.exponentialRampToValueAtTime(.001,start+dur);
    source.connect(gain);gain.connect(master);
    return gain;
  }
  G.audio={
    muted:false,
    init(){this.muted=G.storage.get(key)==='1';},
    toggle(){this.muted=!this.muted;G.storage.set(key,this.muted?'1':'0');this.updateVolume();},
    updateVolume(){if(master)master.gain.value=this.muted?0:.4*G.settings.sound/70;G.music.volume();},
    get state(){return ctx?.state??null;},
    step:ambience,
    play(name){
      if(!ctx||ctx.state!=='running'||this.muted||!cues[name])return;
      const [tones,noiseTime,cutoff,volume]=cues[name],now=ctx.currentTime;
      for(const [from,to,dur,gain,type,offset=0] of tones){
        const start=now+offset,o=ctx.createOscillator();o.type=type;
        o.frequency.setValueAtTime(from,start);o.frequency.exponentialRampToValueAtTime(to,start+dur);
        const env=envelope(o,start,dur,gain);o.onended=()=>{o.disconnect();env.disconnect();};
        o.start(start);o.stop(start+dur);
      }
      if(noiseTime){
        const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
        source.buffer=noise;filter.frequency.value=cutoff;source.connect(filter);
        const env=envelope(filter,now,noiseTime,volume);
        source.onended=()=>{source.disconnect();filter.disconnect();env.disconnect();};
        source.start(now);source.stop(now+noiseTime);
      }
    }
  };
  document.addEventListener('visibilitychange',()=>{
    if(!ctx)return;
    const action=document.hidden?ctx.suspend():ctx.resume();
    action.catch(()=>{});
  });
  window.addEventListener('click',activate,{capture:true,once:true});
  const activateTouch=event=>{if(event.type==='touchend'||event.pointerType==='touch')activate();};
  window.addEventListener('pointerup',activateTouch,true);
  window.addEventListener('touchend',activateTouch,true);
})();
