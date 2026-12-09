(() => {
  'use strict';
  const D = G.data;
  const V = D.cinema;
  const C = G.camera;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visual, passage, titleAt;
  let date, shade;
  let terrainUntil = 0;
  let cueAt = 0;
  const ease = x => x * x * (3 - 2 * x);
  const short = () => G.settings.quality === 'low' || reduced.matches;
  const cameraPose = () => ({ x: C.x, y: C.y, cell: C.baseCell });

  function move(from, to, f) {
    C.x = G.mix(from.x, to.x, f);
    C.y = G.mix(from.y, to.y, f);
    C.baseCell = G.mix(from.cell, to.cell, f);
  }

  function title(now) {
    titleAt ??= now;
    const time = (now - titleAt) / 1000;
    const angle = (reduced.matches ? 0 : time / V.orbitSeconds) * Math.PI * 2;
    C.baseCell = Math.max(C.w, C.h) / V.orbitSpan;
    C.x = D.size / 2 + Math.cos(angle) * V.orbitRadius;
    C.y = D.size / 2 + Math.sin(angle) * V.orbitRadius;
    const t = (time * V.titleTideSpeed + D.tide.highAt) % D.tide.length;
    visual = { level: G.tide.at(t), clock: time, dark: V.twilight, quiet: true, title: true };
  }

  function capture() {
    return { ...cameraPose(), visual };
  }
  function introPose(target) {
    return {
      x: G.mix(target.x, D.size * .63, .75),
      y: G.mix(target.y, D.size * .53, .75),
      cell: 11
    };
  }

  function begin(origin, fresh) {
    const target = { x: G.player.x, y: G.player.y - G.player.h * D.lift, cell: D.cell };
    const brief = short();
    passage = {
      time: 0, phase: 'fly', fresh, brief, origin, target,
      start: brief ? target : introPose(target), clock: origin.visual?.clock ?? 0
    };
    cueAt = 0;
    if (brief && fresh) {
      passage.phase = 'intro';
      move(target, target, 1);
      visual = { level: V.startFog, dark: 0, clock: 0, quiet: true, pose: 0 };
    } else {
      move(origin, origin, 1);
      visual = { ...origin.visual, quiet: true, title: false, pose: fresh ? 0 : undefined };
    }
    document.body.classList.add('in-passage');
  }

  function bed(time) {
    if (!G.audio.active || !G.settings.music || time < cueAt) return;
    const f = G.clamp(time / V.longRetreat, 0, 1);
    cueAt = time + .78;
    G.audio.playMusic({ hz: 110 + f * 37, to: 111 + f * 37, type: 'sine', volume: .055, duration: 1.18 });
    G.audio.playMusic({ hz: 165 + f * 55, type: 'sine', volume: .022 + f * .021, duration: 1.05 });
  }

  function dayCard() {
    const { target, clock } = passage;
    move(target, target, 1);
    visual = { quiet: true, clock, pose: 1 };
    passage.time = 0;
    passage.phase = 'date';
    date = document.createElement('div');
    date.id = 'day-card';
    date.textContent = V.dayLabel;
    document.body.append(date);
    G.music.wake();
  }

  function cancel() {
    passage = visual = null;
    terrainUntil = 0;
    date?.remove();
    date = null;
    shade?.remove();
    shade = null;
    document.body.classList.remove('in-passage');
    G.hud.root.hidden = false;
  }
  function finish() {
    const { fresh, target } = passage;
    move(target, target, 1);
    cancel();
    terrainUntil = performance.now() + V.terrainSettleSeconds * 1000;
    if (fresh) G.hints.show('walk');
    G.emit('playing');
    if (fresh && !G.save.write()) G.say(D.title.noSave);
  }

  function advance(dt) {
    if (!passage || document.hidden) return;
    const p = passage;
    p.time += dt;
    p.clock += dt;
    if (p.phase === 'return') {
      const f = Math.min(1, p.time / D.escape.fade);
      shade.style.opacity = ease(1 - Math.abs(2 * f - 1));
      if (f >= .5 && p.transfer) {
        p.transfer();
        p.transfer = null;
      }
      if (f >= 1) cancel();
      return;
    }
    if (p.phase === 'fly') {
      const f = ease(Math.min(1, p.time / V.flightSeconds));
      move(p.origin, p.fresh ? p.start : p.target, f);
      const from = p.origin.visual?.level ?? G.tide.level;
      const level = G.mix(from, p.fresh ? V.startFog : G.tide.level, f);
      visual = { quiet: true, level, clock: p.clock,
        dark: G.mix(p.origin.visual?.dark ?? 0, p.fresh ? 0 : G.tide.darkness, f), pose: p.fresh ? 0 : undefined };
      if (f < 1) return;
      if (!p.fresh) { finish(); return; }
      p.phase = 'intro';
      p.time = 0;
    }
    if (p.phase === 'intro') {
      const f = Math.min(1, p.time / (p.brief ? V.shortRetreat : V.longRetreat));
      move(p.start, p.target, ease(f));
      visual = { quiet: true, level: G.mix(V.startFog, G.tide.level, ease(f)), clock: p.clock,
        pose: p.brief ? f : ease(G.clamp((f - .77) / .23, 0, 1)) };
      if (f < 1) bed(p.time);
      else dayCard();
    } else if (p.phase === 'date' && p.time >= V.dateSeconds) finish();
  }

  function fadeHome(transfer) {
    passage = { phase: 'return', time: 0, clock: 0, transfer };
    shade = document.createElement('div');
    shade.id = 'camp-fade';
    document.body.append(shade);
  }

  function consume(event) {
    if (!passage) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (passage.phase === 'return') return;
    if (event.type !== 'pointerdown' && event.type !== 'keydown') return;
    if (!passage.fresh) finish();
    else if (passage.phase !== 'date') dayCard();
  }
  for (const event of ['pointerdown', 'click', 'keydown', 'contextmenu', 'wheel']) {
    window.addEventListener(event, consume, { capture: true, passive: false });
  }

  G.cinema = { title, capture, begin, advance, cancel, fadeHome, get active() { return Boolean(passage); }, get scene() { return visual; }, get detailedTerrain() { return visual?.quiet || performance.now() < terrainUntil; } };
})();
