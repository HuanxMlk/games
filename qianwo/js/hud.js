(() => {
  'use strict';
  const hud = document.getElementById('hud');
  hud.innerHTML = '<div id="player-status"><div id="hearts"></div><div id="carry"></div><div id="objective"></div></div>';
  const hearts = document.getElementById('hearts');
  const carry = document.getElementById('carry');
  const objective = document.getElementById('objective');
  G.hud = { root: hud, objective };
  let previous = '';
  G.on('frame', () => {
    const actor = G.player;
    const value = [actor.hp, actor.maxHp, actor.carry.join(), actor.capacity].join('/');
    if (previous === value) return;
    previous = value;
    hearts.textContent = '♥'.repeat(Math.ceil(actor.hp)) + '♡'.repeat(actor.maxHp - Math.ceil(actor.hp));
    hearts.setAttribute('aria-label', `生命 ${actor.hp}/${actor.maxHp}`);
    carry.textContent = `背负 ${actor.carry.length}/${actor.capacity}`;
  });
})();
