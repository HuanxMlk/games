(() => {
  'use strict';
  const T = G.terrain;
  const D = G.data;
  const P = D.player;

  function create(kind, x, y, extra) {
    const h = G.path.height(x, y);
    return G.entity(kind, x, y, { h, gx: x, gy: y, hp: P.health, maxHp: P.health,
      carry: [], capacity: P.carry, abilities: {}, route: [], speed: P.speed,
      facing: 1, lastDamage: -100, lastStep: G.clock, ...extra });
  }

  function teleport(actor, x, y) {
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
    actor.lastStep = G.clock;
  }

  function route(actor, target, near = false, options) {
    const next = G.path.find(actor.motion ? { ...actor, x: actor.motion.x, y: actor.motion.y } : actor, target, near, options);
    if (!next) return false;
    actor.route = next;
    actor.destination = next.length ? target : null;
    actor.moveTarget = { target, near, options };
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
  function startStep(actor, x, y, boosted = 1) {
    const step = G.path.edge(actor.gx, actor.gy, x, y, actor);
    if (!step || step.grapple&&actor.grappleReady>G.clock) return false;
    actor.facing = Math.sign(x - actor.gx) || actor.facing;
    actor.motion = { ...step, fromX: actor.x, fromY: actor.y, fromH: actor.h, age: 0,
      duration: step.duration * P.speed / (actor.speed * boosted) };
    if(step.grapple){
      actor.grappleReady=G.clock+1.5;
      actor.motion.duration=.5;
    } else if(step.diff<=-2&&actor.abilities.glide&&boosted<2) {
      Object.assign(actor.motion,{glide:true,edgeX:x,edgeY:y,floor:step.h,duration:.30+Math.min(1,-step.diff*.075)});
      if(!actor.moveTarget||actor.route.length)guide(actor,{x:x-actor.gx,y:y-actor.gy});
    }
    return true;
  }

  function move(actor, dt, direction) {
    actor.previousX=actor.x;actor.previousY=actor.y;actor.previousH=actor.h;
    if (actor.dead || actor.stagger > G.clock) return;
    if (actor.zip) {
      const zip = actor.zip;
      zip.progress += dt / zip.duration;
      const f = Math.min(1,zip.progress);
      actor.x = G.mix(zip.from.x,zip.to.x,f);
      actor.y = G.mix(zip.from.y,zip.to.y,f);
      actor.h = G.mix(zip.from.h,zip.to.h,f);
      if (f === 1) { teleport(actor,zip.to.x,zip.to.y); actor.zip=null; }
      return;
    }
    if (actor.motion) {
      const m = actor.motion;
      m.age += dt * (G.tide?.movement(actor) ?? 1);
      const f = Math.min(1, m.age / m.duration);
      actor.x = G.mix(m.fromX, m.x, f);
      actor.y = G.mix(m.fromY, m.y, f);
      actor.h = G.mix(m.fromH, m.h, m.diff < -1 ? f * f : f);
      if (f < 1) return;
      actor.gx = m.x;
      actor.gy = m.y;
      actor.motion = null;
      actor.lastStep = G.clock;
      if (m.diff <= -2 && !(actor.dashUntil > G.clock)) {
        if (!actor.abilities.glide && m.diff <= -3 && actor.kind === 'player') inflict(actor, m.diff <= -5 ? 2 : 1);
        actor.stagger = G.clock + .15;
      }
      if(m.glide&&actor.moveTarget&&actor.route.length){
        const {target,near,options}=actor.moveTarget;
        route(actor,target,near,options);
      }
      G.emit('arrive', actor, m);
      if (!actor.route.length) actor.destination = null;
      return;
    }
    if (actor.glideArrival) actor.glideArrival = false;
    actor.h = G.path.height(actor.gx, actor.gy);
    if (actor.dashSteps?.length && actor.dashUntil + .15 > G.clock) {
      const p = actor.dashSteps.shift();
      if (!startStep(actor, p.x, p.y, 3)) actor.dashSteps.length = 0;
      return;
    }
    if (direction?.x || direction?.y) {
      const x = Math.sign(direction.x);
      const y = Math.sign(direction.y);
      if (startStep(actor, actor.gx + x, actor.gy + y, direction.rate || 1)) return;
      if (x && y) {
        if (Math.abs(direction.x) >= Math.abs(direction.y)) startStep(actor, actor.gx + x, actor.gy, direction.rate || 1);
        else startStep(actor, actor.gx, actor.gy + y, direction.rate || 1);
      }
    } else if (actor.route.length) {
      const point = actor.route.shift();
      if (!startStep(actor, point.x, point.y)) {
        if(actor.grappleReady>G.clock&&G.path.grapple(actor.gx,actor.gy,point.x,point.y,actor)){actor.route.unshift(point);return;}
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
    if ((direction.x || direction.y) && (actor.action || actor.moveTarget)) cancel('manual');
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
    if(actor.motion?.glide){
      cancel('tap');
      guide(actor,{x:pick.x-actor.x,y:pick.y-actor.y});
      return;
    }
    const useItem = pick.item && G.resources?.canInteract(pick.item);
    const current = G.camera.screen(actor.x, actor.y, actor.h);
    if (G.items && Math.hypot(sx - current.x, sy - current.y + 12) < 22) {
      cancel('interact');
      G.items.drop(actor);
      return;
    }
    cancel(useItem ? 'interact' : 'tap');
    if (useItem && G.interact(pick.item, false, sx, sy)) return;
    if (!route(actor, pick, !!pick.item)) G.say?.(D.text.blocked);
  });
})();
