(() => {
  'use strict';
  const T = G.terrain;
  const D = G.data;
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  const debugLadders = new Map();
  const height = (x, y) => G.build?.deck(x, y) ?? T.height(x, y);
  const blocked = (actor, x, y, ax, ay) => !actor?.ignoreStory && G.story?.blocked(x, y, ax, ay, actor?.ignoreTide);
  function direct(ax, ay, x, y, actor) {
    if (!T.inside(x, y) || blocked(actor, x, y, ax, ay)) return false;
    if (actor?.kind === 'beast' && G.trialTerrain?.foothold(x,y)) return false;
    const diff = height(x, y) - height(ax, ay);
    if (actor?.nav && !actor.nav(x, y, ax, ay, diff)) return false;
    if (diff <= (actor?.hop ?? 1)) return true;
    const ladder = G.build?.ladder(ax, ay, x, y) || debugLadders.get(T.index(ax, ay)) === T.index(x, y);
    return ladder && diff <= D.player.maxClimb;
  }
  function clearGrapple(ax,ay,x,y,len,heightTarget,readHeight) {
    const count=Math.ceil(len*1.5);
    for(let i=1;i<count;i++){
      const a=Math.round(G.mix(ax,x,i/count)),b=Math.round(G.mix(ay,y,i/count));
      if((a!==x||b!==y)&&readHeight(a,b)>=heightTarget)return false;
    }
    return true;
  }
  function grapple(ax,ay,x,y,actor) {
    if (!actor?.abilities?.grapple || !T.inside(x,y) || blocked(actor,x,y,ax,ay)) return null;
    const len = Math.hypot(x-ax,y-ay);
    const heightTarget = height(x,y);
    const diff = heightTarget-height(ax,ay);
    if (!len || len>6 || diff<2 || diff>6 || !clearGrapple(ax,ay,x,y,len,heightTarget,height)) return null;
    return {x,y,h:heightTarget,diff,duration:.5,cost:len+2,grapple:true};
  }
  // 玩家点地寻路：没有滑翔时，会扣血的下落（≥3 层）另加 8×伤害，有缓坡就走缓坡。
  const hurt = (actor, step) => actor?.kind === 'player' && !actor.abilities?.glide && step.diff <= -3
    ? D.player.fallDetour * (step.diff <= -5 ? 2 : 1) : 0;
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

  const grappleOffsets = [];
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const span = Math.hypot(dx, dy);
    if (span > 0 && span <= 6) grappleOffsets.push([dx, dy, span]);
  }

  // A single directed search is also used when drafting natural ground, before any buildings exist.
  function flood(origin, { reverse = false, natural = false, grapple = false } = {}) {
    const heights = natural ? T.h : T.h.slice();
    const ladders = new Map(natural ? [] : debugLadders);
    if (!natural) for (const item of G.structs) {
      if (item.kind === 'bridge') for (const p of item.cells) heights[T.index(p.x, p.y)] = item.high;
      if (item.kind === 'ladder' && item.orientation) {
        ladders.set(T.index(item.x, item.y), T.index(item.orientation.x, item.orientation.y));
      }
    }
    const zones = natural ? null : G.story.returnZones;
    const closed = natural ? 0 : G.story.closedReturnZones();
    const openEdge = (a, b) => !closed || !(zones[b] & closed & ~zones[a]);
    const directEdge = (a, b) => {
      const diff = heights[b] - heights[a];
      return openEdge(a, b) && (diff <= 1 || diff <= D.player.maxClimb && ladders.get(a) === b);
    };
    const readHeight = (x, y) => T.inside(x, y) ? heights[T.index(x, y)] : D.minHeight;
    const seen = new Uint8Array(T.count);
    const queue = new Int32Array(T.count);
    let read = 0, write = 1, grappleRead = 0;
    queue[0] = T.index(origin.x, origin.y);
    seen[queue[0]] = 1;
    function advance(budget) {
      const end = performance.now() + budget;
      while (read < write || grapple && grappleRead < write) {
        if (((read + grappleRead) & 31) === 0 && performance.now() >= end) return false;
        if (read >= write) {
          const i = queue[grappleRead++], x = i % T.size, y = (i / T.size) | 0;
          for (const [dx, dy, span] of grappleOffsets) {
            const nx = x + dx, ny = y + dy;
            const j = i + dx + dy * T.size;
            if (!T.inside(nx, ny) || seen[j]) continue;
            const from = reverse ? j : i, to = reverse ? i : j;
            const diff = heights[to] - heights[from];
            if (diff < 2 || diff > 6 || !openEdge(from, to)) continue;
            if (span <= Math.SQRT2 && directEdge(from, to)) continue;
            if (!clearGrapple(reverse ? nx : x, reverse ? ny : y, reverse ? x : nx, reverse ? y : ny,
              span, heights[to], readHeight)) continue;
            seen[j] = 1;
            queue[write++] = j;
          }
          continue;
        }
        const i = queue[read++], x = i % T.size, y = (i / T.size) | 0;
        for (const [dx, dy] of directions) {
          const nx = x + dx, ny = y + dy;
          const j = i + dx + dy * T.size;
          if (!T.inside(nx, ny) || seen[j]) continue;
          const from = reverse ? j : i, to = reverse ? i : j;
          if (!directEdge(from, to)) continue;
          if (dx && dy) {
            const a = i + dx, b = i + dy * T.size;
            if (!directEdge(from, a) || !directEdge(from, b) || !directEdge(a, to) || !directEdge(b, to)) continue;
          }
          seen[j] = 1;
          queue[write++] = j;
        }
      }
      return true;
    }
    return { seen, advance };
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
    const allowed = actor.kind === 'player' && G.escape?.routeFilter(goal);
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
        if (!step || allowed && !allowed(node.i, T.index(x, y), step) ||
          (options.dry && G.tide?.wet(x, y, step.h)) ||
          (options.minimum !== undefined && step.h < options.minimum)) continue;
        const i = T.index(x, y);
        const nextCost = node.cost + step.cost + hurt(actor, step);
        if (cost[i] <= nextCost + .0001) continue;
        cost[i] = nextCost;
        parents[i] = node.i;
        frontier.push({ i, x, y, cost: nextCost, rank: nextCost + estimate(x, y) });
      }
    }
    return options.closest ? routeTo(closest) : null;
  };
  G.path = { edge, height, find: routeFrom, grapple, flood, directions, debugLadders };
  G.on('world', () => debugLadders.clear());
})();
