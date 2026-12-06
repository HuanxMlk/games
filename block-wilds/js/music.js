(() => {
  const major=[0,2,4,5,7,9,11],minor=[0,2,3,5,7,8,10],pent=[0,2,4,7,9],aeolian=[0,2,3,5,7,8,11];
  const tracks={
    main_day:[76,48,pent,[[0,4,7],[9,12,16],[5,9,12],[7,11,14]],'triangle',.54,'shaker'],
    main_night:[60,45,minor,[[0,3,7],[8,12,15],[5,8,12],[7,11,14]],'sine',.24,''],
    reef:[96,53,pent,[[0,4,7],[9,12,16],[5,9,12],[7,11,14]],'triangle',.66,'drum'],
    marsh:[64,50,[0,2,3,5,7,9,10],[[0,3,7],[-2,2,5],[0,3,7],[7,10,14]],'sawtooth',.38,'water'],
    frost:[70,52,minor,[[0,3,7],[8,12,15],[3,7,10],[10,14,17]],'sine',.49,'wind'],
    ash:[88,52,[0,1,3,5,7,8,10],[[0,3,7],[1,5,8],[0,3,7],[-2,2,5]],'square',.48,'drum'],
    cavern:[52,36,[0,1,4,6,7,10],[[0],[0],[0],[0]],'sine',.18,'water'],
    sea:[84,55,major,[[0,4,7],[9,12,16],[5,9,12],[7,11,14]],'sawtooth',.55,'wind'],
    boss:[132,48,minor,[[0,3,7],[8,12,15],[10,14,17],[0,3,7]],'triangle',.74,'drum'],
    tide:[120,48,aeolian,[[0,3,7],[8,12,15],[5,8,12],[7,11,14]],'sine',.52,'pulse'],
    ending:[72,48,major,[[0,4,7],[7,11,14],[9,12,16],[5,9,12],[0,4,7],[7,11,14],[5,9,12],[0,4,7]],'triangle',.68,''],
    title:[70,48,pent,[[0,4,7],[9,12,16],[5,9,12],[7,11,14]],'triangle',.33,'']
  };
  let audio,master,reverb,noise;
  let current,previous,voices=0,volume=-1;
  const rand=n=>((Math.imul(n^(n>>>16),0x45d9f3b)>>>0)%10007)/10007;
  const hz=n=>440*2**((n-69)/12);
  const layers=()=>[current,previous].filter(Boolean);
  function scene(){
    if(G.endingScene)return 'ending';
    if(G.titleMode)return 'title';
    if(G.raid||G.activeBoss?.key==='abyss_eye')return 'tide';
    if(G.activeBoss)return 'boss';
    if(G.player?.boat||G.voyage)return 'sea';
    if(G.currentRegion==='main')return G.isNight()?'main_night':'main_day';
    return G.currentRegion in tracks?G.currentRegion:'main_day';
  }
  function release(layer){
    layer.gain.disconnect();layer.filter.disconnect();
  }
  function change(key,now){
    if(previous)release(previous);
    previous=current;
    if(previous){
      const gain=previous.gain.gain;
      if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
      else{const level=gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(level,now);}
      gain.linearRampToValueAtTime(0,now+3);previous.end=now+3;
    }
    const gain=audio.createGain(),filter=audio.createBiquadFilter();
    filter.frequency.value=key==='marsh'?430:key==='ash'?550:key==='sea'?1100:4200;
    filter.connect(gain);gain.connect(master);gain.connect(reverb);
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(1,now+3);
    current={key,gain,filter,step:0,at:now+.03,seed:Object.keys(tracks).indexOf(key)*409+211};
  }
  function note(layer,time,dur,pitch,gain,wave='sine',detune=0,slide=null){
    if(voices>=12)return;
    const n=pitch===null?audio.createBufferSource():audio.createOscillator(),env=audio.createGain();
    if(pitch===null)n.buffer=noise;
    else{
      n.type=wave;n.detune.value=detune;n.frequency.setValueAtTime(hz(pitch),time);
      if(slide!==null)n.frequency.exponentialRampToValueAtTime(hz(slide),time+dur);
    }
    env.gain.setValueAtTime(.0001,time);
    env.gain.exponentialRampToValueAtTime(gain,time+Math.min(.035,dur*.28));
    env.gain.exponentialRampToValueAtTime(.0001,time+dur);
    n.connect(env);env.connect(layer.filter);
    voices++;
    n.onended=()=>{voices--;n.disconnect();env.disconnect();};
    n.start(time);n.stop(time+dur);
  }
  function sequence(l,step,time,beat){
    const [,,scale,chords,wave,density,perc]=tracks[l.key];
    let root=tracks[l.key][1],phase=step%8;
    if(l.key==='main_night'&&G.bloodMoon)root--;
    if(l.key==='boss')root+=({reef:5,marsh:2,frost:4,ash:4,cavern:-5}[G.currentRegion]??0);
    const chord=chords[Math.floor(step/32)%chords.length],roll=rand(l.seed+step*101+Math.floor(step/8)*139);
    const urgent=['boss','tide','ash'].includes(l.key);
    if(phase===0){
      for(const tone of chord)note(l,time,beat*3.5,root+tone,.025,l.key==='ending'?'triangle':'sine',tone%3*2-2);
      if(l.key==='tide')note(l,time,beat*3.2,root+chord[0],.02,'sine',-8);
    }
    if(phase%4===0||urgent&&phase%2===0)note(l,time,beat*(urgent?.44:1.1),root+chord[0]-12,.065,urgent?'triangle':'sine');
    if(roll<density){
      const offsets=phase%2?scale:chord,tone=offsets[Math.floor(rand(l.seed+step*397+421)*offsets.length)];
      const pitch=root+tone+(l.key==='frost'||l.key==='cavern'?24:12);
      note(l,time,beat*(l.key==='reef'?.34:l.key==='ending'?.94:.62),pitch,urgent?.074:.057,wave);
      if(l.key==='sea'&&phase%2===0)note(l,time,beat*.54,pitch,.036,wave,9);
    }
    if(perc==='shaker'&&phase%2===1)note(l,time,.065,null,.014);
    if(perc==='wind'&&phase===0)note(l,time,.24,null,.027);
    if(perc==='water'&&roll<.15)note(l,time,.22,root+32,.053,'sine',0,root+29);
    if(perc==='drum'&&(phase===0||phase===4||phase===6))note(l,time,.18,42,.083,'sine',0,29);
    if((perc==='pulse'||l.key==='main_night'&&G.bloodMoon)&&(phase===0||phase===1))note(l,time,.19,36,.071,'sine',0,27);
  }
  G.music={
    init(ctx){
      audio=ctx;master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
      reverb=ctx.createConvolver();
      const length=Math.round(ctx.sampleRate*2),buffer=ctx.createBuffer(2,length,ctx.sampleRate);
      for(let c=0;c<2;c++){
        const data=buffer.getChannelData(c);
        for(let i=0;i<length;i++)data[i]=(rand(i*123+c*1411)-.5)*Math.exp(-6*i/length);
      }
      reverb.buffer=buffer;
      const wet=ctx.createGain();wet.gain.value=.18;reverb.connect(wet);wet.connect(master);
      const size=Math.round(ctx.sampleRate*.28);
      noise=ctx.createBuffer(1,size,ctx.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<size;i++)samples[i]=rand(i*131+42)*2-1;
    },
    volume(){
      if(!master)return;
      const level=G.audio.muted?0:G.settings.music/100*.7;
      if(level!==volume){volume=level;master.gain.setTargetAtTime(volume,audio.currentTime,.03);}
    },
    step(){
      if(!audio||audio.state!=='running'||document.hidden)return;
      this.volume();
      const key=scene(),now=audio.currentTime;
      if(current?.key!==key)change(key,now);
      if(previous?.end<=now){release(previous);previous=null;}
      for(const l of layers()){
        if(l.at<now-.5)l.at=now+.03;
        const bpm=l.key==='tide'&&G.activeBoss?.eyeStage===2?140:tracks[l.key][0],beat=60/bpm;
        while(l.at<now+.12&&l.at<(l.end??Infinity)){
          if(volume>0)sequence(l,l.step,l.at,beat);
          l.at+=beat/2;l.step++;
        }
      }
    },
    get key(){return current?.key??null;},
    get previous(){return previous?.key??null;},
    get voices(){return voices;},
    get volumeLevel(){return volume;},
    keys:Object.freeze(Object.keys(tracks))
  };
})();
