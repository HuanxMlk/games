window.G = (() => {
  const C = { TILE:16, TICK:1/60, REACH:3.5, ATTACK_REACH:2.2,
    PLAYER_SPEED:4.5, PLAYER_RADIUS:.3, MAX_HP:20, MAX_FOOD:20, DAY_LENGTH:600,
    INV_SIZE:36, HOTBAR:9, CHEST_SIZE:18, STACK:64, SAVE_KEY:'blockwilds.save.v2' };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mulberry32 = a => () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const hash2 = (x,y,s) => {
    let h = s ^ Math.imul(x,374761393) ^ Math.imul(y,668265263);
    h = Math.imul(h ^ h >>> 13,1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  };
  function valueNoise(x,y,s) {
    const i = Math.floor(x), j = Math.floor(y), a = x-i, b = y-j;
    const u = a*a*(3-2*a), v = b*b*(3-2*b);
    const p = hash2(i,j,s), q = hash2(i+1,j,s), r = hash2(i,j+1,s), t = hash2(i+1,j+1,s);
    return p+(q-p)*u+(r-p)*v+(p-q-r+t)*u*v;
  }
  function fbm(x,y,s,oct=4) {
    let sum=0, amp=1, f=1, norm=0;
    for(let i=0;i<oct;i++,amp*=.5,f*=2) { sum+=valueNoise(x*f,y*f,s+i*1013)*amp; norm+=amp; }
    return sum/norm;
  }
  const inside = (x,y,world=G.world) => x>=0 && y>=0 && x<world.w && y<world.h;
  return { C, clamp, mulberry32, hash2, valueNoise, fbm, inside,
    index:(x,y,world=G.world)=>y*world.w+x, dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),
    metrics:{lights:0,particles:0,saveMs:0,saveSize:0,regionMs:0,generationMs:0,spritesMs:0},
    directions:[[0,1],[-1,0],[1,0],[0,-1]], time:10, day:1, clock:0, worldTime:10,
    notes:[], mobs:[], projectiles:[], drops:[],
    note(message) { this.notes.push({message,at:this.clock}); if(this.notes.length>5)this.notes.shift(); },
    canvas(w,h) { const c=document.createElement('canvas'); c.width=w; c.height=h; return c; },
    sound(key) { this.audio?.play(key); }
  };
})();
