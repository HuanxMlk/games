(() => {
  'use strict';
  const B=G.data.build;
  const C=G.camera;
  const T=G.terrain;
  const build=G.build;
  const bar=document.createElement('div');
  bar.id='blueprint-bar';
  bar.hidden=true;
  const buildButton=G.ui.button('建',toggle,{id:'build-button'});
  G.hud.root.append(buildButton,bar);
  let selected;
  let first;
  let aim;
  let lastMessage;

  function close() {
    if (G.mode==='blueprint') G.mode=null;
    selected=first=aim=undefined;
    lastMessage=undefined;
    bar.hidden=true;
    buildButton.setAttribute('aria-pressed','false');
  }
  function toggle() {
    if (G.paused) return;
    if (G.echoes?.recording) { G.say('录制中不能放蓝图'); return; }
    if (G.mode==='blueprint' || !bar.hidden) { close(); return; }
    if (G.mode==='terraform') G.terraform.toggle();
    bar.replaceChildren();
    for (const [kind,data] of Object.entries(B)) {
      if (!build.unlocked.has(kind)) continue;
      const item=G.ui.button('',()=>{
        selected=kind;
        G.mode='blueprint';
        first=undefined;
        bar.hidden=true;
      });
      item.dataset.blueprint=kind;
      item.setAttribute('aria-label',data.name);
      const icon=document.createElement('strong');
      icon.textContent=data.icon;
      const name=document.createElement('span');
      name.textContent=data.name;
      const material=document.createElement('small');
      material.textContent=Object.entries(build.cost(kind,data.perCell ? 1 : 0))
        .map(([kind,amount])=>G.items.name(kind)+amount).join(' ');
      item.append(icon,name,material);
      bar.append(item);
    }
    bar.hidden=false;
    markAffordable();
    buildButton.setAttribute('aria-pressed','true');
  }

  function location(x,y) {
    return C.pick(x,y,false);
  }
  function choose(x,y) {
    if (!selected || G.mode!=='blueprint') {
      if (!bar.hidden) close();
      return;
    }
    const point=location(x,y);
    if (!point) return;
    const plan=B[selected];
    const item=build.place(selected,first||point,first?point:undefined);
    if (item.error) { G.say(item.error); return; }
    if (plan.two && !first) { first=point; return; }
    close();
  }
  G.buildUI={close,toggle};
  G.on('tap',choose);
  G.on('world',close);
  function markAffordable() {
    if(!bar.hidden)bar.querySelector('[data-blueprint="monument"]')
      ?.classList.toggle('affordable',build.canAffordMonument());
  }
  G.on('frame',markAffordable);
  G.on('shortcut',action=>{
    if (action==='build') toggle();
    else if (action==='pause'&&(G.mode==='blueprint'||!bar.hidden)) close();
  });
  G.render.canvas.addEventListener('pointermove',event=>{
    if (G.mode!=='blueprint') return;
    aim={point:location(event.clientX,event.clientY),touch:event.pointerType==='touch'};
  });

  const polygon=G.render.polygon;
  function outline(g,cell,color,offset=0,height) {
    const p=C.screen(cell.x,cell.y,height);
    const s=C.cell*.53;
    g.strokeStyle=color;
    g.lineWidth=1.5;
    g.setLineDash([4,3]);
    g.strokeRect(p.x-s,p.y-s-offset,2*s,2*s);
    g.setLineDash([]);
  }
  function nameLabel(g,label,x,y) {
    g.font='11px -apple-system, sans-serif';
    g.textAlign='center';
    g.lineWidth=3;
    g.strokeStyle='#142532de';
    g.strokeText(label,x,y);
    g.fillStyle='#f7efdc';
    g.fillText(label,x,y);
    G.hints.noteLabel(g,label,x,y);
  }

  G.on('drawWorld',g=>{
    if (G.mode!=='blueprint' || !selected) return;
    const point=aim?.point || { x:G.player.gx+2,y:G.player.gy+1 };
    const fit=build.fit(selected,first||point,first?point:undefined);
    const color=fit.error?'#ff8a7e':'#fff4d8';
    for (const cell of fit.cells || [point]) outline(g,cell,color,0,fit.high);
    if (aim?.touch) outline(g,point,color,60);
    if (first) {
      const a=C.screen(first.x,first.y),b=C.screen(point.x,point.y);
      g.strokeStyle=color;
      g.setLineDash([5,4]);
      g.beginPath();
      g.moveTo(a.x,a.y);
      g.lineTo(b.x,b.y);
      g.stroke();
      g.setLineDash([]);
    }
    if (fit.error && fit.error!==lastMessage) {lastMessage=fit.error; G.say(fit.error);}
    if (!fit.error) lastMessage=undefined;
  });

  function structure(g,item) {
    const p=C.screen(item.x,item.y,item.kind==='bridge'?item.high:undefined);
    const s=C.cell;
    const {ellipse}=G.render;
    const lit=!G.tide.wet(item.x,item.y)&&!(item.darkUntil>G.clock);
    g.save();
    G.atmosphere.rim(g, item);
    g.translate(p.x,p.y);
    g.scale(s,s);
    if (item.builtAt!==undefined && G.clock-item.builtAt<.6) {
      const f=G.clamp((G.clock-item.builtAt)/.6,.12,1);
      g.scale(1,f);
      g.globalAlpha=.5+.5*f;
    }
    if (item.kind==='lamp'||item.kind==='tower') {
      const tall=item.kind==='tower'?1.68:.94;
      if(lit)ellipse(g,0,-tall,.64,.66,'#ffdf7555');
      polygon(g,'#746752',[[-.4,0],[-.19,-tall],[.2,-tall],[.42,0]]);
      polygon(g,'#d2bd97',[[-.12,0],[-.02,-tall],[.20,-tall],[.42,0]]);
      ellipse(g,0,-tall,.25,.28,lit?'#ffeaa4':'#726a82');
      polygon(g,'#f0ddab',[[-.35,-tall-.13],[0,-tall-.44],[.35,-tall-.13]]);
    } else if (item.kind==='monument') {
      polygon(g,'#777986',[[-.55,0],[-.37,-1.37],[.15,-1.67],[.49,-1.25],[.58,0]]);
      polygon(g,'#c4bfbb',[[-.14,0],[-.13,-1.48],[.15,-1.67],[.49,-1.25],[.58,0]]);
      ellipse(g,.12,-1.06,.23,.27,'#7bd2db74');
      ellipse(g,.12,-1.06,.08,.13,'#b1f2ee');
    } else if (item.kind==='gate'||item.kind==='ladder') {
      const x=item.kind==='gate'?.44:.3;
      g.strokeStyle='#ead6ae';
      g.lineWidth=.08;
      for(const side of [-1,1]){
        g.beginPath();g.moveTo(side*x,.22);g.lineTo(side*x,-1.12);g.stroke();
      }
      g.strokeStyle=item.open?'#9bbbc7':'#92795c';
      for(let i=0;i<5;i++){
        const y=-i*.22;
        g.beginPath();g.moveTo(-x,y);g.lineTo(item.open?-.1:x,y);g.stroke();
      }
    } else if (item.kind==='mill'||item.kind==='tidebell'||item.kind==='echoBell') {
      polygon(g,'#887256',[[-.56,0],[-.41,-1.12],[.38,-1.12],[.55,0],[.30,0],[.17,-.84],[-.17,-.84],[-.32,0]]);
      const tint=item.kind==='echoBell'?'#82d7df':item.kind==='mill'?'#ba9c72':'#f1ce8e';
      if(item.kind==='mill'){
        for(let i=0;i<6;i++){
          const angle=i*Math.PI/3+G.clock*.8;
          ellipse(g,Math.cos(angle)*.36,-.56+Math.sin(angle)*.32,.15,.13,tint);
        }
        ellipse(g,0,-.56,.22,.22,'#71513e');
        if(item.stock.amber) G.items.glyph(g,'amber',.37,-.1,.4);
      } else {
        polygon(g,tint,[[-.31,-.4],[-.2,-.84],[.2,-.84],[.31,-.4]]);
        ellipse(g,0,-.37,.12,.11,'#e9c893');
      }
      if(item.ringUntil>G.clock) {
        g.strokeStyle='#eee4add0';g.lineWidth=.045;
        g.beginPath();g.arc(0,-.62,.55+Math.sin(G.clock*11)*.13,0,Math.PI*2);g.stroke();
      }
    } else if (item.kind==='nursery') {
      polygon(g,'#ac8764',[[-.53,.09],[-.47,-.28],[.45,-.28],[.57,.09],[.43,.24],[-.43,.24]]);
      for(const x of [-.27,0,.25]) {
        ellipse(g,x,-.35,.15,.25,'#377458');
        ellipse(g,x+.06,-.47,.07,.14,'#a4be6f');
      }
    }
    g.restore();

    if (item.kind==='bridge') {
      for(const cell of item.cells) {
        const p=C.screen(cell.x,cell.y,item.high);
        polygon(g,'#7c5d46',[[p.x-s*.51,p.y-s*.29],[p.x+s*.51,p.y-s*.29],[p.x+s*.51,p.y+s*.33],[p.x-s*.51,p.y+s*.33]]);
        polygon(g,'#c0a074',[[p.x-s*.50,p.y-s*.38],[p.x+s*.50,p.y-s*.38],[p.x+s*.50,p.y+s*.23],[p.x-s*.50,p.y+s*.23]]);
      }
    }
    if(item.kind==='zip'){
      const a=C.screen(item.x,item.y),b=C.screen(item.cells[1].x,item.cells[1].y);
      g.lineWidth=1.5;g.strokeStyle='#e4d2b3';
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(a.x,a.y-s);g.lineTo(b.x,b.y-s);g.lineTo(b.x,b.y);g.stroke();
      ellipse(g,a.x,a.y-s,4,4,'#dcb885');ellipse(g,b.x,b.y-s,4,4,'#dcb885');
    }
  }
  G.on('drawEntity',(g,item)=>{
    if(item.kind==='blueprint'){
      const p=C.screen(item.x,item.y,item.high);
      for(const cell of item.cells)outline(g,cell,'#fff6e6d6',0,item.high);
      const cost=Object.entries(item.cost).map(([kind,n])=>G.items.name(kind)+' '+(item.delivered[kind]||0)+'/'+n).join('  ');
      nameLabel(g,B[item.building].name,p.x,p.y-C.cell*.65);
      nameLabel(g,cost,p.x,p.y-C.cell*1.22);
    } else if(B[item.kind]&&item.kind!=='yard')structure(g,item);
  });
})();
