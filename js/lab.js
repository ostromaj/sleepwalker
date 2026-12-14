// Test lab: play the two new nightmares on their own, before they go into the game.
export function setupLab(game) {
  const $ = s => document.querySelector(s);
  $('#title h1').textContent = 'Nightmare Lab';
  $('#title p.sub').innerHTML = 'Two new nightmares, for testing.<br>Use headphones. Turn the lights off.';
  $('#btns').innerHTML = `<button id="bRun">Run Towards the Light</button><button id="bHouse">Escape the House</button>
    <div style="margin-top:14px;font-size:13px;color:#8d88a8">WASD move · Shift run · Space jump · E use / hide · Esc pause</div>`;
  const play = async (file, fn) => {
    game.audio.init(); game.gender = 'm'; game.flags = {};
    game.input.wantLock = true; game.input.lock(); // click-to-look, same as the main game
    $('#loading').textContent = 'Loading…';
    await new Promise(r => setTimeout(r, 60));
    const m = await import(file); const L = m[fn](game);
    L.onWin = () => setTimeout(() => location.reload(), 400);
    game.story.hideTitle(); game.running = true;
    game.setLevel(L); await L.start();
  };
  $('#bRun').onclick = () => play('./nightmare.js', 'createNightmare');
  $('#bHouse').onclick = () => play('./mansion.js', 'createMansion');
}
