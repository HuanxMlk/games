(() => {
  'use strict';
  const T = G.terrain;
  const D = G.data;
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  const debugLadders = new Map();
  const height = (x, y) => G.build?.deck(x, y) ?? T.height(x, y);
  function direct(ax, ay, x, y, actor) {
    if (!T.inside(x, y) || (!actor?.ignoreStory && G.story?.blocked(x, y, ax, ay))) return false;
    if (actor?.kind === 'beast' && G.trialTerrain?.foothold(x,y)) return false;
    const diff = height(x, y) - height(ax, ay);
    if (actor?.nav && !actor.nav(x, y, ax, ay, diff)) return false;
    if (diff <= (actor?.hop ?? 1)) return true;
    const ladder = G.build?.ladder(ax, ay, x, y) || debugLadders.get(T.index(ax, ay)) === T.index(x, y);
    return ladder && diff <= D.player.maxClimb;
  }
  function grapple(ax,ay,x,y,actor) {
    if (!actor?.abilities?.grapple || !T.inside(x,y) || G.story?.blocked(x,y,ax,ay)) return null;
    const len = Math.hypot(x-ax,y-ay);
    const heightTarget = height(x,y);
    const diff = heightTarget-height(ax,ay);
    if (!len || len>6 || diff<2 || diff>6) return null;
    const count=Math.ceil(len*1.5);
    for(let i=1;i<count;i++){
      const a=Math.round(G.mix(ax,x,i/count)),b=Math.round(G.mix(ay,y,i/count));
      if((a!==x||b!==y)&&height(a,b)>=heightTarget)return null;
    }
    return {x,y,h:heightTarget,diff,duration:.5,cost:len+2,grapple:true};
  }
  function edge(ax, ay, x, y, actor) {
    if (Math.abs(x-ax)>1||Math.abs(y-ay)>1||!direct(ax,ay,x,y,actor)) return grapple(ax,ay,x,y,actor);
    const dx = x - ax;
    const dy = y - ay;
    if (dx && dy && (!direct(ax, ay, x, ay, actor) || !direct(ax, ay, ax, y, actor) ||
      !direct(x, ay, x, y, actor) || !direct(ax, y, x, y, actor))) return null;
    const diff = height(x, y) - height(ax, ay);
    const distance = dx && dy ? Math.SQRT2 : 1;
    const duration = distance / D.player.speed + (diff > 0 ? diff * D.player.uphill : 0);
    return { x, y, h: height(x, y), diff, duration, cost: distance + (diff < -1 ? -diff * .5 : Math.max(diff, 0) * .54) };
  }

  function heap() {
    const nodes = [];
    return {
      push(node) {
        let i = nodes.length;
        nodes.push(node);
        while (i > 0) {
          const parent = (i - 1) >> 1;
          if (nodes[parent].rank <= node.rank) break;
          nodes[i] = nodes[parent];
          i = parent;
        }
        nodes[i] = node;
      },
      pop() {
        const first = nodes[0];
        const tail = nodes.pop();
        if (!nodes.length) return first;
        let i = 0;
        while (i * 2 + 1 < nodes.length) {
          let child = i * 2 + 1;
          if (child + 1 < nodes.length && nodes[child + 1].rank < nodes[child].rank) child++;
          if (nodes[child].rank >= tail.rank) break;
          nodes[i] = nodes[child];
          i = child;
        }
        nodes[i] = tail;
        return first;
      },
      get length() { return nodes.length; }
    };
  }

  const routeFrom = (actor, goal, near = false, options = {}) => {
    const start = { x: Math.round(actor.x), y: Math.round(actor.y) };
    if (!T.inside(goal.x, goal.y)) return null;
    const goalRange = near ? 1 : 0;
    const offTarget = (x, y) => Math.max(Math.abs(x - goal.x), Math.abs(y - goal.y));
    const estimate = (x, y) => Math.max(0, Math.hypot(x - goal.x, y - goal.y) - goalRange * Math.SQRT2);
    const cost = new Float32Array(T.count).fill(Infinity);
    const parents = new Int32Array(T.count).fill(-1);
    const frontier = heap();
    const first = T.index(start.x, start.y);
    let closest = first, distance = estimate(start.x, start.y);
    function routeTo(last) {
      const route = [];
      for (let i = last; i !== first; i = parents[i]) route.push(T.cell(i));
      return route.reverse();
    }
    cost[first] = 0;
    frontier.push({ i: first, ...start, rank: estimate(start.x, start.y), cost: 0 });
    while (frontier.length) {
      const node = frontier.pop();
      if (node.cost > cost[node.i] + .0001) continue;
      if (offTarget(node.x, node.y) <= goalRange && (!options.excludeGoal || offTarget(node.x, node.y))) {
        return routeTo(node.i);
      }
      if (options.closest) {
        const remaining = estimate(node.x, node.y);
        if (remaining < distance || remaining === distance && node.cost < cost[closest]) {
          closest = node.i;
          distance = remaining;
        }
      }
      const neighbors=directions.map(([dx,dy])=>({x:node.x+dx,y:node.y+dy}));
      if(actor.abilities?.grapple&&height(node.x,node.y)<height(goal.x,goal.y)-1){
        if(estimate(node.x,node.y)<7)neighbors.push(goal);
        for(const [dx,dy] of directions){
          if(Math.abs(dx)+Math.abs(dy)===1)neighbors.push({x:node.x+dx*3,y:node.y+dy*3});
        }
      }
      for (const {x,y} of neighbors) {
        if (options.radius && Math.hypot(x-start.x,y-start.y)>options.radius) continue;
        const step = edge(node.x, node.y, x, y, actor);
        if (!step || (options.dry && G.tide?.wet(x, y, step.h)) ||
          (options.minimum !== undefined && step.h < options.minimum)) continue;
        const i = T.index(x, y);
        const nextCost = node.cost + step.cost;
        if (cost[i] <= nextCost + .0001) continue;
        cost[i] = nextCost;
        parents[i] = node.i;
        frontier.push({ i, x, y, cost: nextCost, rank: nextCost + estimate(x, y) });
      }
    }
    return options.closest ? routeTo(closest) : null;
  };
  G.path = { edge, height, find: routeFrom, grapple, directions, debugLadders };
  G.on('world', () => debugLadders.clear());
})();
