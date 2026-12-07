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

Object.assign(G.data, {
  items: {
    wood: { name: '木', color: '#b98758' }, stone: { name: '石', color: '#adaaa1' },
    soil: { name: '土', color: '#99664f' }, amber: { name: '雾珀', color: '#c9a8ff' },
    pod: { name: '种荚', color: '#c6d480' }, key: { name: '潮钥', color: '#f7d495' }
  },
  storage: { pileMax: 12, yardKinds: 4, yardMax: 30, washTime: 3 },
  resources: { treeHits: 3, rockHits: 5, deadwoodHits: 2, chopTime: .45, strikeTime: .7, podChance: .20, regrow: 2 },
  hints: {
    walk: '点一下地面，走过去', chop: '点树，砍它',
    carry: '东西背在身上。点堆场的蓝图，把木头放进去',
    full: '背不下了。点自己能放下一件，长按放下全部',
    hold: '长按能看到更多选择',
    dusk: '雾潮要来了。看上面的潮钟',
    dash: '冲刺！可以躲开雾兽的扑咬'
  }
});
Object.assign(G.data.text, {
  full: '背不下了', yardFull: '堆场满了', yardEmpty: '堆场是空的',
  home: '这里是你的家', waitHere: '现在不能等潮', noTarget: '这里没有可做的事'
});

G.data.sounds = {
  chop: [{hz:230,to:93,duration:.11,type:'triangle'}, {hz:440,to:130,duration:.06,volume:.05}],
  strike: [{hz:940,to:366,duration:.13,type:'triangle'}, {hz:1760,to:780,duration:.08,volume:.035}],
  take: [{hz:330,to:540,duration:.12}],
  drop: [{hz:155,to:104,duration:.10,type:'triangle'}]
};

G.data.terraform = {
  maxQueue: 32, gnaw: 6, fortifiedGnaw: 24, animation: .2,
  actions: {
    raise: { name: '抬', time: .5, cost: 'soil', label: '需要土', marker: '↑' },
    dig: { name: '挖', label: '得到土或石', marker: '↓' },
    fort: { name: '固', time: .8, cost: 'stone', label: '需要石', marker: '◇' }
  },
  digging: [{time:.4, item:'soil'}, {time:.6, item:'soil'}, {time:1.8, item:'stone'}]
};
Object.assign(G.data.text, {
  needSoil: '没有土了', needStone: '需要 1 块石', noDig: '这里不能挖',
  noRaise: '这里不能抬', noFort: '这里只能加固土和沙', fortDone: '这里已经加固',
  queueFull: '施工队列已满', cancelled: '施工已取消', leak: '堤出现缺口'
});
Object.assign(G.data.hints, {
  terraform: '拖过一排格子，把它们抬高。抬一格要 1 土，挖一格得 1 土',
  leak: '红箭头是今夜会漏的地方。把它抬高',
  pools: '被困住的雾会慢慢蒸发，留下雾珀'
});
Object.assign(G.data.sounds, {
  raise: [{hz:166,to:66,duration:.10,type:'triangle'}, {hz:540,to:265,duration:.056,volume:.05}],
  dig: [{hz:115,to:50,duration:.14,type:'triangle'}],
  fort: [{hz:310,to:122,duration:.19,type:'triangle'}],
  sealed: [{hz:587,duration:.15}, {hz:784,duration:.2,delay:.085}]
});

G.data.build = {
  yard: {name:'堆场', icon:'▤', cost:{wood:2}, starting:true},
  lamp: {name:'灯', icon:'◈', cost:{wood:2,amber:1}, starting:true, radius:5},
  monument: {name:'回声碑', icon:'▴', cost:{stone:6,amber:2}},
  ladder: {name:'木梯', icon:'≣', cost:{wood:3}},
  bridge: {name:'栈桥', icon:'═', cost:{wood:2}, two:true, perCell:true},
  tidebell: {name:'潮钟', icon:'♧', cost:{wood:1,stone:1}},
  gate: {name:'闸门', icon:'▥', cost:{wood:2,stone:4}},
  nursery: {name:'苗圃', icon:'❋', cost:{wood:2,pod:1}},
  mill: {name:'潮磨', icon:'✣', cost:{wood:4,stone:2}},
  zip: {name:'滑索', icon:'⤢', cost:{wood:2,stone:1}, two:true, perCell:true},
  echoBell: {name:'回声钟', icon:'◉', cost:{stone:4,amber:2}},
  tower: {name:'护灯塔', icon:'✦', cost:{stone:8,amber:4}, radius:9}
};
Object.assign(G.data.text, {
  occupied:'这里已经有东西', badLadder:'木梯要靠着 2–4 层的崖',
  badBridge:'栈桥需在一条直线上，长 2–8 格', badZip:'两端最多相距 20 格，高差至少 3 层',
  closeMill:'离另一座潮磨太近', noBlueprint:'还没学会这张蓝图', wrongMaterial:'背上没有所需材料',
  noStock:'还没有雾珀', bell:'潮钟响了', dismantle:'拆除这座建筑？'
});
Object.assign(G.data.sounds, {
  build: [{hz:240,to:680,duration:.18,type:'triangle'}, {hz:577,duration:.20,delay:.13}],
  bell: [{hz:698,duration:.75}, {hz:1410,duration:.34,volume:.035}],
  echoBell: [{hz:148,duration:1.5,type:'triangle'}, {hz:303,duration:1.1,volume:.045}]
});

