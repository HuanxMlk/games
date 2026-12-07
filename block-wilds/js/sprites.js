(() => {
  const started=performance.now();
  const atlas=G.canvas(1024,1024),ctx=atlas.getContext('2d'), frames={},icons={},scenery={};
  let cursor=0;
  function put(key,draw,w=16,h=16) {
    const x=(cursor%32)*32,y=Math.floor(cursor/32)*32;
    cursor++;
    ctx.save(); ctx.translate(x,y);
    const rect=(color,a,b,c=1,d=1)=>{ctx.fillStyle=color;ctx.fillRect(a,b,c,d);};
    const oval=(color,x,y,rx,ry)=>{
      for(let j=-ry;j<=ry;j++) {
        const width=Math.floor(rx*Math.sqrt(1-j*j/(ry*ry+.01)));
        rect(color,x-width,y+j,width*2+1);
      }
    };
    draw(rect,oval,G.mulberry32(cursor*3359));
    ctx.restore();
    frames[key]=[x,y,w,h];
  }
  function boards(r,colors,brick=false) {
    r(colors[0],0,0,16,16);
    for(let y=0;y<16;y+=4) {
      r(colors[1],0,y+3,16); r(colors[2],0,y,16);
      if(brick)for(let x=(y%8?4:0);x<16;x+=8)r(colors[1],x,y,1,4);
      else {r(colors[1],2+y%5,y+2,4);r(colors[2],10-y%4,y+1,4);}
    }
  }
  for(const g of G.GROUNDS.filter(Boolean))for(let v=0;v<4;v++)put('g'+g.id+':'+v,(r,o,rng)=>{
    if(g.id>8){G.drawNewGround(g,v,r,rng);return;}
    if(g.id>=7){boards(r,g.colors,g.id===8);r(g.colors[1],v*3,13,2);return;}
    r(g.colors[0],0,0,16,16);
    for(let i=0;i<16;i++)r(g.colors[1+i%2],Math.floor(rng()*16),Math.floor(rng()*16));
    if(g.id===3||g.id===4)for(let i=0;i<3;i++)r(g.colors[i%2?2:3],Math.floor(rng()*15),Math.floor(rng()*14),1,2);
  });
  for(let g=0;g<2;g++)for(let f=0;f<4;f++)put('water'+g+':'+f,r=>{
    const c=G.GROUNDS[g].colors;r(c[2],2+f,4,5);r(c[2],8+f,11,3);r(c[1],5+f,5,4);r(c[1],6+f,12,5);
  });
  function stone(r,rng) {
    r('#9aa0a8',0,0,16,16);r('#8a8f98',0,14,16,2);
    for(let j=0;j<13;j++)r(j%2?'#aeb3bb':'#858b95',Math.floor(rng()*15),Math.floor(rng()*14),j%3+1);
    r('#666c75',2,2,1,4);r('#666c75',3,5,4);r('#666c75',10,10,5);r('#666c75',10,11,1,3);
  }
  function object(id,f,r,o,rng) {
    const oDef=G.OBJECTS[id],color=oDef.color;
    if(id>21){G.drawNewObject(oDef,f,r,o);return;}
    if(id>=5&&id<=9){
      stone(r,rng);
      if(id>5)for(const [i,x,y] of [[0,3,3],[1,10,4],[2,6,10],[3,12,12]]) {
        if(id===9) {r('#b48cff',x+1,y-1,1,4);r(color,x,y,3);r(i===f?'#fff':'#bdf2ff',x+1,y);}
        else {r(color,x,y,3,2);r(id===6?'#55555f':id===8?'#fff2a8':'#f0c5a3',x,y,1);}
      }
      return;
    }
    if(id===1){o('#344d2e',8,13,6,2);r('#6e4a2a',6,7,4,7);r('#aa7747',7,8,1,5);}
    if(id===2){o('#314c2d',8,12,7,2);o('#35602c',8,9,7,5);o(color,7,7,6,4);o('#6c9b41',6,6,3,2);
      if(!f)for(const [x,y] of [[4,7],[9,5],[11,9],[7,10]]){r('#9c344b',x,y,2,2);r('#ed6772',x,y);}}
    if(id===3||id===20){for(let j=0;j<5;j++){
      const x=3+j*2,y=12-j%3;
      r('#3b7034',x,y-4,1,5);r(color,x+(f===1?1:-1),y-5,1,3);
    }if(id===20)r('#80553a',7,8,2,6);}
    if(id===4){o('#555967',8,12,6,2);o(color,6,10,4,2);o('#85858b',11,9,3,3);r('#d3cfca',4,9,3);}
    if(id===10||id===11||id===15||id===16||id===17||id===12){
      if(id===12&&f){r('#6b4424',1,0,4,16);r('#ce975a',1,1,2,14);return;}
      boards(r,id===11||id===16?[color,'#585761','#aeabb3']:[color,'#795232','#d99e60'],id===11||id===16);
      if(id===12){r('#6b4424',1,0,2,16);r('#6b4424',13,0,2,16);r('#ffe099',11,8,2);}
      if(id===15){r('#543d32',2,10,5,2);r('#d8dbe1',5,9,8,2);r('#767785',6,11,6);r('#664531',5,3,1,5);r('#bfc2c3',3,2,6,2);}
      if(id===16){r('#41424c',4,4,8,7);r('#676674',5,5,6,4);}
      if(id===17){r('#c9b37a',1,2,2,12);r('#c9b37a',13,2,2,12);r('#654224',0,8,16);r('#ead08a',7,7,3,4);}
    }
    if(id===13||id===14){
      if(id===14){o('#3a4146',8,11,7,4);for(let j=0;j<8;j++){const a=j*Math.PI/4;r('#a7a19d',7+Math.round(Math.cos(a)*6),10+Math.round(Math.sin(a)*3),3,2);}
        r('#69452c',4,10,8,2);
      } else {r('#70442b',7,6,2,8);r('#c79050',7,7,1,6);}
      const y=id===13?4:8;
      o('#ff6a2a',8,y,id===13?2:4,id===13?2:3);r('#ffb340',7+f%2,y-3+f%2,2,4);r('#fff3a0',8,y-1,1,3);
    }
    if(id===18){r('#214d54',3,1,10,14);r('#388288',4,5,8,8);r('#d9cba8',4,2,8,3);r('#60a3a2',5,6,6);}
    if(id===19){r('#244b63',4,3,8,11);r('#92ddff',5,5,6,6);r('#e6fcff',7,6,2,4);r('#b8a477',6,2,4,2);}
    if(id===21){o('#632f49',8,10,5,4);o(color,8,9,4,3);r('#e1ab7a',5,6,7);r('#d88491',7,3,3,3);}
  }
  for(let id=1;id<=21;id++){
    const n=[9,13,14].includes(id)?3:[2,3,12].includes(id)?2:1;
    for(let f=0;f<n;f++)put('o'+id+':'+f,(r,o,rng)=>object(id,f,r,o,rng));
  }
  for(const def of G.OBJECTS.slice(22).filter(Boolean)){
    if(def.shape==='altar'){
      for(let f=0;f<2;f++){
        const layer=G.canvas(48,48),c=layer.getContext('2d');
        G.drawNewObject(def,f,(color,x,y,w=1,h=1)=>{c.fillStyle=color;c.fillRect(x,y,w,h);},
          (color,x,y,rx,ry)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fill();});
        scenery['o'+def.id+':'+f]=layer;
      }
    }else{
      const wreck=def.shape==='wreck';
      for(let f=0;f<G.newObjectFrames(def);f++)
        put('o'+def.id+':'+f,(r,o,random)=>object(def.id,f,r,o,random),wreck?32:16,wreck?24:16);
    }
  }
  for(const [id,def] of Object.entries(G.CROPS))for(let stage=0;stage<5;stage++)
    put('crop:'+id+':'+stage,(r,o)=>G.drawCrop(def,stage,r,o));
  put('crown',(r,o,rng)=>{
    o('#235c29',12,12,11,8);o('#2f7a35',11,9,11,9);o('#3f9443',9,7,8,6);o('#62b55a',6,5,4,3);
    for(let i=0;i<25;i++){const x=4+Math.floor(rng()*15),y=4+Math.floor(rng()*11);
      if(Math.hypot((x-11)/1.4,y-9)<7)r(i%2?'#4aa34b':'#286d31',x,y,2);}
  },24,20);
  for(let id=0;id<4;id++)put('crack'+id,r=>{
    const lines=[[[8,8],[9,7],[10,6],[11,6],[12,5]],[[8,8],[7,9],[6,10],[5,10],[4,11],[3,11]],
      [[8,8],[8,9],[9,10],[9,11],[10,12],[10,13],[11,14]],[[8,8],[7,7],[6,6],[5,6],[4,5],[4,4]]];
    for(const line of lines.slice(0,id+1))for(const [x,y] of line)r('#302934bd',x,y);
  });
  for(let d=0;d<4;d++)for(let f=0;f<3;f++)put('p'+d+':'+f,(r,o)=>{
    const y=f?0:1;
    r('#2a2a33',5,13-(f===1),2,2);r('#2a2a33',9,13-(f===2),2,2);
    r('#3b3f5c',5,11,6,2);r('#226b6b',4,7+y,8,5);r('#2e8b8b',5,7+y,6,4);
    r('#f1c7a0',3,9+y,2,3);r('#f1c7a0',11,9+y,2,3);
    o('#4a2f1f',8,4+y,4,3);
    if(d!==3){r('#f1c7a0',d===1?4:d===2?8:5,5+y,d===0?6:4,3);
      r('#352b36',d===1?5:d===2?10:6,6+y);if(!d)r('#352b36',9,6+y);}
    r('#765039',6,2+y,3);
  });
  put('merchant',(r,o)=>{
    r('#413845',4,11,8,4);r('#a56e55',4,7,8,5);r('#71a39a',5,8,6,2);
    o('#aa8051',8,4,7,2);o('#d6b179',8,3,5,2);r('#efcba5',6,5,4,3);r('#3b3447',7,6);
    r('#754d46',11,7,4,7);r('#d39661',12,8,2,4);
  });
  for(const [key,def] of Object.entries(G.NPC_DATA))put('npc:'+key,(r,o)=>{
    r('#4d3d52',4,10,8,5);r(def.color,3,7,10,6);o('#504052',8,4,5,3);
    o('#efc9a3',8,5,4,2);r('#403e52',6,5);r('#403e52',10,5);
    if(key==='ige'){r('#e7d0a4',5,5,3);r('#e7d0a4',9,5,3);}
    if(key==='lin')r('#62bac9',4,3,9,2);
  });
  put('pet:shell',(r,o)=>{
    o('#756e87',8,9,6,4);o('#a99caa',8,8,5,3);r('#605376',3,11,10,3);
    r('#9cc884',8,4,1,3);r('#c093dd',6,3,5,2);r('#f2e9be',11,9,2);
  });
  put('pet:pupil',(r,o)=>{
    o('#927761',8,8,6,5);o('#ffe1a0',8,7,5,4);o('#fff5c9',8,7,3,3);
    r('#614259',8,5,2,5);r('#fff1c0',1,7,2);r('#fff1c0',14,7,2);
  });
  put('pet:fox',(r,o)=>{
    o('#536b95',8,9,6,3);o('#7686b5',11,6,4,3);r('#718eb3',10,3,2,4);r('#fce3a4',2,7,3,3);
    r('#d6f0b0',1,6,3,2);r('#f3ebca',13,6);
  });
  for(const key of Object.keys(G.MOBS))for(let f=0;f<3;f++)put(key+':'+f,(r,o)=>{
    if(['sidecrab','coral_king'].includes(key)){
      o('#a85456',8,10,6,4);o('#ed9b7b',8,8,6,4);
      r('#f09b81',1,6+f%2,4,4);r('#ea8a78',12,6,4,3);
      r('#a5565c',5,5,2,3);r('#a5565c',10,5,2,3);r('#ffdeb7',5,4,2,2);r('#ffdeb7',10,4,2,2);
      if(key==='coral_king'){r('#ed9fc7',7,2,2,5);r('#9bc8e8',11,4,2,4);r('#d9a7d6',4,7,5,2);}
    }
    if(key==='puffer'){o('#a88755',8,9,6,5);o('#efc978',8,8,5,4);r('#3c4053',6,7,2);r('#f8e4a6',10,9,2,2);}
    if(key==='reef_gull'){
      o('#dce5e3',8,8,5,4);r('#adb8c9',3,9+f%2,8,2);r('#f3c65f',11,6,3,2);r('#393a51',10,6);
    }
    if(key==='tide_shade'){o('#367a92',8,9,6,4);o('#78c6cd',8,7,5,3);r('#e8f0b1',5,7,2,2);r('#e8f0b1',10,7,2,2);}
    if(key==='finback'){r('#75b5c3',2,12,13,2);for(let y=3;y<12;y++)r('#658c9c',6-(y-2)/3|0,y,y/2|0,1);}
    if(key==='blind_bat'){
      for(let i=0;i<4;i++){r('#6a5e8d',2+i,i+6-f%2,3,2);r('#6a5e8d',11-i,i+6-f%2,3,2);}
      o('#a496bb',8,8,3,3);r('#c2aad5',5,3,2,4);r('#c2aad5',9,3,2,4);
    }
    if(key==='burrow_worm'||key==='worm_king'){
      o('#756575',8,9,7,6);o('#b99e87',8,7,6,4);o('#3c3147',8,7,4,3);
      r('#ffd88d',5,6,6,1);r('#ffd88d',6,9,4,1);r('#e7c2a0',7,3,2,2);
    }
    if(key==='crystal_shell'){
      o('#645785',8,10,6,4);o('#a79add',8,8,5,4);
      r('#d6a5ff',5,4,2,5);r('#b590e6',9,2,2,7);r('#f6cfff',10,3,1,3);
    }
    if(key==='rust_miner'){
      r('#637684bb',4,5,8,10);o('#8ea39b',8,6,4,4);r('#788b8c',3,3,10,3);r('#dfbb72',11,9,3,4);
      r('#eee09c',12,10,1,2);r('#dce1be',6,7,2,1);
    }
    if(['sporeling','mushroom_mother','false_cap'].includes(key)){
      r('#bdacb7',6,8,5,7);o('#9b849e',8,7,7,5);o('#ddc7c7',8,5,7,4);
      r('#eddfd7',4,4,3,2);r('#a48ba6',10,4,2,2);
      if(key==='mushroom_mother'){r('#fdcc8d',5,9,2,2);r('#f3cf99',10,9,2,2);}
    }
    if(key==='mudhopper'){o('#617958',8,10,7,4);o('#91a568',8,8,6,4);r('#dadca3',5,4,2,2);r('#dadca3',10,4,2,2);}
    if(key==='marsh_wisp'){o('#479ca2',8,8-f,6,4);o('#7ddfca',8,8-f,4,4);r('#e2ffdd',8,5-f,1,3);}
    if(key==='whipvine'){r('#63866a',7,6,2,10);r('#a7a868',3,9,10,2);o('#a176a1',8,6,5,4);r('#f7ca8e',7,6,3,1);}
    if(key==='glimfox'){o('#687eb4',8,9,6,3);o('#8393be',12,6,3,3);r('#ecf7ab',1,7,4,3);r('#fbebad',13,6);}
    if(['frost_hyena','frost_fang'].includes(key)){
      o('#a8bdcf',7,9,7,3);o('#e3edf0',8,8,6,4);r('#879abf',3,5,8,2);
      r('#e0eff6',11,4,4,7);r('#354157',13,6,2);r('#b2e6ff',14,10,1,3);r('#bce1f2',4,11,2,4);r('#bce1f2',10,11,2,4);
    }
    if(key==='ice_wisp'){o('#79b2da',8,8,5,5);o('#aadeff',8,7,4,4);r('#eefbff',8,4,2,5);}
    if(key==='snowroller'||key==='frost_blob'){o('#83b4dc',8,9,7,5);o('#dcebf6',8,8,6,4+f%2);r('#486080',5,7,2,2);r('#486080',10,7,2,2);}
    if(['slagworm','ash_blob'].includes(key)){
      o('#514150',8,10,7,4);o('#784e59',8,8,6,4);r('#f59a63',5,8,2,2);r('#ffaa70',10,8,2,2);
      if(key==='slagworm')r('#f58853',6,6,6);
    }
    if(key==='ember_bat'){
      r('#b36860',1,5+f%2,5,4);r('#b36860',10,5+f%2,5,4);o('#573c54',8,8,3,4);r('#ffb77b',7,6,3,2);
    }
    if(['ember_colossus','basalt_guard'].includes(key)){
      r('#514456',3,5,10,9);r('#847079',5,1,6,7);r('#6b5362',1,6+f%2,4,6);r('#6b5362',11,6,4,6);
      r('#e59269',7,8,2,3);r('#fac785',6,4,4,1);
    }
    if(key==='sentinel'){r('#566076',3,5,10,9);r('#9aa5b9',5,1,6,6);r('#a2acc0',1,6+f%2,4,6);r('#9ba7be',11,6,4,6);r('#91e4ef',7,7,2,4);}
    if(key==='gold_bun'){o('#aa7544',8,10,6,4);o('#f9d17b',8,8-f%2,5,4);r('#ffe69b',3,4,4,3);r('#ffe69b',10,4,4,3);r('#624153',6,8);r('#624153',10,8);}
    if(key==='crimson_walker'){
      r('#523048',4,7,8,8);r('#8a3b59',5,4,6,8);o('#6d2f46',8,4,4,3);r('#fb8795',8,3,1,5);
      r('#a54d62',3,8+f%2,2,4);r('#a54d62',11,8,2,4);
    }
    if(key==='fluffbun'){o('#ead9bf',8,10,6,4);o('#fff6e6',8,8-f%2,5,4);r('#fff6e6',2,5,4,2);r('#fff6e6',10,5,4,2);r('#2a2a33',6,8);r('#2a2a33',10,8);r('#ff9eb0',8,9);}
    if(key==='gloomblob'){o('#3b2a5a',8,9,7,4+f%2);o('#563d82',8,8,6,3+f%2);r('#7a5fb0',5,6,4);r('#ffd84a',5,8,2,2);r('#ffd84a',10,8,2,2);}
    if(key==='watcher'){for(let j=0;j<4;j++){r('#16294a',2+j%2,4+j*2,3);r('#16294a',12-j%2,4+j*2,3);}
      o('#1f3a66',8,7,6,5);o('#2f5694',8,7,5,4);o(f===2?'#f0c9ff':'#c06bff',8,7,3,3);r('#26183e',8,6,1,3);}
    if(key==='peepbird'){
      o('#f0c57e',8,9,5,4);o('#f7d38f',11,6,3,3);r('#d87e54',13,6,2,2);r('#44333a',11,5);
      r('#9f6448',6,13,2,2);r('#9f6448',10,13-f%2,2,2);
    }
    if(key==='hornwool'){
      o('#c1b3a2',7,8,6,4);o('#f0e7d5',7,7,6,4);o('#9b7966',12,8,3,3);r('#d4b17e',11,4,2,3);
      r('#342e40',12,7);r('#7c6b60',4,11,2,3);r('#7c6b60',10,11,2,2+f%2);
    }
    if(key==='night_rat'){
      o('#645574',8,9,5,3);r('#c19eb1',2,9,4);o('#8f819f',11,7,3,3);r('#edd6a3',12,7);
    }
    if(key==='abyss_eye'){
      o('#251a37',8,9,7,5);o('#604073',8,8,6,4);o('#a57acc',8,8,5,3);
      o('#6864a5',8,8,3,3);r('#1d1430',7+f%2,5,2,6);r('#efc9ff',5+f,6,2);
      for(let i=0;i<5;i++)r(i%2?'#a177d3':'#6a4c8a',2+i*3,2+(i+f)%2,2);
    }
    if(key==='eye_tentacle'){
      for(let i=0;i<9;i++)r(i%2?'#462c5b':'#65477f',5+Math.round(Math.sin((i+f)/3)*2),13-i,4);
      o('#9172aa',7,5,3,3);r('#f9c5ff',6+f%2,4,2,2);r('#392345',7+f%2,4,1,2);
    }
    if(key==='bees'){
      r('#ffd573',5,7,6,4);r('#42373d',7,7,2,4);
      r('#faf2d680',6,4-f%2,3,3);r('#faf2d680',9,5-f%2,3,3);
    }
    if(key==='tide_colossus'){r('#342c4d',2,4,12,10);r('#564373',4,2,8,11);r('#9872ad',6,6,4,4);r('#e4bdff',7,7,2,2);r('#48345f',3,12,3,4);r('#48345f',10,12,3,4);}
    if(key==='rockshell'){if(f!==2)for(let j=0;j<3;j++){r('#3a332b',2+(j+f)%2,6+j*2,3,2);r('#3a332b',11-(j+f)%2,6+j*2,3,2);}
      o('#6e6253',8,9,6,4);o('#8b7d6b',8,7,5,4);r('#4f463b',6,6,3);r('#4f463b',8,7,1,3);r('#b3a18c',6,4,4);}
  });
  for(const def of Object.values(G.ITEMS)){
    put(def.icon,(r,o,rng)=>{
      if(def.place){object(G.objectId[def.place],def.variant??0,r,o,rng);return;}
      if(def.floor){const g=G.GROUNDS[G.groundId[def.floor]];if(g.id>8)G.drawNewGround(g,0,r,rng);else boards(r,g.colors,g.id===8);return;}
      const c=def.color;
      if(def.tool){
        if(def.tool.type!=='boomerang')for(let j=0;j<9;j++)r('#9b653a',3+j,12-j,2);
        if(def.tool.type==='pick'){r(c,6,3,7,2);r(c,11,4,3,3);r(c,12,7,2,2);}
        if(def.tool.type==='axe'){r(c,8,2,5,5);r(c,6,3,3,5);r('#f0e7d9',6,4,1,3);}
        if(def.tool.type==='shovel'){r(c,7,2,6,7);r('#ffffff40',8,3,1,4);}
        if(def.tool.type==='hoe'){r(c,8,2,6,2);r(c,12,3,2,4);}
        if(def.tool.type==='bow'){for(let j=0;j<10;j++)r(c,6+Math.round(Math.sin(j*Math.PI/9)*4),3+j);r('#e8d7ae',6,3,1,10);}
        if(def.tool.type==='spear'){for(let i=0;i<6;i++)r(c,8+i,7-i,2,2);r('#edecd7',12,2,2,2);}
        if(def.tool.type==='hammer'){r(c,7,2,7,5);r('#ffffff50',7,2,7);}
        if(def.tool.type==='rod'){r(c,11,3,1,8);r('#dce9ed',13,3,1,7);r('#df6e64',12,10,3,2);}
        if(def.tool.type==='shears'){r(c,7,5,6,2);r(c,7,8,6,2);o('#aa876d',5,10,2,2);}
        if(def.tool.type==='staff'){o(c,12,3,3,3);r('#e9fbff',12,2,1,3);}
        if(def.tool.type==='sling'){r(c,7,2,2,5);r(c,12,2,2,6);r('#eac6a3',8,3,5);}
        if(def.tool.type==='boomerang'){r(c,1,8,11,3);r(c,9,6,4,3);r(c,10,4,4,2);}
        if(def.tool.type==='sword'){for(let j=0;j<7;j++)r(c,7+j,8-j,2,2);r('#e4c381',5,8,2,4);r('#e4c381',7,10,2,2);}
        return;
      }
      if(def.kind==='food'){o('#663c48',8,9,6,4);o(c,8,8,5,3);r('#fff1d3',5,7,3);if(def.id==='berry')r('#8abc64',8,4,3,2);return;}
      if(def.id==='bandage'){r('#998c7c',3,6,10,6);r(c,4,5,8,6);r('#c67665',7,6,2,4);r('#c67665',6,7,4,2);return;}
      if(def.id==='log'||def.id==='plank'){r('#604132',2,5,12,8);r(c,3,4,10,7);r('#e1b47e',3,5,7);r('#92623f',5,8,8);return;}
      if(def.id==='fiber'||def.id==='stick'){for(let j=0;j<9;j++){r(c,3+j,12-j,2);r(c,5+j,13-j);}return;}
      if(def.id==='crystal'||def.id==='eye_shard'){o('#565893',8,8,4,6);o(c,8,7,3,5);r('#fff',7,4,1,4);return;}
      if(def.kind==='potion'||def.kind==='throwable'&&def.id!=='bomb'){
        o('#58647c',8,10,5,4);o(c,8,9,4,4);r('#ccd0db',6,4,4,2);r('#eddbd2',6,3,4,1);r('#ffffff96',6,7,1,3);return;
      }
      if(def.water){r('#536c86',3,6,8,7);r(c,4,6,6,6);r(c,10,8,2,2);r(c,12,5,2,3);r('#c5def6',6,3,3,3);return;}
      if(def.fish){o(c,8,8,5,3);r(c,1,6,3,5);r('#faf1d9',11,7,2,2);r('#2c3345',12,7);return;}
      if(def.kind==='shield'){o('#453b52',8,8,6,7);o(c,8,8,5,6);r('#fff4cd',7,6,2,4);return;}
      if(def.arrow){for(let j=0;j<9;j++)r(c,3+j,12-j);r(c,10,3,3,3);r('#fff2ca',2,11,2,3);return;}
      if(def.equip==='head'){o(c,8,8,6,5);r('#3b4257',4,8,8,2);r(c,3,9,2,3);r(c,11,9,2,3);return;}
      if(def.kind==='armor'){r('#635446',3,4,10,9);r(c,2,4,4,5);r(c,10,4,4,5);r(c,5,6,6,7);r('#dac9a4',6,7,4,2);return;}
      o('#4f4651',8,10,6,3);o(c,8,8,5,3);r('#eee4d4',6,6,3);
    });
    saveIcon(def.id,def.icon);
  }
  put('hand',(r,o)=>{o('#8c5a47',8,9,5,5);o('#ecc096',8,8,4,4);r('#ecc096',4,5,2,5);r('#ffe0ba',6,5,5,3);});
  saveIcon('hand','hand');
  for(const [key,def] of Object.entries(G.BOSS_DATA)){
    if(key==='abyss_eye')continue;
    const statue={...G.OBJECTS[G.objectId.statue],color:def.color};
    put('guardianStatue:'+key,(r,o)=>G.drawNewObject(statue,0,r,o));
  }
  function saveIcon(id,key){
    const icon=G.canvas(32,32),ic=icon.getContext('2d');
    ic.imageSmoothingEnabled=false;
    ic.drawImage(atlas,...frames[key],0,0,32,32);
    icons[id]=icon.toDataURL();
  }
  G.metrics.spritesMs=performance.now()-started;
  G.sprites={atlas,frames,icons,draw(c,key,x,y,scale=1){
    if(scenery[key]){const layer=scenery[key];c.drawImage(layer,Math.round(x),Math.round(y),layer.width*scale,layer.height*scale);return;}
    const frame=frames[key];if(frame)c.drawImage(atlas,...frame,Math.round(x),Math.round(y),frame[2]*scale,frame[3]*scale);
  }};
})();
