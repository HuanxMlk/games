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
    const value = [actor.hp, actor.maxHp, actor.carry.join(), actor.capacity].join('/');
    if (previous === value) return;
    previous = value;
    hearts.textContent = '♥'.repeat(Math.ceil(actor.hp)) + '♡'.repeat(actor.maxHp - Math.ceil(actor.hp));
    hearts.setAttribute('aria-label', `生命 ${actor.hp}/${actor.maxHp}`);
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
      forecast.append(row);
    }
    const wait = document.createElement('div');
    wait.className = 'forecast-actions';
    for (const [label, time] of [['等退潮', D.lowAt], ['等黄昏', D.riseAt], ['等黎明', 0]]) {
      const choice = document.createElement('button');
      choice.textContent = label;
      choice.addEventListener('click', () => {
        if (tide.wait(time)) close();
        else G.say('现在不能等潮');
      });
      wait.append(choice);
    }
    forecast.append(wait);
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
  G.on('dawn', () => { if (!forecast.hidden) forecastRows(); });

  let next = 0;
  G.on('frame', (dt) => {
    next -= dt;
    if (next > 0) return;
    next = .10;
    const p = tide.prediction();
    const h = G.player.h;
    const danger = G.echoes?.dangerCount || 0;
    warning.textContent = tide.waitUntil !== null ? '等潮 ×10 · 点此停下' :
      `今夜 ${p.high} 层 · 你在 ${Math.round(h)} 层${danger ? ' · ' + danger + ' 个我会被带走' : ''}`;
    warning.dataset.danger = h < p.high ? 'wet' : h === p.high ? 'edge' : 'safe';
    context.clearRect(0, 0, 440, 68);
    context.strokeStyle = '#7695a265';
    context.lineWidth = 1;
    for (const y of [18, 34, 50]) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(440, y);
      context.stroke();
    }
    const ordinate = level => 56 - (level-p.low) * 45 / (p.high-p.low);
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
