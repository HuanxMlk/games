(() => {
  const o=G.objectId;
  G.PETS={shell:{name:'小石壳',hp:40,food:'mushroom'},fox:{name:'萤狐',hp:20,food:'glowcap'},pupil:{name:'瞳灵',hp:30,food:'stardust'}};
  G.resetPets=()=>{G.pets=[];G.petTickAt=0;};
  G.petNear=(x,y)=>G.pets.find(p=>p.region===G.currentRegion&&Math.hypot(p.x-x,p.y-y)<=.66);
  G.petInteract=t=>{
    const pet=G.petNear(t.x+.5,t.y+.5);if(!t.near||!pet)return false;
    const id=G.heldItem()?.id,def=G.PETS[pet.key];
    if(id===def.food){G.consumeSelected();pet.hp=def.hp;G.burst(pet.x,pet.y,'#ec87a3',5);}
    else{pet.mode=pet.mode==='wait'?'follow':'wait';G.note(pet.mode==='wait'?'伙伴留在这里':'伙伴开始跟随');}
    return true;
  };
  G.followPet=()=>{
    for(const pet of G.pets)if(pet.mode==='follow'){
      pet.region=G.currentRegion;pet.x=G.player.x;pet.y=G.player.y;
    }
  };
  const warm=t=>{
    for(let y=t.y-3;y<=t.y+3;y++)for(let x=t.x-3;x<=t.x+3;x++){
      if(G.inside(x,y)&&Math.hypot(t.x-x,t.y-y)<=3&&G.world.obj[G.index(x,y)]===o.campfire)return true;
    }
    return false;
  };
  G.eggState=t=>({hatchAt:warm(t)?G.worldTime+600:null});
  function hatch(){
    for(const [i,state] of G.world.objData){
      if(G.world.obj[i]!==o.shell_egg)continue;
      const x=i%G.world.w,y=Math.floor(i/G.world.w);
      if(!warm({x,y})){state.hatchAt=null;continue;}
      state.hatchAt??=G.worldTime+600;
      if(state.hatchAt>G.worldTime||G.pets.some(p=>p.key==='shell'))continue;
      G.setObject(i,0);
      for(const p of G.pets)p.mode='wait';
      G.pets.push({key:'shell',region:G.currentRegion,x:x+.5,y:y+.5,hp:40,mode:'follow'});G.player.pet='shell';
      G.note('石壳虫蛋孵出了小石壳！');G.sound('goal');G.saveGame();
    }
  }
  function assist(pet){
    if(pet.key!=='shell'||(pet.helpAt??0)>G.worldTime)return;
    const m=G.mobs.find(m=>!m.boss&&G.MOBS[m.key].damage&&G.dist(m,pet)<4);
    if(!m)return;
    pet.helpAt=G.worldTime+8;
    m.tauntedBy=pet;m.tauntUntil=G.clock+3;
    if(G.dist(pet,m)<1.8)G.attackMob(m,3,{knockback:.3});
  }
  G.updatePets=dt=>{
    if(G.petTickAt<=G.clock){G.petTickAt=G.clock+.8;hatch();}
    const p=G.player;
    for(const pet of G.pets){
      if(pet.region!==G.currentRegion)continue;
      if(pet.hp<=0){
        if(pet.reviveAt<=G.worldTime){pet.hp=G.PETS[pet.key].hp;pet.x=p.x;pet.y=p.y;}
        continue;
      }
      if(pet.mode==='follow'){
        const d=G.dist(pet,p);
        if(d>9){pet.x=p.x;pet.y=p.y;}
        else if(d>2)G.move(pet,(p.x-pet.x)*dt*3/d,(p.y-pet.y)*dt*3/d,.21,'player');
      }
      if(pet.key==='fox'){
        for(let i=G.drops.length-1;i>=0;i--){
          const drop=G.drops[i];
          if(drop.age<.3||G.dist(pet,drop)>5)continue;
          const left=G.acquire(drop.stack,{countCollected:true});
          if(!left)G.drops.splice(i,1);else drop.stack.count=left;
        }
      }else if(pet.key==='pupil'&&(pet.helpAt??0)<=G.worldTime){
        const m=G.mobs.find(m=>G.MOBS[m.key].damage&&G.dist(m,pet)<8&&G.lineClear(pet.x,pet.y,m.x,m.y));
        if(m){
          pet.helpAt=G.worldTime+1.5;G.attackMob(m,3,{elem:'star',knockback:0});
          G.burst(m.x,m.y,'#ffe99b',6);
        }
      }else assist(pet);
    }
  };
  G.petTaunt=(m,dt,move)=>{
    const pet=m.tauntedBy;if(!pet||pet.hp<=0||m.tauntUntil<=G.clock)return false;
    const dx=pet.x-m.x,dy=pet.y-m.y,def=G.MOBS[m.key];
    move(m,dx,dy,def.speed,dt);
    if(Math.hypot(dx,dy)<.65&&m.attackAt<=G.clock){
      pet.hp=Math.max(0,pet.hp-def.damage*.5);m.attackAt=G.clock+1;
      if(!pet.hp)pet.reviveAt=G.worldTime+10;
    }
    return true;
  };
})();
