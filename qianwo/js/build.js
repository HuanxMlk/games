(() => {
  'use strict';
  const D=G.data;
  const B=D.build;
  const T=G.terrain;
  const F=D.flags;
  const byCell=new Map();
  let unlocks;
  let buildingTotal=0;
  const construction=.6;

  function cellKey(cell) { return T.index(cell.x,cell.y); }
  function all() { return [...G.structs,...G.blueprints]; }
  function index(item) {
    for (const cell of item.cells || [item]) {
      byCell.set(cellKey(cell),item);
      T.setFlag(cell.x,cell.y,F.STRUCT);
    }
  }
  function occupied(x,y) { return byCell.get(T.index(x,y)); }
  function pointsBetween(a,b) {
    const dx=b.x-a.x,dy=b.y-a.y;
    if (dx && dy && Math.abs(dx)!==Math.abs(dy)) return [];
    const length=Math.max(Math.abs(dx),Math.abs(dy))+1;
    if (length<2 || length>8) return [];
    return Array.from({length},(_,i)=>({x:a.x+Math.sign(dx)*i,y:a.y+Math.sign(dy)*i}));
  }
  function validShape(kind, point, cells, blueprint=false) {
    const validCell=cell=>Number.isInteger(cell?.x)&&Number.isInteger(cell?.y)&&T.inside(cell.x,cell.y);
    if (!validCell(point)||kind!=='home'&&!Object.hasOwn(B,kind)) return false;
    if (cells===undefined) return !blueprint&&!B[kind]?.two;
    if (!Array.isArray(cells)||!cells.every(validCell)||cells[0]?.x!==point.x||cells[0]?.y!==point.y) return false;
    if (kind==='zip') return cells.length===2&&G.distance(cells[0],cells[1])>0;
    if (kind!=='bridge') return cells.length===1;
    const expected=pointsBetween(cells[0],cells.at(-1));
    return cells.length>=2&&expected.length===cells.length&&
      expected.every((cell,i)=>cell.x===cells[i].x&&cell.y===cells[i].y);
  }

  function fit(kind, a, b, checkUnlock=true) {
    const plan=B[kind];
    if (!plan || checkUnlock && !unlocks.has(kind)) return {error:D.text.noBlueprint};
    let cells=[a];
    let high;
    let orientation;
    if (plan.two && b) {
      if (kind==='bridge') {
        cells=pointsBetween(a,b);
        if (!cells.length) return {error:D.text.badBridge};
        high=Math.max(T.height(a.x,a.y),T.height(b.x,b.y));
        if (cells.slice(1,-1).some(cell=>T.height(cell.x,cell.y)>high)) return {error:D.text.badBridge};
      } else {
        if (G.distance(a,b)>20 || Math.abs(T.height(a.x,a.y)-T.height(b.x,b.y))<3) return {error:D.text.badZip};
        cells=T.height(a.x,a.y)>T.height(b.x,b.y)?[a,b]:[b,a];
      }
    }
    if (cells.some(cell=>!T.inside(cell.x,cell.y) || occupied(cell.x,cell.y) ||
      G.resourceIndex.at(cell.x,cell.y).some(item=>!item.hidden && item.kind!=='stump'))) return {error:D.text.occupied};
    if (kind==='mill' && all().some(item=>(item.building||item.kind)==='mill' && G.distance(a,item)<8)) return {error:D.text.closeMill};
    if (kind==='ladder') {
      const adjacent=G.path.directions.slice(0,4).map(([dx,dy])=>({x:a.x+dx,y:a.y+dy}));
      const diffs=adjacent.filter(cell=>T.inside(cell.x,cell.y)).map(cell=>({cell,climb:T.height(cell.x,cell.y)-T.height(a.x,a.y)}))
        .filter(item=>item.climb>=2&&item.climb<=D.player.maxClimb).sort((a,b)=>b.climb-a.climb);
      if (!diffs.length) return {error:D.text.badLadder};
      orientation=diffs[0].cell;
    }
    return {cells,high,orientation};
  }
  function cost(kind,length) {
    const plan=B[kind];
    const scale=plan.perCell?length:1;
    const material=Object.fromEntries(Object.entries(plan.cost).map(([kind,n])=>[kind,n*scale]));
    if (kind==='monument') {
      const pending=G.blueprints.filter(plan=>plan.building==='monument').length;
      material.amber=buildingTotal+pending+2;
    }
    return material;
  }
  // 雾珀已有多少：背上加各堆场里的（§32.3.1）。
  function amberHeld() {
    return G.items.count(G.player,'amber')+G.structs.filter(item=>item.kind==='yard'&&!item.hidden)
      .reduce((sum,yard)=>sum+(yard.stock.amber||0),0);
  }
  // 已解锁的蓝图 / 升级里还差雾珀最少的一样；都买得起时给最贵的一样。
  function amberGoal() {
    const have=amberHeld();
    const options=[];
    for (const kind of unlocks) {
      const need=cost(kind,1).amber||0;
      if (need) options.push({label:'建'+B[kind].name,need});
    }
    if (G.build.capacity>0) for (const [kind,data] of Object.entries(G.data.echo.upgrades)) {
      const price=data.prices[G.echoes.upgrades[kind]||0];
      if (price) options.push({label:'升'+data.name,need:price});
    }
    if (!options.length) return null;
    const short=options.filter(item=>item.need>have).sort((a,b)=>a.need-b.need)[0];
    const ready=options.sort((a,b)=>b.need-a.need)[0];
    return short?{have,missing:short.need-have,label:short.label}:{have,missing:0,label:ready.label};
  }
  function amberNote() {
    const goal=amberGoal();
    if (!goal) return undefined;
    const O=G.data.objective;
    return goal.missing?O.amberNote(goal.have,goal.missing,goal.label):O.amberReady(goal.have,goal.label);
  }
  function canAffordMonument() {
    const totals=cost('monument',1);
    const yards=G.structs.filter(item=>item.kind==='yard'&&!item.hidden);
    return Object.entries(totals).every(([kind,amount])=>
      G.items.count(G.player,kind)+yards.reduce((sum,yard)=>sum+(yard.stock[kind]||0),0)>=amount);
  }
  function place(kind,a,b) {
    const details=fit(kind,a,b);
    if (details.error) return details;
    if (B[kind].two && !b) return {awaiting:true,...details};
    const cells=details.cells;
    const blueprint=G.entity('blueprint',cells[0].x,cells[0].y,{
      building:kind,cells,high:details.high,orientation:details.orientation,
      cost:cost(kind,cells.length),delivered:{}
    });
    G.blueprints.push(blueprint);
    T.batch(()=>index(blueprint));
    G.emit('blueprintPlaced',blueprint);
    return blueprint;
  }
  function enable(item) {
    T.batch(()=>index(item));
    if (item.kind==='gate') G.tide.setGate(item);
  }
  function finish(plan) {
    const i=G.blueprints.indexOf(plan);
    if (i<0) return null;
    G.blueprints.splice(i,1);
    const item={...plan,kind:plan.building,builtAt:G.clock,stock:{},raisedTrees:[],open:false};
    delete item.building;
    delete item.delivered;
    delete item.finishAt;
    if (item.kind==='monument') buildingTotal++;
    G.structs.push(item);
    enable(item);
    plan.hidden=true;
    G.audio.effect('build');
    G.emit('built',item);
    return item;
  }
  function supply(actor,blueprint,kind,all=false) {
    if (blueprint.hidden || blueprint.finishAt) return 0;
    let moved=0;
    const material=actor.carry.slice().reverse().filter(item=>!kind||item===kind);
    for (const item of material) {
      if (!(blueprint.cost[item]>(blueprint.delivered[item]||0))) continue;
      G.items.use(actor,item);
      blueprint.delivered[item]=(blueprint.delivered[item]||0)+1;
      if (item==='amber') G.emit('expense',blueprint.building,1);
      G.emit('performed',actor,{type:'put',material:item,x:blueprint.x,y:blueprint.y,targetKind:'blueprint'});
      moved++;
      if (!all) break;
    }
    if (Object.keys(blueprint.cost).every(kind=>blueprint.delivered[kind]===blueprint.cost[kind])) {
      blueprint.finishAt=G.clock+construction;
    }
    if (moved) G.audio.effect('drop');
    if (!moved && actor===G.player) {
      G.say(Object.entries(blueprint.cost).filter(([k,n])=>(blueprint.delivered[k]||0)<n)
        .map(([k,n])=>G.items.name(k)+' '+(blueprint.delivered[k]||0)+'/'+n).join(' · ') || D.text.wrongMaterial);
    }
    return moved;
  }
  function canRemove(item) { return item.kind!=='home' && !item.fixed && !item.hidden; }
  function remove(item) {
    if (!canRemove(item)) return false;
    const list=item.kind==='blueprint'?G.blueprints:G.structs;
    if (!list.includes(item)) return false;
    G.items.remove(list,item);
    T.batch(()=>{
      for (const cell of item.cells || [item]) {
        byCell.delete(cellKey(cell));
        T.setFlag(cell.x,cell.y,F.STRUCT,false);
      }
    });
    if (item.kind==='gate') G.tide.deleteGate(item);
    const refund=item.kind==='blueprint'?item.delivered:item.cost;
    for (const [kind,n] of Object.entries(refund || {})) G.items.pile(kind,n,item.x,item.y);
    for (const [kind,n] of Object.entries(item.stock || {})) G.items.pile(kind,n,item.x,item.y);
    if (G.player.home.id===item.id) G.player.home=G.home;
    G.emit('demolished',item);
    return true;
  }
  function confirmRemove(item) { G.ui.confirm(item.kind==='blueprint'?'取消这张蓝图？':D.text.dismantle,()=>remove(item)); }
  function deck(x,y) {
    const item = occupied(x,y);
    return item?.kind==='bridge'?item.high:undefined;
  }
  function ladder(ax,ay,x,y) {
    const item=occupied(ax,ay);
    return item?.kind==='ladder'&&item.orientation?.x===x&&item.orientation?.y===y;
  }
  function emitUse(actor,item,extra) {
    G.emit('performed',actor,{type:'use',action:item.kind,targetKind:item.kind,x:item.x,y:item.y,...extra});
  }
  function use(actor,item,desired) {
    if (item.hidden || G.story?.canUse(item,actor)===false) return false;
    if (item.kind==='gate') {
      if (!G.tide.openGate(item,desired ?? !item.open)) return false;
      G.audio.effect('drop');
      emitUse(actor,item,{open:item.open,mechanism:true});
      return true;
    }
    if (item.kind==='tidebell') { G.emit('openForecast'); return true; }
    if (item.kind==='echoBell') {
      G.audio.effect('echoBell');
      G.emit('echoBell',item,actor);
      emitUse(actor,item);
      return true;
    }
    if (item.kind==='zip') {
      const end=item.cells[1];
      if (G.distance(actor,item)>1.5 || actor.zip || !end) return false;
      actor.zip={from:{x:actor.x,y:actor.y,h:actor.h},to:{...end,h:T.height(end.x,end.y)},
        progress:0,duration:G.distance(actor,end)/9};
      actor.route.length=0;
      actor.destination=null;
      emitUse(actor,item);
      return true;
    }
    if (item.kind==='mill') {
      if (!item.stock.amber) { if (actor===G.player) G.say(D.text.noStock); return false; }
      return !!G.items.take(actor,item,'amber',false);
    }
    if (item.kind==='monument') {
      if(actor!==G.player)return false;
      if(G.echoes?.recording){G.say('录制完成后才能升级');return false;}
      actor.home=item;
      G.emit('upgrade',item);
      return true;
    }
    return false;
  }
  function lightSource(item) {
    const radius=item.kind==='home'?3:B[item.kind]?.radius;
    return radius && !(item.darkUntil>G.clock) && !G.tide.wet(item.x,item.y) ? {...item,radius} : null;
  }
  function lightAt(x,y,onlyTower=false) {
    return G.structs.some(item=>{
      if (onlyTower&&item.kind!=='tower') return false;
      const light=lightSource(item);
      return light&&Math.hypot(x-light.x,y-light.y)<=light.radius;
    });
  }
  const unlock = kind => {
    if (!B[kind] || unlocks.has(kind)) return false;
    unlocks.add(kind);
    G.emit('learned',kind);
    return true;
  };
  function install(kind,x,y,extra={}) {
    const item=G.entity(kind,x,y,{cost:B[kind]?.cost || {},stock:{},open:false,raisedTrees:[],...extra});
    if (kind==='mill') item.source='mill';
    G.structs.push(item);
    if (kind==='monument') buildingTotal++;
    enable(item);
    return item;
  }
  G.build={
    all,occupied,fit,validShape,cost,place,supply,finish,remove,canRemove,confirmRemove,deck,ladder,use,unlock,install,
    lightAt,nearHome:actor=>G.structs.some(item=>item.kind==='monument' && G.distance(actor,item)<=3),
    get unlocked(){return unlocks;},
    canAffordMonument,amberHeld,amberGoal,amberNote,
    get capacity(){return Math.min(12,G.structs.filter(item=>item.kind==='monument').length);}
  };
  G.lights=()=>G.structs.filter(item=>item.kind!=='home').map(lightSource).filter(Boolean);
  G.on('world',()=>{
    unlocks=new Set(Object.entries(B).filter(([,entry])=>entry.starting).map(([kind])=>kind));
    buildingTotal=0;
    G.blueprints=[];
    byCell.clear();
    index(G.home);
    place('yard',{x:D.places.camp.x+2,y:D.places.camp.y-1});
  });
  G.on('interactables',items=>items.push(...G.blueprints));
  G.resources.on('blueprint',(item,long,x,y)=>{
    const supplyAll=()=>G.resources.approach(G.player,item,actor=>supply(actor,item,null,long));
    if (long) G.ui.openRing(x,y,[['全放',supplyAll],['取消',()=>confirmRemove(item)]]);
    else supplyAll();
  });
  for (const kind of Object.keys(B)) {
    if (kind==='yard') continue;
    G.resources.on(kind,(item,long,x,y)=>{
      const execute=()=>G.resources.approach(G.player,item,actor=>use(actor,item));
      if (long && kind==='monument') {
        G.resources.homeOptions(item,x,y,[['升级',execute],...(canRemove(item)?[['拆除',()=>confirmRemove(item)]]:[])]);
      } else if (long && canRemove(item)) {
        G.ui.openRing(x,y,[['使用',execute],['拆除',()=>confirmRemove(item)]]);
      } else if (['lamp','tower','nursery','bridge','ladder'].includes(kind)) {
        G.resources.approach(G.player,item,()=>G.say(B[kind].name));
      } else execute();
    });
  }
  G.on('step',()=>{
    for (const plan of [...G.blueprints]) if (plan.finishAt && G.clock>=plan.finishAt) {
      const item=finish(plan);
      if (item?.kind==='mill') item.source='mill';
    }
    for (const item of G.structs) if(item.kind==='tidebell') {
      const wet=G.tide.wet(item.x,item.y);
      if (wet&&!item.wet) {
        item.ringUntil=G.clock+5;
        G.audio.effect('bell');
        G.tide.stopWait(D.text.bell);
        G.emit('tideBell',item);
      }
      item.wet=wet;
    }
  });
  G.on('highTide',()=>{
    for (const item of G.structs) if(item.kind==='mill') item.highWet=G.tide.wet(item.x,item.y);
  });
  G.on('dawn', day=>{
    if (day>=2) unlock('monument');
    let planted=false;
    for (const item of G.structs) {
      if (item.kind==='mill') {
        if (item.highWet&&!G.tide.wet(item.x,item.y)) item.stock.amber=Math.min(3,(item.stock.amber||0)+1);
        item.highWet=false;
      }
      if (item.kind!=='nursery') continue;
      item.raisedTrees=item.raisedTrees.filter(id=>G.trees.some(tree=>tree.id===id&&tree.kind==='tree'));
      if (item.raisedTrees.length>=4) continue;
      for(const [dx,dy] of G.path.directions) {
        const x=item.x+dx,y=item.y+dy;
        if(!T.inside(x,y))continue;
        const i=T.index(x,y);
        if(T.flags[i]&(F.STRUCT|F.NOGROW)||T.mat[i]!==D.materials.earth||G.tide.wet(x,y)||G.resourceIndex.at(x,y).length||
          G.trees.some(tree=>tree.x===x&&tree.y===y))continue;
        const tree=G.entity('tree',x,y,{scale:.68,hits:D.resources.treeHits});
        G.trees.push(tree);
        item.raisedTrees.push(tree.id);
        planted=true;
        break;
      }
    }
    if (planted) G.resources.refresh();
  });
  G.on('pack',state=>{
    state.buildingTotal=buildingTotal;
    state.unlocks=[...unlocks];
    state.blueprints=G.blueprints.map(plan=>({...plan, finishAt:plan.finishAt?Math.max(.01,plan.finishAt-G.clock):0}));
  });
  G.on('restoreStructures',state=>{
    byCell.clear();
    G.tide.gates.clear();
    buildingTotal=state.buildingTotal ?? G.structs.filter(item=>item.kind==='monument').length;
    if(state.unlocks)unlocks=new Set(state.unlocks);
    G.blueprints=(state.blueprints||[]).map(plan=>({...plan,finishAt:plan.finishAt?G.clock+plan.finishAt:0}));
    T.batch(()=>{
      for (const item of all()) {G.reserveId(item.id);enable(item);}
    });
  });
})();
