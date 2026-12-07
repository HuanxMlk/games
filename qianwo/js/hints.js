(() => {
  'use strict';
  const bubble = document.createElement('div');
  bubble.id = 'hint';
  bubble.hidden = true;
  G.hud.root.append(bubble);
  let seen = new Set();
  let active;
  let steps = 0;
  let pending = [];

  function show(id, entity = G.player, text = G.data.hints[id]) {
    if (!text || seen.has(id) || pending.some(item => item.id === id)) return;
    const hint = { id, entity, text };
    if (active) { pending.push(hint); return; }
    seen.add(id);
    active = hint;
    active.end = G.clock + 6;
    bubble.textContent = text;
    bubble.hidden = false;
  }
  function clear(id) {
    pending = pending.filter(hint => hint.id !== id);
    if (active?.id !== id) return;
    active = null;
    bubble.hidden = true;
    const next = pending.shift();
    if (next) show(next.id, next.entity, next.text);
  }
  G.hints = { show, clear, pack: () => [...seen], restore(list) {
    seen = new Set(list || []);
    pending = [];
    active = null;
    bubble.hidden = true;
  } };
  G.on('world', () => { G.hints.restore([]); steps = 0; });
  G.on('ready', () => show('walk'));
  G.on('arrive', actor => {
    if (actor !== G.player) return;
    clear('walk');
    if (++steps >= 2 && !seen.has('chop') && !pending.some(hint=>hint.id==='chop')) {
      const tree = G.trees.filter(item => item.kind === 'tree')
        .sort((a, b) => G.distance(actor,a)-G.distance(actor,b))[0];
      if (tree && G.distance(actor, tree) < 8) show('chop', tree);
    }
  });
  G.on('carry', (kind, count) => {
    clear('chop');
    if (count >= G.player.capacity) show('full');
    else if (G.build) show('carry', G.blueprints[0] || G.player);
  });
  G.on('ringOpened', () => show('hold'));
  G.on('dash', actor => { if (actor === G.player) show('dash'); });
  G.on('dusk', () => show('dusk', G.player,
    `${G.data.hints.dusk}：今晚会涨到 ${G.tide.prediction().high} 层，你在 ${Math.round(G.player.h)} 层`));
  G.on('frame', () => {
    if (!active) return;
    if (G.paused) { bubble.hidden = true; return; }
    bubble.hidden = false;
    if (G.clock >= active.end) { clear(active.id); return; }
    const item = active.entity;
    const p = G.camera.screen(item.x, item.y, item.h);
    bubble.style.left = G.clamp(p.x, Math.min(200,G.camera.w/2), Math.max(G.camera.w-200,G.camera.w/2)) + 'px';
    bubble.style.top = G.clamp(p.y - G.camera.cell * 2, 85, G.camera.h - 45) + 'px';
  });
})();