G.data.echo = {
  length:30, guardRange:3, guardIdle:2, waitMax:5, waitMaterial:4, loseAfter:1.5, remnantCost:2,
  remnantDawns:2, sleepRetry:10, attempts:3, shatter:8, warn:.6, bellRange:20, bellWait:25, bellAction:1.5,
  upgrades: {
    carry:{name:'背负',prices:[3,5,8], gain:2, suffix:' 件'},
    length:{name:'回声时长',prices:[3,5,7,9], gain:15, suffix:' 秒'},
    speed:{name:'回声手脚',prices:[4,8], gain:25, suffix:'%'},
    sense:{name:'潮感',prices:[6], gain:1, suffix:''},
    health:{name:'心',prices:[4,6,8], gain:1, suffix:' 心'}
  }
};
Object.assign(G.data.hints,{
  record:'点「录」，砍一棵树，把木头送到堆场，再点「录」',
  formed:'这是过去的你。它会一直做你刚才做的事',
  circle:'回到起点圈附近再结束，循环会更顺',
  emptyRecording:'回声是空手出发的。先放下背上的东西，录出来才对',
  lostRoute:'它找不到要做的事了。点它看看路线',
  danger:'它的路线今夜会进雾。解散它、改录，或者把那里围起来',
  guard:'在别处站定再结束，它就会留在那里守着',
  sentinel:'没活干的时候，它就在那儿看着',
  wait:'长按家灯，可以等潮',
  command:'它们会各就各位，等光环收紧时一起出手'
});
Object.assign(G.data.text,{
  lockedEcho:'先立起一座回声碑', blankEcho:'这一段还没有动作', replaceEcho:'覆盖哪一个？', needRemnant:'需要 2 雾珀',
  cycleTime:'录制中', undoEcho:'撤销', noUndo:'已撤销', learnedEcho:'你想起了', remnantFade:'一道残响随雾散去了',
  replayClock:'钟令', echoScattered:'散作了光点', noUpgrade:'已升满', needAmber:'背上没有足够的雾珀'
});
Object.assign(G.data.sounds,{
  record:[{hz:180,to:630,duration:.38,type:'triangle',volume:.065}],
  formed:[{hz:523,duration:.35,volume:.08},{hz:784,duration:.50,delay:.13,volume:.09}],
  lost:[{hz:1230,to:330,duration:.5,volume:.07},{hz:2093,to:480,duration:.34,volume:.04}]
});

G.data.beasts = {
  eroder: { name:'雾蚀',hp:2,speed:1.5,windup:1.2,hit:1,drop:.3,crystal:1,from:1,max:10 },
  dog: { name:'潮犬',hp:3,speed:4,windup:.5,hit:1,drop:.6,crystal:2,from:3,max:6,sight:7,wander:8 },
  ray: { name:'雾鳐',hp:4,speed:5,windup:.7,hit:1,drop:1,crystal:3,from:6,max:4,sight:14,wander:3 },
  giant: { name:'潮巨',hp:16,speed:1,windup:1.5,hit:2,drop:1,crystal:6,from:11,max:2,interval:8,surge:1.5,radius:4,waveTime:3,weakTime:2 }
};
G.data.combat={attackEvery:.45,invulnerable:.6,echoDamage:.5,crystalAfter:3,notifyTrap:10,spawnRange:40,nearSpawn:8};
Object.assign(G.data.hints,{
  beast:'雾兽怕光。待在灯光里',
  crystal:'被困在陆地上的雾兽结晶了，点它收雾珀',
  pit:'它爬不出来了。天亮时离雾够远，它就会结晶'
});
Object.assign(G.data.text,{ shielded:'现在打不动它', soak:'守在灯旁', noBeast:'雾兽已经走远了' });
Object.assign(G.data.sounds,{
  hit:[{hz:140,to:73,duration:.11,type:'triangle',volume:.15}],
  warm:[{hz:82,to:44,duration:.37,type:'triangle',volume:.08}],
  wave:[{hz:106,to:57,duration:.8,type:'triangle',volume:.10}],
  crystal:[{hz:740,duration:.36},{hz:1108,duration:.40,delay:.065},{hz:1320,duration:.31,delay:.12}]
});
