(() => {
  let ctx,master,noise;
  const key='blockwilds.audio.muted';
  const cues={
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
      ctx=new Audio();master=ctx.createGain();G.audio.updateVolume();master.connect(ctx.destination);
      noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.25),ctx.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }catch{ctx=null;}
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
    updateVolume(){if(master)master.gain.value=this.muted?0:.4*G.settings.sound/70;},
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
  window.addEventListener('click',activate,{capture:true,once:true});
  const activateTouch=event=>{if(event.type==='touchend'||event.pointerType==='touch')activate();};
  window.addEventListener('pointerup',activateTouch,true);
  window.addEventListener('touchend',activateTouch,true);
})();
