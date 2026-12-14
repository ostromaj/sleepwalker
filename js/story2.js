// Chapter Two: The Lighthouse. Added onto the Story class.
import * as THREE from 'three';
import { V3, wait } from './util.js';
const THREE_LIT = function () { return new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffb347, emissiveIntensity: 3 }); };
import { enterDream } from './entry.js';
import { createOvertime } from './overtime.js';
import { createCouple } from './couple.js';
import { createKeeper } from './keeper.js';
import { createWrenDream } from './wrendream.js';

export function installChapterTwo(Story) {
  const P = Story.prototype;

  P.ch2Start = async function () {
    const G = this.g, F = G.flags;
    F.coin = true; F.ch2 = true;
    await G.ui.card([
      { t: 'CHAPTER TWO', cls: 'small' },
      { t: 'The Lighthouse', cls: 'big' },
      { t: 'You still haven’t slept. But for the first time in a year, you almost want to.', cls: 'dim' },
    ], { gap: 2000 });
    await this.ch2Day(3);
  };

  // ---------------- days ----------------
  P.ch2Day = async function (n) {
    const G = this.g, v = this.v, F = G.flags;
    this.save('ch2day' + n);
    G.ui.showHud(true);
    v.setPhase('day' + n); this.wake(); G.audio.bed('day2');
    G.player.place(-15, 0.6, 26.3, 0.15);
    G.ui.inventory(this.inv());
    const ey = n > 3 ? G.ui.eyes() : null; await G.ui.fade(false, 1500); if (ey) await ey;
    if (n === 3) {
      await wait(900);
      G.ui.whisper('Something heavy in your coat pocket. An old silver dollar — your grandmother’s. She always said it was lucky.', '', 6.5);
      G.ui.objective('Hushwater has more sleepers. Find Hal, Mira and Theo.', 'Day three');
    } else if (n === 4) {
      G.ui.objective(F.dreamtHal ? 'Check on Hal. Tonight: Mira and Theo’s window.' : 'Check on Mira and Theo. Tonight: Hal’s window.', 'Day four');
    } else if (n === 5) {
      G.ui.objective('Tell Pell what you saw. Then tonight: the lighthouse.', 'Day five');
    } else if (n === 6) {
      G.ui.objective('Bram came down from his tower. One window left: Wren\u2019s.', 'Day six');
    }
    const T = v.talk = {};
    T.bram = () => [{ who: 'BRAM', t: 'Sat in that tower a whole year, waiting to feel ready to come down.' }, { who: 'BRAM', t: 'Turns out you just\u2026 come down.' }, { who: 'PELL', t: 'Took him long enough.' }, { who: 'BRAM', t: 'Hush, you old goat.' }];
    const day3 = n === 3;
    T.wren = () => n >= 6 ? [{ who: 'WREN', t: 'Tonight\u2019s my turn. I\u2019ll leave my window open.' }, { who: 'WREN', t: 'I drew you something. You\u2019ll see.' }] : day3 ? [
      { who: 'WREN', t: 'You came back.' },
      { who: 'WREN', t: 'Three more people are holding your dreams. Then me. I’m last.' },
      { who: 'WREN', t: 'The lighthouse keeper hasn’t come down in a year. Mr. Pell still flashes his lamp at him every night. Nobody flashes back.' },
      { who: '', t: 'She goes back to skipping stones. She’s humming. Badly.' },
    ] : [{ who: 'WREN', t: 'Mr. Hal was home for breakfast. His kids wouldn’t let go of his legs.' }, { who: 'WREN', t: 'That was you, wasn’t it?' }];
    T.pell = () => n >= 6 ? [{ who: 'PELL', t: 'He came down. Bram. Walked right into the square this morning like it was nothing. Like it hadn\u2019t been a year.' }, { who: 'PELL', t: 'We didn\u2019t say much. Didn\u2019t need to. Two old fools on a bench.' }, { who: 'PELL', t: 'Thank you. Whatever it is you do at night \u2014 thank you.' }] : n >= 5 ? [{ who: 'PELL', t: 'Two families on this lake slept through the night. You\u2019re up to something, aren\u2019t you.' }, { who: 'PELL', t: 'If anyone can get old Bram to flash back, it\u2019s you. Three short, one long. \u201cStill here.\u201d Remember it.' }] : [
      { who: 'PELL', t: 'Bram and I have flashed our lamps at each other every night for forty years. Three short, one long. Means “still here.”' },
      { who: 'PELL', t: 'Since the storm, his lamp stays dark. I keep flashing anyway. Old habit. Old friend.' },
      { who: 'PELL', t: 'If you ever see a light in that tower, you come and tell me. Day or night.' },
    ];
    T.marta = () => [{ who: 'MARTA', t: day3 ? 'The lamps were lit last night! All along the shore! Who did that, I wonder.' : 'I’m teaching Ines to bake. She’s terrible. It’s wonderful.' }];
    T.tobias = () => [{ who: 'TOBIAS', t: day3 ? 'Heard the bell this morning. Rang all by itself.' : 'I took the boat out yesterday. Just to the middle and back.' }, { who: 'TOBIAS', t: day3 ? '…Thank you.' : 'Felt like she was in it with me.' }];
    T.ines = () => [{ who: 'INES', t: day3 ? 'Have you met Mira and Theo? Lovely people. Saddest house on the lake.' : 'The sheets dried again. I’m starting to trust the weather.' }];
    T.hal = () => (day3 || !F.dreamtHal) ? [
      { who: '', t: 'A man in work coveralls sits on a crate outside his door. He looks like he’s been awake as long as you have.' },
      { who: 'HAL', t: 'Night shift at the ice house. Home at dawn, gone by supper. The kids are asleep when I leave and asleep when I get back.' },
      { who: 'HAL', t: 'Rosa says they ask if I still live here. …Funny. Ha.' },
      { who: 'HAL', t: 'Can’t stop, though. Rent doesn’t care how tired you are.', choices: [
        { t: 'Do they know you miss them?', then: [{ who: 'HAL', t: '…I don’t know. I’ve never told them. I’m never awake when they are.' }] },
        { t: 'You look like you need sleep more than I do.', then: [{ who: 'HAL', t: 'Ha. That’s saying something, from you.' }] },
      ] },
      { who: 'HAL', t: 'Every time I close my eyes I’m back at work. Even my dreams clock in.' },
    ] : [
      { who: 'HAL', t: 'I asked for the day shift. Less money. Rosa cried. The good kind, I think.' },
      { who: 'HAL', t: 'I had supper with them. Spaghetti. The little one got sauce in her ear. Best night of my life.' },
      { who: 'HAL', t: 'I don’t know how you did it. But you did, didn’t you.' },
    ];
    T.mira = () => F.dreamtCouple ? [{ who: 'MIRA', t: 'I didn\u2019t mop this morning. The world did not end. Theo made breakfast. It was terrible.' }, { who: 'MIRA', t: 'He said the floors look nice. Twelve years. I cried into the eggs.' }] : [
      { who: 'MIRA', t: 'Mind the step, it’s wet! I just did it. Again.' },
      { who: 'MIRA', t: 'Theo says I clean too much. Somebody has to keep this house nice. That’s how you take care of people, isn’t it? You make things nice for them.' },
      { who: 'MIRA', t: 'He never notices. Twelve years and he’s never once said the floors look nice.' },
      { who: 'MIRA', t: '…I just want him to see it. That it’s all for him.' },
    ];
    T.theo = () => F.dreamtCouple ? [{ who: 'THEO', t: 'She met me at the door last night. Didn\u2019t say a word. Just held on.' }, { who: 'THEO', t: 'I said thank you for the shirts. She looked at me like I\u2019d given her a medal.' }] : [
      { who: 'THEO', t: 'Don’t go in. She’s just mopped.' },
      { who: 'THEO', t: 'I keep thinking: one hug when I get home. That’s all. One “I love you.” Instead I get “shoes off.”' },
      { who: 'THEO', t: 'She works so hard. I don’t know why it doesn’t feel like love. Maybe something’s wrong with me.', choices: [
        { t: 'Nothing’s wrong with you.', then: [{ who: 'THEO', t: '…Then why do I feel like a guest in my own house?' }] },
        { t: 'Maybe she’s saying it a different way.', then: [{ who: 'THEO', t: 'Then I wish somebody would translate.' }] },
      ] },
    ];
    v.doorLabel = () => 'Your cottage';
    this.ch2met = new Set();
    this.doorAction = async () => {
      if (n === 3 && !['hal', 'mira', 'theo'].every(k => this.ch2met.has(k))) { G.ui.whisper('Not yet. Meet the people who still can’t sleep.'); return; }
      await this.ch2ToNight(n);
    };
  };
  P.ch2Talked = function (k) {
    if (!this.ch2met) return;
    this.ch2met.add(k);
    if (this.stage === 'ch2day3' && ['hal', 'mira', 'theo'].every(x => this.ch2met.has(x)) && !this.ch2ready) { this.ch2ready = true; this.g.ui.objective('Tonight, sit beneath one of their windows.', 'Day three'); }
    if (this.stage === 'ch2day4' || this.stage === 'ch2day6') this.g.ui.objective('Go home and wait for dark.', this.stage === 'ch2day4' ? 'Day four' : 'Day six');
    if (this.stage === 'ch2day5' && k === 'pell') { this.g.flags.toldPell = true; this.g.ui.objective('Go home and wait for dark. Then: the lighthouse.', 'Day five'); }
  };
  P.inv = function () { const F = this.g.flags; const a = []; if (F.coin) a.push('Grandma’s silver dollar'); if (F.watch) a.push('Pocket watch'); if (F.spareKey) a.push('Spare key'); if (F.lens) a.push('Lens shard'); return a; };
  P.ch2ToNight = async function (n) {
    const G = this.g, v = this.v;
    v.playerActive = false;
    await G.ui.fade(true, 1500); G.ui.objective('');
    await G.ui.card([{ t: 'NIGHT ' + (397 + n), cls: 'small' }, 'You light the shore lamps one by one. Your hands remember how.', { t: 'Then you go looking for someone who can’t sleep.', cls: 'dim' }], { gap: 1800 });
    await this.ch2Night(n);
  };
  P.ch2Night = async function (n) {
    const G = this.g, v = this.v, F = G.flags;
    this.save('ch2night' + n);
    v.setPhase('night' + n); this.wake(); G.audio.bed('night');
    G.player.place(-15, 0.6, 26.3, 0.15);
    ['hal', 'couple', 'keeper', 'wren'].forEach(k => v.portal(k, true));
    ['marta', 'tobias'].forEach(k => v.portal(k, false));
    G.ui.inventory(this.inv());
    await G.ui.fade(false, 1500);
    G.ui.objective('Choose a sleeper. Sit beneath their window.', 'Night');
    v.doorLabel = () => null;
    v.chairInfo = key => {
      if (key === 'hal') return F.dreamtHal ? { label: 'Hal sleeps like a stone now', locked: true, why: 'Snoring. Loudly. Happily.' } : { label: 'Sit beneath Hal’s window', locked: false };
      if (key === 'couple') return F.dreamtCouple ? { label: 'Mira and Theo’s window', locked: true, why: 'Back to back still. But holding hands.' } : { label: 'Sit beneath Mira and Theo’s window', locked: false };
      if (key === 'keeper') return F.dreamtKeeper ? { label: 'The lighthouse', locked: true, why: 'The light sweeps the water. Three short, one long.' } : (F.watch && F.spareKey) ? { label: 'Sit at the end of the dock, facing the lighthouse', locked: false } : { label: 'The lighthouse', locked: true, why: F.watch ? 'You can wind the lamp now. But the door at the top is locked. Someone in the village keeps a spare key.' : 'The lamp’s clockwork is frozen. Time itself has stopped up there.' };
      if (key === 'wren') return F.lens ? { label: 'Sit beneath Wren’s window', locked: false } : { label: 'Wren’s window', locked: true, why: '“I’m last,” she said.' };
      return { label: '', locked: true, why: 'Sleeping soundly.' };
    };
  };
  P.ch2Dream = async function (key) {
    const G = this.g, v = this.v, F = G.flags;
    G.ui.inventory([]);
    let L = null;
    const make = { hal: createOvertime, couple: createCouple, keeper: createKeeper, wren: createWrenDream }[key];
    const how = await enterDream(G, v, key, { short: !!F['entered_' + key], prep: () => { L = make(G); try { G.renderer.compile(L.scene, G.camera); } catch (e) {} } });
    if (how === 'nightmare') return this.backToChair(key);
    F['entered_' + key] = true;
    G.setLevel(L);
    G.setFx({ warp: 0, aberr: 0, desat: 0, vig: 0.3 }, false);
    L.onComplete = () => this.ch2After(key);
    await L.start();
  };
  P.ch2Ending = async function () {
    const G = this.g, v = this.v;
    G.setFx({ crayon: 0, dark: 0 }, true);
    await G.ui.fade(true, 600);
    G.audio.bed('title');
    await G.ui.card([
      { t: 'You slept.', cls: 'big' },
      'Eleven hours. No dreams you can remember. Just dark, and warm, and quiet.',
      { t: 'You missed breakfast. Marta saved you a roll. A burnt one.', cls: 'dim' },
    ], { gap: 2300 });
    // epilogue: Hushwater at sunset, everyone outside
    this.save('done');
    const litEnd = new THREE_LIT();
    v.setPhase('dusk');
    for (const k in v.npcs) v.npcs[k].visible = true;
    v.lamps.forEach(lp => { const gl = lp.userData.lantern.userData.glass; if (!gl.userData.orig) gl.userData.orig = gl.material; gl.material = litEnd; });
    G.setLevel(v); v.playerActive = false;
    G.setFx({ desat: 0, vig: 0.4, warp: 0, aberr: 0, tintAmt: 0, dark: 0 }, true);
    G.ui.showHud(true); G.ui.objective(''); G.ui.inventory([]); G.ui.lucidity(100, false);
    const cam = G.camera; const path = [new V3(-6, 12, 32), new V3(2, 9, 16), new V3(8, 7, -2), new V3(10, 6, -20)]; G.renderer.toneMappingExposure = 1.4;
    const lines = [['MARTA', 'Rolls don\u2019t sell themselves! …Actually, they do now. I just sit here.'], ['TOBIAS', 'Ada would\u2019ve liked you.'], ['HAL', 'Home by six. Every night.'], ['THEO', 'I love you.'], ['MIRA', 'I know. Shoes off.'], ['PELL', 'Three short, one long.'], ['WREN', 'Still here.']];
    await G.ui.fade(false, 1800);
    let li = 0;
    await G.anim(26, k => {
      const t = Math.min(0.999, k), seg = t * (path.length - 1), i = Math.floor(seg), f = seg - i;
      cam.position.lerpVectors(path[i], path[Math.min(i + 1, path.length - 1)], f * f * (3 - 2 * f));
      cam.lookAt(-6, 1.5, -40);
      if (li < lines.length && k > 0.06 + li * 0.12) { G.ui.whisper(lines[li][1], lines[li][0], 4); li++; }
    });
    await G.ui.fade(true, 2500);
    G.ui.showHud(false);
    await G.ui.card([{ t: 'The End', cls: 'big' }], { gap: 1500 });
    try { localStorage.removeItem('sleepwalker.save'); } catch (e) {}
    location.reload();
  };
  P.ch2After = async function (key) {
    const G = this.g, F = G.flags;
    await G.ui.fade(true, 1200); G.ui.lucidity(100, false); G.audio.bed(null);
    if (key === 'hal') {
      F.dreamtHal = true;
      await G.ui.card(['You’re back in the chair beneath Hal’s window.', 'Inside, an alarm clock goes off. Someone switches it off. And doesn’t get up.', { t: 'For once, he sleeps in.', cls: 'dim' }], { gap: 1900 });
      await this.ch2Day(F.dreamtCouple ? 5 : 4);
    }
    if (key === 'keeper') {
      F.dreamtKeeper = true;
      await G.ui.card(['You\u2019re back at the end of the dock.', 'Out on the island, for the first time in a year, the lighthouse is lit.', { t: 'Across the village, an old man\u2019s lamp flashes back. Three short. One long.', cls: 'dim' }], { gap: 1900 });
      await this.ch2Day(6); return;
    }
    if (key === 'wren') { await this.ch2Ending(); return; }
    if (key === 'couple') {
      F.dreamtCouple = true;
      await G.ui.card(['You\u2019re back beneath their window.', 'Through the glass: two people asleep in one bed, facing each other for once.', { t: 'Somebody left their shoes in the hall. Nobody minds.', cls: 'dim' }], { gap: 1900 });
      await this.ch2Day(F.dreamtHal ? 5 : 4);
    }
  };
}
