(() => {
  'use strict';
  G.data = {
    size: 160,
    minHeight: -8,
    maxHeight: 12,
    cell: 22,
    lift: .4,
    zoom: [14, 36],
    chunk: 16,
    flags: { BUILT: 1, FORT: 2, ABYSS: 4, STRUCT: 8, NOGROW: 16 },
    materials: { sand: 0, earth: 1, rock: 2, ancient: 3 },
    palette: [
      '#16303a', '#1b3944', '#21434e', '#284e57', '#305a60', '#3d6866', '#57786c',
      '#a89a72', '#d4c08a', '#a9c07a', '#8fb46c', '#7aa862', '#679a58', '#578c50',
      '#4b7d4a', '#6f7f56', '#857f62', '#978d72', '#a99f88', '#c9c3b4', '#ece8dc'
    ],
    places: {
      camp: { x: 112, y: 112, name: '营地' },
      peak: { x: 82, y: 54, name: '天顶' },
      abyss: { x: 51, y: 88, name: '渊口' },
      southRuin: { x: 102, y: 137, name: '南礁遗迹' },
      westRuin: { x: 27, y: 84, name: '西崖遗迹' },
      northCity: { x: 80, y: 24, name: '北沉城' }
    },
    perf: { maxChunks: 24, maxBytes: 80 * 1024 ** 2, builds: 3, targetMs: 12 },
    initialSeed: 3107
  };
})();

Object.assign(G.data, {
  player: { speed: 4.5, health: 5, carry: 4, uphill: .12, dashTime: .25, dashRange: 2.5, dashCooldown: 1, maxClimb: 4 },
  gestures: { tapMs: 300, holdMs: 450, swipeMs: 250, tapRadius: 10, swipeDistance: 40 },
  text: { blocked: '上不去，太高了', ledge: '走不到那里', empty: '背上没有东西' }
});

Object.assign(G.data, {
  tide: {
    length: 420, lowAt: 40, riseAt: 220, highAt: 300, fallAt: 380,
    lows: [-7, -4, -3, -2, -2, -2, -3, -4],
    extra: [0, 0, 0, 1, 2, 1, 0, 0],
    phases: ['●','◔','◑','◕','○','◕','◐','◔'],
    difficulties: {
      quiet: { name: '平潮', base: 1, every: 3, cap: 3, beasts: .6 },
      high: { name: '大潮', base: 1, every: 2, cap: 5, beasts: 1 },
      wild: { name: '狂潮', base: 2, every: 1, cap: 7, beasts: 1.5 }
    },
    waitSpeed: 10, wetSpeed: .5, damageEvery: 1.5, tidewalkTime: 6, evaporation: .5
  }
});
