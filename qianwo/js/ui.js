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
  function icon(name) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('paper-icon');
    const paths=G.data.paperIcons[name]||G.data.paperIcons.use;
    for (const [i,shape] of paths.entries()) {
      if (!shape) continue;
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',shape);
      if (i)path.classList.add('icon-accent');
      svg.append(path);
    }
    return svg;
  }

  const names=[];
  const nameBoxes=[];
  const rect=(left,top,width,height)=>({left,top,right:left+width,bottom:top+height});
  const area=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
    Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  function resetNames() {
    names.length=nameBoxes.length=0;
  }
  function name(text,x,y) {
    if (!G.cinema?.scene?.quiet) names.push({text,x,y});
  }
  function drawNames(g) {
    const C=G.camera,p=G.render.position(G.player);
    const anchor=C.screen(p.x,p.y,p.h);
    const scale=C.cell/22;
    const body=rect(anchor.x-12*scale,anchor.y-34*scale,24*scale,38*scale);
    const palette='#f3eee2';
    g.save();
    g.font='11px -apple-system, "PingFang SC", sans-serif';
    g.textAlign='center';
    g.textBaseline='middle';
    for (const {text,x,y} of names) {
      const width=Math.ceil(g.measureText(text).width)+13;
      const left=x-width/2;
      if(left+width<0||left>C.w||y<-15||y>C.h+15)continue;
      const height=16;
      let top=y-height/2;
      let box=rect(left,top,width,height);
      for(const other of [body,...nameBoxes].sort((a,b)=>b.bottom-a.bottom)){
        if(!area(box,other))continue;
        top=other.top-height-3;
        box=rect(left,top,width,height);
      }
      nameBoxes.push(box);
      g.beginPath();
      g.roundRect(left,top+1,width,height,3);
      g.fillStyle='#202e445f';
      g.fill();
      g.beginPath();
      g.roundRect(left,top,width,height,3);
      g.fillStyle=palette;
      g.fill();
      g.fillStyle='#2b3440';
      g.fillText(text,x,top+height/2+.5);
    }
    g.restore();
  }

  function closeRing() {
    ring.hidden = true;
    ring.replaceChildren();
  }

  function insets() {
    const style=getComputedStyle(overlay);
    return {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),
      top:parseFloat(style.paddingTop),bottom:parseFloat(style.paddingBottom)};
  }

  function openRing(x, y, options) {
    closeRing();
    if (!options.length) return;
    const safe=insets();
    ring.style.left=G.clamp(x,safe.left+88,G.camera.w-safe.right-88)+'px';
    ring.style.top=G.clamp(y,safe.top+88,G.camera.h-safe.bottom-88)+'px';
    options.slice(0, 4).forEach(([label, action], index) => {
      const a = -Math.PI / 2 + index * Math.PI * 2 / options.length;
      const item = button(label, () => { closeRing(); action(); });
      item.prepend(icon(label.startsWith('取')?'take':G.data.ringIcons[label]));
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
  G.ui = { icon, name, nameBoxes, resetNames, rect, area, insets, openRing, closeRing, button, panel, card, closePanel, confirm, overlay };
  G.on('drawLabels',drawNames);
  document.addEventListener('pointerdown', event => {
    if (!ring.hidden && !ring.contains(event.target)) closeRing();
  }, true);
  G.on('longRelease', (x, y) => {
    if (ring.hidden) return;
    const target = document.elementFromPoint(x, y)?.closest('button');
    if (target && ring.contains(target)) target.click();
  });
  G.on('world', closeRing);
})();
