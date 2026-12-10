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
  const O=G.data.objective;
  const gap=7;
  function hud() {
    return [...G.hud.root.querySelectorAll(anchored)].map(e=>e.getBoundingClientRect())
      .filter(box=>box.width&&box.height).map(box=>rect(box.left-2,box.top-2,box.width+4,box.height+4));
  }
  function safeArea(camera, margin = 0) {
    const insets=G.ui.insets();
    return rect(insets.left+margin,insets.top+margin,camera.w-insets.left-insets.right-2*margin,
      camera.h-insets.top-insets.bottom-2*margin);
  }
  // 画面上的人物、气泡指的物件、目标和它头上的纸旗，气泡都不压（四周留 4 px）。
  function scene(camera) {
    const pad=4,c=camera.cell,boxes=[];
    const grow=box=>rect(box.left-pad,box.top-pad,box.right-box.left+2*pad,box.bottom-box.top+2*pad);
    const object=item=>{
      if(!item)return;
      const h=item.h??G.path.height(item.x,item.y);
      const q=camera.screen(item.x,item.y,h);
      boxes.push(grow(rect(q.x-.6*c,q.y-1.2*c,1.2*c,1.45*c)));
      return q;
    };
    if(G.player){
      const p=G.render.position(G.player),q=camera.screen(p.x,p.y,p.h),k=c/22;
      boxes.push(grow(rect(q.x-12*k,q.y-34*k,24*k,38*k)));
    }
    if(active?.entity&&active.entity!==G.player)object(active.entity);
    const target=G.story?.pointerTarget?.();
    if(target){
      const q=object(target);
      if(q&&q.x>=0&&q.x<=camera.w&&q.y>=0&&q.y<=camera.h)boxes.push(grow(rect(q.x-9,q.y-c*1.18-11,21,23)));
      else boxes.pop();
    }
    return boxes;
  }
  function place(p,camera) {
    const safe=safeArea(camera);
    const obstacles=[...hud(),...G.ui.nameBoxes,...scene(camera)];
    const cx=G.clamp(p.x,safe.left,safe.right);
    const cy=G.clamp(p.y,safe.top,safe.bottom);
    const above=Math.max(gap,camera.cell*1.65+6);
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

  function pin(p, camera, onScreen) {
    const r=O.marker;
    const safe=safeArea(camera,O.margin+r);
    const obstacles=[...hud(), ...G.ui.nameBoxes];
    if (!bubble.hidden) obstacles.push(bubble.getBoundingClientRect());
    const dx=p.x-camera.w/2, dy=p.y-camera.h/2;
    let desired=p;
    if(!onScreen){
      const f=Math.min(dx===0?Infinity:((dx>0?safe.right:safe.left)-camera.w/2)/dx,
        dy===0?Infinity:((dy>0?safe.bottom:safe.top)-camera.h/2)/dy);
      desired={x:camera.w/2+dx*f,y:camera.h/2+dy*f};
    }
    const x=G.clamp(desired.x,safe.left,safe.right);
    const y=G.clamp(desired.y,safe.top,safe.bottom);
    const vertical=x<=safe.left+.01||x>=safe.right-.01;
    const candidates=[{x,y}];
    for(const box of obstacles){
      if(onScreen||vertical) candidates.push({x,y:box.top-r-gap},{x,y:box.bottom+r+gap});
      if(onScreen||!vertical) candidates.push({x:box.left-r-gap,y},{x:box.right+r+gap,y});
    }
    // If an entire edge is covered, the adjacent edge is still visible.
    candidates.push({x:safe.left,y:safe.top},{x:safe.right,y:safe.top},
      {x:safe.left,y:safe.bottom},{x:safe.right,y:safe.bottom});
    let best, score=Infinity;
    for(const candidate of candidates){
      const x=G.clamp(candidate.x,safe.left,safe.right),y=G.clamp(candidate.y,safe.top,safe.bottom);
      const box=rect(x-r,y-r,r*2,r*2);
      const weight=Math.hypot(x-desired.x,y-desired.y)+1e5*obstacles.reduce((sum,other)=>sum+area(box,other),0);
      if(weight<score){best={x,y};score=weight;}
    }
    return {...best,arrow:!onScreen,angle:Math.atan2(p.y-best.y,p.x-best.x)};
  }

  const done = {
    chop: item => item.kind==='stump' || G.items.count(G.player,'wood')>0,
    carry: item => item.hidden || !G.player.carry.length || Boolean(item.delivered?.wood),
    full: () => G.player.carry.length<G.player.capacity,
    dusk: () => G.tide.t<G.data.tide.riseAt,
    crystal: item => item.hidden,
    record: () => G.echoes.recording || G.echoes.list.length>0,
    ancient: item => G.build.unlocked.has(item.lesson),
    emptyRecording: () => !G.echoes.recording || !G.player.carry.length,
    wait: () => G.tide.waitUntil!==null
  };
  function activate(hint) {
    seen.add(hint.id);
    active=hint;
    active.end=G.playClock+O.hintTime;
    bubble.textContent=hint.text;
    bubble.style.maxWidth='';
    bubble.hidden=false;
    G.emit('hintShown',hint.id,hint.text);
  }
  function show(id, entity = G.player, text = G.data.hints[id]) {
    if (id==='walk' && matchMedia('(pointer: coarse)').matches) text=G.data.hints.touchWalk;
    if (!text || seen.has(id) || pending.some(item => item.id === id)) return;
    const hint = { id, entity, text, done: done[id] && (()=>done[id](entity)) };
    if (hint.done?.()) return;
    if (active) { pending.push(hint); return; }
    activate(hint);
  }
  function clear(id) {
    pending = pending.filter(hint => hint.id !== id);
    if (active?.id !== id) return;
    active = null;
    bubble.hidden = true;
    while (pending.length) {
      const next=pending.shift();
      if (!next.done?.()) { activate(next); break; }
    }
  }
  // 立刻显示，正在显示的提示退回队首，稍后再出（§32.2.3 的退潮气泡用）。
  function urgent(id, entity, text) {
    if (seen.has(id)) return;
    if (active && active.id !== 'objective' && !active.done?.()) pending.unshift(active);
    activate({ id, entity, text });
  }
  G.hints = { show, clear, place, pin, urgent, replay(entity,text,done) {
    activate({id:'objective',entity,text,done});
    seen.delete('objective');
  }, pack: () => [...seen], restore(list) {
    seen = new Set(list || []);
    pending = [];
    active = null;
    bubble.hidden = true;
  } };
  G.on('world', () => { G.hints.restore([]); steps = 0; });
  G.on('ready', () => show('walk'));
  G.on('arrive', (actor,motion) => {
    if (actor !== G.player) return;
    if (motion.turning) return;
    clear('walk');
    if (++steps >= 2 && !seen.has('chop') && !pending.some(hint=>hint.id==='chop')) {
      const tree = G.trees.filter(item => item.kind === 'tree')
        .sort((a, b) => G.distance(actor,a)-G.distance(actor,b))[0];
      if (tree && G.distance(actor, tree) < 8) show('chop', tree);
    }
  });
  G.on('carry', (kind, count) => {
    if (kind==='wood') clear('chop');
    if (count >= G.player.capacity) show('full');
    else if (G.build) show('carry', G.blueprints[0] || G.player);
    if(kind==='wood')show('hold');
  });
  G.on('ringOpened', () => clear('hold'));
  G.on('performed', (actor, action) => {
    if (actor === G.player && ['raise','dig','fort'].includes(action.action)) clear('terraform');
  });
  G.on('dash', actor => { if (actor === G.player) show('dash'); });
  G.on('dusk', () => show('dusk', G.player,
    `${G.data.hints.dusk}：今晚会涨到 ${G.tide.prediction().high} 层，你在 ${Math.round(G.player.h)} 层`));
  let expansionAt=0;
  G.on('world',()=>{expansionAt=0;});
  G.on('step',()=>{
    if(active&&(G.playClock>=active.end||active.done?.()))clear(active.id);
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
