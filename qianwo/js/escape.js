(() => {
  'use strict';
  const E = G.data.escape, T = G.terrain, C = G.camera;
  let search, warning;

  function invalidate() { search = null; }
  function clear() { warning = null; }
  for (const event of ['terrain', 'built', 'demolished', 'restore', 'relic']) G.on(event, invalidate);
  G.on('world', () => { invalidate(); clear(); notices.clear(); });

  function returnMap() {
    const actor = G.player;
    const { x, y } = actor.home;
    const gates = G.story.closedReturnZones();
    const ability = Number(!!actor.abilities.grapple) | Number(!!actor.abilities.glide) << 1 |
      Number(!!actor.abilities.tidewalk) << 2;
    if (!search || search.x !== x || search.y !== y || search.ability !== ability || search.gates !== gates) {
      search = { x, y, ability, gates, job: G.path.flood(actor.home, { reverse: true, grapple: !!(ability & 1) }) };
    }
    return search.ready ? search.job.seen : null;
  }
  G.on('frame', () => {
    if (search && !search.ready && !G.ui.title.active && !G.cinema.active) {
      search.ready = search.job.advance(E.floodSliceMs);
    }
  });

  const glides = (actor, step) => step.diff <= -2 && actor.abilities.glide;
  function risk(actor, step, dash = false) {
    if (step.grapple || !dash && glides(actor, step)) return false;
    if (step.diff >= -1 && G.path.edge(step.x, step.y, actor.gx, actor.gy, { ignoreTide: true })) return false;
    const map = returnMap();
    return map ? Boolean(map[T.index(actor.gx, actor.gy)] && !map[T.index(step.x, step.y)]) : null;
  }

  function routeFilter(goal) {
    const map = returnMap();
    if (!map?.[T.index(goal.x, goal.y)]) return null;
    return (from, to, step) => !map[from] || map[to] || step.grapple || glides(G.player, step);
  }

  // 落点现在是雾：回不了家时换成雾的说法、按住时间加长（§32.4.5）。
  const foggy = step => G.tide.wet(step.x, step.y);
  function warn(actor, step, source, goal) {
    const fog = foggy(step);
    warning = { gx: actor.gx, gy: actor.gy, x: step.x, y: step.y, source, goal, at: G.clock, hold: fog ? E.fogHold : E.hold };
    G.say(fog ? E.fogWarning : E.warning, actor, E.confirmWithin);
  }
  const notices = new Map();
  function notice(actor, step) {
    if (step.diff > -2 || !foggy(step) || G.tide.wet(actor.gx, actor.gy)) return;
    const edge = T.index(actor.gx, actor.gy) * T.count + T.index(step.x, step.y);
    for (const [key, until] of notices) if (until <= G.clock) notices.delete(key);
    if (notices.has(edge)) return;
    notices.set(edge, G.clock + E.fogNoticeEvery);
    G.say(E.fogNotice, { x: step.x, y: step.y, h: actor.h }, 1.5);
  }

  function allow(actor, step, source) {
    const unsafe = risk(actor, step, source === 'dash');
    if (unsafe === null) return false;
    if (!unsafe) {
      clear();
      if (actor.kind === 'player') notice(actor, step);
      return true;
    }
    const target = actor.moveTarget;
    const goal = source === 'route' && target?.target;
    if (goal && returnMap()[T.index(goal.x, goal.y)]) {
      if (!G.actor.route(actor, goal, target.near, target.options)) {
        G.cancelMove('blocked');
        G.say(G.data.text.ledge);
      }
      return false;
    }
    if (warning?.gx !== actor.gx || warning?.gy !== actor.gy || warning.x !== step.x ||
      warning.y !== step.y || warning.source !== source || warning.goal !== goal) warn(actor, step, source, goal);
    else if (source === 'manual' && warning.heldAt === undefined && G.clock - warning.at > E.confirmWithin) {
      warn(actor, step, source, goal);
    }
    if (source === 'manual' && actor.walking) {
      warning.heldAt ??= G.clock;
      warning.lastHeld = G.clock;
      if (G.clock - warning.heldAt >= warning.hold - 1e-7) { clear(); return true; }
    }
    if (source === 'route' && warning.confirmed) { clear(); return true; }
    return false;
  }

  function confirmTap(pick) {
    if (warning?.source !== 'route' || G.player.moveTarget?.target !== warning.goal ||
      warning.goal?.x !== pick.x || warning.goal?.y !== pick.y) return false;
    if (G.clock - warning.at <= E.confirmWithin) warning.confirmed = true;
    else {
      warning.at = G.clock;
      G.say(G.tide.wet(warning.x, warning.y) ? E.fogWarning : E.warning, G.player, E.confirmWithin);
    }
    return true;
  }
  G.on('step', () => {
    if (warning?.source === 'manual' && warning.lastHeld !== G.clock) warning.heldAt = undefined;
    if (warning?.source === 'dash' && G.clock - warning.at > E.confirmWithin) clear();
  });

  const night = () => G.tide.t >= G.data.tide.riseAt;
  const visible = () => !G.echoes.recording && !G.boss?.active && !G.cinema.active && !G.player.dead;
  function available() {
    if (!night()) return true;
    const map = returnMap();
    return map ? !map[T.index(G.player.gx, G.player.gy)] : null;
  }
  function landing(actor) {
    const { x, y } = actor.home;
    const h = G.path.height(x, y);
    for (const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]) {
      const a = x + dx, b = y + dy;
      const height = G.path.height(a,b);
      if (T.inside(a,b) && Math.abs(height-h)<=1 && !G.build.occupied(a,b) && !G.resourceIndex.at(a,b).length &&
        G.path.edge(x,y,a,b,actor) && !G.tide.wet(a,b,height)) return { x:a, y:b };
    }
    return actor.home;
  }
  function goHome() {
    if (!visible() || !available()) return;
    const actor = G.player;
    G.cancelMove('returnHome');
    G.input.clearMovement();
    G.cinema.fadeHome(() => {
      if (actor.carry.length) G.items.drop(actor, true);
      const { x, y } = landing(actor);
      G.actor.teleport(actor, x, y);
      C.panUntil = G.clock;
      C.center(x, y, actor.h);
    });
  }

  G.escape = { allow, risk, routeFilter, confirmTap, clear, invalidate, returnMap, visible, available, goHome,
    get warning() { return warning; } };
  G.on('drawWorld', g => {
    if (!warning || warning.heldAt === undefined || G.paused || G.cinema.active) return;
    const actor = G.player;
    const point = C.screen(actor.x, actor.y, actor.h);
    g.save();
    g.lineWidth = 2;
    g.strokeStyle = E.edge;
    G.input.drawProgress(g, point.x, point.y, C.cell * .54, G.clamp((G.clock - warning.heldAt) / warning.hold, 0, 1));
    g.restore();
  });
})();
