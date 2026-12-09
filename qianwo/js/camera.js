(() => {
  'use strict';
  const D = G.data;
  const T = G.terrain;
  const camera = G.camera = {
    x: 0, y: 0, baseCell: D.cell, zoomFactor:1, w: 1, h: 1, panUntil: 0,
    get cell() { return this.baseCell*this.zoomFactor; },
    get lift() { return this.cell * D.lift; },
    screen(x, y, h = T.height(Math.round(x), Math.round(y))) {
      return { x: (x - this.x) * this.cell + this.w / 2, y: (y - this.y) * this.cell - h * this.lift + this.h / 2 };
    },
    world(sx, sy, h = 0) {
      return { x: this.x + (sx - this.w / 2) / this.cell, y: this.y + (sy - this.h / 2) / this.cell + h * D.lift };
    },
    center(x, y, h = T.height(Math.round(x), Math.round(y))) {
      this.x = x;
      this.y = y - h * D.lift;
    },
    pan(dx, dy) {
      this.x = G.clamp(this.x - dx / this.cell, 0, D.size - 1);
      this.y = G.clamp(this.y - dy / this.cell, -5, D.size + 3);
      this.panUntil = G.clock + 2;
    },
    zoom(cell, sx = this.w / 2, sy = this.h / 2) {
      const point = this.world(sx, sy);
      this.baseCell = G.clamp(cell/this.zoomFactor, ...D.zoom);
      this.x = point.x - (sx - this.w / 2) / this.cell;
      this.y = point.y - (sy - this.h / 2) / this.cell;
    },
    update(dt) {
      if (!G.player || G.clock < this.panUntil) return;
      const actor = G.player;
      const { motion, zip } = actor;
      let { x, y, h } = actor;
      if (motion && !motion.glide && !motion.grapple && !motion.dashing) {
        // Aim a short distance along the current step to compensate for the follow delay.
        const f = Math.min(1, (motion.age + G.tide.movement(actor) * D.handling.followAhead) / motion.duration);
        x = G.mix(motion.fromX, motion.x, f);
        y = G.mix(motion.fromY, motion.y, f);
        h = G.mix(motion.fromH, motion.h, motion.diff < -1 ? f * f : f);
      }
      const top = y - h * D.lift;
      const alpha = 1 - Math.exp(-dt * D.handling.follow);
      this.x = G.mix(this.x, x, alpha);
      this.y = G.mix(this.y, top, alpha);
      if (!motion && !zip && Math.hypot(this.x - x, this.y - top) * this.cell <= D.handling.settlePixels) {
        this.center(x, y, h);
      }
    },
    bounds(margin = 0) {
      const a = this.world(-margin * this.cell, -margin * this.cell);
      const b = this.world(this.w + margin * this.cell, this.h + margin * this.cell);
      return { x0: Math.max(0, Math.floor(a.x)), y0: Math.max(0, Math.floor(a.y + D.minHeight * D.lift)),
        x1: Math.min(D.size - 1, Math.ceil(b.x)), y1: Math.min(D.size - 1, Math.ceil(b.y + D.maxHeight * D.lift)) };
    },
    hitsPlayer(sx, sy, pick) {
      const actor = G.player;
      const point = this.screen(actor.x, actor.y, actor.h);
      const selfDist = Math.hypot(sx - point.x, sy - point.y + 12);
      return selfDist < 16 && (!pick?.item || selfDist < pick.rank);
    },
    pick(sx, sy, objects = true) {
      let cell;
      for (let k = D.maxHeight; k >= D.minHeight; k--) {
        const point = this.world(sx, sy, k);
        const x = Math.round(point.x);
        const y = Math.round(point.y);
        if (T.inside(x, y) && T.height(x, y) >= k) {
          cell = { x, y, h: k };
          break;
        }
      }
      if (!objects) return cell;
      const near = this.world(sx, sy);
      const x = Math.round(near.x);
      const y = Math.round(near.y);
      const resources = G.resourceIndex.range(Math.max(0, x - 3), Math.max(0, y - 6), Math.min(D.size - 1, x + 3), Math.min(D.size - 1, y + 8));
      let chosen;
      let closest = Infinity;
      for (const item of [...resources, ...(G.interactables?.() || [])]) {
        if (item.kind === 'stump' || item.hidden || item.pickable === false) continue;
        const height = item.h ?? T.height(item.x, item.y);
        const point = this.screen(item.x, item.y, height);
        const offset = this.cell * (item.kind === 'tree' ? .62 : .3);
        const radius = Math.max(22, this.cell * .68);
        const rank = Math.hypot(sx - point.x, sy - point.y + offset);
        if (rank <= radius && rank < closest) {
          closest = rank;
          chosen = item;
        }
      }
      return chosen ? { x: chosen.x, y: chosen.y, h: chosen.h ?? T.height(chosen.x, chosen.y), item: chosen, rank: closest } : cell;
    }
  };
  G.on('world', () => {
    const { x, y } = D.places.camp;
    camera.center(x, y);
  });
})();
