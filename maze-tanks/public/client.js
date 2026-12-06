/* 迷宫坦克 Maze Tanks —— 客户端：界面、渲染、音效、本地对战、联机 */
(() => {
  'use strict';
  const E = window.TankEngine, C = E.C, COLORS = E.COLORS;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const canvas = $('#game'), ctx = canvas.getContext('2d');
  const STEP = 1 / 60;
  const W_LABEL = { shotgun: '散弹', laser: '激光', missile: '导弹' };
  const PU_COLOR = { shotgun: '#e67e22', laser: '#e5304a', shield: '#2e86de', missile: '#8e44ad' };
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  let mode = 'demo'; // demo | local | online
  let dpr = 1, cw = 0, ch = 0;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = innerWidth; ch = innerHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  }
  addEventListener('resize', resize);
  resize();

  const store = {
    get(k, d) { try { const v = localStorage.getItem('mt_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('mt_' + k, JSON.stringify(v)); } catch { } },
  };

  // ============================================================ 音效
  const Sound = {
    ac: null, noiseBuf: null, muted: store.get('muted', false),
    init() {
      if (!this.ac) {
        try {
          this.ac = new (window.AudioContext || window.webkitAudioContext)();
          const len = this.ac.sampleRate;
          this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
          const d = this.noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        } catch { this.ac = null; }
      }
      if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    },
    tone(freq, dur, type, vol, slide, delay = 0) {
      if (this.muted || !this.ac) return;
      const c = this.ac, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, vol, freq) {
      if (this.muted || !this.ac) return;
      const c = this.ac, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t);
      f.frequency.exponentialRampToValueAtTime(80, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(c.destination); s.start(t); s.stop(t + dur);
    },
    play(k) {
      switch (k) {
        case 'fire': this.tone(620, 0.07, 'square', 0.035, 0.45); break;
        case 'shotgun': this.noise(0.22, 0.25, 3000); break;
        case 'missile': this.tone(160, 0.35, 'sawtooth', 0.05, 2.5); break;
        case 'laser': this.tone(1500, 0.4, 'sawtooth', 0.04, 0.15); this.tone(750, 0.4, 'square', 0.02, 0.15); break;
        case 'boom': this.noise(0.7, 0.45, 1100); this.tone(110, 0.45, 'sine', 0.25, 0.3); break;
        case 'pick': this.tone(660, 0.08, 'triangle', 0.07); this.tone(990, 0.12, 'triangle', 0.07, 0, 0.07); break;
        case 'sb': this.tone(420, 0.25, 'triangle', 0.09, 0.4); break;
        case 'point': [523, 659, 784].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.07, 0, i * 0.09)); break;
        case 'over': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.08, 0, i * 0.13)); break;
        case 'draw': this.tone(330, 0.3, 'triangle', 0.06, 0.6); break;
      }
    },
  };
  const muteBtn = $('#muteBtn');
  const syncMute = () => { muteBtn.textContent = Sound.muted ? '🔇' : '🔊'; };
  muteBtn.onclick = () => { Sound.init(); Sound.muted = !Sound.muted; store.set('muted', Sound.muted); syncMute(); muteBtn.blur(); };
  syncMute();
  addEventListener('pointerdown', () => Sound.init(), { once: false });

  // ============================================================ 特效
  const FX = {
    parts: [], beams: [], scorch: [], shake: 0,
    clear() { this.parts.length = 0; this.beams.length = 0; this.scorch.length = 0; this.shake = 0; },
    burst(x, y, colors, n, spd, life, size) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = spd * (0.2 + Math.random()), l = life * (0.5 + Math.random() * 0.5);
        this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, c: colors[i % colors.length], r: size * (0.5 + Math.random()) });
      }
    },
    boom(x, y, color) {
      this.burst(x, y, [color, '#ffd25a', '#ff7a2a', color, '#3a3a3a'], 50, 240, 0.9, 4);
      this.burst(x, y, ['rgba(70,70,70,.55)'], 12, 50, 1.5, 10);
      this.scorch.push({ x, y, r: 16 + Math.random() * 6 });
      this.shake = Math.max(this.shake, 9);
    },
    update(dt) {
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.life -= dt;
        if (p.life <= 0) { this.parts.splice(i, 1); continue; }
        const f = Math.pow(0.05, dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= f; p.vy *= f;
      }
      for (let i = this.beams.length - 1; i >= 0; i--) if ((this.beams[i].t -= dt) <= 0) this.beams.splice(i, 1);
      this.shake = Math.max(0, this.shake - dt * 30);
    },
  };

  // ============================================================ 渲染
  const shadeCache = {};
  function shade(hex, f) {
    const key = hex + f;
    if (shadeCache[key]) return shadeCache[key];
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return (shadeCache[key] = `rgb(${r | 0},${g | 0},${b | 0})`);
  }
  function rrect(x, y, w, h, r) {
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }

  function drawTank(t, color, label, time) {
    if (t.shield) {
      const pulse = 0.55 + Math.sin(time * 8) * 0.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, 21, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(90,190,255,${pulse * 0.25})`; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = `rgba(120,210,255,${pulse})`; ctx.stroke();
    }
    ctx.save();
    ctx.translate(t.x, t.y); ctx.rotate(t.a);
    // 阴影
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); rrect(-13, -12, 28, 27, 5); ctx.fill();
    // 履带
    ctx.fillStyle = '#26282f';
    ctx.beginPath(); rrect(-14, -14, 28, 7, 2.5); rrect(-14, 7, 28, 7, 2.5); ctx.fill();
    ctx.strokeStyle = '#4a4d57'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -11; i <= 11; i += 4.4) { ctx.moveTo(i, -13); ctx.lineTo(i, -8); ctx.moveTo(i, 8); ctx.lineTo(i, 13); }
    ctx.stroke();
    // 车身
    ctx.fillStyle = color; ctx.beginPath(); rrect(-12, -9, 24, 18, 4); ctx.fill();
    ctx.strokeStyle = shade(color, -0.35); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = shade(color, 0.25); ctx.beginPath(); rrect(-10, -7, 9, 14, 2); ctx.fill();
    // 炮管
    const w = t.weapon;
    if (w === 'shotgun') {
      ctx.fillStyle = '#3a3a40'; ctx.beginPath(); rrect(2, -4.5, 15, 9, 2); ctx.fill();
      ctx.fillStyle = PU_COLOR.shotgun; ctx.fillRect(14, -5, 4, 10);
    } else if (w === 'laser') {
      ctx.fillStyle = '#3a3a40'; ctx.fillRect(2, -1.8, 21, 3.6);
      ctx.fillStyle = PU_COLOR.laser; ctx.beginPath(); ctx.arc(23, 0, 2.6, 0, Math.PI * 2); ctx.fill();
    } else if (w === 'missile') {
      ctx.fillStyle = '#3a3a40'; ctx.beginPath(); rrect(2, -4, 17, 8, 3); ctx.fill();
      ctx.fillStyle = PU_COLOR.missile; ctx.beginPath(); ctx.moveTo(19, -4); ctx.lineTo(24, 0); ctx.lineTo(19, 4); ctx.fill();
    } else {
      ctx.fillStyle = '#33343a'; ctx.beginPath(); rrect(2, -2.6, 18, 5.2, 1.5); ctx.fill();
    }
    // 炮塔
    ctx.fillStyle = shade(color, -0.15); ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shade(color, -0.45); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    if (label) {
      ctx.font = 'bold 11px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(20,22,35,.82)'; ctx.beginPath(); rrect(t.x - tw / 2, t.y - 33, tw, 15, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(label, t.x, t.y - 25.5);
    }
  }

  function drawPowerup(u, time) {
    const bob = Math.sin(time * 3 + u.id) * 2, col = PU_COLOR[u.type];
    ctx.save(); ctx.translate(u.x, u.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); rrect(-12, -10, 26, 26, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); rrect(-13, -13, 26, 26, 6); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke();
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (u.type === 'shotgun') {
      for (const a of [-0.5, 0, 0.5]) { ctx.moveTo(-7, 0); ctx.lineTo(-7 + Math.cos(a) * 14, Math.sin(a) * 14); }
      ctx.stroke();
    } else if (u.type === 'laser') {
      ctx.moveTo(-8, 6); ctx.lineTo(-3, -6); ctx.lineTo(2, 5); ctx.lineTo(8, -7); ctx.stroke();
    } else if (u.type === 'shield') {
      ctx.moveTo(0, -8); ctx.lineTo(7, -5); ctx.lineTo(6, 3); ctx.lineTo(0, 8); ctx.lineTo(-6, 3); ctx.lineTo(-7, -5); ctx.closePath(); ctx.stroke();
    } else if (u.type === 'missile') {
      ctx.moveTo(-8, -3); ctx.lineTo(4, -3); ctx.lineTo(9, 0); ctx.lineTo(4, 3); ctx.lineTo(-8, 3); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(-10, -6); ctx.moveTo(-8, 3); ctx.lineTo(-10, 6); ctx.stroke();
    }
    ctx.restore();
  }

  let time = 0;
  function draw(view) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d1020'; ctx.fillRect(0, 0, cw, ch);
    if (!view || !view.world) return;
    const W = view.world, hudH = mode === 'demo' ? 0 : 52, pad = 16;
    const s = Math.min((cw - pad * 2) / (W.W + 16), (ch - hudH - pad * 2) / (W.H + 16));
    const ox = (cw - W.W * s) / 2, oy = hudH + (ch - hudH - W.H * s) / 2;
    const sx = FX.shake ? (Math.random() - 0.5) * FX.shake : 0, sy = FX.shake ? (Math.random() - 0.5) * FX.shake : 0;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + sx), dpr * (oy + sy));

    // 地面
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#ebe8de'; ctx.beginPath(); rrect(-10, -10, W.W + 20, W.H + 20, 12); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#e3dfd2';
    for (let r = 0; r < W.rows; r++) for (let c = 0; c < W.cols; c++) if ((r + c) & 1) ctx.fillRect(c * C.CELL, r * C.CELL, C.CELL, C.CELL);
    for (const sc of FX.scorch) {
      const g = ctx.createRadialGradient(sc.x, sc.y, 2, sc.x, sc.y, sc.r);
      g.addColorStop(0, 'rgba(40,35,30,.45)'); g.addColorStop(1, 'rgba(40,35,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2); ctx.fill();
    }
    // 墙
    ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath();
    for (const R of W.rects) rrect(R.x + 2, R.y + 3, R.w, R.h, 2);
    ctx.fill();
    ctx.fillStyle = '#2f3446'; ctx.beginPath();
    for (const R of W.rects) rrect(R.x, R.y, R.w, R.h, 2);
    ctx.fill();

    for (const u of view.powerups) drawPowerup(u, time);

    // 激光瞄准线（只给自己的坦克显示）
    for (const t of view.tanks) {
      if (!t.alive || t.weapon !== 'laser' || !view.mine.has(t.id)) continue;
      const pts = W.trace(t.x, t.y, t.a, 650, 1, 3);
      ctx.save(); ctx.setLineDash([6, 6]); ctx.lineDashOffset = -time * 30;
      ctx.strokeStyle = 'rgba(229,48,74,.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.restore();
    }

    // 子弹
    for (const b of view.bullets) {
      if (b.kind === 'm') {
        FX.parts.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 0.45, max: 0.45, c: 'rgba(120,120,120,.5)', r: 3 });
        ctx.fillStyle = COLORS[b.color] || '#555'; ctx.beginPath(); ctx.arc(b.x, b.y, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(b.x, b.y, 2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#1c1d22'; ctx.beginPath(); ctx.arc(b.x, b.y, b.kind === 'p' ? 2.6 : 3.6, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 坦克
    for (const t of view.tanks) if (t.alive) drawTank(t, COLORS[t.color] || '#888', view.labels[t.id], time);

    // 激光束
    for (const bm of FX.beams) {
      const a = bm.t / bm.max;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(bm.pts[0][0], bm.pts[0][1]); for (const p of bm.pts) ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = bm.c; ctx.globalAlpha = a * 0.45; ctx.lineWidth = 9; ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
    }
    // 粒子
    for (const p of FX.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ============================================================ HUD / 提示
  const hud = $('#hud'), bannerEl = $('#banner'), toastEl = $('#toast');
  let lastHud = '';
  function updateHud(view) {
    if (mode === 'demo' || !view) { hud.classList.add('hidden'); lastHud = ''; return; }
    hud.classList.remove('hidden');
    const tk = {};
    for (const t of view.tanks) tk[t.id] = t;
    let html = '';
    for (const p of view.players) {
      const t = tk[p.id], dead = !t || !t.alive, w = t && t.alive ? (t.weapon ? W_LABEL[t.weapon] : t.shield ? '护盾' : '') : '';
      html += `<div class="chip${dead ? ' dead' : ''}${view.mine.has(p.id) ? ' me' : ''}"><span class="dot" style="background:${COLORS[p.color]}"></span><span>${esc(p.name)}</span>${w ? `<span class="w">${w}</span>` : ''}<b>${p.score}</b></div>`;
    }
    if (view.winScore < 999) html += `<div class="chip goal">🏆 ${view.winScore} 分获胜</div>`;
    if (html !== lastHud) { hud.innerHTML = html; lastHud = html; }
  }
  let bannerTimer = 0;
  function banner(text, color) {
    bannerEl.textContent = text;
    bannerEl.style.color = color || '#fff';
    bannerEl.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => bannerEl.classList.remove('show'), 2000);
  }
  let toastTimer = 0;
  function toast(text) {
    toastEl.textContent = text; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  // ============================================================ 事件 → 音效 / 特效
  function handleEvents(ev, silent, players) {
    for (const e of ev) {
      switch (e.t) {
        case 'fire': if (!silent) Sound.play(e.k === 'b' ? 'fire' : e.k === 'p' ? 'shotgun' : 'missile'); break;
        case 'boom': FX.boom(e.x, e.y, COLORS[e.c] || '#888'); if (!silent) Sound.play('boom'); break;
        case 'laser': FX.beams.push({ pts: e.pts, c: COLORS[e.c] || '#f33', t: 0.5, max: 0.5 }); if (!silent) Sound.play('laser'); break;
        case 'pick': FX.burst(e.x, e.y, ['#fff', PU_COLOR[e.type]], 16, 130, 0.45, 2.5); if (!silent) Sound.play('pick'); break;
        case 'sb': FX.burst(e.x, e.y, ['#7fd8ff', '#fff'], 22, 170, 0.5, 2.5); if (!silent) Sound.play('sb'); break;
        case 'round': FX.clear(); break;
        case 'point': if (!silent) {
          const p = players.find(q => q.id === e.id);
          if (p) banner(`${p.name} 赢下本回合 +1`, COLORS[p.color]);
          Sound.play('point');
        } break;
        case 'draw': if (!silent) { banner('同归于尽，本回合平局'); Sound.play('draw'); } break;
        case 'over': if (!silent) { Sound.play('over'); setTimeout(() => showMatchOver(e.id), 700); } break;
      }
    }
  }

  // ============================================================ 键盘
  const MAPS = [
    { u: ['KeyW'], d: ['KeyS'], l: ['KeyA'], r: ['KeyD'], f: ['Space', 'KeyF', 'KeyQ'] },
    { u: ['ArrowUp'], d: ['ArrowDown'], l: ['ArrowLeft'], r: ['ArrowRight'], f: ['Enter', 'Slash', 'Numpad0', 'NumpadEnter'] },
    { u: ['KeyI'], d: ['KeyK'], l: ['KeyJ'], r: ['KeyL'], f: ['KeyU', 'KeyO'] },
  ];
  const MERGED = { u: [...MAPS[0].u, ...MAPS[1].u], d: [...MAPS[0].d, ...MAPS[1].d], l: [...MAPS[0].l, ...MAPS[1].l], r: [...MAPS[0].r, ...MAPS[1].r], f: [...MAPS[0].f, ...MAPS[1].f] };
  const keys = new Set();
  const isDown = list => list.some(k => keys.has(k));
  const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Slash', 'NumpadEnter']);

  addEventListener('keydown', e => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    Sound.init();
    if (e.code === 'Escape') { if (mode !== 'demo') togglePause(); return; }
    if (mode !== 'demo' && BLOCK.has(e.code)) e.preventDefault();
    const fresh = !keys.has(e.code);
    keys.add(e.code);
    if (!fresh || e.repeat) return;
    if (mode === 'local') Local.onKey(e.code);
    else if (mode === 'online') Net.onKey(e.code);
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (mode !== 'demo' && BLOCK.has(e.code)) e.preventDefault();
    if (mode === 'online') Net.sendInput();
  });
  addEventListener('blur', () => { keys.clear(); if (mode === 'online') Net.sendInput(); });

  // ============================================================ 视图（把游戏状态转成渲染数据）
  function gameView(g, mineIds, labels) {
    const pc = {};
    for (const p of g.players) pc[p.id] = p.color;
    return {
      world: g.world, players: g.players, winScore: g.opts.winScore, mine: mineIds, labels,
      tanks: g.tanks.map(t => ({ id: t.id, x: t.x, y: t.y, a: t.a, alive: t.alive, weapon: t.weapon, shield: t.shield > 0, color: pc[t.id] })),
      bullets: g.bullets.map(b => ({ id: b.id, x: b.x, y: b.y, kind: b.kind, color: pc[b.owner] })),
      powerups: g.powerups,
    };
  }

  // ============================================================ 背景演示
  const Demo = {
    g: null, acc: 0,
    start() {
      const g = new E.Game({ winScore: 1e9, powerups: true });
      ['hard', 'normal', 'hard', 'normal'].forEach((d, i) => g.addPlayer({ isBot: true, diff: d, name: 'demo' + i, color: [0, 1, 2, 3][i] }));
      g.startMatch(); this.g = g; this.acc = 0; FX.clear();
    },
    step(dt) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.g.update(STEP); this.acc -= STEP; handleEvents(this.g.takeEvents(), true, this.g.players); }
    },
    view() { return gameView(this.g, new Set(), {}); },
  };

  // ============================================================ 本地对战
  const Local = {
    g: null, acc: 0, humans: [], cfg: null, paused: false, mine: new Set(), labels: {},
    start(cfg) {
      this.cfg = cfg;
      const g = new E.Game({ winScore: cfg.winScore, powerups: cfg.powerups });
      this.humans = [];
      this.labels = {};
      for (let i = 0; i < cfg.humans; i++) {
        const p = g.addPlayer({ id: 'h' + i, name: cfg.humans === 1 ? '你' : '玩家' + (i + 1), color: i });
        this.humans.push(p);
        this.labels[p.id] = cfg.humans === 1 ? '你' : 'P' + (i + 1);
      }
      const names = E.BOT_NAMES.slice().sort(() => Math.random() - 0.5);
      const pool = ['easy', 'normal', 'hard', 'insane'];
      const DN = { easy: '简单', normal: '普通', hard: '困难', insane: '地狱' };
      for (let i = 0; i < cfg.bots; i++) {
        const d = cfg.diff === 'mixed' ? pool[(Math.random() * 4) | 0] : cfg.diff;
        g.addPlayer({ isBot: true, diff: d, name: `${names[i]}${cfg.diff === 'mixed' ? '·' + DN[d] : ''}` });
      }
      this.mine = new Set(this.humans.map(p => p.id));
      g.startMatch();
      this.g = g; this.acc = 0; this.paused = false;
      FX.clear();
      mode = 'local';
      enterPlay();
    },
    mapFor(i) { return this.humans.length === 1 ? MERGED : MAPS[i]; },
    onKey(code) {
      if (this.paused) return;
      this.humans.forEach((p, i) => { if (this.mapFor(i).f.includes(code)) p.fireQ = true; });
    },
    step(dt) {
      if (!this.g || this.paused) return;
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) {
        this.humans.forEach((p, i) => {
          const m = this.mapFor(i);
          p.input.u = isDown(m.u) ? 1 : 0; p.input.d = isDown(m.d) ? 1 : 0;
          p.input.l = isDown(m.l) ? 1 : 0; p.input.r = isDown(m.r) ? 1 : 0;
        });
        this.g.update(STEP);
        this.acc -= STEP;
        handleEvents(this.g.takeEvents(), false, this.g.players);
      }
    },
    view() { return this.g ? gameView(this.g, this.mine, this.labels) : null; },
  };

  // ============================================================ 联机
  const Net = {
    ws: null, myId: null, room: null, world: null, snaps: [], lastMask: -1, pendingJoin: null, info: null, listTimer: 0,
    get online() { return this.ws && this.ws.readyState === 1; },
    connect() {
      if (location.protocol === 'file:') { $('#fileNotice').classList.remove('hidden'); setStatus('需要通过服务器打开页面才能联机', 'err'); setOnlineEnabled(false); return; }
      if (this.ws && this.ws.readyState <= 1) return;
      setStatus('正在连接服务器…'); setOnlineEnabled(false);
      const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      this.ws = ws;
      ws.onopen = () => { setStatus('已连接服务器 ✓', 'ok'); setOnlineEnabled(true); this.send({ t: 'hello', name: nickName() }); this.send({ t: 'list' }); };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.onMsg(m); };
      ws.onclose = () => {
        setStatus('与服务器断开连接', 'err'); setOnlineEnabled(false);
        const wasIn = !!this.room;
        this.room = null; this.world = null; this.snaps = [];
        if (wasIn) { toast('与服务器断开连接'); if (mode === 'online') exitToMenu(); showScreen('online'); }
      };
      if (!this.info) fetch('/info').then(r => r.json()).then(j => { this.info = j; renderLobby(); }).catch(() => { });
    },
    send(o) { if (this.online) this.ws.send(JSON.stringify(o)); },
    onMsg(m) {
      // 刚离开房间时，途中还在路上的房间消息一律忽略
      if (this.leaving && (m.t === 'room' || m.t === 's' || m.t === 'maze')) return;
      if (m.t === 'left' || m.t === 'welcome') this.leaving = false;
      switch (m.t) {
        case 'welcome':
          this.myId = m.id;
          if (this.pendingJoin) { this.send({ t: 'join', code: this.pendingJoin }); this.pendingJoin = null; }
          break;
        case 'rooms': renderRoomList(m.rooms); break;
        case 'room': {
          this.room = m;
          if (m.state === 'lobby') {
            if (mode === 'online') { mode = 'demo'; hideOverlay(); leavePlay(); }
            if (!$('#screen-lobby').classList.contains('active')) showScreen('lobby');
            renderLobby();
          } else if (mode !== 'online') {
            mode = 'online'; this.snaps = []; this.lastMask = -1; FX.clear(); enterPlay();
          }
          break;
        }
        case 'maze': this.world = new E.World(m); this.snaps = []; FX.clear(); break;
        case 's':
          m.time = performance.now();
          this.snaps.push(m); if (this.snaps.length > 3) this.snaps.shift();
          handleEvents(m.ev || [], false, this.room ? this.room.players : []);
          break;
        case 'error': toast(m.msg); break;
        case 'left': this.room = null; break;
      }
    },
    onKey(code) {
      if (MERGED.f.includes(code)) this.send({ t: 'f' });
      this.sendInput();
    },
    sendInput() {
      if (mode !== 'online') return;
      const k = (isDown(MERGED.u) ? 1 : 0) | (isDown(MERGED.d) ? 2 : 0) | (isDown(MERGED.l) ? 4 : 0) | (isDown(MERGED.r) ? 8 : 0);
      if (k !== this.lastMask) { this.lastMask = k; this.send({ t: 'in', k }); }
    },
    leave() {
      if (this.room && this.online) { this.leaving = true; this.send({ t: 'leave' }); }
      this.room = null; this.world = null; this.snaps = [];
    },
    view() {
      const n = this.snaps.length;
      if (!n || !this.world || !this.room) return null;
      const s1 = this.snaps[n - 1], s0 = n > 1 ? this.snaps[n - 2] : s1;
      const a = E.clamp((performance.now() - s1.time) / Math.max(1, s1.time - s0.time), 0, 1);
      const lerp = (p, q) => p + (q - p) * a;
      const pc = {};
      for (const p of this.room.players) pc[p.id] = p.color;
      const t0 = new Map(s0.tk.map(t => [t[0], t]));
      const b0 = new Map(s0.bl.map(b => [b[0], b]));
      const tanks = s1.tk.map(t => {
        const p = t0.get(t[0]) || t, rel = t[4] && p[4];
        return {
          id: t[0], x: rel ? lerp(p[1], t[1]) : t[1], y: rel ? lerp(p[2], t[2]) : t[2],
          a: rel ? p[3] + E.angDiff(p[3], t[3]) * a : t[3], alive: !!t[4], weapon: E.WEAPONS[t[5]] || null, shield: !!t[6], color: pc[t[0]],
        };
      });
      const bullets = s1.bl.map(b => {
        const p = b0.get(b[0]) || b;
        return { id: b[0], x: lerp(p[1], b[1]), y: lerp(p[2], b[2]), kind: b[3], color: pc[b[4]] };
      });
      const labels = {};
      if (this.myId) labels[this.myId] = '你';
      return {
        world: this.world, players: this.room.players, winScore: this.room.settings.winScore,
        mine: new Set([this.myId]), labels, tanks, bullets,
        powerups: s1.pu.map(u => ({ id: u[0], x: u[1], y: u[2], type: u[3] })),
      };
    },
  };

  // ============================================================ 界面
  function showScreen(name) {
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    clearInterval(Net.listTimer);
    if (name === 'online') {
      Net.connect();
      Net.send({ t: 'list' });
      Net.listTimer = setInterval(() => Net.send({ t: 'list' }), 3000);
    }
  }
  function enterPlay() {
    $$('.screen').forEach(s => s.classList.remove('active'));
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    hideOverlay();
    $('#pauseBtn').classList.remove('hidden');
    keys.clear();
  }
  function leavePlay() {
    $('#pauseBtn').classList.add('hidden');
    hud.classList.add('hidden');
  }
  function exitToMenu() {
    if (mode === 'online') Net.leave();
    mode = 'demo'; Local.g = null;
    hideOverlay(); leavePlay();
    Demo.start();
    showScreen('menu');
  }
  $$('[data-go]').forEach(b => b.addEventListener('click', () => {
    Sound.init();
    if (b.closest('#screen-lobby')) Net.leave();
    showScreen(b.dataset.go);
  }));

  // 通用控件
  function seg(el, value, onChange) {
    const btns = $$('button', el);
    const set = v => btns.forEach(b => b.classList.toggle('on', b.dataset.v === String(v)));
    set(value);
    btns.forEach(b => (b.onclick = () => { set(b.dataset.v); onChange(b.dataset.v); }));
    return set;
  }
  function stepper(el, get, onChange) {
    $$('button', el).forEach(b => (b.onclick = () => onChange(+b.dataset.d)));
    return () => ($('span', el).textContent = get());
  }
  function toggle(el, value, onChange) {
    let v = value;
    const set = x => { v = x; el.classList.toggle('on', !!v); };
    set(value);
    el.onclick = () => { set(!v); onChange(v); };
    return set;
  }

  // ----- 本地设置
  const lc = Object.assign({ humans: 1, bots: 3, diff: 'normal', winScore: 5, powerups: true }, store.get('local', {}));
  const saveLc = () => store.set('local', lc);
  const KEY_TEXT = [
    '<b>玩家1</b>：<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动 · <kbd>空格</kbd>/<kbd>F</kbd> 开火',
    '<b>玩家2</b>：<kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> 移动 · <kbd>回车</kbd>/<kbd>/</kbd> 开火',
    '<b>玩家3</b>：<kbd>I</kbd><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd> 移动 · <kbd>U</kbd>/<kbd>O</kbd> 开火',
  ];
  function renderLocalKeys() {
    $('#lKeys').innerHTML = lc.humans === 1
      ? '<b>操作</b>：<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或 <kbd>方向键</kbd> 移动 · <kbd>空格</kbd>/<kbd>回车</kbd> 开火 · <kbd>Esc</kbd> 暂停'
      : KEY_TEXT.slice(0, lc.humans).join('<br>') + '<br><kbd>Esc</kbd> 暂停';
  }
  const fixBots = () => { lc.bots = E.clamp(lc.bots, 0, 8 - lc.humans); if (lc.humans + lc.bots < 2) lc.bots = 2 - lc.humans; };
  fixBots();
  const renderLBots = stepper($('#lBots'), () => lc.bots, d => { lc.bots += d; fixBots(); renderLBots(); saveLc(); });
  seg($('#lHumans'), lc.humans, v => { lc.humans = +v; fixBots(); renderLBots(); renderLocalKeys(); saveLc(); });
  seg($('#lDiff'), lc.diff, v => { lc.diff = v; saveLc(); });
  seg($('#lScore'), lc.winScore, v => { lc.winScore = +v; saveLc(); });
  toggle($('#lPU'), lc.powerups, v => { lc.powerups = v; saveLc(); });
  renderLBots(); renderLocalKeys();
  $('#lStart').onclick = () => { Sound.init(); Local.start({ ...lc }); };

  // ----- 联机界面
  const nickEl = $('#nick');
  nickEl.value = store.get('nick', '玩家' + ((Math.random() * 900 + 100) | 0));
  function nickName() { return nickEl.value.trim().slice(0, 12) || '玩家'; }
  nickEl.addEventListener('change', () => { store.set('nick', nickName()); Net.send({ t: 'hello', name: nickName() }); });
  function setStatus(text, cls) { const el = $('#netStatus'); el.textContent = text; el.className = 'status' + (cls ? ' ' + cls : ''); }
  function setOnlineEnabled(on) { ['#btnCreate', '#btnJoin'].forEach(s => ($(s).disabled = !on)); }
  $('#btnCreate').onclick = () => { store.set('nick', nickName()); Net.send({ t: 'hello', name: nickName() }); Net.send({ t: 'create' }); };
  const joinCode = $('#joinCode');
  const doJoin = () => {
    const code = joinCode.value.trim().toUpperCase();
    if (code.length !== 4) return toast('请输入 4 位房间号');
    store.set('nick', nickName()); Net.send({ t: 'hello', name: nickName() }); Net.send({ t: 'join', code });
  };
  $('#btnJoin').onclick = doJoin;
  joinCode.addEventListener('keydown', e => { if (e.key === 'Enter') doJoin(); });
  $('#btnRefresh').onclick = () => Net.send({ t: 'list' });
  function renderRoomList(list) {
    const el = $('#roomList');
    if (!list.length) { el.innerHTML = '<div class="muted">暂无房间，创建一个吧</div>'; return; }
    el.innerHTML = list.map(r => `<div class="roomitem"><span><b>${esc(r.code)}</b>　${esc(r.host)} 的房间 · ${r.n} 人 · ${r.state === 'lobby' ? '等待中' : '游戏中'}</span><button data-code="${esc(r.code)}">加入</button></div>`).join('');
    $$('button', el).forEach(b => (b.onclick = () => { joinCode.value = b.dataset.code; doJoin(); }));
  }

  // ----- 房间（大厅）
  const oc = { bots: 2, diff: 'normal', winScore: 5, powerups: true };
  const sendSettings = () => Net.send({ t: 'settings', s: { ...oc } });
  const renderOBots = stepper($('#oBots'), () => oc.bots, d => {
    const humans = Net.room ? Net.room.players.length : 1;
    oc.bots = E.clamp(oc.bots + d, 0, 8 - humans); renderOBots(); sendSettings();
  });
  const setODiff = seg($('#oDiff'), oc.diff, v => { oc.diff = v; sendSettings(); });
  const setOScore = seg($('#oScore'), oc.winScore, v => { oc.winScore = +v; sendSettings(); });
  const setOPU = toggle($('#oPU'), oc.powerups, v => { oc.powerups = v; sendSettings(); });
  function renderLobby() {
    const r = Net.room;
    if (!r) return;
    const isHost = r.hostId === Net.myId;
    $('#lobbyCode').textContent = r.code;
    let host = location.host;
    if (Net.info && /^(localhost|127\.0\.0\.1|\[::1\])/.test(location.hostname) && Net.info.ips.length) host = Net.info.ips[0] + ':' + Net.info.port;
    $('#shareLink').textContent = `${location.protocol}//${host}/?room=${r.code}`;
    Object.assign(oc, r.settings);
    renderOBots(); setODiff(oc.diff); setOScore(oc.winScore); setOPU(oc.powerups);
    $('#lobbySettings').classList.toggle('disabled', !isHost);
    const botsShown = Math.min(oc.bots, 8 - r.players.length);
    const DN = { easy: '简单', normal: '普通', hard: '困难', insane: '地狱', mixed: '混合' };
    let html = r.players.map(p => `<div class="pitem"><span class="dot" style="background:${COLORS[p.color]}"></span>${esc(p.name)}${p.id === r.hostId ? ' 👑' : ''}${p.id === Net.myId ? ' <span class="muted">(你)</span>' : ''}</div>`).join('');
    for (let i = 0; i < botsShown; i++) html += `<div class="pitem bot"><span class="dot" style="background:#666"></span>🤖 电脑（${DN[oc.diff]}）</div>`;
    $('#lobbyPlayers').innerHTML = html;
    $('#btnStart').classList.toggle('hidden', !isHost);
    $('#lobbyHint').textContent = isHost
      ? (r.players.length + botsShown < 2 ? '至少需要 2 辆坦克：把邀请链接发给朋友，或者加个电脑' : '人齐了就开始吧！游戏中途也能有人加入')
      : '等待房主开始游戏…';
  }
  $('#btnStart').onclick = () => { Sound.init(); Net.send({ t: 'start' }); };
  $('#btnLeave').onclick = () => { Net.leave(); showScreen('online'); };
  $('#btnCopy').onclick = () => {
    const text = $('#shareLink').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('已复制邀请链接'), () => toast('复制失败，请手动选择链接'));
  };

  // ----- 暂停 / 结束
  const overlay = $('#overlay'), overlayCard = $('#overlayCard');
  function hideOverlay() { overlay.classList.add('hidden'); if (mode === 'local') Local.paused = false; }
  function showOverlay(html, actions) {
    overlayCard.innerHTML = html;
    overlay.classList.remove('hidden');
    for (const [sel, fn] of Object.entries(actions)) { const b = $(sel, overlayCard); if (b) b.onclick = fn; }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function togglePause() {
    if (!overlay.classList.contains('hidden')) {
      if ($('#pResume', overlayCard)) hideOverlay();
      return;
    }
    if (mode === 'local') {
      Local.paused = true;
      showOverlay(`<h2>⏸ 暂停</h2><button class="big" id="pResume">继续</button><button class="big ghost" id="pRestart">重新开始</button><button class="big ghost" id="pMenu">返回主菜单</button>`, {
        '#pResume': hideOverlay,
        '#pRestart': () => Local.start(Local.cfg),
        '#pMenu': exitToMenu,
      });
    } else if (mode === 'online') {
      showOverlay(`<h2>⏸ 菜单</h2><p class="muted">联机游戏不会暂停，其他人仍在继续。</p><button class="big" id="pResume">继续游戏</button><button class="big ghost" id="pLeave">离开房间</button>`, {
        '#pResume': hideOverlay,
        '#pLeave': () => { exitToMenu(); showScreen('online'); },
      });
    }
  }
  $('#pauseBtn').onclick = () => { togglePause(); $('#pauseBtn').blur(); };

  function showMatchOver(winnerId) {
    const players = mode === 'local' ? Local.g && Local.g.players : Net.room && Net.room.players;
    if (!players) return;
    const sorted = players.slice().sort((a, b) => b.score - a.score);
    const w = players.find(p => p.id === winnerId) || sorted[0];
    const rank = sorted.map((p, i) => `<div class="${p.id === w.id ? 'first' : ''}"><span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span><span class="dot" style="background:${COLORS[p.color]}"></span><span class="n">${esc(p.name)}</span><span class="s">${p.score}</span></div>`).join('');
    const head = `<h2 style="text-align:center;font-size:26px">🏆 <span style="color:${COLORS[w.color]}">${esc(w.name)}</span> 获得胜利！</h2><div class="rank">${rank}</div>`;
    if (mode === 'local') {
      Local.paused = true;
      showOverlay(head + `<div class="btnrow"><button class="big ghost" id="oMenu">主菜单</button><button class="big" id="oAgain">再来一局</button></div>`, {
        '#oMenu': exitToMenu, '#oAgain': () => Local.start(Local.cfg),
      });
    } else {
      showOverlay(head + `<p class="muted" style="text-align:center">几秒后自动回到房间…</p><button class="big ghost" id="oLeave">离开房间</button>`, {
        '#oLeave': () => { exitToMenu(); showScreen('online'); },
      });
    }
  }

  // ============================================================ 主循环
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; time += dt;
    let view = null;
    if (mode === 'local') { Local.step(dt); view = Local.view(); }
    else if (mode === 'online') view = Net.view();
    else { Demo.step(dt); view = Demo.view(); }
    if (!(mode === 'local' && Local.paused)) FX.update(dt);
    draw(view);
    updateHud(view);
    requestAnimationFrame(frame);
  }
  Demo.start();
  requestAnimationFrame(frame);
  window.__mazeTanks = { Local, Net, Demo }; // 调试用

  // 通过邀请链接打开：自动加入
  const roomParam = new URLSearchParams(location.search).get('room');
  if (roomParam && location.protocol !== 'file:') {
    joinCode.value = roomParam.toUpperCase();
    Net.pendingJoin = roomParam.toUpperCase();
    showScreen('online');
    history.replaceState(null, '', location.pathname);
  }
})();
