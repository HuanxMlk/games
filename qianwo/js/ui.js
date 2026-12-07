(() => {
  'use strict';
  const overlay = document.getElementById('overlay');
  const ring = document.createElement('div');
  ring.id = 'ring';
  ring.hidden = true;
  document.body.append(ring);

  const button = (label, action, extra) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', action);
    if (extra) Object.assign(element, extra);
    return element;
  };
  function closeRing() {
    ring.hidden = true;
    ring.replaceChildren();
  }

  function openRing(x, y, options) {
    closeRing();
    if (!options.length) return;
    const frame = G.render.canvas.getBoundingClientRect();
    ring.style.left = G.clamp(x, 90, frame.width - 90) + 'px';
    ring.style.top = G.clamp(y, 90, frame.height - 90) + 'px';
    options.slice(0, 4).forEach(([label, action], index) => {
      const a = -Math.PI / 2 + index * Math.PI * 2 / options.length;
      const item = button(label, () => { closeRing(); action(); });
      item.style.left = Math.cos(a) * 64 + 'px';
      item.style.top = Math.sin(a) * 64 + 'px';
      ring.append(item);
    });
    ring.hidden = false;
    G.emit('ringOpened');
  }

  function closePanel() {
    overlay.hidden = true;
    overlay.locked = false;
    overlay.replaceChildren();
    G.paused = false;
  }
  function panel(content, options = {}) {
    closeRing();
    overlay.replaceChildren(content);
    overlay.hidden = false;
    overlay.locked = options.locked ?? false;
    G.paused = options.pause ?? true;
    overlay.onclick = event => {
      if (event.target === overlay && options.dismiss !== false) closePanel();
    };
  }
  function card(title) {
    const element = document.createElement('section');
    element.className = 'panel';
    if (title) {
      const heading = document.createElement('h2');
      heading.textContent = title;
      element.append(heading);
    }
    return element;
  }
  function confirm(title, yes) {
    const element = card(title);
    element.append(button('确认', () => { closePanel(); yes(); }), button('返回', closePanel));
    panel(element);
  }
  G.ui = { openRing, closeRing, button, panel, card, closePanel, confirm, overlay };
  document.addEventListener('pointerdown', event => {
    if (!ring.hidden && !ring.contains(event.target)) closeRing();
  }, true);
  G.on('longRelease', (x, y) => {
    if (ring.hidden) return;
    const target = document.elementFromPoint(x, y);
    if (target?.tagName === 'BUTTON' && ring.contains(target)) target.click();
  });
  G.on('world', closeRing);
})();
