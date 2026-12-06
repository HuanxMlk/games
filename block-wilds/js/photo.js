(() => {
  const canvas=document.querySelector('#game'),root=document.documentElement;
  let until=0,capture=false;
  G.takePhoto=()=>{
    if(G.titleMode||G.dead||G.regionTransition||G.endingScene||G.panels.mode)return false;
    until=performance.now()+3000;capture=true;root.classList.add('photo-mode');
    return true;
  };
  G.photoFrame=now=>{
    if(until&&now>=until){until=0;root.classList.remove('photo-mode');}
    G.photoMode=!!until;
  };
  G.photoCapture=()=>{
    if(!capture)return;
    capture=false;
    canvas.toBlob(blob=>{
      if(!blob)return;
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download='方块荒野-第'+G.day+'天.png';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    },'image/png');
  };
})();
