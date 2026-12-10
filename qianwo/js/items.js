(() => {
  'use strict';
  const D = G.data;
  const T = G.terrain;
  const rules = D.storage;
  const C = G.camera;
  const name = kind => D.items[kind]?.name || '';
  const count = (actor, kind) => actor.carry.reduce((n, item) => n + Number(item === kind), 0);
  function use(actor, kind, amount = 1) {
    if (count(actor, kind) < amount) return false;
    for (let i = 0; i < amount; i++) actor.carry.splice(actor.carry.lastIndexOf(kind), 1);
    return true;
  }

  function pile(kind, amount, x, y, extra = {}) {
    const valid = D.items[kind] && kind !== 'key' && amount > 0;
    if (!valid) return null;
    x = Math.round(x);
    y = Math.round(y);
    let first;
    for (let radius = 0; radius < T.size; radius++) {
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius || !T.inside(x+dx, y+dy)) continue;
        let spot = G.piles.find(p => p.x === x + dx && p.y === y + dy && p.material === kind && p.source === extra.source && p.driftDay === extra.driftDay);
        if (!spot) {
          spot = G.entity('pile', x + dx, y + dy, { material: kind, count: 0, ...extra });
          G.piles.push(spot);
        }
        const added = Math.min(rules.pileMax - spot.count, amount);
        if (added && !first) first = spot;
        spot.count += added;
        amount -= added;
        if (!amount) return first;
      }
    }
    return first;
  }

  function add(actor, kind, amount = 1, dropExcess = true) {
    if (kind === 'key') {
      if (actor === G.player) G.keys = Math.min(3, G.keys + amount);
      return amount;
    }
    const accepted = Math.min(amount, Math.max(0, actor.capacity - actor.carry.length));
    for (let i = 0; i < accepted; i++) actor.carry.push(kind);
    if (accepted && actor === G.player) G.emit('carry', kind, actor.carry.length);
    if (amount > accepted && dropExcess) pile(kind, amount - accepted, actor.gx, actor.gy);
    return accepted;
  }

  function drop(actor, all = false) {
    if (!actor.carry.length) {
      if (actor === G.player) G.say(D.text.empty);
      return 0;
    }
    const size = all ? actor.carry.length : 1;
    for (let i = 0; i < size; i++) {
      const kind = actor.carry.pop();
      pile(kind, 1, actor.gx, actor.gy);
      G.emit('performed', actor, { type: 'put', material: kind, x: actor.gx, y: actor.gy, targetKind: 'pile' });
    }
    G.audio?.effect('drop');
    return size;
  }
  function remove(list, entity) {
    const i = list.indexOf(entity);
    if (i >= 0) list.splice(i, 1);
    entity.hidden = true;
  }
  function take(actor, source, kind, all = false) {
    const yard = source.kind === 'yard' || source.kind === 'mill';
    kind ||= source.material;
    if (source.hidden || !D.items[kind]) return 0;
    const stock = yard ? source.stock[kind] : source.count;
    if (!stock) return 0;
    const number = add(actor, kind, Math.min(stock, all ? actor.capacity : 1), false);
    if (!number) {
      if (actor === G.player) G.say(D.text.full);
      return 0;
    }
    if (!yard) {
      source.count -= number;
      if (!source.count) remove(G.piles, source);
    } else source.stock[kind] -= number;
    if (source.source && kind === 'amber') G.emit('income', source.source, number);
    for (let i = 0; i < number; i++) G.emit('performed', actor, { type: 'take', material: kind, x: source.x, y: source.y, targetKind: source.kind });
    if (actor === G.player) {
      const amber = kind === 'amber';
      G.say(`+${number} ${name(kind)}`, G.player, amber ? 2.5 : 1.5, amber ? G.build?.amberNote() : undefined);
    }
    G.audio?.effect('take');
    return number;
  }

  function store(actor, yard, kind, all = false) {
    if (yard.hidden) return 0;
    const contents = kind ? actor.carry.filter(item => item === kind) : actor.carry.slice().reverse();
    let stored = 0;
    for (const item of contents) {
      const quantity = yard.stock[item] || 0;
      const kinds = Object.values(yard.stock).filter(Boolean).length;
      if (quantity < rules.yardMax && (quantity || kinds < rules.yardKinds)) {
        use(actor, item);
        yard.stock[item] = quantity + 1;
        stored++;
        G.emit('performed', actor, { type: 'put', material: item, x: yard.x, y: yard.y, targetKind: 'yard' });
      }
      if (!all) break;
    }
    if (stored) G.audio?.effect('drop');
    else if (actor === G.player) G.say(D.text.yardFull);
    return stored;
  }

  function yard(x, y) {
    const site = G.entity('yard', x, y, { stock: {} });
    G.structs.push(site);
    T.setFlag(x, y, D.flags.STRUCT);
    return site;
  }

  function glyph(g, kind, x, y, size, glow = true) {
    const { ellipse, polygon } = G.render;
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    const color = D.items[kind]?.color || '#ece4d4';
    if (kind === 'wood') {
      g.strokeStyle = '#754b36';
      g.lineCap = 'round';
      g.lineWidth = .27;
      g.beginPath();
      g.moveTo(-.45,-.13);
      g.lineTo(.47,.10);
      g.moveTo(-.32,.22);
      g.lineTo(.38,-.25);
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = .16;
      g.stroke();
    } else if (kind === 'stone') {
      polygon(g, '#716c66', [[-.48,.17],[-.27,-.29],[.25,-.37],[.48,.13],[.29,.29]]);
      polygon(g, color, [[-.48,.17],[-.27,-.29],[.25,-.37],[.29,-.02]]);
    } else if (kind === 'soil') {
      ellipse(g, 0, .03, .49, .28, '#764d3c');
      ellipse(g, -.09, -.08, .32, .22, color);
    } else {
      if (glow && kind === 'amber') ellipse(g, 0, 0, .62, .55, '#cbabff23');
      polygon(g, color, [[0,-.44],[.32,-.03],[0,.41],[-.32,-.03]]);
      polygon(g, '#fff5dc77', [[0,-.44],[.12,-.03],[0,.25],[-.26,-.03]]);
    }
    g.restore();
  }

  function drawPile(g, entity) {
    const p = C.screen(entity.x, entity.y);
    const s = C.cell;
    const size = s * (entity.fragment ? .65 : .9);
    G.render.ellipse(g, p.x, p.y + 3, s * .52, s * .21, '#16253049');
    if(entity.source==='firefly'&&entity.driftDay===G.tide.day&&G.tide.t<G.data.nights.firefly.wetMark){
      const opacity=(1-G.tide.t/G.data.nights.firefly.wetMark)*.55;
      G.render.ellipse(g,p.x,p.y+2,s*.64,s*.27,`rgba(161,139,212,${opacity})`);
    }
    for (let i = 0; i < Math.min(entity.count, 5); i++) {
      glyph(g, entity.material, p.x + (i%3 - 1) * s * .23, p.y - Math.floor(i/3) * s * .23 - 2, size * .7);
    }
  }

  function drawYard(g, entity) {
    const p = C.screen(entity.x, entity.y);
    const s = C.cell;
    const { polygon } = G.render;
    g.save();
    g.translate(p.x, p.y);
    g.scale(s, s);
    polygon(g, '#624d39', [[-.56,-.18],[-.38,-.47],[.47,-.47],[.58,-.15],[.45,.28],[-.51,.28]]);
    polygon(g, '#b79265', [[-.56,-.18],[.58,-.15],[.45,.28],[-.51,.28]]);
    polygon(g, '#453d31', [[-.41,-.13],[.44,-.12],[.32,.12],[-.29,.12]]);
    const contents = Object.entries(entity.stock).filter(([, amount]) => amount);
    contents.forEach(([kind, amount], i) => {
      const n = Math.min(4, Math.ceil(amount / 5));
      for (let j = 0; j < n; j++) glyph(g, kind, (i % 2 - .5) * .48, -.03 - Math.floor(i / 2) * .24 - j * .14, .47, false);
    });
    g.restore();
  }

  G.items = { name, count, use, add, drop, pile, store, take, yard, remove, glyph };
  G.interactables = () => {
    const items = [...G.piles, ...G.structs];
    G.emit('interactables', items);
    return items;
  };
  G.renderEntities = bounds => [G.player, ...G.interactables().filter(item =>
    item.x >= bounds.x0 && item.x <= bounds.x1 && item.y >= bounds.y0 && item.y <= bounds.y1)];
  G.on('world', () => {
    G.piles = [];
    const camp = D.places.camp;
    G.home = G.entity('home', camp.x, camp.y - 2);
    G.structs = [G.home];
    G.keys = 0;
    G.stats = { economy: {} };
    G.player.home = G.home;
  });
  G.on('step', () => {
    for (let i = G.piles.length - 1; i >= 0; i--) {
      const item = G.piles[i];
      if (!G.tide.wet(item.x, item.y)) item.wetSince = undefined;
      else {
        item.wetSince ??= G.clock;
        if (G.clock - item.wetSince >= rules.washTime) remove(G.piles, item);
      }
    }
  });
  G.on('death', actor => { if (actor === G.player && actor.carry.length) drop(actor, true); });
  G.on('income', (source, amount) => {
    const day = G.tide.day;
    G.stats.economy[day] ||= { income: {}, expense: {} };
    const entry = G.stats.economy[day].income;
    entry[source] = (entry[source] || 0) + amount;
  });
  G.on('expense', (source, amount) => {
    const day = G.tide.day;
    G.stats.economy[day] ||= { income: {}, expense: {} };
    const entry = G.stats.economy[day].expense;
    entry[source] = (entry[source] || 0) + amount;
  });
  G.on('drawCarry', (g, actor) => {
    for (let i = 0; i < (actor.carry?.length || 0); i++) {
      glyph(g, actor.carry[i], -actor.facing * (7 + Math.sin(G.clock*8+i*.5)*Math.min(i*.32,2)), -5 - i * 2.7, 9);
    }
  });
  G.on('drawEntity', (g, entity) => {
    if (entity.kind === 'pile') drawPile(g, entity);
    if (entity.kind === 'yard') drawYard(g, entity);
    if (entity.kind === 'home') {
      const p = C.screen(entity.x, entity.y);
      const s = C.cell;
      const bright = !G.tide.wet(entity.x, entity.y);
      if (bright) G.render.ellipse(g, p.x, p.y-s*.57, s*.64, s*.58, '#ffda793b');
      G.render.polygon(g, '#423a36', [[p.x-s*.38,p.y],[p.x-s*.22,p.y-s*.86],[p.x+s*.22,p.y-s*.86],[p.x+s*.38,p.y]]);
      G.render.ellipse(g, p.x,p.y-s*.54,s*.21,s*.31,bright?'#ffe3a1':'#6c6478');
      G.render.polygon(g, '#ebd8ad', [[p.x-s*.31,p.y-s*.82],[p.x,p.y-s*1.09],[p.x+s*.31,p.y-s*.82]]);
    }
  });
})();
