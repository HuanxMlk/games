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
  const anchored = '#player-status,#tide-toggle,#tide-warning,#forecast,#pause-button,#map-button,'+
    '#record-button,#terraform-button,#build-button,#blueprint-bar,#record-status,#terrain-tools,#terrain-status,#echo-live';
  const { rect, area }=G.ui;
  const gap=7;
  function hud() {
    return [...G.hud.root.querySelectorAll(anchored)].map(e=>e.getBoundingClientRect())
      .filter(box=>box.width&&box.height).map(box=>rect(box.left-2,box.top-2,box.width+4,box.height+4));
  }
  function place(p,camera) {
    const insets=G.ui.insets();
    const safe=rect(insets.left,insets.top,camera.w-insets.left-insets.right,camera.h-insets.top-insets.bottom);
    const obstacles=[...hud(),...G.ui.nameBoxes];
    const cx=G.clamp(p.x,safe.left,safe.right);
    const cy=G.clamp(p.y,safe.top,safe.bottom);
    const above=Math.max(gap,camera.cell*1.65);
    let width=bubble.offsetWidth,height=bubble.offsetHeight;
    const fits=box=>box.left>=safe.left&&box.right<=safe.right&&box.top>=safe.top&&box.bottom<=safe.bottom;
    const cost=box=>obstacles.reduce((sum,other)=>sum+area(box,other),0);
    const spots=()=>[
      rect(cx-width/2,cy-height-above,width,height),
      rect(cx+gap,cy-height-above,width,height),
      rect(cx-width-gap,cy-height-above,width,height),
      rect(cx-width/2,cy+gap,width,height),
      rect(cx+gap,cy-height/2,width,height),
      rect(cx-width-gap,cy-height/2,width,height)
    ];
    let box=spots().find(box=>fits(box)&&!cost(box));
    if(!box){
      const max=Math.min(216,safe.right-safe.left);
      bubble.style.maxWidth=max+'px';
      width=bubble.offsetWidth;height=bubble.offsetHeight;
      const wrap=spots();
      box=wrap.find(box=>fits(box)&&!cost(box));
      if(!box){
        const xs=[cx-width/2,safe.left,safe.right-width];
        const ys=[cy-height-above,cy+gap,safe.top,safe.bottom-height];
        for (const obstacle of obstacles) {
          xs.push(obstacle.left-width-gap,obstacle.right+gap);
          ys.push(obstacle.top-height-gap,obstacle.bottom+gap);
        }
        const wanted=wrap[0];
        let score=Infinity;
        for(const x of xs)for(const y of ys){
          const next=rect(G.clamp(x,safe.left,safe.right-width),G.clamp(y,safe.top,safe.bottom-height),width,height);
          const weight=cost(next)*1e5+Math.hypot(next.left-wanted.left,next.top-wanted.top);
          if(weight<score){box=next;score=weight;}
        }
      }
    }
    bubble.style.left=box.left+'px';
    bubble.style.top=box.top+'px';
    return box;
  }

  function show(id, entity = G.player, text = G.data.hints[id]) {
    if (!text || seen.has(id) || pending.some(item => item.id === id)) return;
    const hint = { id, entity, text };
    if (active) { pending.push(hint); return; }
    seen.add(id);
    active = hint;
    active.end = G.clock + 6;
    bubble.textContent = text;
    bubble.style.maxWidth='';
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
  G.hints = { show, clear, place, pack: () => [...seen], restore(list) {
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
      bubble.hidden = G.paused || G.cinema?.active;
      if (!bubble.hidden && active) {
        const item = active.entity;
        const camera = G.camera;
        place(camera.screen(item.x, item.y, item.h), camera);
      }
    }

  });
})();
