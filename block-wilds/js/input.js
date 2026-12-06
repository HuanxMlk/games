(() => {
  const input=G.input={keys:new Set(),press:new Set(),x:0,y:0,left:false,tapLeft:false,right:false,rightHeld:false,buildCell:null,wheel:0,mouseAt:-Infinity,serial:0};
  const canvas=document.querySelector('#game');
  const controls=/^(Key[WASDEQMJCR]|Arrow(Up|Down|Left|Right)|Digit[1-9]|Escape|Tab|Space|Shift(Left|Right))$/;
  window.addEventListener('keydown',event=>{
    if(event.target instanceof HTMLElement&&event.target.matches('input,textarea,select')&&event.code!=='Escape')return;
    if(event.code==='F2'&&G.takePhoto()){event.preventDefault();return;}
    if(!controls.test(event.code)||event.code==='Tab'&&(G.blockPlayer||G.titleMode||G.paused))return;
    G.setTouchMode?.(false);
    event.preventDefault();
    if(!input.keys.has(event.code))input.press.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup',event=>input.keys.delete(event.code));
  window.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    if(event.pointerType==='mouse')G.setTouchMode?.(false);
    if(input.x!==event.clientX||input.y!==event.clientY)input.mouseAt=G.clock;
    input.x=event.clientX;input.y=event.clientY;G.updateHand?.();
  });
  canvas.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch')return;
    input.x=event.clientX;input.y=event.clientY;
    if(event.button===0){input.left=input.tapLeft=true;input.serial++;}
    if(event.button===2){input.right=input.rightHeld=true;input.buildCell=null;}
  });
  window.addEventListener('pointerup',event=>{
    if(event.pointerType==='touch')return;
    if(event.button===0)input.left=false;
    if(event.button===2)input.rightHeld=false;
  });
  window.addEventListener('blur',()=>{input.keys.clear();input.press.clear();input.left=input.tapLeft=input.right=input.rightHeld=false;});
  document.addEventListener('contextmenu',event=>{
    if(!(event.target instanceof HTMLElement&&event.target.matches('input,textarea,select')))event.preventDefault();
  });
  window.addEventListener('wheel',event=>{
    const list=event.target.closest('.recipe-list,.panel');
    if(list&&event.target!==canvas)return;
    event.preventDefault();
    if(event.target===canvas&&!G.touchMode)input.wheel+=Math.sign(event.deltaY);
  },{passive:false});
})();
