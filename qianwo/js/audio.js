(() => {
  'use strict';
  let context;
  let effects;
  let music;
  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio();
      effects = context.createGain();
      music = context.createGain();
      effects.connect(context.destination);
      music.connect(context.destination);
      audio.volume();
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  }
  function note({ hz, to = hz, duration = .12, type = 'sine', volume = .1, delay = 0, pan = 0 }, channel = effects) {
    if (!context || context.state !== 'running') return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + Math.min(.025, duration / 3));
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope);
    if (pan && context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = G.clamp(pan, -1, 1);
      envelope.connect(stereo);
      stereo.connect(channel);
    } else envelope.connect(channel);
    oscillator.start(start);
    oscillator.stop(start + duration + .012);
  }
  const audio = G.audio = {
    effect(name, gain = 1) {
      for (const tone of G.data.sounds[name] || []) note(gain === 1 ? tone : { ...tone, volume: (tone.volume ?? .1) * gain });
    },
    playMusic(tone) { note(tone, music); },
    unlock,
    get active() { return context?.state === 'running'; },
    volume() {
      if (!context) return;
      effects.gain.value = G.settings.sfx ?? .65;
      music.gain.value = G.settings.music ?? .5;
    }
  };
  function pause() {
    if(context&&context.state!=='closed')context.suspend().catch(()=>{});
  }
  function resume() {
    if(context&&!document.hidden&&context.state!=='closed')context.resume().catch(()=>{});
  }
  document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',resume);
  document.addEventListener('pointerdown', unlock, { capture: true });
  document.addEventListener('keydown', unlock, { capture: true });
})();
