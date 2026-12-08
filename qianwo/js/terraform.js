(() => {
  'use strict';
  const D = G.data;
  const A = D.terraform.actions;
  const T = G.terrain;
  const F = D.flags;
  const C = G.camera;
  const queue = [];
  const effects = [];
  const painted = new Set();
  let last;
  let job;
  let operation = 'raise';
  let notice;
  const ui = G.ui;
  const tool = ui.button('捏', toggle, {id:'terraform-button'});
  const switcher = document.createElement('div');
  switcher.id = 'terrain-tools';
  switcher.hidden = true;
  const status = document.createElement('div');
  status.id = 'terrain-status';
  status.hidden = true;
  for (const [name, data] of Object.entries(A)) {
    const button = ui.button(data.name, () => setOperation(name));
    button.dataset.operation = name;
    button.prepend(ui.icon(name));
    switcher.append(button);
  }
  G.hud.root.append(tool, switcher, status);

  function setOperation(action) {
    if (!A[action]) return;
    operation = action;
    for (const button of switcher.children) button.setAttribute('aria-pressed', String(button.dataset.operation === action));
  }
  function toggle() {
    if (G.paused || G.mode && G.mode !== 'terraform') return;
    const active = G.mode !== 'terraform';
    G.mode = active ? 'terraform' : null;
    tool.setAttribute('aria-pressed', String(active));
    switcher.hidden = status.hidden = !active;
    if (active) G.hints.show('terraform');
  }
  function at(x, y, actor) {
    return (G.resourceIndex.at(x, y).some(item => item.kind !== 'stump' && !item.hidden) ||
      [G.player, ...(G.echoes?.list || []), ...(G.beasts?.list || [])].some(item =>
        !item.dead && item.gx === x && item.gy === y) ||
      (actor.gx === x && actor.gy === y));
  }
  function problem(action, target, actor, placement = false) {
    const {x,y} = target;
    if (!T.inside(x,y)) return D.text.noTarget;
    const i = T.index(x,y);
    const flags = T.flags[i];
    const height = T.h[i];
    const material = T.mat[i];
    if (action === 'raise') {
      if (height >= D.maxHeight || material === D.materials.ancient || flags & F.STRUCT ||
        (!placement && at(x,y,actor))) return D.text.noRaise;
      if (!placement && !G.items.count(actor,'soil')) return D.text.needSoil;
    }
    if (action === 'dig' && (height <= D.minHeight || material === D.materials.ancient || flags & (F.FORT|F.STRUCT) ||
      (actor.kind === 'echo' && flags & F.BUILT))) return D.text.noDig;
    if (action === 'fort') {
      if (flags & F.FORT) return D.text.fortDone;
      if (material !== D.materials.earth && material !== D.materials.sand) return D.text.noFort;
      if (!placement && !G.items.count(actor,'stone')) return D.text.needStone;
    }
    return null;
  }
  function time(action, target) {
    return A[action].time ?? D.terraform.digging[T.mat[T.index(target.x,target.y)]]?.time ?? Infinity;
  }
  function transform(actor, action, target) {
    const failure = problem(action, target, actor);
    if (failure) return false;
    const {x,y} = target;
    const i = T.index(x,y);
    const original = T.h[i];
    const mat = T.mat[i];
    const cost = A[action].cost;
    if (cost) G.items.use(actor,cost);
    T.batch(() => {
      if (action === 'raise') {
        T.setHeight(x,y,original+1,D.materials.earth);
        T.setFlag(x,y,F.BUILT);
      } else if (action === 'dig') {
        T.setHeight(x,y,original-1);
        const kind = D.terraform.digging[mat].item;
        G.items.add(actor,kind);
        if (actor === G.player) G.say(`+1 ${G.items.name(kind)}`);
      } else T.setFlag(x,y,F.FORT);
    });
    if (action !== 'fort') effects.push({x, y, h:T.h[i], action, end:G.clock+D.terraform.animation});
    G.audio.effect(action);
    G.emit('performed', actor, {type:'act', action, targetKind:'terrain', x, y, height:T.h[i], material:mat});
    return true;
  }
  function gnaw(x, y, elapsed) {
    const i = T.index(x,y);
    if (!T.inside(x,y) || T.h[i] <= D.minHeight || T.mat[i] === D.materials.ancient || T.flags[i] & F.STRUCT) return false;
    const fortified = T.flags[i] & F.FORT;
    if (elapsed < (fortified ? D.terraform.fortifiedGnaw : D.terraform.gnaw)) return false;
    T.batch(() => {
      T.setHeight(x,y,T.h[i]-1,D.materials.earth);
      if (fortified) T.setFlag(x,y,F.FORT,false);
    });
    G.emit('gnaw', x, y);
    return true;
  }
  function enqueue(target, dragging = false, action = operation) {
    const found = queue.findIndex(item => item.x === target.x && item.y === target.y);
    if (found >= 0) {
      if (!dragging) {
        if (job?.item === queue[found]) {
          job = null;
          G.player.route.length = 0;
          G.player.destination = null;
        }
        queue.splice(found,1);
      }
      return false;
    }
    if (queue.length >= D.terraform.maxQueue) {
      if (!dragging) G.say(D.text.queueFull);
      return false;
    }
    const failure = problem(action,target,G.player,true);
    if (failure) { if (!dragging) G.say(failure); return false; }
    queue.push({...target, action});
    notice = undefined;
    return true;
  }
  function abort() {
    if (!queue.length) return;
    queue.length = 0;
    job = null;
    last = null;
    painted.clear();
    G.say(D.text.cancelled);
  }
  function process(actor,dt) {
    if (!queue.length || actor.action || actor.dead) return;
    if (!job) {
      const closest = [...queue].sort((a,b) => G.distance(actor,a)-G.distance(actor,b));
      const item = closest.find(task => !A[task.action].cost || G.items.count(actor,A[task.action].cost));
      if (!item) {
        const cost = A[closest[0].action].cost;
        const key = cost === 'soil' ? D.text.needSoil : D.text.needStone;
        if (notice !== key) { G.say(key); notice = key; }
        return;
      }
      notice = undefined;
      if (!G.actor.route(actor,item,true,{excludeGoal:item.action==='raise'})) {
        queue.splice(queue.indexOf(item),1);
        G.say(D.text.ledge);
        return;
      }
      job = { item, elapsed:0 };
    }
    if (actor.motion || actor.route.length) return;
    const {item} = job;
    if (Math.max(Math.abs(item.x-actor.gx), Math.abs(item.y-actor.gy)) > 1) {
      queue.splice(queue.indexOf(item),1);
      job=null;
      G.say(D.text.ledge);
      return;
    }
    job.elapsed += dt;
    if (job.elapsed + 1e-7 < time(item.action,item)) return;
    const error = problem(item.action,item,actor);
    if (error) G.say(error);
    else transform(actor,item.action,item);
    queue.splice(queue.indexOf(item),1);
    job = null;
  }
  function stroke(x,y,first,sx,sy) {
    if (G.mode !== 'terraform') return;
    if (first) {
      last = {x:sx,y:sy};
      painted.clear();
    }
    last ||= {x,y};
    const count = Math.max(1, Math.ceil(Math.hypot(x-last.x,y-last.y)/(C.cell*.34)));
    for (let i=0;i<=count;i++) {
      const p = C.pick(G.mix(last.x,x,i/count),G.mix(last.y,y,i/count),false);
      if (!p) continue;
      const index = T.index(p.x,p.y);
      if (painted.has(index)) continue;
      painted.add(index);
      enqueue(p,true);
    }
    last = {x,y};
  }
  setOperation(operation);
  G.terraform = { queue, enqueue, transform, time, problem, gnaw, toggle, abort };
  G.on('world', () => {
    queue.length = 0;
    effects.length = 0;
    job = null;
    notice = undefined;
    if (G.mode === 'terraform') toggle();
  });
  G.on('tap',(x,y) => {
    if (G.mode !== 'terraform') return;
    const pick = C.pick(x,y,false);
    if (pick) enqueue(pick);
  });
  G.on('stroke', stroke);
  G.on('strokeEnd', () => { last=null; painted.clear(); });
  G.on('shortcut', name => {
    if (name === 'terraform' || (name === 'pause' && G.mode === 'terraform')) toggle();
    else if (G.mode === 'terraform') setOperation(name);
  });
  G.on('interrupt', reason => {
    if (reason === 'tap' || reason === 'manual' || reason === 'dash') abort();
    else job = null;
  });
  G.on('playerStep',process);
  G.on('frame', () => {
    if (status.hidden) return;
    const action = A[operation];
    status.textContent = `${action.name} · ${action.label}${action.cost ? ' · 背上有 '+G.items.count(G.player,action.cost)+' '+G.items.name(action.cost) : ''} · 队列 ${queue.length} 格`;
  });
  G.on('drawWorld', g => {
    for (const [i,item] of queue.entries()) {
      const p = C.screen(item.x,item.y);
      g.strokeStyle = '#fff3d6b8';
      g.fillStyle = i === 0 ? '#f8e6b9da' : '#efe8d4ad';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(p.x,p.y-4,7,0,Math.PI*2);
      g.stroke();
      g.font = 'bold 13px sans-serif';
      g.textAlign = 'center';
      g.fillText(A[item.action].marker,p.x,p.y);
      G.render.ellipse(g,p.x+8,p.y-10,2,2,'#fff6d9');
    }
    for (let i=effects.length-1;i>=0;i--) {
      const effect = effects[i];
      if (G.clock >= effect.end) { effects.splice(i,1); continue; }
      const f = (effect.end-G.clock)/D.terraform.animation;
      const {x,y}=C.screen(effect.x,effect.y,effect.h);
      const s=C.cell*(.5+.1*f);
      g.save();
      g.globalAlpha=f*.8;
      G.render.polygon(g,effect.action==='raise'?'#dfc489':'#b38362',[[x-s,y-s*.1-8*f],[x,y-s*.45-8*f],[x+s,y-s*.1-8*f],[x,y+s*.36-8*f]]);
      g.restore();
    }
  });
})();
