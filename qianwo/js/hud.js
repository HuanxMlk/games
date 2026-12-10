(() => {
  'use strict';
  const hud = document.getElementById('hud');
  hud.innerHTML = '<div id="player-status"><div id="hearts"></div><div id="carry"></div><div id="objective"></div></div>';
  const hearts = document.getElementById('hearts');
  const carry = document.getElementById('carry');
  const objective = document.getElementById('objective');
  G.hud = { root: hud, objective };
  let previous = '';
  G.on('frame', () => {
    const actor = G.player;
    const value = [actor.hp, actor.maxHp, actor.carry.join(), actor.capacity,actor.abilities.tidewalk?Math.ceil(actor.tidewalkLeft??6):''].join('/');
    if (previous === value) return;
    previous = value;
    hearts.textContent = '♥'.repeat(Math.ceil(actor.hp)) + '♡'.repeat(actor.maxHp - Math.ceil(actor.hp));
    hearts.setAttribute('aria-label', `生命 ${actor.hp}/${actor.maxHp}`);
    if(actor.abilities.tidewalk){
      const wave=document.createElement('span');
      wave.className='tidewalk-meter';
      const seconds=G.clamp(actor.tidewalkLeft??6,0,6);
      wave.style.setProperty('--recharge',seconds/6*360+'deg');
      wave.setAttribute('aria-label','潮行 '+Math.ceil(seconds)+' 秒');
      wave.textContent='≈';
      hearts.append(wave);
    }
    carry.textContent = `背负 ${actor.carry.length}/${actor.capacity}${actor.carry.length ? " · " + actor.carry.map(G.items.name).join(" ") : ""}`;
  });
})();

(() => {
  'use strict';
  const tide = G.tide;
  const D = G.data.tide;
  const box = document.createElement('section');
  box.id = 'tide-hud';
  box.innerHTML = '<button id="tide-toggle" aria-label="三日预报" aria-expanded="false"><canvas width="440" height="68"></canvas></button><span id="tide-warning"></span><div id="forecast" hidden></div>';
  G.hud.root.append(box);
  const button = box.querySelector('button');
  const context = box.querySelector('canvas').getContext('2d');
  const warning = document.getElementById('tide-warning');
  const forecast = document.getElementById('forecast');

  function forecastRows() {
    forecast.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const p = tide.prediction(tide.day + i);
      const row = document.createElement('div');
      row.textContent = `${D.phases[p.phase]} 第 ${p.day} 日 · ${p.low} 至 ${p.high} 层`;
      const special=G.specialNights?.forecast(p.day);
      if(special){
        const icon=document.createElement('span');
        icon.textContent=G.data.nights[special].icon;
        icon.setAttribute('aria-label',G.data.nights[special].name);
        icon.className='night-icon';
        row.insertBefore(icon,row.firstChild);
      }
      forecast.append(row);
    }
  }
  function close() {
    forecast.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  const toggle = () => {
    if (tide.waitUntil !== null) { tide.stopWait('已停下'); return; }
    if (!forecast.hidden) { close(); return; }
    forecastRows();
    forecast.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    G.emit('forecast');
  };
  button.addEventListener('click', toggle);
  G.on('openForecast', toggle);
  G.on('tap', close);
  const showForecast=()=>{if(!forecast.hidden)forecastRows();};
  G.on('dawn',showForecast);
  G.on('nightForecast',showForecast);

  let next = 0;
  G.on('frame', (dt) => {
    next -= dt;
    if (next > 0) return;
    next = .10;
    const p = tide.prediction();
    const h = G.player.h;
    const danger = G.echoes?.dangerCount || 0;
    const special=G.specialNights?.active;
    const until=D.riseAt-tide.t;
    const countdown=until<=0?'':until>=60?G.data.objective.fogCountdown(Math.ceil(until/60),'分'):
      G.data.objective.fogCountdown(Math.min(59,Math.ceil(until)),'秒');
    // 人在雾里时说实话：外海雾催上岸，困雾说它不跟着潮退（§32.4.4）。
    const {gx, gy} = G.player;
    const i = G.terrain.index(gx, gy);
    const foggy = !G.player.dead && tide.wet(gx, gy);
    const pooled = foggy && !tide.connected[i];
    const O = G.data.objective;
    warning.textContent = tide.waitUntil !== null ? (G.tide.waitLabel || '等潮中… 点任意处停下') :
      foggy ? (pooled ? O.inPool : O.inFog) :
      `今夜 ${p.high} 层 · 你在 ${Math.round(h)} 层${countdown}${danger ? ' · ' + danger + ' 个我会被带走' : ''}${special?' · '+G.data.nights[special].name:''}`;
    warning.dataset.danger = foggy ? 'fog' : h < p.high ? 'wet' : h === p.high ? 'edge' : 'safe';
    context.clearRect(0, 0, 440, 68);
    context.strokeStyle = '#7695a265';
    context.lineWidth = 1;
    for (const y of [18, 34, 50]) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(440, y);
      context.stroke();
    }
    const ordinate = level => 56 - (level-p.low) * 45 / Math.max(1,p.high-p.low);
    context.beginPath();
    for (let t = 0; t <= D.length; t += 4) context.lineTo(t / D.length * 440, ordinate(tide.at(t)));
    context.strokeStyle = '#beaee7';
    context.lineWidth = 3;
    context.stroke();
    const x = tide.t / D.length * 440;
    context.beginPath();
    context.moveTo(x, 4);
    context.lineTo(x, 64);
    context.strokeStyle = '#fff4d7';
    context.lineWidth = 2;
    context.stroke();
    G.render.ellipse(context, x, ordinate(tide.level), 4, 4, '#fff4d7');
  });
})();
