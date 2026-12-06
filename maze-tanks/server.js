#!/usr/bin/env node
/*
 * 迷宫坦克 Maze Tanks —— 联机服务器（零依赖，只需 Node.js）
 * 用法：node server.js   （可用 PORT=9000 node server.js 改端口）
 * 同一局域网 / Wi-Fi 下的朋友访问终端里打印的地址即可加入。
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const E = require('./public/engine.js');

const PORT = +process.env.PORT || 8080;
const PUB = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json',
};

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address);
  }
  return out;
}

// ---------------------------------------------------------------- HTTP
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { url = '/'; }
  if (url === '/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ips: lanIPs(), port: PORT }));
  }
  if (url === '/') url = '/index.html';
  const fp = path.normalize(path.join(PUB, url));
  if (!fp.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------------------------------------------------------------- WebSocket（手写的最小实现）
let nextConnId = 1;
class Conn {
  constructor(socket) {
    this.id = 'c' + nextConnId++;
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.name = '玩家';
    this.room = null;
    this.color = 0;
    this.open = true;
    socket.on('data', d => {
      this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
      try { this.parse(); } catch (e) { this.close(); }
    });
    socket.on('close', () => this.onClose());
    socket.on('error', () => this.onClose());
  }
  parse() {
    for (;;) {
      const buf = this.buf;
      if (buf.length < 2) return;
      const op = buf[0] & 15, masked = buf[1] & 128;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 1 << 20) return this.close();
      const ml = masked ? 4 : 0;
      if (buf.length < off + ml + len) return;
      let payload = Buffer.from(buf.subarray(off + ml, off + ml + len));
      if (masked) { const mask = buf.subarray(off, off + 4); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]; }
      this.buf = buf.subarray(off + ml + len);
      if (op === 1) {
        let msg;
        try { msg = JSON.parse(payload.toString('utf8')); } catch { continue; }
        if (msg && typeof msg === 'object') handle(this, msg);
      } else if (op === 8) { return this.close(); }
      else if (op === 9) this.frame(10, payload);
    }
  }
  frame(op, data) {
    if (!this.open) return;
    const len = data.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    try { this.socket.write(Buffer.concat([head, data])); } catch { this.onClose(); }
  }
  sendText(s, droppable) {
    if (droppable && this.socket.writableLength > 256 * 1024) return; // 网络拥塞时丢掉过期快照
    this.frame(1, Buffer.from(s, 'utf8'));
  }
  send(obj) { this.sendText(JSON.stringify(obj)); }
  close() {
    if (!this.open) return;
    try { this.frame(8, Buffer.alloc(0)); this.socket.end(); } catch {}
    this.onClose();
  }
  onClose() {
    if (!this.open) return;
    this.open = false;
    if (this.room) this.room.leave(this);
  }
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade).toLowerCase() !== 'websocket') return socket.destroy();
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  new Conn(socket);
});

// ---------------------------------------------------------------- 房间
const rooms = new Map();
const DIFFS = ['easy', 'normal', 'hard', 'insane', 'mixed'];

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = ''; for (let i = 0; i < 4; i++) c += A[(Math.random() * A.length) | 0]; } while (rooms.has(c));
  return c;
}
function cleanName(n) {
  n = String(n || '').replace(/[<>&"'`\u0000-\u001f]/g, '').trim().slice(0, 12);
  return n || '玩家';
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

class Room {
  constructor() {
    this.code = makeCode();
    this.conns = [];
    this.hostId = null;
    this.settings = { bots: 2, diff: 'normal', winScore: 5, powerups: true };
    this.state = 'lobby';
    this.game = null;
    this.timer = null;
    this.lobbyTimer = null;
    rooms.set(this.code, this);
  }
  join(c) {
    if (c.room) c.room.leave(c);
    if (this.conns.length >= E.C.MAX_PLAYERS) return c.send({ t: 'error', msg: '房间已满（最多 8 人）' });
    const used = new Set(this.conns.map(x => x.color));
    c.color = [0, 1, 2, 3, 4, 5, 6, 7].find(i => !used.has(i));
    this.conns.push(c);
    c.room = this;
    if (!this.hostId) this.hostId = c.id;
    if (this.game) {
      // 中途加入：必要时顶掉一个电脑，下一回合出生
      if (this.game.players.length >= E.C.MAX_PLAYERS) {
        const bot = this.game.players.find(p => p.isBot);
        if (bot) this.game.removePlayer(bot.id);
      }
      this.game.addPlayer({ id: c.id, name: c.name, color: c.color });
      c.send(this.info());
      c.send(this.mazeMsg());
    }
    this.broadcastInfo();
  }
  leave(c) {
    const i = this.conns.indexOf(c);
    if (i < 0) return;
    this.conns.splice(i, 1);
    c.room = null;
    if (this.game) this.game.removePlayer(c.id);
    if (!this.conns.length) return this.destroy();
    if (this.hostId === c.id) this.hostId = this.conns[0].id;
    this.broadcastInfo();
  }
  destroy() {
    clearInterval(this.timer); clearTimeout(this.lobbyTimer);
    rooms.delete(this.code);
  }
  info() {
    const players = this.game
      ? this.game.players.map(p => ({ id: p.id, name: p.name, color: p.color, isBot: p.isBot, diff: p.diff, score: p.score }))
      : this.conns.map(c => ({ id: c.id, name: c.name, color: c.color, isBot: false, score: 0 }));
    return { t: 'room', code: this.code, hostId: this.hostId, state: this.state, settings: this.settings, players };
  }
  broadcast(obj, droppable) {
    const s = JSON.stringify(obj);
    for (const c of this.conns) c.sendText(s, droppable);
  }
  broadcastInfo() { this.broadcast(this.info()); }
  mazeMsg() {
    const m = this.game.maze;
    return { t: 'maze', cols: m.cols, rows: m.rows, h: m.h, v: m.v };
  }
  setSettings(s) {
    const st = this.settings;
    if (s.bots != null) st.bots = E.clamp(s.bots | 0, 0, 7);
    if (DIFFS.includes(s.diff)) st.diff = s.diff;
    if (s.winScore != null) st.winScore = E.clamp(s.winScore | 0, 1, 999);
    if (s.powerups != null) st.powerups = !!s.powerups;
  }
  start(c) {
    const nb = Math.min(this.settings.bots, E.C.MAX_PLAYERS - this.conns.length);
    if (this.conns.length + nb < 2) return c.send({ t: 'error', msg: '至少需要 2 辆坦克：再拉个朋友，或者加电脑' });
    const g = new E.Game({ winScore: this.settings.winScore, powerups: this.settings.powerups });
    for (const x of this.conns) g.addPlayer({ id: x.id, name: x.name, color: x.color });
    const names = shuffle(E.BOT_NAMES.slice());
    const pool = ['easy', 'normal', 'hard', 'insane'];
    for (let i = 0; i < nb; i++) {
      const diff = this.settings.diff === 'mixed' ? pool[(Math.random() * pool.length) | 0] : this.settings.diff;
      g.addPlayer({ isBot: true, diff, name: '电脑·' + names[i] });
    }
    g.startMatch();
    this.game = g;
    this.state = 'playing';
    this.lastRound = -1;
    this.scoreKey = '';
    this.overSent = false;
    this.last = Date.now();
    this.acc = 0;
    this.lastSnap = 0;
    this.broadcastInfo();
    this.timer = setInterval(() => this.loop(), 15);
  }
  loop() {
    const g = this.game;
    if (!g) return;
    const now = Date.now();
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    const STEP = 1 / 60;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      g.update(STEP);
      if (g.round !== this.lastRound) { this.lastRound = g.round; this.broadcast(this.mazeMsg()); }
    }
    if (now - this.lastSnap >= 28) {
      this.lastSnap = now;
      const hasEvents = g.events.length > 0;
      this.broadcast(g.snapshot(), !hasEvents);
      const key = g.players.map(p => p.id + ':' + p.score).join(',');
      if (key !== this.scoreKey) { this.scoreKey = key; this.broadcastInfo(); }
    }
    if (g.state === 'over' && !this.overSent) {
      this.overSent = true;
      this.lobbyTimer = setTimeout(() => this.toLobby(), 8000);
    }
  }
  toLobby() {
    clearInterval(this.timer);
    this.timer = null;
    this.game = null;
    this.state = 'lobby';
    this.broadcastInfo();
  }
}

function handle(c, m) {
  const r = c.room;
  switch (m.t) {
    case 'hello':
      c.name = cleanName(m.name);
      c.send({ t: 'welcome', id: c.id });
      if (r) { if (r.game) { const p = r.game.player(c.id); if (p) p.name = c.name; } r.broadcastInfo(); }
      break;
    case 'list':
      c.send({
        t: 'rooms',
        rooms: [...rooms.values()].map(x => ({
          code: x.code, host: (x.conns.find(y => y.id === x.hostId) || {}).name || '?', n: x.conns.length, state: x.state,
        })),
      });
      break;
    case 'create': new Room().join(c); break;
    case 'join': {
      const room = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!room) c.send({ t: 'error', msg: '房间不存在，检查一下房间号' });
      else if (room === r) c.send(room.info());
      else room.join(c);
      break;
    }
    case 'leave': if (r) r.leave(c); c.send({ t: 'left' }); break;
    case 'settings':
      if (r && r.hostId === c.id && r.state === 'lobby' && m.s && typeof m.s === 'object') { r.setSettings(m.s); r.broadcastInfo(); }
      break;
    case 'start': if (r && r.hostId === c.id && r.state === 'lobby') r.start(c); break;
    case 'in': {
      const p = r && r.game && r.game.player(c.id);
      if (p) { const k = m.k | 0; p.input.u = k & 1 ? 1 : 0; p.input.d = k & 2 ? 1 : 0; p.input.l = k & 4 ? 1 : 0; p.input.r = k & 8 ? 1 : 0; }
      break;
    }
    case 'f': { const p = r && r.game && r.game.player(c.id); if (p) p.fireQ = true; break; }
  }
}

server.listen(PORT, () => {
  console.log('\n  🎮 迷宫坦克服务器已启动\n');
  console.log('  本机访问:     http://localhost:' + PORT);
  for (const ip of lanIPs()) console.log('  局域网朋友:   http://' + ip + ':' + PORT);
  console.log('\n  按 Ctrl+C 停止\n');
});
