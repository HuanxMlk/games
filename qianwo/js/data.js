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
      '#182f39', '#1c343d', '#203a41', '#254045', '#2a4648', '#304c4c', '#36524f',
      '#5b503c', '#456850', '#527457', '#61805e', '#708c64', '#80986b', '#91a571',
      '#a2b178', '#b5bd7f', '#c8c886', '#d9d3a0', '#e7dfbb', '#f4ecd6', '#fefaf2'
    ],
    places: {
      camp: { x: 112, y: 112, name: '营地' },
      peak: { x: 82, y: 54, name: '天顶' },
      abyss: { x: 51, y: 88, name: '渊口' },
      southRuin: { x: 102, y: 137, name: '南礁遗迹' },
      westRuin: { x: 27, y: 84, name: '西崖遗迹' },
      northCity: { x: 80, y: 24, name: '北沉城' }
    },
    perf: { maxChunks: 24, maxBytes: 80 * 1024 ** 2, builds: 3, chunkMs: 4, targetMs: 12, vistaStep: 4, vistaDensity: .88 },
    paper: { cut: .025, wavelength: 1.5, textureSize: 256, textureSpan: 20, grain: .055, margin: 4,
      cliffFace: .55, cliffLine: 1.5 / 22,
      sand: ['#5a633f','#676f47','#757b4f','#848757','#93935f','#a39f68','#b3ab70',
        '#c3b779','#d4c482','#e0d19e','#ebdeba','#f5ecd6','#fefaf2'] },
    atmosphere: {
      depths: [1, 3], opacity: [.38, .55, .70], lowOpacity: .62,
      puffs: 14, puffAlpha: .12, shoreGlow: .3, foamSpacing: .64, wetSeconds: 20,
      dayFog: '159,149,215', nightFog: '166,158,223', indigo: '152,158,210', poolFog: '120,108,190', poolGlints: 3,
      pulse: .04, echoRadius: .6, echoAlpha: .18, dawnSeconds: 6
    },
    cinema: {
      orbitSeconds: 60, orbitRadius: 18, orbitSpan: 142, titleTideSpeed: 6, twilight: .39,
      flightSeconds: .8, terrainSettleSeconds: 1, seaInset: 8, seaFeather: 5.5, northSeaFeather: 2,
      startFog: 6, longRetreat: 6, shortRetreat: 2.15, dateSeconds: 1.65, dayLabel: '第 1 日'
    },
    coast: { wavelength: 23, detail: 8.5, ripple: 2.6, midpoint: 14.5, variation: 3, irregularity: 2.6, slope: .55, seaSlope: 1.4, jitter: 1.4, jitterScale: .2, guard: 4, blend: 3, strip: 40, fade: 8, rim: { start: 7.6, slope: .8, wobble: 7, scale: .07, jitter: .5 } },
    campEdge: {
      terrace: [[-5,-5],[-5,-4],[-4,-5],[5,-5],[5,-4],[4,-5],[-5,4],[-5,3],[-4,4],[5,4],[5,3],[5,2]],
      shelf: [[-11,-13],[-11,-12],[-10,-13],[-1,-13],[-1,-12],[-2,-13],[-11,-7],[-11,-8],[-10,-7]]
    },
    generationAttempts: 24,
    initialSeed: 3107
  };
})();

