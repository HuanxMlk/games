(() => {
  'use strict';
  const C=G.camera;
  const {ellipse,polygon}=G.render;
  function beast(g,item){
    const body=G.render.position(item);
    const point=C.screen(body.x,body.y,body.h);
    const s=C.cell;
    const color=item.mode==='windup'?'#6d537c':item.hitAt>G.clock-.12?'#a27a9d':'#342748';
    const wobble=Math.sin(G.clock*(item.motion?13:4)+item.id);
    g.save();
    g.translate(point.x,point.y+(item.trapped?wobble*1.3:0));
    g.scale(s*(item.facing||1),s);
    ellipse(g,.12,.13,item.species==='giant'?1.02:.54,.22,'#161a354f');
    if(item.species==='eroder'){
      for(let i=0;i<6;i++){
        const x=(i-2.5)*.15;
        g.strokeStyle='#4b3b63aa';g.lineWidth=.05;g.beginPath();
        g.moveTo(x,-.27);g.lineTo(x+wobble*.17,.04);g.lineTo(x+.09,.07);g.stroke();
      }
      ellipse(g,-.04,-.31,.51,.39,'#58436e60');
      ellipse(g,.08,-.36,.43,.33,color);
      ellipse(g,-.10,-.39,.35,.29,'#473354c0');
    }else if(item.species==='dog'){
      polygon(g,'#6550775b',[[-.84,-.39],[-.47,-.74],[.24,-.65],[.78,-.42],[.69,-.21],[-.68,-.19]]);
      polygon(g,color,[[-.82,-.42],[-.45,-.58],[-.22,-.91],[-.06,-.56],[.36,-.64],[.55,-.85],[.73,-.45],[.85,-.35],[.39,-.26],[.22,-.05],[.04,-.04],[.01,-.30],[-.48,-.23],[-.66,-.02],[-.75,-.02],[-.68,-.29]]);
    }else if(item.species==='ray'){
      polygon(g,'#75548653',[[-1.11,-.71],[-.51,-.55],[.11,-.82],[1.13,-.51],[.55,-.56],[-.16,-.24]]);
      polygon(g,color,[[-1.08,-.81+wobble*.10],[-.49,-.62],[.06,-.89],[1.15,-.63-wobble*.10],[.61,-.48],[.04,-.31],[-.62,-.43]]);
      g.strokeStyle='#3a2b52';g.lineWidth=.1;g.beginPath();
      g.moveTo(-.09,-.49);g.quadraticCurveTo(-.52,-.22,-.88,-.32);g.stroke();
    }else{
      ellipse(g,0,-.59,.98,.81,'#71548268');
      polygon(g,color,[[-.94,-.12],[-.84,-.69],[-.53,-.75],[-.48,-1.25],[-.10,-1.63],[.35,-1.56],[.52,-1.03],[.90,-.79],[1.01,-.15],[.51,.05],[-.61,.05]]);
      polygon(g,item.weakUntil>G.clock?'#f1bffd':'#7e5096',[[.02,-1.39],[-.19,-.96],[.12,-.86],[-.12,-.39],[.35,-.99],[.1,-1.01],[.21,-1.49]]);
    }
    const eye=item.species==='giant'?-1.27:item.species==='dog'?-.50:item.species==='ray'?-.59:-.37;
    ellipse(g,.13,eye,.048,.057,'#f7eaff');
    ellipse(g,.34,eye+.035,.046,.050,'#f7eaff');
    if(item.trapNotified){
      g.fillStyle='#eadcb4';g.font=`bold ${.54*G.feedback.trapScale(item)}px sans-serif`;g.textAlign='center';g.fillText('!',0,-1.26);
    }
    g.restore();
  }
  G.on('drawEntity',(g,item)=>{
    if(item.kind==='beast')beast(g,item);
    if(item.kind==='crystal'){
      const p=C.screen(item.x,item.y);
      const s=C.cell;
      ellipse(g,p.x,p.y-s*.29,s*.55,s*.59,'#b382f545');
      if(item.gilt){
        g.strokeStyle='#e5bc71';g.lineWidth=1.8;g.beginPath();
        g.ellipse(p.x,p.y-s*.34,s*.48,s*.52,0,0,2*Math.PI);g.stroke();
      }
      for(let i=0;i<item.amount+1;i++){
        const offset=(i%3-1)*s*.21;
        G.items.glyph(g,'amber',p.x+offset,p.y-s*(.26+.18*Math.sin(i*2)),s*(i===1?.98:.63));
      }
    }
  });
})();
