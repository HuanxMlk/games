(() => {
  'use strict';
  const D = G.data;
  const T = G.terrain;
  const R = D.resources;
  const C = G.camera;
  const handlers = new Map();
  const material = entity => entity.kind === 'rock' ? 'stone' : 'wood';
  const duration = entity => entity.kind === 'rock' ? R.strikeTime : R.chopTime;
  function refresh() { G.resourceIndex = G.spatial([...G.trees, ...G.rocks]); }
  function work(actor, item) {
    if (item.hidden || item.kind === 'stump' || item.hits <= 0) return false;
    const kind = material(item);
    const felled=item.kind==='tree'&&item.hits===1;
    const stored=G.items.add(actor,kind,1,!felled);
    if(felled){
      const dy=Math.sign(item.y-actor.y);
      const dx=Math.sign(item.x-actor.x)||(dy===0?actor.facing:0);
      const end={x:G.clamp(item.x+dx,0,T.size-1),y:G.clamp(item.y+dy,0,T.size-1)};
      if(!stored)G.items.pile(kind,1,end.x,end.y);
      G.feedback.fall(actor,item,stored?actor:end);
    }
    item.hits--;
    item.shake = G.clock + .24;
    // 回声在画面外干活不出声，画面内音量减半（§32.1.4）。
    const audible = actor === G.player ? 1 : C.visible?.(item.x, item.y) ? .5 : 0;
    if (audible) G.audio?.effect(kind === 'wood' ? 'chop' : 'strike', audible);
    G.emit('performed', actor, { type: 'act', action: kind === 'wood' ? 'chop' : 'strike', targetKind: item.kind, x: item.x, y: item.y });
    if (actor === G.player) G.say(stored ? `+1 ${G.items.name(kind)}` : D.text.full);
    if (item.kind === 'tree' && G.hash(item.id, item.hits, G.seed + G.tide.day) < R.podChance) {
      G.items.pile('pod', 1, item.x, item.y);
    }
    if (item.hits === 0) {
      if(felled||item.kind==='rock')G.feedback.impact(actor,item);
      if (item.kind === 'tree' || item.kind === 'deadwood') {
        item.kind = 'stump';
        item.cutDay = G.tide.day;
        item.floodedNights = 0;
      } else {
        item.scale = 0;
        G.items.remove(G.rocks, item);
        refresh();
      }
    }
    return true;
  }

  function approach(actor, item, run, options = {}) {
    if (item.hidden) return false;
    const range = options.range ?? 1;
    const near = Math.max(Math.abs(actor.gx-item.x), Math.abs(actor.gy-item.y)) <= range;
    if (!near && !G.actor.route(actor, item, range > 0)) {
      if (actor === G.player) G.say(D.text.ledge);
      return false;
    }
    actor.action = { item, run, range, duration: options.duration || 0, elapsed: 0, repeat: options.repeat };
    return true;
  }
  function updateAction(actor, dt) {
    const action = actor.action;
    if (!action) return;
    const { item } = action;
    if (item.hidden) { actor.action = null; return; }
    if (Math.max(Math.abs(actor.gx-item.x), Math.abs(actor.gy-item.y)) > action.range) {
      if (!actor.motion && !actor.route.length) {
        actor.action = null;
        if (actor === G.player) G.say(D.text.ledge);
      }
      return;
    }
    if (actor.motion) return;
    actor.route.length = 0;
    actor.destination = null;
    action.elapsed += dt;
    if (action.elapsed + 1e-7 < action.duration) return;
    action.elapsed = 0;
    const again = action.run(actor, item);
    if ((!action.repeat || !again) && actor.action === action) actor.action = null;
  }

  function on(kind, callback) { handlers.set(kind, callback); }
  function interact(item, long, x, y) {
    const handler = handlers.get(item.kind);
    return handler ? handler(item, long, x, y) !== false : false;
  }
  function farmOne(actor, item) {
    work(actor, item);
    return !item.hidden && item.kind !== 'stump' && item.hits > 0;
  }
  for (const kind of ['tree','deadwood','rock']) {
    on(kind, (item, long, x, y) => {
      const task = () => approach(G.player, item, farmOne, { duration: duration(item), repeat: true });
      if (long) G.ui.openRing(x, y, [[kind === 'rock' ? '敲石' : '砍伐', task], ['走近', () => G.actor.route(G.player, item, true)]]);
      else task();
    });
  }
  on('pile', (item, long) => approach(G.player, item, actor => G.items.take(actor, item, item.material, long)));
  function yardMenu(item, x, y, all) {
    const choices = Object.entries(item.stock).filter(([, amount]) => amount)
      .map(([kind]) => [`取${G.items.name(kind)}`, () => approach(G.player, item, actor => G.items.take(actor, item, kind, all))]);
    if (G.player.carry.length) {
      choices.unshift(['全存', () => approach(G.player, item, actor => G.items.store(actor, item, null, true))]);
    }
    if (G.build?.canRemove(item)) choices.push(['拆除', () => G.build.confirmRemove(item)]);
    if (choices.length > 4) {
      const more = choices.splice(3);
      choices.push(['更多', () => G.ui.openRing(x, y, more)]);
    }
    if (choices.length) G.ui.openRing(x, y, choices);
    else G.say(D.text.yardEmpty);
  }
  on('yard', (item, long, x, y) => {
    if (long) { yardMenu(item, x, y, true); return; }
    if (G.player.carry.length) approach(G.player, item, actor => G.items.store(actor, item));
    else {
      const available = Object.keys(item.stock).filter(kind => item.stock[kind]);
      if (available.length === 1) approach(G.player, item, actor => G.items.take(actor, item, available[0]));
      else yardMenu(item, x, y, false);
    }
  });

  function homeOptions(item, x, y, extra = []) {
    const dawn = G.tide.t >= D.tide.riseAt;
    // 第 9 步、第 6 天退潮还没到：一路等到第 6 天 0:40（§32.2.2）。
    const low = G.story?.waitsForLowTide?.();
    const O = D.objective;
    G.ui.openRing(x, y, [
      ['回家', () => approach(G.player, item, actor => { actor.home = item; G.say(D.text.home); })],
      [low ? O.waitLow : dawn ? '等天亮' : '等黄昏', () => approach(G.player, item, () => {
        const started = low ? G.tide.waitFor(low.day, low.t, O.waitingLow) : G.tide.wait(dawn ? 0 : D.tide.riseAt);
        if (!started) G.say(D.text.waitHere);
      })], ...extra
    ]);
  }
  on('home', (item, long, x, y) => {
    if (long) homeOptions(item, x, y);
    else approach(G.player, item, actor => {
      actor.home = item;
      G.say(D.text.home);
      G.emit('visitHome', item);
    });
  });

  G.resources = { work, duration, material, refresh, approach, updateAction, on, canInteract: item => handlers.has(item.kind), homeOptions };
  G.interact = interact;
  G.on('playerStep', updateAction);
  G.on('long', (x, y) => {
    if (G.mode || G.player.dead) return;
    const actor = G.player;
    const hit = C.pick(x, y);
    G.cancelMove('long');
    if (C.hitsPlayer(x, y, hit)) { G.items.drop(actor, true); return; }
    if (hit?.item) interact(hit.item, true, x, y);
  });
  G.on('highTide', () => {
    for (const tree of G.trees) if (tree.kind === 'tree') {
      tree.floodedNights = G.tide.wet(tree.x, tree.y) ? (tree.floodedNights || 0) + 1 : 0;
      if (tree.floodedNights >= 2) {
        tree.kind = 'deadwood';
        tree.hits = R.deadwoodHits;
      }
    }
  });
  G.on('dawn', day => {
    for (const tree of G.trees) {
      const i = T.index(tree.x, tree.y);
      if (tree.kind === 'stump' && day - tree.cutDay >= R.regrow &&
        !G.tide.wet(tree.x, tree.y) && !(T.flags[i] & (D.flags.NOGROW | D.flags.STRUCT))) {
        tree.kind = 'tree';
        tree.hits = R.treeHits;
      }
    }
  });
  G.on('drawWorld', (g) => {
    const item = G.player.action?.item;
    if (!item || item.hidden) return;
    const p = C.screen(item.x, item.y);
    g.strokeStyle = '#fff5e2d9';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(p.x, p.y, C.cell*.55, C.cell*.25, 0, 0, Math.PI*2);
    g.stroke();
  });
})();