Object.assign(G.data, {
  player: { speed: 5.5, health: 5, carry: 6, legacySpeed: 4.5, legacyCarry: 4, uphill: .12, dashTime: .25, dashRange: 2.5, dashCooldown: 1, maxClimb: 4, fallDetour: 8 },
  handling: { follow: 16, followAhead: .016, leadTime: .12, settlePixels: .4, dashMouse: 1.5, diagonalMs: 80, turnUntil: .5, pressQueue: 3, bump: .12, bumpTime: .14,
    bumpEvery: .6, edgeEvery: 1.5, dragDistance: 45, dragMin: .55, dragDeadzone: 7,
    neighborIdle: .4, hoverMs: 300, edgeAlpha: .55 },
  escape: { hold: .6, fogHold: 1.2, fogNoticeEvery: 30, confirmWithin: 3, fade: 1.2, floodSliceMs: 3,
    warning: '跳下去就上不来了', fogWarning: '下面是雾，跳下去就上不来了', fogNotice: '下面是雾', camp: '回营地', wait: '夜里只能在困住时用',
    confirm: '背上的东西会留在原地', edge: '#ff987f' },
  gestures: { tapMs: 300, holdMs: 450, swipeMs: 250, tapRadius: 10, swipeDistance: 40 },
  text: { ledge: '走不到那里', closest: '只能走到这里', elevation: n => `${n} 层`,
    tooHigh: n => `高 ${n} 层`, empty: '背上没有东西' }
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
  resources: { treeHits: 3, rockHits: 5, deadwoodHits: 2, chopTime: .45, strikeTime: .7, podChance: .20, regrow: 1, echoRange: 16, trees:900, rocks:120 },
  hints: {
    walk: '按方向键或 WASD 走路，也可以点地面', touchWalk: '点一下地面，走过去', chop: '点树，砍它',
    carry: '东西背在身上。点堆场的蓝图，把木头放进去',
    full: '背不下了。点自己能放下一件，长按放下全部',
    hold: '长按能看到更多选择',
    shoreGlow: '潮刚退，沙上的水痕还没干。',
    expand: '够再立一座碑了。多一座碑，多一个你。',
  dusk: '雾潮要来了。看上面的潮钟',
    dash: '冲刺！可以躲开雾兽的扑咬'
  }
});
Object.assign(G.data.text, {
  full: '背不下了', yardFull: '堆场满了', yardEmpty: '堆场是空的',
  home: '这里是你的家', waitHere: '现在不能等潮', noTarget: '这里没有可做的事'
});

