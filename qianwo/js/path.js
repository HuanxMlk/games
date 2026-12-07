(() => {
  'use strict';
  const T = G.terrain;
  const D = G.data;
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  const debugLadders = new Map();
  const height = (x, y) => G.build?.deck(x, y) ?? T.height(x, y);
  function direct(ax, ay, x, y, actor) {
    if (!T.inside(x, y) || G.story?.blocked(x, y, ax, ay)) return false;
    const diff = height(x, y) - height(ax, ay);
    if (actor?.nav && !actor.nav(x, y, ax, ay, diff)) return false;
    if (diff <= (actor?.hop ?? 1)) return true;
    const ladder = G.build?.ladder(ax, ay, x, y) || debugLadders.get(T.index(ax, ay)) === T.index(x, y);
    return (ladder && diff <= D.player.maxClimb) || (!!actor?.abilities?.grapple && diff <= 6);
  }
  function edge(ax, ay, x, y, actor) {
    if (!direct(ax, ay, x, y, actor)) return null;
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
    cost[first] = 0;
    frontier.push({ i: first, ...start, rank: estimate(start.x, start.y), cost: 0 });
    while (frontier.length) {
      const node = frontier.pop();
      if (node.cost > cost[node.i] + .0001) continue;
      if (offTarget(node.x, node.y) <= goalRange && (!options.excludeGoal || offTarget(node.x, node.y))) {
        const route = [];
        for (let i = node.i; i !== first; i = parents[i]) route.push(T.cell(i));
        return route.reverse();
      }
      for (const [dx, dy] of directions) {
        const x = node.x + dx;
        const y = node.y + dy;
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
    return null;
  };
  G.path = { edge, height, find: routeFrom, directions, debugLadders };
  G.on('world', () => debugLadders.clear());
})();
