(() => {
  G.drawNewGround=(g,v,r,rng)=>{
    const [base,dark,pale]=g.colors;
    r(base,0,0,16,16);
    for(let i=0;i<13;i++)r(i%2?dark:pale,Math.floor(rng()*16),Math.floor(rng()*16));
    if(g.key==='lava'){
      for(let i=0;i<7;i++)r(i%2?pale:dark,(i*3+v*2)%14,i*2,3,1);
      r('#563542',v*3,10,3,2);
    }else if(g.pattern==='brick'){
      for(let y=0;y<16;y+=4){r(dark,0,y,16);r(dark,y%8?4:8,y,1,4);}
    }else if(g.pattern==='furrow'){
      for(let x=2;x<16;x+=4){r(dark,x,0,2,16);r(base,x+1,v*3,1,4);}
    }else if(g.pattern==='star'){
      r(dark,0,0,16);r(dark,0,0,1,16);r(pale,7,5,1,5);r(pale,5,7,5);
      r(pale,12,2);r(pale,3,12);
    }else if(g.pattern==='flowers'){
      const c=G.buildColors.flowers;
      for(let i=0;i<5;i++){const x=rng()*15|0,y=rng()*14|0;r(c[(i+v)%4],x,y,2);r(dark,x,y+1);}
    }else if(g.pattern==='carpet'){
      r(dark,0,0,16);r(dark,0,15,16);
      for(let x=1;x<16;x+=4){r(pale,x,2,2);r(pale,x,13,2);}
      r(pale,7,5,2,6);r(pale,5,7,6,2);
    }
  };
  const paintPalettes=[
    ['#5b7d9c','#dda775','#e8d0a3','#f1dcad'],
    ['#274a61','#709a95','#cadbf1','#8ae8bf'],
    ['#385455','#5f8767','#bdcaa4','#e1b58c'],
    ['#413543','#744246','#a55942','#ffc177'],
    ['#222e4c','#4b5778','#a494c1','#f2e0be'],
    ['#676b66','#a8a36d','#d9c596','#fff5df']
  ];
  G.drawCrop=(def,stage,r,oval)=>{
    if(stage===4){r('#7f663c',5,6,1,8);r('#956f48',7,8,5,1);r('#715f3d',4,12,8,2);return;}
    if(stage===0){r('#e1b77a',6,10,2);r('#d0a974',10,11);return;}
    const stem=stage===1?5:8;
    r('#385a30',7,13-stem,2,stem);
    oval('#66ab52',5,10,3,2);
    if(stage>=2)oval('#8fc668',10,9,3,2);
    if(stage===3){
      oval(def.color,8,5,def.name==='南瓜'?5:3,3);r('#fff1c67d',6,4,2,1);
      if(def.name==='小麦'){r(def.color,4,3,2,5);r(def.color,10,4,2,5);}
    }
  };
  G.newObjectFrames=o=>({
    flower:4,snowberry:2,pot:5,easel:6,bed:4,banner:4,lamp:o.key==='color_lamp'?4:1,
    fence:o.door?2:1,door:2,pillar:2,altar:2,apiary:2
  })[o.shape]??1;
  G.drawNewObject=(o,f,r,oval)=>{
    const c=o.color,p='#e0b27e',d='#59433c',s='#4c4e61',ink='#292c3e';
    switch(o.shape){
      case 'log':
        r(d,1,9,13,4);r(c,2,8,12,4);r(p,3,8,7,1);r('#ead2a7',12,9,2,3);break;
      case 'flower':
        r('#3a7840',7,6,2,8);r('#66a94e',5,10,5,2);oval(G.buildColors.flowers[f],8,5,4,3);r('#fff3a1',7,4,2,2);break;
      case 'hive':
        oval(d,8,8,6,6);oval(c,8,7,5,5);r('#b68634',3,6,10);r('#b68634',3,9,10);r(d,7,9,3,2);break;
      case 'wreck':
        r(s,1,10,30,14);r(d,0,6,32,13);r(c,1,10,29,8);r(p,2,8,28,2);
        for(let x=3;x<31;x+=5)r(d,x,10,1,8);
        r(d,13,0,3,12);r('#d4bd98',16,2,9,7);r('#b9a28a',23,7,4,2);break;
      case 'urn':
        oval(d,8,10,6,5);oval(c,8,9,5,5);r(p,5,5,6,2);r(ink,5,3,6,2);r('#a45845',5,10,7,2);break;
      case 'masonry':
        r(c,0,0,16,16);for(let y=0;y<16;y+=5){
          r(s,0,y+4,16);r(s,y%2?4:9,y,1,4);r('#ffffff30',1,y,12);
        }break;
      case 'pillar':
        r(s,4,10,8,6);r(c,5,4,6,9);r(ink,2,2,12,4);r(c,3,1,10,2);
        if(f){oval('#80d9ff',8,2,4,2);r('#ecffff',7,0,2,5);}
        break;
      case 'altar':
        oval(s,24,25,22,18);oval(c,24,22,21,17);oval('#596782',24,22,14,12);
        r('#dbdef3',23,6,2,31);r('#dbdef3',9,21,30,2);oval(ink,24,22,6,5);
        if(f){oval('#9be1ff',24,19,6,7);oval('#edffff',24,18,3,5);}
        break;
      case 'stele':
        r(s,3,4,10,11);r(c,4,2,8,11);
        for(let y=4;y<11;y+=3){r('#b9e8f4',5,y,3);r('#b9e8f4',10,y,1,2);}
        break;
      case 'sentinel':
        r(s,3,5,10,9);r(c,5,1,6,6);r(c,1,6,4,6);r(c,11,6,4,6);
        r('#8ae2ff',7,7,2,4);r(s,4,12,3,4);r(s,9,12,3,4);break;
      case 'chest':
        r(d,1,3,14,11);r(c,2,3,12,8);r(p,2,4,12);r(ink,1,8,14);r('#f1d085',7,7,2,4);break;
      case 'shaft':
        r('#807774',0,0,16,16);r(d,1,1,14,14);r(ink,3,3,10,10);r(p,5,2,1,11);r(p,10,2,1,11);
        for(let y=4;y<14;y+=3)r(p,5,y,6);break;
      case 'fence':
        r(d,6,2,4,13);r(c,7,2,2,13);
        if(o.door&&!f){r(c,0,6,16,2);r(c,0,10,16,2);}
        break;
      case 'door':
        r(s,1,0,f?4:14,16);r(c,2,1,f?2:12,13);r(s,4,1,1,13);
        if(!f){r(s,10,1,1,13);r('#fae6ab',11,8,2,2);}break;
      case 'glass':
      case 'window':
        r(o.shape==='window'?d:s,0,0,16,16);r('#83bcc8',2,2,12,12);r('#b4e0e6',3,3,10,10);r('#eafbfa',4,4,4);
        r(c,7,1,2,14);r(c,1,7,14,2);break;
      case 'bed':
        r(d,2,1,12,14);r('#f6e5c5',3,2,10,4);r(G.buildColors.beds[f],3,6,10,7);r('#ffffff40',3,6,10);break;
      case 'table':
        r(d,2,7,2,8);r(d,12,7,2,8);r(c,0,3,16,7);r(p,1,3,14);break;
      case 'chair':
        r(d,3,1,10,6);r(c,4,1,8,4);r(c,2,7,12,4);r(d,3,11,2,4);r(d,11,11,2,4);break;
      case 'shelf':
        r(d,1,0,14,16);r(c,2,2,12,12);
        for(let y=3;y<14;y+=6){for(let x=3;x<14;x+=3)r(['#bd7f55','#7da0a7','#b0849f'][x%9/3],x,y,2,4);r(p,2,y+4,12);}
        break;
      case 'pot':
        r(c,4,8,8,7);r(p,3,7,10,3);r(d,5,7,6,2);
        if(f){r('#5eaa67',7,3,2,6);oval(G.buildColors.flowers[f-1],8,3,3,2);}break;
      case 'easel': {
        const [sky,hill,sand,star]=paintPalettes[f];
        r(d,3,3,2,13);r(d,11,3,2,13);r(p,2,1,12,11);
        r(sky,3,2,10,9);oval(hill,8,8,5,2);r(sand,3,9,10,2);r(star,9,3,2,2);break;
      }
      case 'sign':
        r(d,7,7,2,8);r(p,1,2,14,8);r(c,2,3,12,5);r(d,3,5,6);r(d,8,7,4);break;
      case 'banner':
        r(d,4,1,2,15);r(p,4,1,9,2);r(G.buildColors.beds[f],6,3,7,8-f%2);r('#f4ce88',8,5,3,2);break;
      case 'lamp': {
        const rgb=G.buildColors.lamps[f],color=o.key==='firefly_jar'?c:'rgb('+rgb.join(',')+')';
        r(s,4,5,8,10);r('#42566b',5,6,6,7);r(color,6,7,4,5);r('#fff1dc',7,8,2,2);r(d,4,3,8,2);break;
      }
      case 'statue':
        r(s,1,12,14,3);r(c,3,10,10,3);oval(c,8,6,4,5);r('#e5d9ff',7,3,2,6);r('#e5d9ff',5,5,6,2);break;
      case 'snowman':
        oval('#a8cad3',8,10,6,5);oval(c,8,10,5,4);oval(c,8,4,4,3);r(ink,6,4);r(ink,10,4);r('#f0a053',8,5,3);r('#be5576',5,7,6);break;
      case 'clock':
        r(d,3,1,10,14);r(c,4,2,8,12);oval('#ead5a4',8,6,3,3);r(ink,8,4,1,3);r(ink,8,6,2);r(p,7,11,2,2);break;
      case 'scarecrow':
        r(d,7,3,2,12);r(p,1,7,14,2);r(c,5,6,6,6);oval('#edc378',8,4,4,3);r(d,4,2,8,2);break;
      case 'apiary':
        r(d,2,4,12,11);r(p,3,3,10,10);
        for(let i=5;i<13;i+=3)r(c,3,i,10);
        r('#635249',7,9,3,2);if(f)r('#ffe572',9,8,2,5);break;
      case 'feeder':
        r(d,1,6,14,8);r(c,2,7,12,6);r('#dfbb78',3,7,10,2);break;
      case 'barrel':
        r(d,3,3,10,12);oval('#5a5468',8,4,5,3);oval('#749ab0',8,4,4,2);r(c,3,8,10,2);break;
      case 'compost':
        r(d,2,5,12,10);r(c,3,6,10,3);r('#6e9870',4,4,7,3);r(p,3,11,10,1);break;
      case 'stove':
        r(s,2,6,12,9);oval(c,8,6,6,4);oval('#b67846',8,6,4,2);r('#ffb579',7,12,3,2);break;
      case 'palm':
        r('#765139',7,4,3,11);r('#bb9057',8,5,1,9);
        for(const [x,y] of [[0,3],[3,2],[8,0],[10,2],[11,4],[5,6]]){
          r('#31784d',x,y,5,3);r('#78b469',x+1,y,4,1);
        }
        r('#97633c',7,5,2,3);break;
      case 'coral':
        r('#ae698c',3,10,10,4);
        for(let x=3;x<=12;x+=4){r(c,x,4+x%3,2,8);r(c,x-2,5,3,2);r('#fed1d8',x,4+x%3,2);}
        break;
      case 'shell_pile':
        oval('#a88789',7,10,5,3);oval(c,5,9,4,2);oval('#f8d4bb',11,10,3,2);r('#fff0cd',5,8,2);break;
      case 'stalagmite':
        for(let y=2;y<14;y++)r(y%3?c:'#77658d',8-Math.floor(y/3),y,Math.floor(y/1.4));
        r('#dec4ff',8,4,1,4);break;
      case 'mineral':
        r('#666779',0,0,16,16);r('#a6a0ab',1,3,7,2);r('#484c64',8,10,7,2);
        for(const [x,y] of [[4,6],[10,4],[12,12],[3,12]]){r(c,x,y,3,2);r('#faf0eb',x+1,y);}
        break;
      case 'mushroom':
        r('#c2a390',7,7,2,6);oval(c,8,6,5,3);r('#e7d2dc',5,6,7,1);break;
      case 'roots':
        r('#684a4e',6,2,4,10);r(c,3,3,8,3);r(c,7,0,2,14);r(c,3,9,5,2);r(c,9,11,5,2);break;
      case 'egg':
        oval('#786d82',8,9,4,5);oval(c,8,8,3,5);r('#e9dce8',7,5,2,2);break;
      case 'gate':
        r('#634c83',2,6,12,8);r('#9e7dcf',3,7,10,6);r('#c2a5e9',5,5,6,7);
        r('#d7baf5',6,4,4,1);r('#f4d6ff',7,7,2,3);break;
      case 'lilypad':
        oval('#335d52',8,9,6,3);oval(c,8,8,6,3);r('#5f8d6e',8,8,4);r('#f4b4d3',5,6,2,2);break;
      case 'pine':
        r('#674c47',7,10,3,6);
        for(let n=0;n<3;n++){
          const y=2+n*4,radius=3+n;
          for(let b=0;b<4;b++)r(b<2?'#deedf6':c,8-radius*b/3,y+b,radius*b*2/3+2);
        }break;
      case 'snowberry':
        oval('#486767',8,10,6,4);oval('#bdd9e5',7,8,5,3);
        if(!f){r(c,5,6,2,2);r('#c696bb',10,7,2,2);r(c,8,10,2,2);}break;
      case 'ice_hole':
        oval('#79b9dd',8,8,7,6);oval('#456c91',8,8,5,4);r('#9fd2f0',4,8,4);break;
      case 'ash_tree':
        r('#332f3a',6,4,4,12);r(c,7,4,2,10);r('#4e464e',3,3,4,2);r('#4e464e',9,2,5,2);
        r('#9f6654',8,8);break;
      case 'rod':
        r(d,4,12,8,3);r('#7b8190',7,4,2,10);r('#e6c784',6,2,4,4);r('#fff5bc',7,1,2,3);break;
      case 'spikes':
        for(let y=4;y<=12;y+=4)for(let x=3;x<14;x+=4){r('#704c4d',x,y,3,2);r(c,x+1,y-2,1,4);}break;
      case 'tower':
        r(d,2,2,12,13);r(c,3,3,10,9);r('#f2d0aa',5,4,7,2);
        if(o.key==='star_tower'){oval('#c8aff4',8,7,4,4);r('#ffffff90',7,5,2,4);}
        else{r('#4e4754',3,3,10,2);r('#4e4754',7,4,2,9);}
        break;
      case 'bell':
        r(d,3,8,10,6);oval(c,8,8,5,5);r('#fbedba',7,4,2,5);r('#a87854',7,12,2,3);break;
      case 'meteor':
        r('#4f425e',0,0,16,16);oval('#776298',7,7,6,6);
        r('#b591f2',3,5,6,2);r('#d7bbff',7,3,2,5);r('#a389c6',10,10,4,2);break;
      case 'bottle':
        r('#6f9d99',5,5,6,9);r(c,6,6,4,7);r('#ffe6ba',7,8,2,4);r(d,6,3,4,3);break;
      case 'alchemy':
        r(d,2,9,12,6);r(c,1,8,14,3);r('#9be0da',3,4,4,5);r('#dfa8e8',10,4,3,5);
        r('#b2dae2',4,2,2,5);r('#edd0e7',11,2,1,5);break;
      case 'anvil':
        r(ink,4,10,8,4);r(c,1,3,14,4);r(c,5,7,6,4);r('#b8c3ce',2,3,12);break;
      case 'loom':
        r(d,2,2,12,13);r(p,3,3,10,8);for(let x=4;x<13;x+=2)r('#e9dbcb',x,4,1,7);r(c,3,9,10,2);break;
      case 'tent':
        for(let y=1;y<15;y++)r(y<5?p:c,Math.floor((15-y)/2),y,y+1);
        r(d,6,9,5,6);r(p,1,14,14);break;
      case 'fire':
        oval('#8d8381',8,11,7,4);oval('#454254',8,10,5,3);r(c,4,8,8,2);r(d,7,7,2,6);break;
      default:
        r(c,3,4,10,10);
    }
  };
})();
