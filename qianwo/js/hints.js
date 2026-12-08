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
  const labels = [];

  function noteLabel(g, text, x, y) {
    if (!active) return;
    const size = g.measureText(text);
    labels.push({ left: x - size.width / 2, right: x + size.width / 2,
      top: y - size.actualBoundingBoxAscent, bottom: y + size.actualBoundingBoxDescent });
  }

  function place(p, camera) {
    const width = bubble.offsetWidth;
    const height = bubble.offsetHeight;
    const side = width / 2 + 8;
    const safe=G.ui.insets();
    const x = G.clamp(p.x, side+safe.left, camera.w-side-safe.right);
    const minTop = Math.max(safe.top, 85 - height);
    const maxTop = camera.h - height - safe.bottom;
    const preferred = G.clamp(p.y - camera.cell * 2 - height, minTop, camera.h - height - 45);
    const nearby = labels.filter(label => label.left < x + side && label.right > x - side);
    const gap = 6;
    const fits = top => top >= minTop && top <= maxTop &&
      nearby.every(label => top + height + gap <= label.top || top >= label.bottom + gap);
    let top = preferred;
    if (!fits(preferred)) {
      const alternatives = nearby.flatMap(label => [label.top - height - gap, label.bottom + gap]);
      top = alternatives.filter(fits).sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0] ?? preferred;
    }
    bubble.style.left = x + 'px';
    bubble.style.top = top + 'px';
  }

  function show(id, entity = G.player, text = G.data.hints[id]) {
    if (!text || seen.has(id) || pending.some(item => item.id === id)) return;
    const hint = { id, entity, text };
    if (active) { pending.push(hint); return; }
    seen.add(id);
    active = hint;
    active.end = G.clock + 6;
    bubble.textContent = text;
    bubble.hidden = false;
    G.emit('hintShown',id,text);
  }
  function clear(id) {
    pending = pending.filter(hint => hint.id !== id);
    if (active?.id !== id) return;
    active = null;
    bubble.hidden = true;
    const next = pending.shift();
    if (next) show(next.id, next.entity, next.text);
  }
  G.hints = { show, clear, noteLabel, pack: () => [...seen], restore(list) {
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
  let expansionAt=0;
  G.on('world',()=>{expansionAt=0;});
  G.on('step',()=>{
    if(active&&G.clock>=active.end)clear(active.id);
    if(G.clock<expansionAt||seen.has('expand')||pending.some(hint=>hint.id==='expand'))return;
    expansionAt=G.clock+.25;
    const capacity=G.build.capacity;
    const filled=G.echoes.list.filter(actor=>!actor.temporary).length>=capacity;
    if(capacity<=0||capacity>=12||!filled||!G.build.canAffordMonument())return;
    const monument=G.structs.filter(item=>item.kind==='monument'&&!item.hidden)
      .reduce((nearest,item)=>!nearest||G.distance(item,G.player)<G.distance(nearest,G.player)?item:nearest,null);
    if(monument)show('expand',monument);
  });
  G.on('frame', () => {
    if (active) {
      bubble.hidden = G.paused;
      if (!bubble.hidden && active) {
        const item = active.entity;
        const camera = G.camera;
        place(camera.screen(item.x, item.y, item.h), camera);
      }
    }
    labels.length = 0;
  });
})();
