// Journal (J) and hints (H): who you've met, whose dreams you've walked, what you carry, and a nudge when stuck.
const PEOPLE = [
  ['Marta', 'The baker. Everything has to be perfect by morning.', F => F.metMarta, F => F.dreamtMarta ? 'Burns one loaf on purpose now. For luck.' : null],
  ['Tobias', 'The old ferryman by the dock. Still rowing for someone who isn’t coming back.', F => F.metTobias, F => F.bell ? 'Said her name out loud. Rang the bell for Ada.' : null],
  ['Wren', 'Tobias’s granddaughter. Skips stones. Sees more than she lets on.', F => F.metWren, F => null],
  ['Pell', 'Keeps the lamp by the square. Flashes it at the lighthouse every night.', F => F.ch2 || F.d1done, F => F.toldPell ? 'Knows Bram heard him. Every single night.' : null],
  ['Hal', 'Works every hour there is. His family eats without him.', F => F.ch2, F => F.dreamtHal ? 'Home by six now. Every night.' : null],
  ['Mira & Theo', 'Married. Love each other. Can’t seem to say it the same way.', F => F.ch2, F => F.dreamtCouple ? 'Learning each other’s language.' : null],
  ['Bram', 'The lighthouse keeper. Hasn’t lit the lamp in a year.', F => F.watch && F.spareKey, F => F.dreamtKeeper ? 'Answered Pell. Three short, one long.' : null],
];
const DREAMS = [
  ['Marta’s dream — the bread city', F => F.dreamtMarta, () => null],
  ['Tobias’s dream — the drowned cathedral', F => F.bell, () => null],
  ['Hal’s dream — overtime', F => F.dreamtHal, F => F.ch2 ? null : 'Chapter Two'],
  ['Mira & Theo’s dream — two languages', F => F.dreamtCouple, F => F.ch2 ? null : 'Chapter Two'],
  ['Bram’s dream — the dark lighthouse', F => F.dreamtKeeper, F => !F.ch2 ? 'Chapter Two' : (F.watch && F.spareKey) ? null : 'Needs the pocket watch and the spare key'],
  ['Wren’s dream', F => false, F => !F.ch2 ? 'Chapter Two' : F.lens ? null : 'Needs the lens shard'],
];
export function hintFor(game) {
  const st = game.story.stage || '', F = game.flags, L = game.level;
  if (L && L.hint) return L.hint();
  if (L && game.story.v && L !== game.story.v) return 'In a dream: glowing motes refill your lucidity. If you fall, you wake at the last lantern you passed. Hold forward while jumping to pull yourself up onto ledges.';
  if (/night/.test(st)) {
    if (F.ch2) {
      const next = !F.dreamtHal ? 'Hal’s window' : !F.dreamtCouple ? 'Mira and Theo’s window' : !F.dreamtKeeper ? 'the end of the dock, facing the lighthouse' : 'Wren’s window';
      return `Look for a softly glowing window with a chair beneath it. Tonight, try ${next}. Walk to the chair and press E.`;
    }
    return 'Find a window with a soft glow pulsing beside it. Walk to the chair under it and press E, then breathe with the dreamer.';
  }
  if (/day|ch2day/.test(st)) return 'Talk to everyone you can find — walk close and press E. When the goal at the top-left says so, head home and go through your front door to wait for dark.';
  return 'Your current goal is always shown at the top-left of the screen.';
}
export function openJournal(game) {
  let el = document.querySelector('#journal');
  if (!el) {
    el = document.createElement('div'); el.id = 'journal'; el.className = 'ov';
    el.style.cssText = 'z-index:35;display:grid;place-items:center;background:rgba(10,8,20,.72);backdrop-filter:blur(4px)';
    document.body.append(el);
    el.addEventListener('click', e => { if (e.target === el) closeJournal(game); });
  }
  const F = game.flags, ui = game.ui;
  const row = (a, b, dim) => `<div style="margin:0 0 9px;${dim ? 'opacity:.45' : ''}"><b style="font:700 15px Nunito;color:#ffd59a">${a}</b><div style="font:italic 17px 'Cormorant Garamond',serif;color:#ece4ff">${b}</div></div>`;
  const people = PEOPLE.filter(p => p[2](F)).map(p => row(p[0], p[1] + (p[3](F) ? `<br><span style="color:#b9f0c8">✓ ${p[3](F)}</span>` : ''))).join('') || row('Nobody yet', 'Walk the village and say hello.');
  const dreams = DREAMS.map(d => { const done = d[1](F), lock = d[2](F); return `<div style="font:15px Nunito;color:${done ? '#b9f0c8' : lock ? '#8a84a8' : '#efe9ff'};margin:0 0 6px">${done ? '✓' : lock ? '🔒' : '○'} ${d[0]}${lock && !done ? ` <span style="font-size:12px;opacity:.8">(${lock})</span>` : ''}</div>`; }).join('');
  const items = (ui.items && ui.items.length ? ui.items : (F.ember ? ['The ember'] : [])).map(i => `<span style="display:inline-block;padding:4px 10px;margin:0 6px 6px 0;border:1px solid #5a5288;border-radius:99px;font:13px Nunito;color:#efe9ff">${i}</span>`).join('') || '<span style="font:14px Nunito;color:#8a84a8">Nothing yet.</span>';
  const obj = ui.curObj ? `<div style="font:700 11px Nunito;letter-spacing:.2em;color:#a99fd8;text-transform:uppercase">${ui.curObj.label}</div><div style="font:italic 21px 'Cormorant Garamond',serif;color:#fff3d8;margin-bottom:14px">${ui.curObj.t}</div>` : '';
  el.innerHTML = `<div style="width:min(860px,92vw);max-height:86vh;overflow:auto;background:linear-gradient(#1c1830,#141124);border:1px solid #3e3866;border-radius:16px;padding:26px 30px;box-shadow:0 20px 60px #000a">
    <div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0 0 12px;font:600 30px 'Cormorant Garamond',serif;color:#fff">Journal</h2><span style="font:13px Nunito;color:#8a84a8">J or Esc to close</span></div>
    ${obj}
    <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:28px">
      <div><div style="font:700 12px Nunito;letter-spacing:.2em;color:#a99fd8;margin-bottom:10px">PEOPLE</div>${people}</div>
      <div><div style="font:700 12px Nunito;letter-spacing:.2em;color:#a99fd8;margin-bottom:10px">DREAMS</div>${dreams}
        <div style="font:700 12px Nunito;letter-spacing:.2em;color:#a99fd8;margin:16px 0 10px">CARRYING</div>${items}
        <div style="font:700 12px Nunito;letter-spacing:.2em;color:#a99fd8;margin:16px 0 8px">STUCK?</div><div style="font:15px Nunito;color:#d9d2f2;line-height:1.45">${hintFor(game)}</div></div>
    </div></div>`;
  el.classList.add('on'); el.style.display = 'grid';
  game.journalOpen = true; game.paused = true; game.input.unlock();
}
export function closeJournal(game) {
  const el = document.querySelector('#journal'); if (el) { el.classList.remove('on'); el.style.display = 'none'; }
  game.journalOpen = false; game.paused = false;
}
