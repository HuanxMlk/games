(() => {
  'use strict';
  const C = G.camera;
  const canvas = document.getElementById('world');
  const D = G.data.gestures;
  const keys = new Set();
  const pointers = new Map();
  let drag = null;
  let multi = false;
  let aim = { x: 0, y: 0 };
  let mouse;
  let mouseAt = -Infinity;
  const queue = [];
  const vectors = { d:[1,0], arrowright:[1,0], a:[-1,0], arrowleft:[-1,0],
    s:[0,1], arrowdown:[0,1], w:[0,-1], arrowup:[0,-1] };
  const axis = (positive, negative) => Number(keys.has(positive[0]) || keys.has(positive[1]))
    - Number(keys.has(negative[0]) || keys.has(negative[1]));

  function pair() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || G.paused) return;
    document.activeElement?.blur?.();
    canvas.setPointerCapture(event.pointerId);
    const p = { x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY, time: performance.now(), distance: 0 };
    pointers.set(event.pointerId, p);
    if (pointers.size > 1) {
      multi = true;
      drag = null;
      return;
    }
    p.timer = setTimeout(() => {
      if (multi || p.distance >= D.tapRadius || G.mode === 'terraform') return;
      p.long = true;
      G.emit('long', p.x, p.y);
    }, D.holdMs);
  });
  canvas.addEventListener('pointermove', event => {
    aim = { x: event.clientX, y: event.clientY };
    mouse = event.pointerType === 'mouse' ? aim : undefined;
    if (mouse) mouseAt = performance.now();
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    const before = pointers.size > 1 ? pair() : null;
    pointer.x = aim.x;
    pointer.y = aim.y;
    pointer.distance = Math.max(pointer.distance, Math.hypot(pointer.x - pointer.sx, pointer.y - pointer.sy));
    if (before) {
      const after = pair();
      C.pan(after.x - before.x, after.y - before.y);
      if (before.gap > 0 && after.gap > 0) C.zoom(C.cell * after.gap / before.gap, after.x, after.y);
      return;
    }
    if (multi || pointer.long || pointer.distance < D.tapRadius) return;
    clearTimeout(pointer.timer);
    if (G.mode === 'terraform') {
      G.emit('stroke', pointer.x, pointer.y, !pointer.stroke, pointer.sx, pointer.sy);
      pointer.stroke = true;
      return;
    }
    if (G.mode || (performance.now() - pointer.time < D.swipeMs && pointer.distance > D.swipeDistance && !drag)) return;
    if (!drag) G.cancelMove?.('manual');
    drag = pointer;
  });
  canvas.addEventListener('pointerleave', () => { mouse = undefined; });
  function release(event, cancelled) {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    pointers.delete(event.pointerId);
    clearTimeout(p.timer);
    drag = null;
    if (multi) {
      if (!pointers.size) multi = false;
      return;
    }
    if (cancelled) return;
    if (p.long) { G.emit('longRelease', event.clientX, event.clientY); return; }
    const elapsed = performance.now() - p.time;
    const dx = event.clientX - p.sx;
    const dy = event.clientY - p.sy;
    if (p.stroke) G.emit('strokeEnd');
    else if (elapsed < D.swipeMs && Math.hypot(dx, dy) > D.swipeDistance && !G.mode) G.actor.dash(G.player, dx, dy);
    else if (elapsed <= D.tapMs && p.distance < D.tapRadius) {
      if (G.tide?.waitUntil !== null) G.tide.stopWait();
      else G.emit('tap', event.clientX, event.clientY);
    }
  }
  canvas.addEventListener('pointerup', event => release(event, false));
  canvas.addEventListener('pointercancel', event => release(event, true));
  canvas.addEventListener('lostpointercapture', event => release(event, true));
  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (!G.paused) G.emit('long', event.clientX, event.clientY);
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    C.zoom(C.cell * Math.exp(-event.deltaY * .0015), event.clientX, event.clientY);
  }, { passive: false });

  const shortcuts = { r:'record', f:'terraform', '1':'raise', '2':'dig', '3':'fort', b:'build', m:'map', escape:'pause' };
  document.addEventListener('keydown', event => {
    if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key.startsWith('arrow') || shortcuts[key]) event.preventDefault();
    if(key==='escape'&&!event.repeat&&G.handleEscape){G.handleEscape();return;}
    if (!G.paused && !G.cinema?.active && vectors[key]) {
      if (!event.repeat && !keys.has(key)) {
        const [x, y] = vectors[key];
        queue.push({ x, y, at: performance.now() });
        if (queue.length > G.data.handling.pressQueue) queue.shift();
      }
      keys.add(key);
    }
    if (event.repeat) return;
    if (shortcuts[key]) G.emit('shortcut', shortcuts[key]);
    if (G.paused) return;
    if (key === 'q') G.items?.drop(G.player, event.shiftKey);
    if (key === ' ') {
      // 冲刺方向：按着的方向键 → 最近 1.5 秒动过的鼠标 → 上一步的方向（§32.1.2）。
      const held = { x: axis(['d', 'arrowright'], ['a', 'arrowleft']), y: axis(['s', 'arrowdown'], ['w', 'arrowup']) };
      if (held.x || held.y) G.actor.dash(G.player, held.x, held.y);
      else if (mouse && performance.now() - mouseAt <= G.data.handling.dashMouse * 1000) {
        const point = C.screen(G.player.x, G.player.y, G.player.h);
        G.actor.dash(G.player, aim.x - point.x, aim.y - point.y);
      } else {
        const last = G.player.lastDir || { x: 0, y: 1 };
        G.actor.dash(G.player, last.x, last.y);
      }
    }
  });
  document.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  function clearMovement() {
    keys.clear();
    for (const pointer of pointers.values()) clearTimeout(pointer.timer);
    pointers.clear();
    multi = false;
    drag = mouse = undefined;
    queue.length = 0;
  }
  window.addEventListener('blur', clearMovement);
  G.on('world', clearMovement);
  G.on('frame', () => { if (queue.length && (G.paused || G.cinema?.active || G.mode)) queue.length = 0; });
  const matches = (entry, d) => entry.x && entry.x === Math.sign(d.x) || entry.y && entry.y === Math.sign(d.y);
  G.input = {
    direction() {
      if (drag) {
        const actor = G.render.position(G.player);
        const point = G.settings.movement === 'joystick' ? {x: drag.sx, y: drag.sy} : C.screen(actor.x, actor.y, actor.h);
        const x = drag.x - point.x;
        const y = drag.y - point.y;
        const distance = Math.hypot(x, y);
        const angle = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI / 4;
        if (distance > G.data.handling.dragDeadzone) return { x: Math.round(Math.cos(angle)), y: Math.round(Math.sin(angle)),
          rate: G.clamp(distance / G.data.handling.dragDistance, G.data.handling.dragMin, 1) };
      }
      return { x: axis(['d', 'arrowright'], ['a', 'arrowleft']), y: axis(['s', 'arrowdown'], ['w', 'arrowup']) };
    },
    aim: () => aim,
    mouse: () => mouse,
    // 最近一次按下：斜向合并、中途掉头、打断自动行动用。
    press: () => queue[queue.length - 1],
    // 队首：一步结束、没按着方向键时走它。
    nextPress: () => queue[0],
    consumePress(entry) {
      if (!entry) { queue.length = 0; return; }
      const index = queue.indexOf(entry);
      if (index >= 0) queue.splice(index, 1);
    },
    // 按着方向键起步：用掉最早一个同向的按下，让每次轻点只算一步。
    consumeHeld(direction) {
      const index = queue.findIndex(entry => matches(entry, direction));
      if (index >= 0) queue.splice(index, 1);
    },
    // 掉头：用掉触发它的那次按下，并清掉与新方向相反的项。
    consumeTurn(direction) {
      for (let i = queue.length - 1; i >= 0; i--) if (matches(queue[i], direction)) { queue.splice(i, 1); break; }
      for (let i = queue.length - 1; i >= 0; i--) if (matches(queue[i], { x: -direction.x, y: -direction.y })) queue.splice(i, 1);
    },
    clearMovement,
    drawProgress(g, x, y, r, f) {
      g.beginPath();
      g.arc(x, y, r, -Math.PI / 2, (-.5 + f * 2) * Math.PI);
      g.stroke();
    }
  };
  G.on('drawWorld', context => {
    const p = pointers.size === 1 && !multi && !G.mode ? pointers.values().next().value : null;
    if (!p || p.distance >= D.tapRadius || p.long) return;
    const f = G.clamp((performance.now() - p.time - 160) / (D.holdMs - 160), 0, 1);
    if (!f) return;
    context.strokeStyle = '#f2eee4c0';
    context.lineWidth = 2;
    G.input.drawProgress(context, p.x, p.y, 23, f);
  });
})();
