/*
 * 迷宫坦克 Maze Tanks —— 游戏引擎
 * 浏览器（单机/本地）与 Node 服务器（联机）共用同一份代码。
 * 包含：迷宫生成、碰撞与反弹物理、道具、回合/计分、电脑 AI。
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else root.TankEngine = mod;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const C = {
    CELL: 84, WALL: 6,
    TANK_R: 13, TANK_SPEED: 115, TANK_BACK: 80, TANK_ROT: 3.3,
    BULLET_SPEED: 200, BULLET_R: 3.5, BULLET_LIFE: 10, MAX_BULLETS: 5, FIRE_CD: 0.08,
    PELLETS: 9, PELLET_SPEED: 270, PELLET_LIFE: 1.0, PELLET_R: 2.5,
    MISSILE_SPEED: 140, MISSILE_LIFE: 9, MISSILE_R: 5, MISSILE_TURN: 3.2, MISSILE_ARM: 0.7,
    LASER_LEN: 1500,
    SHIELD_TIME: 12,
    ROUND_END: 3, POWERUP_EVERY: 6, MAX_POWERUPS: 3, PICK_R: 24,
    MAX_PLAYERS: 8,
  };

  const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ec6fb6'];
  const WEAPONS = [null, 'shotgun', 'laser', 'missile'];
  const PU_TYPES = ['shotgun', 'laser', 'shield', 'missile'];
  const BOT_NAMES = ['雷霆', '钢牙', '幽灵', '毒蜂', '黑曜', '火狐', '冰霜', '疾风', '铁壁', '夜枭', '赤焰', '磐石'];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const TAU = Math.PI * 2;
  function angDiff(a, b) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }
  const d2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

  // ---------------------------------------------------------------- 迷宫
  function genMaze(cols, rows) {
    const h = [], v = [];
    for (let r = 0; r <= rows; r++) h.push(new Array(cols).fill(1));
    for (let r = 0; r < rows; r++) v.push(new Array(cols + 1).fill(1));
    const seen = new Uint8Array(cols * rows);
    const sc = (Math.random() * cols) | 0, sr = (Math.random() * rows) | 0;
    const stack = [[sc, sr]];
    seen[sr * cols + sc] = 1;
    while (stack.length) {
      const [c, r] = stack[stack.length - 1];
      const opts = [];
      if (r > 0 && !seen[(r - 1) * cols + c]) opts.push(0);
      if (r < rows - 1 && !seen[(r + 1) * cols + c]) opts.push(1);
      if (c > 0 && !seen[r * cols + c - 1]) opts.push(2);
      if (c < cols - 1 && !seen[r * cols + c + 1]) opts.push(3);
      if (!opts.length) { stack.pop(); continue; }
      const d = opts[(Math.random() * opts.length) | 0];
      let nc = c, nr = r;
      if (d === 0) { h[r][c] = 0; nr--; }
      else if (d === 1) { h[r + 1][c] = 0; nr++; }
      else if (d === 2) { v[r][c] = 0; nc--; }
      else { v[r][c + 1] = 0; nc++; }
      seen[nr * cols + nc] = 1;
      stack.push([nc, nr]);
    }
    // 打通一些额外的墙，制造环路，让战斗更开阔
    const extra = Math.round(cols * rows * 0.28);
    for (let i = 0; i < extra; i++) {
      if (Math.random() < 0.5) {
        const r = 1 + ((Math.random() * (rows - 1)) | 0), c = (Math.random() * cols) | 0;
        h[r][c] = 0;
      } else {
        const r = (Math.random() * rows) | 0, c = 1 + ((Math.random() * (cols - 1)) | 0);
        v[r][c] = 0;
      }
    }
    return { cols, rows, h, v };
  }

  function mazeRects(m) {
    const { cols, rows, h, v } = m, S = C.CELL, T = C.WALL, rects = [];
    for (let r = 0; r <= rows; r++) {
      let c = 0;
      while (c < cols) {
        if (h[r][c]) {
          const s = c;
          while (c < cols && h[r][c]) c++;
          rects.push({ x: s * S - T / 2, y: r * S - T / 2, w: (c - s) * S + T, h: T });
        } else c++;
      }
    }
    for (let c = 0; c <= cols; c++) {
      let r = 0;
      while (r < rows) {
        if (v[r][c]) {
          const s = r;
          while (r < rows && v[r][c]) r++;
          rects.push({ x: c * S - T / 2, y: s * S - T / 2, w: T, h: (r - s) * S + T });
        } else r++;
      }
    }
    return rects;
  }

  function circleRect(x, y, r, R) {
    const cx = clamp(x, R.x, R.x + R.w), cy = clamp(y, R.y, R.y + R.h);
    const dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy < r * r;
  }

  class World {
    constructor(maze) {
      this.maze = maze;
      this.cols = maze.cols; this.rows = maze.rows;
      this.W = this.cols * C.CELL; this.H = this.rows * C.CELL;
      this.rects = mazeRects(maze);
      this.bw = this.cols + 2; this.bh = this.rows + 2;
      this.buckets = [];
      for (let i = 0; i < this.bw * this.bh; i++) this.buckets.push([]);
      const M = 26, S = C.CELL;
      for (const R of this.rects) {
        const c0 = clamp(Math.floor((R.x - M) / S) + 1, 0, this.bw - 1);
        const c1 = clamp(Math.floor((R.x + R.w + M) / S) + 1, 0, this.bw - 1);
        const r0 = clamp(Math.floor((R.y - M) / S) + 1, 0, this.bh - 1);
        const r1 = clamp(Math.floor((R.y + R.h + M) / S) + 1, 0, this.bh - 1);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.buckets[r * this.bw + c].push(R);
      }
    }
    near(x, y) {
      const c = clamp(Math.floor(x / C.CELL) + 1, 0, this.bw - 1);
      const r = clamp(Math.floor(y / C.CELL) + 1, 0, this.bh - 1);
      return this.buckets[r * this.bw + c];
    }
    hit(x, y, rad) {
      const list = this.near(x, y);
      for (let i = 0; i < list.length; i++) if (circleRect(x, y, rad, list[i])) return true;
      return false;
    }
    pushOut(o, rad) {
      for (let it = 0; it < 3; it++) {
        let moved = false;
        for (const R of this.near(o.x, o.y)) {
          const cx = clamp(o.x, R.x, R.x + R.w), cy = clamp(o.y, R.y, R.y + R.h);
          const dx = o.x - cx, dy = o.y - cy, dd = dx * dx + dy * dy;
          if (dd >= rad * rad) continue;
          if (dd > 1e-6) {
            const d = Math.sqrt(dd);
            o.x += (dx / d) * (rad - d); o.y += (dy / d) * (rad - d);
          } else {
            const l = o.x - R.x, r = R.x + R.w - o.x, t = o.y - R.y, b = R.y + R.h - o.y;
            const m = Math.min(l, r, t, b);
            if (m === l) o.x = R.x - rad; else if (m === r) o.x = R.x + R.w + rad;
            else if (m === t) o.y = R.y - rad; else o.y = R.y + R.h + rad;
          }
          moved = true;
        }
        if (!moved) break;
      }
    }
    // 带反弹的移动（子弹）。返回反弹次数
    moveBouncy(o, r, dt) {
      const dist = Math.hypot(o.vx, o.vy) * dt;
      const n = Math.max(1, Math.ceil(dist / 2));
      const h = dt / n;
      let b = 0;
      for (let i = 0; i < n; i++) {
        const nx = o.x + o.vx * h;
        if (this.hit(nx, o.y, r)) { o.vx = -o.vx; b++; } else o.x = nx;
        const ny = o.y + o.vy * h;
        if (this.hit(o.x, ny, r)) { o.vy = -o.vy; b++; } else o.y = ny;
      }
      return b;
    }
    // 射线追踪（激光/AI 预测），onStep 返回 true 时停止
    trace(x, y, ang, len, r, step, onStep) {
      let vx = Math.cos(ang), vy = Math.sin(ang), d = 0;
      const pts = [[x, y]];
      while (d < len) {
        let bounced = false;
        const nx = x + vx * step;
        if (this.hit(nx, y, r)) { vx = -vx; bounced = true; } else x = nx;
        const ny = y + vy * step;
        if (this.hit(x, ny, r)) { vy = -vy; bounced = true; } else y = ny;
        d += step;
        if (bounced) pts.push([x, y]);
        if (onStep && onStep(x, y, d, pts.length - 1)) break;
      }
      pts.push([x, y]);
      return pts;
    }
    cellIdx(x, y) {
      const c = clamp(Math.floor(x / C.CELL), 0, this.cols - 1);
      const r = clamp(Math.floor(y / C.CELL), 0, this.rows - 1);
      return r * this.cols + c;
    }
    cellCenter(i) {
      return [((i % this.cols) + 0.5) * C.CELL, (((i / this.cols) | 0) + 0.5) * C.CELL];
    }
    neighbors(i) {
      const c = i % this.cols, r = (i / this.cols) | 0, { h, v } = this.maze, out = [];
      if (!h[r][c]) out.push(i - this.cols);
      if (!h[r + 1][c]) out.push(i + this.cols);
      if (!v[r][c]) out.push(i - 1);
      if (!v[r][c + 1]) out.push(i + 1);
      return out;
    }
    distMap(src) {
      const dm = new Int16Array(this.cols * this.rows).fill(-1);
      const q = [src]; dm[src] = 0;
      for (let qi = 0; qi < q.length; qi++) {
        const i = q[qi];
        for (const n of this.neighbors(i)) if (dm[n] < 0) { dm[n] = dm[i] + 1; q.push(n); }
      }
      return dm;
    }
    stepToward(from, dm) {
      let best = from, bd = dm[from] < 0 ? 1e9 : dm[from];
      for (const n of this.neighbors(from)) if (dm[n] >= 0 && dm[n] < bd) { bd = dm[n]; best = n; }
      return best;
    }
  }

  // ---------------------------------------------------------------- AI
  const DIFF = {
    easy:   { think: 0.45, scan: 0,  bounces: 0, range: 450,  dodge: 0,    dodgeLook: 0.4,  aimErr: 0.16, fireDelay: 0.9,  verify: false },
    normal: { think: 0.22, scan: 10, bounces: 1, range: 750,  dodge: 0.45, dodgeLook: 0.6,  aimErr: 0.05, fireDelay: 0.45, verify: false },
    hard:   { think: 0.12, scan: 20, bounces: 2, range: 1100, dodge: 0.8,  dodgeLook: 0.8,  aimErr: 0,    fireDelay: 0.25, verify: true },
    insane: { think: 0.07, scan: 28, bounces: 4, range: 1350, dodge: 1,    dodgeLook: 1.0,  aimErr: 0,    fireDelay: 0.12, verify: true },
  };

  class Bot {
    constructor(p) { this.p = p; this.cfg = DIFF[p.diff] || DIFF.normal; this.reset(); }
    reset() {
      this.thinkT = 0.35 + Math.random() * 0.3; this.fireT = 0.5;
      this.aim = null; this.wantFire = false; this.dodge = null; this.dodgeT = 0;
      this.wp = null; this.stuckT = 0; this.unstickT = 0; this.lastX = 0; this.lastY = 0; this.holdT = 0;
      this.shot = { maxB: 0, range: 400, laser: false };
    }
    update(g, t, dt) {
      this.thinkT -= dt; this.fireT -= dt; this.dodgeT -= dt; this.unstickT -= dt;
      if (this.thinkT <= 0) { this.thinkT = this.cfg.think * (0.75 + Math.random() * 0.5); this.plan(g, t); }
      this.drive(g, t, dt);
    }
    // 预测一发子弹/激光会先打到谁
    simShot(g, t, ang, maxB, range, laser) {
      const r = laser ? 1 : C.BULLET_R, step = laser ? 3 : 4;
      let res = null;
      g.world.trace(t.x, t.y, ang, range, r, step, (x, y, d, b) => {
        if (b > maxB) return true;
        for (const o of g.tanks) {
          if (!o.alive) continue;
          const rr = C.TANK_R + r, dd = d2(x, y, o.x, o.y);
          if (o === t) {
            if (d > C.TANK_R + 8 && dd < (rr + 3) * (rr + 3)) { res = 'self'; return true; }
            continue;
          }
          if (dd < (rr - 2) * (rr - 2)) { res = o; return true; }
        }
        return false;
      });
      return res;
    }
    findThreat(g, t) {
      const look = this.cfg.dodgeLook, step = 0.025;
      for (const b of g.bullets) {
        if (b.owner === t.id && !b.armed) continue;
        if (d2(b.x, b.y, t.x, t.y) > 400 * 400) continue;
        const o = { x: b.x, y: b.y, vx: b.vx, vy: b.vy }, rr = C.TANK_R + b.r + 7;
        for (let s = 0; s < look; s += step) {
          g.world.moveBouncy(o, b.r, step);
          const dx = t.x - o.x, dy = t.y - o.y;
          if (dx * dx + dy * dy < rr * rr) {
            const sp = Math.hypot(o.vx, o.vy) || 1;
            let px = -o.vy / sp, py = o.vx / sp;
            if (dx * px + dy * py < 0) { px = -px; py = -py; }
            if (g.world.hit(t.x + px * 20, t.y + py * 20, C.TANK_R)) {
              px = -px; py = -py;
              if (g.world.hit(t.x + px * 20, t.y + py * 20, C.TANK_R)) { px = o.vx / sp; py = o.vy / sp; }
            }
            return Math.atan2(py, px);
          }
        }
      }
      return null;
    }
    plan(g, t) {
      const cfg = this.cfg, W = g.world;
      this.aim = null; this.wantFire = false; this.wp = null;
      const enemies = g.tanks.filter(o => o.alive && o !== t);
      if (!enemies.length) return;
      const myCell = W.cellIdx(t.x, t.y);
      const dm = W.distMap(myCell);
      let target = enemies[0], best = 1e9;
      for (const o of enemies) {
        const pd = dm[W.cellIdx(o.x, o.y)];
        const d = (pd < 0 ? 99 : pd) * 100 + Math.hypot(o.x - t.x, o.y - t.y) * 0.3;
        if (d < best) { best = d; target = o; }
      }
      // 躲子弹
      if (this.dodgeT <= 0 && cfg.dodge > 0 && Math.random() < cfg.dodge) {
        const dd = this.findThreat(g, t);
        if (dd != null) { this.dodge = dd; this.dodgeT = 0.28 + cfg.dodge * 0.12; }
      }
      const wpn = t.weapon;
      const tdist = Math.hypot(target.x - t.x, target.y - t.y);
      const direct = Math.atan2(target.y - t.y, target.x - t.x);
      if (wpn === 'missile') {
        this.holdT += cfg.think;
        if (this.holdT > 0.6) { this.wantFire = true; this.holdT = 0; }
      } else if (wpn === 'shotgun') {
        if (tdist < 230 && this.simShot(g, t, direct, 0, 260, false) === target) this.aim = direct;
        this.shot = { maxB: 0, range: 260, laser: false };
      } else {
        const laser = wpn === 'laser';
        const maxB = laser ? Math.max(2, cfg.bounces + 2) : cfg.bounces;
        const range = laser ? C.LASER_LEN : cfg.range;
        this.shot = { maxB, range, laser };
        const hits = a => { const h = this.simShot(g, t, a, maxB, range, laser); return h && h !== 'self'; };
        if (hits(t.a)) this.wantFire = true;
        else {
          for (const o of enemies) {
            const a = Math.atan2(o.y - t.y, o.x - t.x);
            if (this.simShot(g, t, a, 0, range, laser) === o) { this.aim = a; break; }
          }
          if (this.aim == null && cfg.scan > 0) {
            const stepA = TAU / cfg.scan, jitter = (Math.random() - 0.5) * stepA;
            for (let i = 1; i <= cfg.scan; i++) {
              const a = t.a + jitter + Math.ceil(i / 2) * stepA * (i % 2 ? 1 : -1);
              if (hits(a)) { this.aim = a; break; }
            }
          }
        }
        if (this.aim != null && cfg.aimErr) this.aim += (Math.random() - 0.5) * 2 * cfg.aimErr;
      }
      // 寻路
      const tc = W.cellIdx(target.x, target.y);
      if (tc === myCell) this.wp = [target.x, target.y];
      else this.wp = W.cellCenter(W.stepToward(myCell, W.distMap(tc)));
    }
    tryFire(g, t, verify) {
      if (this.fireT > 0) return;
      if (verify && this.cfg.verify && !t.weapon) {
        const s = this.shot, h = this.simShot(g, t, t.a, s.maxB, s.range, s.laser);
        if (!h || h === 'self') return;
      }
      this.p.fireQ = true;
      this.fireT = this.cfg.fireDelay * (0.7 + Math.random() * 0.6);
      this.wantFire = false; this.aim = null;
    }
    drive(g, t, dt) {
      const inp = this.p.input;
      inp.u = 0; inp.d = 0; inp.l = 0; inp.r = 0;
      if (this.unstickT > 0) { inp.d = 1; inp.l = 1; return; }
      let desired = null, move = 0;
      if (this.dodgeT > 0 && this.dodge != null) {
        const f = angDiff(t.a, this.dodge), b = angDiff(t.a, this.dodge + Math.PI);
        if (Math.abs(f) <= Math.abs(b)) { desired = this.dodge; move = Math.abs(f) < 1.0 ? 1 : 0; }
        else { desired = this.dodge + Math.PI; move = Math.abs(b) < 1.0 ? -1 : 0; }
      } else if (this.wantFire) {
        this.tryFire(g, t, false);
      } else if (this.aim != null) {
        desired = this.aim;
        if (Math.abs(angDiff(t.a, this.aim)) < 0.02) this.tryFire(g, t, true);
      } else if (this.wp) {
        desired = Math.atan2(this.wp[1] - t.y, this.wp[0] - t.x);
        move = Math.abs(angDiff(t.a, desired)) < 0.55 ? 1 : 0;
        if (Math.hypot(this.wp[0] - t.x, this.wp[1] - t.y) < 6) move = 0;
      }
      if (desired != null) {
        const d = angDiff(t.a, desired);
        const rot = clamp(d / (C.TANK_ROT * dt), -1, 1);  // 电脑可以微调角度
        if (rot > 0) inp.r = rot; else inp.l = -rot;
      }
      if (move > 0) inp.u = 1; else if (move < 0) inp.d = 1;
      if (move !== 0) {
        if (Math.hypot(t.x - this.lastX, t.y - this.lastY) < 0.3) this.stuckT += dt; else this.stuckT = 0;
        if (this.stuckT > 0.8) { this.unstickT = 0.35; this.stuckT = 0; }
      }
      this.lastX = t.x; this.lastY = t.y;
    }
  }

  // ---------------------------------------------------------------- 游戏
  class Game {
    constructor(opts) {
      this.opts = Object.assign({ winScore: 5, powerups: true }, opts || {});
      this.players = []; this.tanks = []; this.bullets = []; this.powerups = []; this.events = [];
      this.state = 'idle'; this.round = 0; this.uid = 1; this.roundTimer = -1; this.puTimer = 0;
      this.winner = null; this.maze = null; this.world = null;
    }
    addPlayer(info) {
      if (this.players.length >= C.MAX_PLAYERS) return null;
      const used = new Set(this.players.map(p => p.color));
      let color = info.color;
      if (color == null || used.has(color)) for (let i = 0; i < COLORS.length; i++) if (!used.has(i)) { color = i; break; }
      const p = {
        id: info.id != null ? info.id : 'bot' + this.uid++,
        name: info.name || '玩家', isBot: !!info.isBot, diff: info.diff || 'normal',
        color, score: 0, kills: 0, input: { u: 0, d: 0, l: 0, r: 0 }, fireQ: false, ai: null,
      };
      if (p.isBot) p.ai = new Bot(p);
      this.players.push(p);
      return p;
    }
    removePlayer(id) {
      this.players = this.players.filter(p => p.id !== id);
      this.tanks = this.tanks.filter(t => t.id !== id);
    }
    player(id) { for (const p of this.players) if (p.id === id) return p; return null; }
    tankOf(id) { for (const t of this.tanks) if (t.id === id) return t; return null; }
    takeEvents() { const e = this.events; this.events = []; return e; }

    startMatch() {
      for (const p of this.players) { p.score = 0; p.kills = 0; }
      this.state = 'playing'; this.round = 0; this.winner = null;
      this.newRound();
    }
    newRound() {
      const n = this.players.length;
      const cols = Math.min(14, 6 + Math.ceil(n * 0.8) + ((Math.random() * 2) | 0));
      const rows = Math.min(9, 4 + Math.ceil(n * 0.5) + ((Math.random() * 2) | 0));
      this.maze = genMaze(cols, rows);
      this.world = new World(this.maze);
      this.bullets = []; this.powerups = []; this.roundTimer = -1;
      this.puTimer = C.POWERUP_EVERY * 0.6; this.round++;
      const chosen = [];
      this.tanks = this.players.map(p => {
        let best = 0, bestD = -1;
        for (let k = 0; k < 50; k++) {
          const c = (Math.random() * cols * rows) | 0;
          if (chosen.includes(c)) continue;
          let d = 1e9;
          for (const o of chosen) d = Math.min(d, Math.abs((o % cols) - (c % cols)) + Math.abs(((o / cols) | 0) - ((c / cols) | 0)));
          if (d > bestD) { bestD = d; best = c; }
        }
        chosen.push(best);
        const [x, y] = this.world.cellCenter(best);
        if (p.ai) p.ai.reset();
        p.fireQ = false;
        return { id: p.id, x, y, a: ((Math.random() * 4) | 0) * Math.PI / 2, alive: true, weapon: null, shield: 0, cd: 0.3 };
      });
      this.events.push({ t: 'round', n: this.round });
    }

    spawnBullet(t, kind, a, sp, life, r) {
      const b = { id: this.uid++, owner: t.id, kind, x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, age: 0, r, armed: false };
      this.world.moveBouncy(b, r, (C.TANK_R + 4) / sp);
      this.bullets.push(b);
      return b;
    }
    fire(t) {
      const w = t.weapon;
      if (!w) {
        let n = 0;
        for (const b of this.bullets) if (b.owner === t.id && b.kind === 'b') n++;
        if (n >= C.MAX_BULLETS) return;
        this.spawnBullet(t, 'b', t.a, C.BULLET_SPEED, C.BULLET_LIFE, C.BULLET_R);
        t.cd = C.FIRE_CD;
        this.events.push({ t: 'fire', k: 'b' });
        return;
      }
      if (w === 'shotgun') {
        for (let i = 0; i < C.PELLETS; i++) {
          const a = t.a + (i / (C.PELLETS - 1) - 0.5) * 0.7 + (Math.random() - 0.5) * 0.08;
          this.spawnBullet(t, 'p', a, C.PELLET_SPEED * (0.85 + Math.random() * 0.3), C.PELLET_LIFE * (0.8 + Math.random() * 0.4), C.PELLET_R);
        }
        this.events.push({ t: 'fire', k: 'p' });
      } else if (w === 'missile') {
        this.spawnBullet(t, 'm', t.a, C.MISSILE_SPEED, C.MISSILE_LIFE, C.MISSILE_R);
        this.events.push({ t: 'fire', k: 'm' });
      } else if (w === 'laser') {
        this.fireLaser(t);
      }
      t.weapon = null; t.cd = 0.35;
    }
    fireLaser(t) {
      let victim = null;
      const pts = this.world.trace(t.x, t.y, t.a, C.LASER_LEN, 1, 2, (x, y, d) => {
        for (const o of this.tanks) {
          if (!o.alive) continue;
          if (o === t && d < C.TANK_R + 6) continue;
          if (d2(x, y, o.x, o.y) < C.TANK_R * C.TANK_R) { victim = o; return true; }
        }
        return false;
      });
      const p = this.player(t.id);
      this.events.push({ t: 'laser', c: p ? p.color : 0, pts: pts.map(q => [Math.round(q[0]), Math.round(q[1])]) });
      if (victim) this.damage(victim, t.id);
    }
    damage(o, by) {
      if (!o.alive) return;
      if (o.shield > 0) { o.shield = 0; this.events.push({ t: 'sb', x: Math.round(o.x), y: Math.round(o.y) }); return; }
      o.alive = false;
      const p = this.player(o.id);
      this.events.push({ t: 'boom', x: Math.round(o.x), y: Math.round(o.y), c: p ? p.color : 0, id: o.id, by });
      if (by !== o.id) { const k = this.player(by); if (k) k.kills++; }
    }
    steerMissile(b, dt) {
      const W = this.world, mc = W.cellIdx(b.x, b.y), dm = W.distMap(mc);
      let target = null, best = 1e9;
      for (const o of this.tanks) {
        if (!o.alive) continue;
        if (o.id === b.owner && b.age < 3) continue;
        const pd = dm[W.cellIdx(o.x, o.y)];
        const d = (pd < 0 ? 99 : pd) * C.CELL + Math.hypot(o.x - b.x, o.y - b.y) * 0.5;
        if (d < best) { best = d; target = o; }
      }
      if (!target) return;
      const tc = W.cellIdx(target.x, target.y);
      let gx = target.x, gy = target.y;
      if (tc !== mc) [gx, gy] = W.cellCenter(W.stepToward(mc, W.distMap(tc)));
      const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(gy - b.y, gx - b.x);
      const na = cur + clamp(angDiff(cur, want), -C.MISSILE_TURN * dt, C.MISSILE_TURN * dt);
      const sp = Math.hypot(b.vx, b.vy);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    spawnPowerup() {
      const W = this.world;
      for (let k = 0; k < 25; k++) {
        const [x, y] = W.cellCenter((Math.random() * W.cols * W.rows) | 0);
        if (this.tanks.some(t => t.alive && d2(x, y, t.x, t.y) < 70 * 70)) continue;
        if (this.powerups.some(u => d2(x, y, u.x, u.y) < 40 * 40)) continue;
        this.powerups.push({ id: this.uid++, x, y, type: PU_TYPES[(Math.random() * PU_TYPES.length) | 0] });
        return;
      }
    }

    update(dt) {
      if (this.state !== 'playing') return;
      const W = this.world;
      for (const p of this.players) {
        if (!p.ai) continue;
        const t = this.tankOf(p.id);
        if (t && t.alive) p.ai.update(this, t, dt);
      }
      // 坦克
      for (const t of this.tanks) {
        const p = this.player(t.id);
        if (!p) continue;
        if (!t.alive) { p.fireQ = false; continue; }
        const inp = p.input;
        t.cd -= dt;
        if (t.shield > 0) t.shield -= dt;
        const rot = clamp((inp.r || 0) - (inp.l || 0), -1, 1);
        t.a = angDiff(0, t.a + rot * C.TANK_ROT * dt);
        const mv = (inp.u ? 1 : 0) - (inp.d ? 1 : 0);
        if (mv) {
          const sp = (mv > 0 ? C.TANK_SPEED : C.TANK_BACK) * mv * dt;
          t.x += Math.cos(t.a) * sp; t.y += Math.sin(t.a) * sp;
        }
        W.pushOut(t, C.TANK_R);
        if (p.fireQ) { p.fireQ = false; if (t.cd <= 0) this.fire(t); }
      }
      // 坦克互相推开
      for (let i = 0; i < this.tanks.length; i++) {
        const a = this.tanks[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < this.tanks.length; j++) {
          const b = this.tanks[j];
          if (!b.alive) continue;
          const dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy), min = C.TANK_R * 2;
          if (dd < min && dd > 1e-4) {
            const push = (min - dd) / 2, nx = dx / dd, ny = dy / dd;
            a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
            W.pushOut(a, C.TANK_R); W.pushOut(b, C.TANK_R);
          }
        }
      }
      // 子弹
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.age += dt; b.life -= dt;
        if (b.life <= 0) { this.bullets.splice(i, 1); continue; }
        if (b.kind === 'm' && b.age > C.MISSILE_ARM) this.steerMissile(b, dt);
        W.moveBouncy(b, b.r, dt);
        if (!b.armed) {
          const ow = this.tankOf(b.owner), rr = C.TANK_R + b.r + 1;
          if (!ow || !ow.alive || d2(b.x, b.y, ow.x, ow.y) > rr * rr) b.armed = true;
        }
        let hit = null;
        for (const o of this.tanks) {
          if (!o.alive || (o.id === b.owner && !b.armed)) continue;
          const rr = C.TANK_R + b.r;
          if (d2(b.x, b.y, o.x, o.y) < rr * rr) { hit = o; break; }
        }
        if (hit) { this.bullets.splice(i, 1); this.damage(hit, b.owner); }
      }
      // 道具
      if (this.opts.powerups) {
        this.puTimer -= dt;
        if (this.puTimer <= 0) {
          this.puTimer = C.POWERUP_EVERY * (0.7 + Math.random() * 0.6);
          if (this.powerups.length < C.MAX_POWERUPS) this.spawnPowerup();
        }
        for (let i = this.powerups.length - 1; i >= 0; i--) {
          const u = this.powerups[i];
          for (const t of this.tanks) {
            if (!t.alive || d2(u.x, u.y, t.x, t.y) > C.PICK_R * C.PICK_R) continue;
            if (u.type === 'shield') t.shield = C.SHIELD_TIME; else t.weapon = u.type;
            this.powerups.splice(i, 1);
            this.events.push({ t: 'pick', x: u.x, y: u.y, type: u.type, id: t.id });
            break;
          }
        }
      }
      // 回合
      const alive = this.tanks.filter(t => t.alive);
      if (this.roundTimer < 0 && this.players.length > 1 && alive.length <= 1) this.roundTimer = C.ROUND_END;
      if (this.roundTimer >= 0) {
        this.roundTimer -= dt;
        if (this.roundTimer <= 0) {
          const win = alive.length === 1 ? this.player(alive[0].id) : null;
          if (win) { win.score++; this.events.push({ t: 'point', id: win.id }); }
          else this.events.push({ t: 'draw' });
          if (win && win.score >= this.opts.winScore) {
            this.state = 'over'; this.winner = win.id;
            this.events.push({ t: 'over', id: win.id });
          } else this.newRound();
        }
      }
    }

    snapshot() {
      const r1 = v => Math.round(v * 10) / 10;
      return {
        t: 's', st: this.state, rd: this.round,
        tk: this.tanks.map(t => [t.id, r1(t.x), r1(t.y), Math.round(t.a * 1000) / 1000, t.alive ? 1 : 0, WEAPONS.indexOf(t.weapon), t.shield > 0 ? 1 : 0]),
        bl: this.bullets.map(b => [b.id, r1(b.x), r1(b.y), b.kind, b.owner]),
        pu: this.powerups.map(u => [u.id, u.x, u.y, u.type]),
        ev: this.takeEvents(),
      };
    }
  }

  return { C, COLORS, WEAPONS, PU_TYPES, BOT_NAMES, DIFF, Game, World, Bot, genMaze, angDiff, clamp };
});
