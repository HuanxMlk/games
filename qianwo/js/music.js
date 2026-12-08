(() => {
  'use strict';
  const scale=[0,2,4,7,9];
  const octave=degree=>Math.floor(degree/scale.length)*12+scale[((degree%scale.length)+scale.length)%scale.length];
  const hz=(pitch)=>440*2**((pitch-69)/12);
  const parts=new Map();
  let beat=0;
  let until=0;
  let intro;
  const timbres=[
    {type:'triangle',duration:.26,gain:.048},
    {type:'sine',duration:.44,gain:.056},
    {type:'triangle',duration:.17,gain:.053},
    {type:'sine',duration:.62,gain:.045}
  ];
  function phrase(actor){
    if(parts.has(actor.id))return parts.get(actor.id);
    let signature=G.seed+actor.day*137;
    for(const glyph of actor.name)signature=Math.imul(signature^glyph.codePointAt(0),16777619);
    const random=G.random(signature);
    const notes=Array.from({length:16},(_,i)=>i%4===3&&random()<.55?null:Math.floor(random()*9)-2);
    const result={notes,timbre:timbres[(signature>>>0)%timbres.length]};
    parts.set(actor.id,result);
    return result;
  }
  function voice(actor,root,voices,reverse=false){
    const motif=phrase(actor);
    const position=G.camera.screen(actor.x,actor.y,actor.h);
    const range=Math.hypot(actor.x-G.camera.x,actor.y-G.camera.y);
    const gain=G.clamp(1-range/49,0,1)*motif.timbre.gain/Math.sqrt(Math.max(1,voices*.64));
    const index=reverse?15-beat%16:beat%16;
    const pitch=motif.notes[index];
    if(pitch===null||gain<.002)return;
    const frequency=hz(root+octave(pitch));
    G.audio.playMusic({hz:frequency,to:frequency*(motif.timbre.type==='triangle'?.997:1),duration:motif.timbre.duration,
      type:motif.timbre.type,volume:gain,pan:G.clamp((position.x/G.camera.w-.5)*2,-.86,.86)});
  }
  function play(){
    const tide=G.tide;
    const night=tide.darkness>.32;
    const scene=G.boss.fight?.phase;
    const special=G.specialNights.active;
    const base=scene?46:night?42:50;
    const root=base+Math.round(Math.max(-3,-tide.level)*.4);
    const picking=[0,4,8,6,4,1,7,4,0,4,9,7,6,4,2,1];
    if(beat%4===0){
      const frequency=hz(root-12);
      G.audio.playMusic({hz:frequency,to:frequency*.997,type:'sine',duration:night?1.6:1.3,volume:scene?.105:.075});
      G.audio.playMusic({hz:hz(root+7),type:'sine',duration:1.12,volume:.032});
    }
    if(!night||scene)G.audio.playMusic({hz:hz(root+12+octave(picking[beat%16])),type:'triangle',duration:.41,volume:.045});
    if(night||scene){
      const frequency=special==='hunt'?2:Math.max(1,5-Math.floor(G.beasts.list.length/4));
      if(beat%frequency===0)G.audio.playMusic({hz:71,to:42,type:'sine',duration:.17,volume:scene?.13:.072});
    }
    const voices=G.echoes.list.filter(actor=>!['lost','shattered'].includes(actor.state));
    for(const actor of voices){
      if(intro?.id!==actor.id||intro.until<=performance.now())voice(actor,root+12,voices.length,scene===1);
    }
    if(special==='firefly'&&beat%3===0){
      G.audio.playMusic({hz:hz(root+36+octave(picking[beat%16])),duration:.42,volume:.032});
    }
    beat++;
  }
  G.on('frame',dt=>{
    if(!G.audio.active||document.hidden||G.paused||G.cinema?.active||!G.settings.music)return;
    until-=dt;
    if(until>0)return;
    until=G.boss.active?.24:G.tide.darkness>.32?.43:.36;
    play();
  });
  G.on('world',()=>{parts.clear();beat=0;until=0;intro=undefined;});
  G.on('echoLost',actor=>{
    const motif=phrase(actor);
    for(let i=0;i<4;i++){
      const pitch=motif.notes[i];
      if(pitch===null)continue;
      G.audio.playMusic({hz:hz(59+octave(pitch)),duration:.45,type:motif.timbre.type,volume:.048,delay:i*.13});
    }
  });
  G.on('echoChanged',()=>{
    for(const id of parts.keys())if(!G.echoes.list.some(actor=>actor.id===id))parts.delete(id);
  });
  function chord(voices=G.echoes.list) {
    for(const [i,actor] of voices.entries()){
      const motif=phrase(actor);
      G.audio.playMusic({hz:hz(58+octave(motif.notes.find(pitch=>pitch!==null))+12*(i%2)),
        type:motif.timbre.type,duration:.5,volume:.075/Math.sqrt(voices.length)});
    }
  }
  function introduce(actor) {
    const motif=phrase(actor);
    intro={id:actor.id,until:performance.now()+2150};
    for(const [i,pitch] of motif.notes.entries()){
      if(pitch===null)continue;
      G.audio.playMusic({hz:hz(62+octave(pitch)),duration:motif.timbre.duration,
        type:motif.timbre.type,volume:.07,delay:i*.12});
    }
  }
  function wake() {
    for (const [i, pitch] of [62, 66, 71, 74].entries()) {
      G.audio.playMusic({ hz: hz(pitch), type: 'triangle', duration: .52, volume: .04, delay: i * .12 });
    }
    until = .3;
  }
  G.music={chord,introduce,wake};
  G.on('trialOpened',()=>chord());
  G.on('dusk',()=>G.audio.effect('tideRise'));
  G.on('arrive',(actor)=>{
    if(actor!==G.player)return;
    if(actor.carry.length>=actor.capacity)G.audio.effect('packedStep');
    else if(G.tide.wet(actor.gx,actor.gy,actor.h))G.audio.effect('wetStep');
    else G.audio.effect('step');
  });
  G.on('readMemory',()=>G.audio.effect('takeMemory'));
})();