G.data.sounds = {
  stepBlocked: [{hz:175,to:107,duration:.072,type:'triangle',volume:.035}],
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
  yard: {name:'堆场', cost:{wood:2}, starting:true},
  lamp: {name:'灯', cost:{wood:2,amber:1}, starting:true, radius:5},
  monument: {name:'回声碑', cost:{stone:6,amber:2}},
  ladder: {name:'木梯', cost:{wood:3}},
  bridge: {name:'栈桥', cost:{wood:2}, two:true, perCell:true},
  tidebell: {name:'潮钟', cost:{wood:1,stone:1}},
  gate: {name:'闸门', cost:{wood:2,stone:4}},
  nursery: {name:'苗圃', cost:{wood:2,pod:1}},
  mill: {name:'潮磨', cost:{wood:4,stone:2}},
  zip: {name:'滑索', cost:{wood:2,stone:1}, two:true, perCell:true},
  echoBell: {name:'回声钟', cost:{stone:4,amber:2}},
  tower: {name:'护灯塔', cost:{stone:8,amber:4}, radius:9}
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

Object.assign(G.data.places,{
  southEntry:{x:102,y:133,name:'南礁入口'},
  westEntry:{x:24,y:80,name:'西崖入口'},
  northEntry:{x:81,y:16,name:'沉城入口'},
  abyssGate:{x:65,y:88,name:'渊门'},
  heart:{x:52,y:95,name:'潮心'},
  meadow:{x:112,y:120,name:'低草甸'},
  shelf:{x:142,y:106,name:'东部大陆架'},
  pit:{x:100,y:113,name:'林边石坑',radius:2}
});
G.data.world = {
  trials:[
    {id:'dry',name:'干匣',line:'雾来过，匣不开。',x:130,y:114,day:3,reward:3,near:{x:125,y:114},
      basin:[[-1,1],[-3,2],[-4,2],[-3,2],[-1,1]]},
    {id:'steps',name:'叠阶',line:'它在等你走上来。',x:101,y:94,day:2,reward:3,near:{x:101,y:95}},
    {id:'bells',name:'迟钟',line:'先后不过一息。',x:112,y:33,screenX:113,day:5,reward:3,near:{x:112,y:33},
      bells:[{x:106,y:31},{x:120,y:31}]},
    {id:'lamps',name:'灯阶',line:'一夜不熄。',x:57,y:115,day:6,reward:3,near:{x:56,y:115},
      pads:[{x:55,y:118,h:4},{x:55,y:115,h:6},{x:55,y:112,h:8}]},
    {id:'pool',name:'引潮',line:'先请雾进来。',x:96,y:21,day:8,reward:3,near:{x:96,y:18}},
    {id:'cage',name:'笼',line:'留它到天亮。',x:43,y:38,day:9,reward:3,near:{x:40,y:38},
      footholds:[{x:42,y:39,h:5},{x:42,y:38,h:6}]}
  ],
  gates: {
    south:{x:102,y:139}, north:{x:81,y:17,sill:-7}, abyss:{x:65,y:88}
  },
  plates:[{x:98,y:136},{x:106,y:136}],
  bells:[{x:75,y:22},{x:85,y:22},{x:80,y:27}],
  heartPillars:[{x:48,y:94},{x:55,y:92},{x:56,y:97}],
  rewards:{south:{x:102,y:143,ability:'glide'},west:{x:25,y:87,ability:'grapple'},north:{x:81,y:25,ability:'tidewalk'}},
  altar:{x:26,y:84},
  meadowRim:Array.from({length:10},(_,i)=>({x:107+i,y:123})),
  wrecks:[
    {x:125,y:115,h:-3,amount:3},{x:111,y:134,h:-4,amount:4},{x:34,y:109,h:-5,amount:5}
  ],
  driftingWrecks:[
    {x:141,y:120},{x:128,y:139},{x:22,y:100},{x:21,y:54},{x:105,y:18},{x:145,y:66}
  ],
  ancient:[
    {id:'A',kind:'ladder',x:111,y:105,h:4,seconds:17},
    {id:'B',kind:'bridge',x:131,y:108,h:-2,seconds:19},
    {id:'C',kind:'tidebell',x:100,y:118,h:2,seconds:15},
    {id:'D',kind:'gate',x:105,y:132,h:-3,seconds:18},
    {id:'E',kind:'nursery',x:90,y:72,h:7,seconds:17},
    {id:'F',kind:'mill',x:24,y:86,h:-4,seconds:21},
    {id:'G',kind:'zip',x:82,y:54,h:12,seconds:19},
    {id:'H',kind:'tower',x:84,y:25,h:-7,seconds:23}
  ],
  memories:[
    {x:112,y:120,h:0,line:'第一盏灯是用来等别人回家的。'},
    {x:112,y:110,line:'别怕被忘记。'},
    {x:83,y:54,h:11,line:'山顶的风，比人的名字活得更久。'},
    {x:132,y:108,h:-2,line:'潮退后，我捡回一把陌生的钥匙。'},
    {x:142,y:106,h:-7,line:'那天的浪，把我们的脚印带走了。'},
    {x:104,y:144,h:-4,line:'我留一个自己，替你把门开着。'},
    {x:35,y:79,h:2,line:'我在崖下听见，自己的脚步从上面经过。'},
    {x:101,y:111,line:'夜里走过这儿，脚步要轻。'},
    {x:88,y:111,h:0,line:'我把那夜剩下的雾关在石墙里。'},
    {x:76,y:25,h:-7,line:'三口钟响过以后，岛上只剩我。'},
    {x:128,y:92,h:6,line:'若还有人记得，替我念完这些话。'},
    {x:52,y:98,h:-6,line:'我抓得太紧，连天亮都没松手。'}
  ]
};
G.data.story = [
  ['砍些木头','点营地边的一棵树，收下两块木头。'],
  ['建好堆场','把木头送到家灯旁的蓝图。'],
  ['天黑前回到家灯旁','右键或长按家灯，可以等到黄昏，再等到天亮。'],
  ['收集黎明的雾珀','点营地两侧的紫色结晶。'],
  ['建回声碑','点「建」，在营地放下回声碑蓝图，再送料。'],
  ['录下你自己','点「录」，砍树后送木到堆场，再点一次「录」。'],
  ['把低草甸围起来','用「捏」先挖土，再把南边标记的外缘抬到今晚的雾位之上。'],
  ['跟着古代回声学','站在金色的人影身旁看完。'],
  ['大退潮要来了','第六天起退潮最远，去南礁。'],
  ['南礁遗迹','退潮时去找两块石板。'],
  ['西崖遗迹','崖下的古坛等着四块石头。'],
  ['北沉城','朔日来到时，先试试城门。'],
  ['渊口','把三把钥匙带到渊门。'],
  ['潮心之影','它还在潮心等候。'],
  ['选择','听一听它要说的话。']
];
G.data.objective = {
  flash: .6, pointer: 8, idle: 60, repeat: 90, refresh: .2, float: 2.5,
  hintTime: 15, marker: 10, margin: 7,
  waitAtLamp: '在家灯旁等到天亮',
  placeYard: '点「建」，在家灯旁放下堆场蓝图，再送入木头。',
  missing: (list, how) => `还差 ${list}。${how}`,
  deliver: '点蓝图，把背上的料送进去。',
  sources: { wood: '点绿色的树砍一砍，再点蓝图送进去。', stone: '点灰色的石头敲一敲，再点蓝图送进去。',
    amber: '点紫色的结晶收下雾珀，再点蓝图送进去。', plan: '点蓝图送料。' },
  finishDelivery: '让回声把木送到堆场', watchDelivery: '看回声把木送到堆场。需要时可以重新录制。',
  fogCountdown: (n, unit) => ` · ${n} ${unit}后起雾`,
  inFog: '你在雾里 · 快上岸', inPool: '这片雾困住了，不跟着潮退',
  prepare: {
    monument: { name: '再立一座回声碑', count: n => `回声位 ${n}/2`, line: '南礁的门要两个人。再立一座碑，多留一个自己。' },
    camp: { name: '备好营地', line: n => `第 7 夜潮会到 ${n} 层。把营地围到 ${n} 层以上。` },
    wait: { name: '长按家灯，一直等到第 6 天退潮', count: n => n > 0 ? `还有 ${n} 天` : '就在今天',
      line: '长按家灯选「等退潮」。路上出了事会停下，再长按就接着等。' }
  },
  campRadius: 6, waitLow: '等退潮',
  amberNote: (n, m, x) => `雾珀 ${n} · 再 ${m} 颗可以${x}`, amberReady: (n, x) => `雾珀 ${n} · 够${x}了`,
  memoryHint: '十二段都记住时，会有人想听', waitingLow: '等到第 6 天退潮… 点任意处停下', lowTide: '潮退到南礁下面了',
  nearby: (name, direction, n, reward) => `附近：${name} ${direction} ${n} 格 · ${reward} 雾珀`,
  directions: ['东', '东南', '南', '西南', '西', '西北', '北', '东北']
};
Object.assign(G.data.hints,{
  ancient:'站在旁边看它做完一遍，就能学会',
  newMoon:'明天是朔日，潮会退得很远',
  campWarning:'明晚的潮会漫过营地。往高处去，或者把营地围起来'
});
Object.assign(G.data.text,{
  learned:'你记住了它的做法：', waitSouth:'潮还没有退到南礁下面', waitNorth:'朔日退潮时才能开启城门',
  needKeys:'渊门还缺潮钥', waitAbyss:'朔日退潮时再下去', westEcho:'最后一块石，等另一个自己送来',
  pressureOpen:'石门开了', rewards:'你找到了一把潮钥', stoneOff:'刻石还埋在潮下',
  westSeal:'古坛的封石还没有放齐', northSeal:'三口古钟还没有一起响', secondDay:'家灯记住了回声碑',
  abyssFail:'潮心沉了下去。下一个朔日再来。'
});

G.data.tide.difficulties.thousand={name:'千潮',base:3,every:1,cap:7,beasts:2};
G.data.trial={
  discovery:6, bellWindow:1.5, unfold:.6, sealEvery:3, sealSeconds:15, inscription:4
};
Object.assign(G.data.sounds,{
  paperOpen:[{hz:1030,to:680,duration:.12,type:'triangle',volume:.035},
    {hz:820,to:1240,duration:.17,delay:.08,type:'triangle',volume:.04}]
});
G.data.boss={
  phases:['记得你','三颗心','放不下'],
  armHits:6, strikeEvery:4.1, armWindow:1.5,
  comboWindow:1.5, shields:3, forgetEvery:6, forgetWindup:1.2,
  summonEvery:8, bodyWindow:3, bodyHealth:12, riseEvery:20,
  routes:[
    [[-4,-1],[-3,1],[-1,2],[2,2],[4,1]],
    [[4,-2],[2,-1],[0,-1],[-2,1],[-4,1]],
    [[-3,2],[-2,0],[0,-2],[2,-1],[3,1]]
  ]
};
G.data.ending={
  words:'我只是不想被忘记。',
  labels:['留守','放手','记住他'],
  stamps:['◈','✶','♟'],
  epilogues:['灯火还在。','我的名字留在天上。','我们一起走回家。']
};

G.data.settings = {
  music:.46,sfx:.68,left:false,movement:'follow',buttons:'medium',quality:'high',fps:false
};
G.data.title = {
  name: '千我',
  difficulties:{quiet:'悠闲',high:'推荐',wild:'险峻',thousand:'它们都记得你'},
  buttons:{small:'小',medium:'中',large:'大'},
  brand:'Thousandfold',
  broken:'这座岛的记忆坏掉了',
  noSpace:'三个岛位都已使用',
  noSave:'这座岛暂时无法保存',
  recovered:'出了点小问题，已经帮你存好了',
  interrupted:'出了点小问题',
  continue:'继续',
  back:'回到标题',
  badBuilding:'建筑的位置或形状不完整',
  removedBuilding:'已略过形状不完整的建筑',
  feedback:'系统已切换到低画质'
};

Object.assign(G.data.sounds,{
  tideRise:[{hz:83,to:209,duration:1.26,type:'sine',volume:.065},{hz:144,to:382,duration:.92,type:'triangle',volume:.033,delay:.16}],
  wetStep:[{hz:134,to:57,duration:.12,type:'triangle',volume:.03}],
  takeMemory:[{hz:523,duration:.34,volume:.04},{hz:659,duration:.39,delay:.09,volume:.035}]
});

G.data.nights={
  firefly:{name:'萤潮',icon:'∴',hint:'今夜萤潮。天亮后去海边看看。',color:'152,137,216',
    start:4,period:5,scale:.5,lights:[20,40],fragments:[6,10],wetMark:60},
  hunt:{name:'狩夜',icon:'⫽',hint:'今夜狩夜。雾兽会多，结晶也会多。',color:'157,85,114',
    start:9,thousandStart:5,end:22,period:6,scale:1.5,bonus:1}
};

G.data.feedback={
  stopMs:50,stopsPerSecond:2,fold:.35,recoil:3,shake:4,shakeSeconds:.2,loadBob:.4,
  echo:{slow:.3,slowMs:800,zoom:.10,visualMs:1650},
  trap:{visualMs:900},
  unison:{slow:.5,slowMs:400,visualMs:1000},
  vibration:{hit:30,echo:[15,40,15],trial:40}
};
Object.assign(G.data.sounds,{
  step:[{hz:152,to:76,duration:.075,type:'triangle',volume:.024}],
  packedStep:[{hz:103,to:51,duration:.085,type:'sine',volume:.033}],
  caught:[{hz:165,to:92,duration:.32,type:'triangle',volume:.12},
    {hz:294,duration:.17,delay:.105},{hz:370,duration:.18,delay:.225},{hz:494,duration:.28,delay:.345}]
});

G.data.paperIcons = {
  yard:['M3 7L5 19h14l2-12M3 7h18M8 7v12m8-12v12','M8 4h8'],
  lamp:['M8 6h8l3 12H5L8 6Zm2 0V4h4v2M7 21h10','M12 9v5m-2-2h4'],
  monument:['M6 20l2-15 6-2 4 5 1 12H6Z','m12 8 2 3-2 3-2-3 2-3Z'],
  ladder:['M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',''],
  bridge:['M2 17h20M4 17V9m16 8V9M4 11q8-8 16 0M8 10v7m8-7v7','M2 21q3-2 5 0m10 0q3-2 5 0'],
  tidebell:['M4 6h16M6 6v15m12-15v15M8 16l1-6 3-1 3 1 1 6H8Z','M11 19h2'],
  gate:['M4 5v15M20 5v15M4 9h16M4 15h16M8 9v6m8-6v6','M12 9v6'],
  nursery:['M4 14h16l-2 6H6l-2-6ZM12 14v-4','M12 10Q4 11 5 5q5 0 7 5Zm0 0q0-5 6-6 1 5-6 6Z'],
  mill:['M3 19h18M6 19V8l6-4 6 4v11','M12 8v8m-4-4h8m-7-3 6 6m-6 0 6-6'],
  zip:['M3 17V7m18 14v-9M3 7l18 5','M12 10l-2 5 4 1 2-4'],
  echoBell:['M4 6h16M6 6v15m12-15v15M8 16l1-6 3-1 3 1 1 6H8Z','m3 9-1 3 1 3m18-6 1 3-1 3M11 19h2'],
  tower:['M7 22l2-10h6l2 10M7 8h10l-2-4h-6L7 8Zm2 0v4m6-4v4','M3 9h2m14 0h2M12 1v1'],
  raise:['M4 18h16M12 15V4m-4 4 4-4 4 4','M7 21h10'],
  dig:['M4 18h5m6 0h5M12 4v11m-4-4 4 4 4-4','M7 21h10'],
  fort:['M12 3l7 3v7q-1 5-7 8-6-3-7-8V6Z','m9 12 2 2 4-4'],
  axe:['m6 21 9-15m-2 1-3-2 2-3 7 4-2 4Z',''],
  pick:['m7 21 7-14M5 8q5-8 15 1m-9-5 6 4',''],
  walk:['M7 20l3-5 1-6m0 5 5 4v3M7 9l4 2 5 2m-5-6a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z',''],
  take:['M4 15v5h16v-5','M12 15V4m-4 4 4-4 4 4'],
  put:['M4 15v5h16v-5','M12 4v11m-4-4 4 4 4-4'],
  remove:['M6 7l1 13h10l1-13M4 7h16M9 7V4h6v3','M10 10v6m4-6v6'],
  more:['M4 11h2v2H4zm7 0h2v2h-2zm7 0h2v2h-2z',''],
  home:['M3 10l9-7 9 7m-3-1v11h-4v-5h-4v5H6V9',''],
  wait:['M7 4h10M7 20h10M8 4v3l4 5-4 5v3m8-16v3l-4 5 4 5v3',''],
  use:['M12 3l3 6 6 3-6 3-3 6-3-6-6-3 6-3Z',''],
  route:['M5 18q7 1 7-4t7-8M3 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z','m15 6 4-1 1 4'],
  play:['M8 5l11 7-11 7Z',''],
  pause:['M8 5v14m8-14v14',''],
  restart:['M5 9a7 7 0 1 1 0 6M5 4v5h5','']
};
G.data.ringIcons = {
  砍伐:'axe',敲石:'pick',走近:'walk',全存:'put',全放:'put',拆除:'remove',
  取消:'remove',更多:'more',回家:'home',等天亮:'wait',等黄昏:'wait',等退潮:'wait',
  使用:'use',升级:'raise',看路线:'route',继续:'play',暂停:'pause',解散:'remove',再试一次:'restart'
};
