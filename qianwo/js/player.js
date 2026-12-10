(() => {
  'use strict';
  const T = G.terrain;
  const D = G.data;
  const P = D.player;
  const H = D.handling;

  function create(kind, x, y, extra) {
    const h = G.path.height(x, y);
    return G.entity(kind, x, y, { h, gx: x, gy: y, hp: P.health, maxHp: P.health,
      carry: [], capacity: P.carry, abilities: {}, route: [], speed: P.speed,
      facing: 1, lastDamage: -100, lastStep: G.clock, ...extra });
  }

  function teleport(actor, x, y) {
    if (actor.kind === 'player') G.escape?.clear();
    actor.gx = actor.x = x;
    actor.gy = actor.y = y;
    actor.h = G.path.height(x, y);
    actor.previousX=x;actor.previousY=y;actor.previousH=actor.h;
    actor.motion = null;
    actor.route = [];
    actor.destination = null;
    actor.moveTarget = null;
    actor.dashSteps = [];
    actor.zip = null;
    actor.stagger = undefined;
    actor.bump = null;
    actor.walking = false;
    actor.lastStep = G.clock;
  }

  function route(actor, target, near = false, options) {
    const next = G.path.find(actor.motion ? { ...actor, x: actor.motion.x, y: actor.motion.y } : actor, target, near, options);
    if (!next) return false;
    actor.route = next;
    actor.destination = next.at(-1) ?? null;
    actor.moveTarget = { target, near, options };
    if (next.length) actor.bump = null;
    return true;
  }

  function inflict(actor, damage) {
    if (actor.dead || actor.dashUntil > G.clock) return false;
    actor.hp = Math.max(0, actor.hp - damage);
    actor.lastDamage = actor.lastRegen = G.clock;
    G.emit('damage', actor, damage);
    if (actor.hp === 0) {
      actor.dead = G.clock + 1;
      actor.action = null;
      actor.route = [];
      actor.motion = null;
      G.emit('death', actor);
    }
    return true;
  }

  function guide(actor, direction) {
    const m=actor.motion;
    if(!m?.glide)return false;
    const dx=Math.sign(direction.x),dy=Math.sign(direction.y);
    const length=Math.floor(-m.diff*1.5);
    let x=m.edgeX,y=m.edgeY;
    for(let i=1;i<=length;i++){
      const tx=m.edgeX+dx*i,ty=m.edgeY+dy*i;
      if(!T.inside(tx,ty)||G.path.height(tx,ty)>m.floor+1||G.story?.blocked(tx,ty,actor.gx,actor.gy))break;
      x=tx;y=ty;
    }
    m.x=x;m.y=y;m.h=G.path.height(x,y);
    if(m.age>0){
      m.fromX=actor.x;m.fromY=actor.y;m.fromH=actor.h;
      m.duration=Math.max(.15,m.duration-m.age);m.age=0;
    }
    return true;
  }
  function startStep(actor, x, y, boosted = 1, source, recorded) {
    const step = G.path.edge(actor.gx, actor.gy, x, y, actor);
    if (!step || step.grapple&&actor.grappleReady>G.clock) return false;
    const dashing = source === 'dash';
    if (actor.kind === 'player' && !G.escape.allow(actor, step, source)) return null;
    actor.facing = Math.sign(x - actor.gx) || actor.facing;
    if (actor.kind === 'player') {
      actor.bump = null;
      if (x !== actor.gx || y !== actor.gy) actor.lastDir = { x: Math.sign(x - actor.gx), y: Math.sign(y - actor.gy) };
    }
    actor.motion = { ...step, fromX: actor.x, fromY: actor.y, fromH: actor.h, age: 0, dashing,
      started: G.clock, pressedAt: performance.now(),
      duration: step.duration * P.speed / (actor.speed * boosted) };
    if(step.grapple){
      actor.grappleReady=G.clock+1.5;
      actor.motion.duration=.5;
    } else if (recorded?.track) {
      // 录下的折返时长按录制时的速度换算到现在的速度：旧档回声录于 4.5 格/秒（§32.1.3）。
      const scale = (actor.recordSpeed || P.speed) / actor.speed;
      actor.motion.duration = recorded.duration * scale;
      actor.motion.replay = recorded.track.map(point => ({
        x: point.x, y: point.y, h: G.path.height(point.x, point.y),
        duration: point.elapsed * scale, fraction: point.fraction
      }));
    } else if(step.diff<=-2&&actor.abilities.glide&&boosted<2) {
      Object.assign(actor.motion,{glide:true,edgeX:x,edgeY:y,floor:step.h,duration:.30+Math.min(1,-step.diff*.075)});
      if(!actor.moveTarget||actor.route.length>Number(source==='route'))guide(actor,{x:x-actor.gx,y:y-actor.gy});
    }
    return true;
  }

  function redirect(actor, step, duration, turning = false) {
    const m = actor.motion;
    const track = m.track ?? [];
    track.push({ x: m.x, y: m.y, fraction: m.age / m.duration, elapsed: m.age });
    actor.motion = {
      ...step, fromX: actor.x, fromY: actor.y, fromH: actor.h, age: 0, duration,
      started: m.started, pressedAt: m.pressedAt, track, turning
    };
    actor.facing = Math.sign(step.x - actor.x) || actor.facing;
    const lx = Math.sign(Math.round((step.x - actor.x) * 100)), ly = Math.sign(Math.round((step.y - actor.y) * 100));
    if (actor.kind === 'player' && (lx || ly)) actor.lastDir = { x: lx, y: ly };
  }

  function steer(actor, direction, press) {
    const m = actor.motion;
    if (m.glide || m.grapple || m.dashing || m.turning || actor.dashUntil > G.clock) return;
    const dx = m.x - actor.gx, dy = m.y - actor.gy;
    const next = direction?.x || direction?.y ? direction : press;
    if (next && dx * next.x + dy * next.y < 0 && m.age > 0 && m.age < m.duration * H.turnUntil) {
      redirect(actor, { x: actor.gx, y: actor.gy, h: G.path.height(actor.gx, actor.gy), diff: 0 },
        m.track ? m.age + m.track[0].elapsed : m.age, true);
      G.input.consumeTurn(next);
      return;
    }
    if (!press || press.at < m.pressedAt || m.track || dx && dy || m.age > H.diagonalMs / 1000 ||
      press.at - m.pressedAt > H.diagonalMs || dx * press.x + dy * press.y !== 0) return;
    const step = G.path.edge(actor.gx, actor.gy, m.x + press.x, m.y + press.y, actor);
    if (!step || step.grapple || step.diff < -1 && actor.abilities.glide || G.escape.risk(actor, step) !== false) return;
    redirect(actor, step, step.duration * P.speed / actor.speed - m.age);
    G.input.consumePress(press);
  }

  function bump(actor, dx, dy, diff) {
    if (actor.bumpAt > G.clock) return;
    actor.bumpAt = G.clock + H.bumpEvery;
    actor.bump = { x: dx, y: dy, until: G.clock + H.bumpTime };
    G.audio.effect('stepBlocked');
    const key = T.index(actor.gx + dx, actor.gy + dy);
    const from = T.index(actor.gx, actor.gy);
    const edges = actor.bumpEdges ??= new Map();
    for (const [edge, until] of edges) if (until <= G.clock) edges.delete(edge);
    const edge = from * T.count + key;
    if (edges.has(edge)) return;
    edges.set(edge, G.clock + H.edgeEvery);
    G.say(D.text.tooHigh(diff), {x: actor.gx + dx / 2, y: actor.gy + dy / 2, h: actor.h}, 1);
  }

  function startManual(actor, direction) {
    const { gx, gy } = actor;
    const dx = Math.sign(direction.x), dy = Math.sign(direction.y);
    const step = startStep(actor, gx + dx, gy + dy, direction.rate, 'manual');
    if (step !== false) return step;
    if (dx && dy) {
      const fallback = Math.abs(direction.x) >= Math.abs(direction.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
      for (const [x, y] of fallback) {
        const side = startStep(actor, gx + x, gy + y, direction.rate, 'manual');
        if (side !== false) return side;
      }
    }
    const diff = Math.max(G.path.height(gx + dx, gy + dy) - actor.h,
      dx && dy ? G.path.height(gx + dx, gy) - actor.h : 0,
      dx && dy ? G.path.height(gx, gy + dy) - actor.h : 0);
    if (T.inside(gx + dx, gy + dy) && diff >= 2) bump(actor, dx, dy, diff);
    return false;
  }

  function replayLeg(actor, motion, dt) {
    const leg = motion.replay[0];
    motion.age += dt;
    const f = Math.min(leg.fraction, motion.age / leg.duration * leg.fraction);
    actor.x = G.mix(motion.fromX, leg.x, f);
    actor.y = G.mix(motion.fromY, leg.y, f);
    actor.h = G.mix(motion.fromH, leg.h, leg.h < motion.fromH - 1 ? f * f : f);
    if (motion.age < leg.duration) return 0;
    const remaining = motion.age - leg.duration;
    motion.replay.shift();
    Object.assign(motion, { fromX: actor.x, fromY: actor.y, fromH: actor.h, age: 0 });
    return remaining;
  }

  // 玩家一步走完时把这一拍剩下的时间接着用在下一步上，免得每步之间空一拍（§32.1.1）。
  function move(actor, dt, direction) {
    actor.previousX=actor.x;actor.previousY=actor.y;actor.previousH=actor.h;
    const leftover = advance(actor, dt, direction);
    if (leftover > 1e-6 && actor.kind === 'player') advance(actor, Math.min(leftover, dt), direction);
  }
  function advance(actor, dt, direction) {
    if (actor.dead || actor.stagger > G.clock) return 0;
    if (actor.zip) {
      const zip = actor.zip;
      zip.progress += dt / zip.duration;
      const f = Math.min(1,zip.progress);
      actor.x = G.mix(zip.from.x,zip.to.x,f);
      actor.y = G.mix(zip.from.y,zip.to.y,f);
      actor.h = G.mix(zip.from.h,zip.to.h,f);
      if (f === 1) { teleport(actor,zip.to.x,zip.to.y); actor.zip=null; }
      return 0;
    }
    const manual = actor.kind === 'player';
    const press = manual ? G.input.press() : null;
    const dashing = actor.dashSteps?.length && actor.dashUntil + .15 > G.clock;
    if (!actor.motion && manual && !dashing && (direction?.x || direction?.y || press)) {
      const held = direction?.x || direction?.y;
      const first = held ? direction : G.input.nextPress();
      if (held) G.input.consumeHeld(direction);
      else G.input.consumePress(first);
      if (!startManual(actor, first)) return 0;
    } else if (actor.motion && manual) {
      steer(actor, direction, press);
    }
    if (actor.motion) {
      const m = actor.motion;
      const rate = G.tide?.movement(actor) ?? 1;
      let elapsed = dt * rate;
      while (m.replay?.length && elapsed > 0) elapsed = replayLeg(actor, m, elapsed);
      if (!elapsed) return 0;
      m.age += elapsed;
      const f = Math.min(1, m.age / m.duration);
      actor.x = G.mix(m.fromX, m.x, f);
      actor.y = G.mix(m.fromY, m.y, f);
      actor.h = G.mix(m.fromH, m.h, m.diff < -1 ? f * f : f);
      if (f < 1) return 0;
      const spare = m.glide || m.grapple ? 0 : (m.age - m.duration) / rate;
      actor.gx = m.x;
      actor.gy = m.y;
      actor.motion = null;
      actor.lastStep = G.clock;
      if (m.diff <= -2 && !(actor.dashUntil > G.clock)) {
        if(!actor.abilities.glide&&m.diff<=-3&&actor.kind==='player'&&inflict(actor,m.diff<=-5?2:1)){
          G.emit('landing',actor);
        }
        actor.stagger = G.clock + .15;
      }
      if(m.glide&&actor.moveTarget&&actor.route.length){
        const {target,near,options}=actor.moveTarget;
        route(actor,target,near,options);
      }
      G.emit('arrive', actor, m);
      if (!actor.route.length) {
        actor.destination = null;
        if (manual && actor.moveTarget?.options?.closest) {
          const { x, y } = actor.moveTarget.target;
          if (x !== actor.gx || y !== actor.gy) G.say(D.text.closest);
          actor.moveTarget = null;
        }
      }
      return actor.stagger > G.clock || actor.dead ? 0 : spare;
    }
    if (actor.glideArrival) actor.glideArrival = false;
    actor.h = G.path.height(actor.gx, actor.gy);
    if (dashing) {
      const p = actor.dashSteps[0];
      const step = manual && G.path.edge(actor.gx, actor.gy, p.x, p.y, actor);
      if (step && G.escape.risk(actor, step, true) === null) return 0;
      actor.dashSteps.shift();
      if (!startStep(actor, p.x, p.y, 3, 'dash')) actor.dashSteps.length = 0;
      return 0;
    }
    if (direction?.x || direction?.y) {
      const x = Math.sign(direction.x);
      const y = Math.sign(direction.y);
      if (startStep(actor, actor.gx + x, actor.gy + y, direction.rate || 1)) return 0;
      if (x && y) {
        if (Math.abs(direction.x) >= Math.abs(direction.y)) startStep(actor, actor.gx + x, actor.gy, direction.rate || 1);
        else startStep(actor, actor.gx, actor.gy + y, direction.rate || 1);
      }
    } else if (actor.route.length) {
      const point = actor.route[0];
      const started = startStep(actor, point.x, point.y, 1, 'route', point);
      if (started === null) return 0;
      if (started) actor.route.shift();
      else {
        if(actor.grappleReady>G.clock&&G.path.grapple(actor.gx,actor.gy,point.x,point.y,actor))return 0;
        actor.route.length = 0;
        const target = actor.moveTarget;
        if (!target || !route(actor, target.target, target.near, target.options)) actor.destination = null;
      }
    }
  }

  function cancel(reason) {
    const actor = G.player;
    if (!actor) return;
    actor.route = [];
    actor.destination = null;
    actor.moveTarget = null;
    actor.action = null;
    G.input.consumePress();
    G.escape?.clear();
    G.emit('interrupt', reason);
  }

  function dash(actor, dx, dy) {
    if ((!dx && !dy) || actor.dead || actor.dashReady > G.clock) return false;
    if (actor.kind === 'player') cancel('dash');
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
    const x = Math.round(Math.cos(angle));
    const y = Math.round(Math.sin(angle));
    const count = Math.round(P.dashRange / (x && y ? Math.SQRT2 : 1));
    actor.dashUntil = G.clock + P.dashTime;
    actor.dashReady = G.clock + P.dashCooldown;
    const start = actor.motion || { x: actor.gx, y: actor.gy };
    actor.dashSteps = Array.from({length: count}, (_, i) => ({ x: start.x + x * (i + 1), y: start.y + y * (i + 1) }));
    G.emit('dash', actor);
    return true;
  }

  G.actor = { create, teleport, route, move, startStep, inflict, dash, guide };
  G.cancelMove = cancel;
  G.on('world', () => {
    const {x, y} = D.places.camp;
    G.player = create('player', x, y, { home: {x, y} });
  });
  G.on('step', dt => {
    const actor = G.player;
    if (actor.dead) {
      if (G.clock >= actor.dead) {
        teleport(actor, actor.home.x, actor.home.y);
        actor.dead = null;
        actor.hp = actor.maxHp;
        G.camera.center(actor.x, actor.y, actor.h);
        G.emit('respawn', actor);
      }
      return;
    }
    const direction = G.input.direction();
    actor.walking = !!(direction.x || direction.y);
    if ((actor.walking || G.input.press()) && (actor.action || actor.moveTarget)) {
      actor.route = [];
      actor.destination = actor.moveTarget = actor.action = null;
      G.escape.clear();
      G.emit('interrupt', 'manual');
    }
    if(G.tide?.waitUntil===null)move(actor, dt, direction);
    const shelter = G.distance(actor, actor.home) <= 3 || G.build?.nearHome(actor);
    const interval = shelter ? 2 : 6;
    if (actor.hp < actor.maxHp && G.clock - actor.lastDamage >= (shelter ? 0 : 5) &&
      G.clock - (actor.lastRegen ?? 0) >= interval) {
      actor.hp = Math.min(actor.hp + 1, actor.maxHp);
      actor.lastRegen = G.clock;
    }
    G.emit('playerStep', actor, dt);
  });

  G.on('tap', (sx, sy) => {
    const actor = G.player;
    if (actor.dead || G.paused || G.mode) return;
    const pick = G.camera.pick(sx, sy);
    if (!pick) return;
    if (G.escape.confirmTap(pick)) return;
    if(actor.motion?.glide){
      cancel('tap');
      guide(actor,{x:pick.x-actor.x,y:pick.y-actor.y});
      return;
    }
    const useItem = pick.item && G.resources?.canInteract(pick.item);
    if (G.items && G.camera.hitsPlayer(sx, sy, pick)) {
      cancel('interact');
      G.items.drop(actor);
      return;
    }
    cancel(useItem ? 'interact' : 'tap');
    if (useItem && G.interact(pick.item, false, sx, sy)) return;
    if (!route(actor, pick, !!pick.item, { closest: true })) G.say(D.text.ledge);
    else if (!actor.destination && (actor.gx !== pick.x || actor.gy !== pick.y)) G.say(D.text.closest);
  });
})();
