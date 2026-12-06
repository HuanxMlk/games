(() => {
  let safe={left:0,right:0,top:0,bottom:0};
  G.touchLayout=()=>{
    const {width,height}=G.view,mirror=G.settings.leftHand;
    const usable=width-safe.left-safe.right;
    const slot=G.clamp(Math.floor((usable-386)/9),32,48);
    const start=safe.left+Math.round((usable-slot*9)/2),bottom=height-safe.bottom;
    const size=height<360?80:usable<760?96:116;
    const stickSize=Math.min(G.settings.stickSize,Math.max(78,start-safe.left-10));
    const anchor=safe.left+Math.max(0,Math.min(34,start-safe.left-stickSize-10));
    const stickLeft=mirror?width-safe.right-(anchor-safe.left)-stickSize:anchor;
    const mini={x:mirror?safe.left+15:width-safe.right-size-15,y:safe.top+15,width:size,height:size};
    return {safe,slot,start,bottom,stickLeft,stickSize,stickX:stickLeft+stickSize/2,stickY:bottom-34-stickSize/2,mini};
  };
  G.attachTouchLayout=({ui,probe,portrait,mini,pause,pack})=>{
    G.touchResized=()=>{
      const css=getComputedStyle(probe);
      safe=Object.fromEntries(['left','right','top','bottom'].map(side=>[side,parseFloat(css.getPropertyValue('padding-'+side))||0]));
      const {width,height,tile}=G.view,rotate=G.touchMode&&width<height&&width<600;
      if(rotate&&!G.touchPortrait)G.cancelTouchGestures?.();
      G.touchPortrait=rotate;portrait.hidden=!rotate;
      if(!tile)return;
      const {mini:box,stickLeft,stickSize}=G.touchLayout(),mirror=G.settings.leftHand;
      ui.classList.toggle('left-hand',mirror);
      ui.style.setProperty('--touch-alpha',G.settings.buttonOpacity/100);
      ui.style.setProperty('--stick-left',stickLeft+'px');
      ui.style.setProperty('--stick-size',stickSize+'px');
      ui.style.setProperty('--control-inset',(mirror?safe.left:safe.right)+'px');
      ui.style.setProperty('--control-bottom',safe.bottom+'px');
      const adjacent=mirror?box.x+box.width+11:box.x-55;
      Object.assign(mini.style,{left:box.x-3+'px',top:box.y-3+'px',width:box.width+6+'px',height:box.height+6+'px'});
      Object.assign(pause.style,{left:adjacent+'px',top:box.y-3+'px'});
      Object.assign(pack.style,{left:adjacent+(mirror?50:-50)+'px',top:box.y-3+'px'});
    };
  };
})();
