// Story flow, dialogue and the chapter's beats.
import * as THREE from 'three';
import { V3, wait, smooth, lerp } from './util.js';
import { createVillage } from './village.js';
import { enterDream } from './entry.js';
import { createBread } from './bread.js';
import { createCathedral } from './cathedral.js';
import { makePerson, makeLantern, LOOKS } from './models.js';
import { installChapterTwo } from './story2.js';

export class Story {
  constructor(game) { this.g = game; game.flags = {}; }
  save(stage) { this.stage = stage; try { localStorage.setItem('sleepwalker.save', JSON.stringify({ stage, gender: this.g.gender, flags: this.g.flags, at: Date.now() })); this.g.ui.toast && this.g.ui.toast('Saved'); } catch (e) {} }
  w(m, f) { return this.g.gender === 'f' ? f : m; }

  hideTitle() {
    const t = document.querySelector('#title'); t.style.opacity = 0; t.style.pointerEvents = 'none';
    setTimeout(() => t.style.display = 'none', 1300);
  }
  async begin(gender) {
    const G = this.g; G.gender = gender; G.flags = {};
    document.querySelector('#loading').textContent = 'Building Hushwater…';
    await wait(80);
    this.setup();
    this.hideTitle(); G.running = true;
    G.audio.bed('title');
    await G.ui.card([
      { t: 'HUSHWATER', cls: 'small' },
      'You haven’t dreamed in four hundred nights.',
      'You lie down. You close your eyes. Nothing comes.',
      { t: 'Just the lake, and the dark, and a feeling that something of yours is out there — inside someone else’s sleep.', cls: 'dim' },
    ], { gap: 2100 });
    await this.day1();
  }
  async resume(s) {
    const G = this.g; G.gender = s.gender || 'm'; G.flags = s.flags || {};
    document.querySelector('#loading').textContent = 'Building Hushwater…';
    await wait(80);
    this.setup();
    this.hideTitle(); G.running = true;
    if (s.stage === 'night1') return this.night(1);
    if (s.stage === 'day2') return this.day2();
    if (s.stage === 'night2') return this.night(2);
    if (s.stage === 'end') return this.ch2Start();
    if (s.stage === 'done') return this.ch2Ending();
    if (/^ch2day/.test(s.stage)) return this.ch2Day(+s.stage.slice(6));
    if (/^ch2night/.test(s.stage)) return this.ch2Night(+s.stage.slice(8));
    return this.day1();
  }
  setup() {
    const G = this.g;
    this.v = createVillage(G);
    const v = this.v;
    v.talk = {};
    v.onTalked = (k, picks) => this.onTalked(k, picks);
    v.onDoor = () => this.onDoor();
    v.onChair = k => (G.flags.ch2 ? this.ch2Dream(k) : this.dream(k));
    G.setLevel(v);
    G.input.wantLock = true;
    G.ui.showHud(true);
  }
  wake() { // put the player in the village, active
    const G = this.g, v = this.v; G.setLevel(v); v.playerActive = true; G.player.frozen = false;
    G.setFx({ desat: 0, warp: 0, aberr: 0, vig: 0.22, tintAmt: 0, dark: 0 }, true);
    G.ui.lucidity(100, false);
  }

  // ---------------- DAY ONE ----------------
  async day1() {
    const G = this.g, v = this.v, F = G.flags, w = (m, f) => this.w(m, f);
    this.save('day1');
    v.setPhase('day1'); this.wake(); G.audio.bed('day');
    G.player.place(-15, 0.6, 26.3, 0.15);
    await G.ui.fade(false, 1500);
    G.ui.objective('Walk the village. Someone’s sleep is holding a piece of yours.', 'Day one');
    v.talk.marta = () => F.metMarta ? [{ who: 'MARTA', t: ['Rolls don’t sell themselves, love!', 'If you see Tobias, tell him he still owes me for Tuesday’s loaf.', 'Can’t stop, can’t stop. The rye’s sulking.'][Math.floor(Math.random() * 3)] }] : [
      { who: 'MARTA', t: 'Oh! You startled me. Morning, love.' },
      { who: 'MARTA', t: 'Goodness. You look like you haven’t slept in a year.', choices: [
        { t: 'I haven’t.', then: [{ who: 'MARTA', t: '…Oh. I’m sorry, love. Here — a roll. It’s day-old. Don’t tell anyone it’s day-old.' }] },
        { t: 'I’m fine.', then: [{ who: 'MARTA', t: 'Mm. Fine people don’t have eyes like that. Here, take a roll. No arguing.' }] },
      ] },
      { who: 'MARTA', t: 'I’d love to chat, but the rye’s in, the sourdough’s sulking, and if the harvest loaves aren’t perfect by Sunday, the whole village will—' },
      { who: 'MARTA', t: '…well. They won’t do anything. But it FEELS like they will.' },
      { who: 'MARTA', t: 'I keep dreaming the whole town is made of bread, and it’s all falling down, and I’m the only one holding it up. Silly, isn’t it?', choices: [
        { t: 'It’s not silly.', then: [{ who: 'MARTA', t: '…No. Maybe not. Anyway! Rolls don’t sell themselves.' }] },
        { t: 'Maybe you need a day off.', then: [{ who: 'MARTA', t: 'A day off! Ha! And who’d hold everything up?' }] },
      ] },
    ];
    v.talk.tobias = () => F.metTobias ? [{ who: 'TOBIAS', t: ['Boat’s not for passengers.', '…', 'Wren’s down by the water. Keep an eye on her, would you. She doesn’t let me.'][Math.floor(Math.random() * 3)] }] : [
      { who: '', t: 'An old man sits at the end of the dock, mending a net that doesn’t need mending.' },
      { who: 'TOBIAS', t: 'If you’re here about the ferry, it doesn’t run anymore.', choices: [
        { t: 'Why not?', then: [{ who: 'TOBIAS', t: 'Because I said so.' }, { who: 'TOBIAS', t: '…Lake’s been unkind. That’s all.' }] },
        { t: 'I’m not here about the ferry.', then: [{ who: 'TOBIAS', t: 'Then sit or don’t. Just don’t talk much.' }] },
      ] },
      { who: 'TOBIAS', t: `You’re the one who walks all night. I see your shadow on the shore path.` },
      { who: 'TOBIAS', t: 'Those lamps along there haven’t been lit since the storm. Nobody’s had the heart.' },
      { who: 'TOBIAS', t: 'My granddaughter hasn’t said a word since, either. Seems this whole village forgot how to do something.' },
      { who: 'TOBIAS', t: 'Go on now. And stay away from my boat.' },
    ];
    v.talk.wren = () => F.metWren ? [{ who: '', t: 'Wren keeps throwing. Every stone goes the same way — toward the dark lighthouse.' }] : [
      { who: '', t: 'A little girl in a yellow raincoat. She looks at you for a long moment. She doesn’t say anything.' },
      { who: '', t: 'She holds out a flat stone.', choices: [{ t: 'Skip it across the water.' }, { t: 'Hand it back.' }] },
      { who: '', t: 'You throw. It skips six times and sinks. The corner of her mouth moves — almost a smile.' },
      { who: '', t: 'She watches the ripples go a long way out. Toward the lighthouse. Then she looks back at you as if you should know why.' },
    ];
    v.talk.pell = () => [
      { who: 'PELL', t: w('Morning, son.', 'Morning, miss.') + ' Chapel’s shut. Has been since the bell went.' },
      { who: 'PELL', t: 'Sank in the lake, they say, the night of the storm. Some nights I’d swear I hear it ringing. Under the water.' },
    ];
    v.talk.ines = () => [
      { who: 'INES', t: 'Don’t mind the sheets. They never dry anymore. The fog off the lake just sits on everything.' },
      { who: 'INES', t: 'Marta’s been working herself to crumbs, poor thing. And Tobias — well. You don’t ask Tobias things.' },
    ];
    v.doorLabel = () => 'Your cottage';
    this.doorAction = async () => {
      if (!(F.metMarta && F.metTobias)) { G.ui.whisper('Not yet. You wouldn’t sleep anyway. Walk a while — talk to someone.'); return; }
      await this.toNight(1);
    };
  }
  onTalked(k, picks) {
    const G = this.g, F = G.flags, v = this.v;
    if (F.ch2) return this.ch2Talked(k);
    const stage = this.stage;
    if (stage === 'day1') {
      if (k === 'marta') F.metMarta = true;
      if (k === 'tobias') F.metTobias = true;
      if (k === 'wren') F.metWren = true;
      if (F.metMarta && F.metTobias && !F.d1done) { F.d1done = true; G.ui.objective('When you’re ready, go home and wait for dark.', 'Day one'); }
    }
    if (stage === 'day2') {
      if (k === 'marta') F.m2 = true;
      if (k === 'tobias') F.t2 = true;
      if (F.m2 && !F.t2) G.ui.objective('Find Tobias by his boat.', 'Day two');
      if (F.m2 && F.t2 && !F.d2done) { F.d2done = true; G.ui.objective('Tobias’s dream is flooded and dark. The ember might hold back the dark. Go home and wait for night.', 'Day two'); }
    }
  }
  onDoor() { this.doorAction && this.doorAction(); }

  async toNight(n) {
    const G = this.g, v = this.v;
    v.playerActive = false;
    await G.ui.fade(true, 1500);
    G.ui.objective('');
    await G.ui.card([{ t: n === 1 ? 'NIGHT 400' : 'NIGHT 401', cls: 'small' }, n === 1 ? 'You lie down. You stare at the ceiling. The house ticks and settles.' : 'You don’t even try to lie down this time.', { t: 'Then you get up, and go out into the dark.', cls: 'dim' }], { gap: 1800 });
    await this.night(n);
  }

  // ---------------- NIGHTS ----------------
  async night(n) {
    const G = this.g, v = this.v, F = G.flags;
    this.save('night' + n);
    v.setPhase('night' + n); this.wake(); G.audio.bed('night');
    G.player.place(-15, 0.6, 26.3, 0.15);
    ['marta', 'tobias', 'wren', 'keeper'].forEach(k => v.portal(k, true));
    if (F.ember) G.ui.inventory(['Ember that never cools']);
    await G.ui.fade(false, 1500);
    G.ui.objective(n === 1 ? 'Find a dreamer’s window. Sit beneath it, and breathe with them.' : 'Sit beneath Tobias’s window.', n === 1 ? 'Night' : 'Night two');
    if (n === 1) G.ui.whisper('The windows are glowing. Not with lamplight. With sleep.', '', 5);
    v.doorLabel = () => null;
    v.chairInfo = key => {
      if (key === 'marta') return F.dreamtMarta ? { label: 'Marta sleeps soundly now', locked: true, why: 'Her dream is quiet. She doesn’t need you there tonight.' } : { label: 'Sit beneath Marta’s window', locked: false };
      if (key === 'tobias') return F.ember ? { label: 'Sit beneath Tobias’s window', locked: false } : { label: 'Tobias’s window', locked: true, why: 'Through the glass: black water, and no light at all. You’d need a light that can’t go out.' };
      if (key === 'wren') return { label: 'Wren’s window', locked: true, why: 'Wren’s dream is shut tight. Like she is. (Chapter Two)' };
      return { label: 'The lighthouse', locked: true, why: 'Too far out. Its keeper dreams alone, behind glass. (Chapter Two)' };
    };
  }
  // after a nightmare: you jolt awake in the chair under the window, and can try to breathe your way in again
  async backToChair(key) {
    const G = this.g, v = this.v, C = v.chairs[key];
    G.ui.fade(true, 1); G.ui.hideCard && G.ui.hideCard();
    G.setLevel(v); v.playerActive = false;
    G.setFx({ desat: 0, vig: 0.35, warp: 0, aberr: 0, dark: 0, tintAmt: 0, crayon: 0 }, true);
    G.player.speedMul = 1;
    const cp = C.chair.position, away = new V3(cp.x - C.win.p.x, 0, cp.z - C.win.p.z).normalize();
    const pos = cp.clone().addScaledVector(away, 1.3); const d = cp.clone().sub(pos);
    G.player.place(pos.x, cp.y + 0.05, pos.z, Math.atan2(-d.x, -d.z)); G.player.pitch = -0.25;
    G.audio.bed('night');
    G.ui.showHud(true); G.ui.lucidity(100, false); if (G.flags.ch2 && this.inv) G.ui.inventory(this.inv());
    await wait(300);
    await G.ui.fade(false, 1400);
    G.player.shake = 0.8;
    G.ui.whisper('You jolt awake in the chair, gasping. The window is still glowing. Sit back down and breathe with them.', '', 6);
    v.playerActive = true;
  }
  async dream(key) {
    const G = this.g, v = this.v, F = G.flags;
    G.ui.inventory([]);
    let L = null;
    const how = await enterDream(G, v, key, { short: !!F['entered_' + key], prep: () => { L = key === 'marta' ? createBread(G) : createCathedral(G); try { G.renderer.compile(L.scene, G.camera); } catch (e) {} } });
    if (how === 'nightmare') return this.backToChair(key);
    F['entered_' + key] = true;
    G.setLevel(L);
    G.setFx({ warp: 0, aberr: 0, desat: 0, vig: 0.45 }, false);
    L.onComplete = () => key === 'marta' ? this.afterBread() : this.afterCathedral();
    await L.start();
  }

  // ---------------- DAY TWO ----------------
  async afterBread() {
    const G = this.g, F = G.flags; F.dreamtMarta = true; F.ember = true;
    await G.ui.fade(true, 1200);
    G.ui.lucidity(100, false);
    G.audio.bed(null);
    await G.ui.card([
      'You gasp, and you’re back in the chair beneath Marta’s window.',
      'Dawn is coming up grey over the lake.',
      { t: 'In your hands: an ember, warm as a held breath. It doesn’t burn you. It doesn’t go out.', cls: 'dim' },
    ], { gap: 1900 });
    await this.day2();
  }
  async day2() {
    const G = this.g, v = this.v, F = G.flags, w = (m, f) => this.w(m, f);
    this.save('day2');
    v.setPhase('day2'); this.wake(); G.audio.bed('day2');
    G.player.place(8, 0.6, 3.3, Math.PI * 0.5);
    G.ui.inventory(['Ember that never cools']);
    const ey = G.ui.eyes(); await G.ui.fade(false, 1500); await ey;
    G.ui.objective('See how Marta is.', 'Day two');
    v.talk.marta = () => F.m2 ? [{ who: 'MARTA', t: ['Rustic! That’s what I’m calling it. Rustic.', 'Go on, go see Tobias.', 'I’m sitting down. In the middle of the day. Look at me!'][Math.floor(Math.random() * 3)] }] : [
      { who: 'MARTA', t: 'There you are! You’ll never guess what I did.' },
      { who: 'MARTA', t: 'I let a loaf burn this morning. Just… let it. And the world didn’t end! It’s on the stall. Full price.' },
      { who: 'MARTA', t: 'And I’m closing at noon on Sundays now. Ines nearly fainted.' },
      { who: 'MARTA', t: 'Funny thing. I dreamed about you last night. You were running up my bread city, and something was chasing you.' },
      { who: 'MARTA', t: 'Tall thing. No face. But when it got close it looked so… tired. Like it hadn’t slept in years either.', choices: [
        { t: 'It had my face.', then: [{ who: 'MARTA', t: '…Oh, love.' }, { who: 'MARTA', t: 'Then maybe it isn’t chasing you. Maybe it’s trying to catch up.' }] },
        { t: 'It was just a dream.', then: [{ who: 'MARTA', t: 'Mm. Just a dream.' }, { who: '', t: 'She doesn’t look like she believes it. Neither do you.' }] },
      ] },
      { who: 'MARTA', t: 'Go and see Tobias, would you? He had a rough night. I heard him calling her name again.' },
    ];
    v.talk.tobias = () => F.t2 ? [{ who: 'TOBIAS', t: ['…Go on. Please.', 'A light that won’t go out. Hmph.'][Math.floor(Math.random() * 2)] }] : [
      { who: 'TOBIAS', t: 'You look different. Less… hollow.' },
      { who: 'TOBIAS', t: 'Bad night. Dreamed of the chapel again. Water to the ceiling. And I can never find the light.' },
      { who: 'TOBIAS', t: 'Ada used to say a light that won’t go out is worth more than any boat.', choices: [
        { t: 'Who was Ada?', then: [{ who: 'TOBIAS', t: '…My daughter. Wren’s mother.' }, { who: 'TOBIAS', t: 'That’s all I’ve got to say about it.' }] },
        { t: '(Show him the ember.)', then: [{ who: '', t: 'He stares at it a long time. He doesn’t ask where you got it.' }, { who: 'TOBIAS', t: 'Hm. Warm. …Keep it close.' }] },
      ] },
      { who: 'TOBIAS', t: 'Wren left a stone on my pillow this morning. She does that when she’s worried about me.' },
      { who: 'TOBIAS', t: '…Go away now. Please.' },
    ];
    v.talk.wren = () => [
      { who: '', t: 'Wren is drawing in the wet sand with a stick. A lamp post. A boat. Someone sitting under the lamp, asleep.' },
      { who: '', t: 'When she sees you looking, she scuffs it out with her boot. Then she just stands there, watching you.' },
    ];
    v.talk.pell = () => [{ who: 'PELL', t: 'Did you hear it last night? The bell? No? Must be my old ears.' }, { who: 'PELL', t: w('You look rested, son. Well — less dead, anyway.', 'You look rested, miss. Well — less dead, anyway.') }];
    v.talk.ines = () => [{ who: 'INES', t: 'Marta closed the shop for an afternoon! First time ever. Village is in shock.' }, { who: 'INES', t: 'The sheets dried, too. First time in a year. Funny old morning.' }];
    v.doorLabel = () => 'Your cottage';
    this.doorAction = async () => {
      if (!(F.m2 && F.t2)) { G.ui.whisper('Not yet. The day isn’t done with you.'); return; }
      await this.toNight(2);
    };
  }

  // ---------------- THE STORM ----------------
  async afterCathedral() {
    const G = this.g, v = this.v, F = G.flags, w = (m, f) => this.w(m, f);
    F.bell = true;
    await G.ui.fade(true, 1200);
    G.ui.lucidity(100, false);
    G.ui.objective(''); G.ui.inventory([]);
    // the memory: the storm, a year ago
    v.setPhase('storm'); G.setLevel(v); v.playerActive = false;
    G.setFx({ desat: 0.35, vig: 0.8, warp: 0.08, aberr: 0.3, tintAmt: 0, dark: 0 }, true);
    G.audio.bed('storm');
    const sl = v.sleeper; sl.position.set(-9.45, 0.62, -19.1); sl.rotation.y = Math.PI * 0.15; sl.visible = true;
    v.ferry.position.set(-14, 0.1, -70);
    const cam = G.camera; cam.rotation.order = 'YXZ';
    const path = [new V3(-6, 6, -58), new V3(-4, 3.5, -38), new V3(-2, 2.4, -24), new V3(-7.4, 1.5, -17.4)];
    const curve = new THREE.CatmullRomCurve3(path);
    const look = new THREE.CatmullRomCurve3([new V3(-14, 0.5, -80), new V3(-20, 1, -40), new V3(-12, 2, -20), new V3(-9.4, 0.9, -19.1)]);
    await G.ui.fade(false, 1600);
    const lines = [
      [0.02, 'A year ago. The storm came up fast over the lake.'],
      [0.2, 'Ada took the ferry across — a child was sick, and the doctor was on the far shore.'],
      [0.42, 'Coming home, she steered by the shore lamps. She always did.'],
      [0.65, 'That night, the shore lamps were dark.'],
    ];
    let li = 0;
    await G.anim(22, k => {
      const e = smooth(k);
      cam.position.copy(curve.getPoint(e));
      cam.lookAt(look.getPoint(Math.min(1, e * 1.02)));
      if (li < lines.length && k >= lines[li][0]) { G.ui.whisper(lines[li][1], '', 5); li++; }
      v.ferry.position.x = -14 + k * 4; v.ferry.position.z = -70 - k * 6;
    });
    await wait(1500);
    await G.ui.card([
      w('The lamplighter had sat down for a moment.', 'The lamplighter had sat down for a moment.'),
      'Just a moment.',
      w('Just to close his eyes.', 'Just to close her eyes.'),
      { t: 'You were the lamplighter.', cls: 'big' },
      { t: 'You haven’t let yourself sleep since.', cls: 'dim' },
    ], { gap: 2300 });
    await this.wrenScene();
  }
  async wrenScene() {
    const G = this.g, v = this.v;
    // the rain stops. a small figure with a lit lantern.
    v.setPhase('night2'); v.playerActive = false; G.setLevel(v);
    ['marta', 'tobias', 'wren', 'keeper'].forEach(k => v.portal(k, false));
    G.setFx({ desat: 0.15, vig: 0.7, warp: 0.04, aberr: 0, tintAmt: 0 }, true);
    G.audio.bed('void');
    const sl = v.sleeper; sl.visible = true;
    const wren = makePerson(LOOKS.wren);
    wren.position.set(-7.6, 0.3, -21.6); wren.rotation.y = 0.6; v.scene.add(wren);
    const lan = makeLantern(true); lan.position.set(0, -0.14, 0.02); wren.userData.parts.hands[1].add(lan);
    const wl = new THREE.PointLight(0xffc070, 1.6, 8); wl.position.set(-7.1, 1.9, -21.0); v.scene.add(wl);
    // prepare the lamp lights now (while the screen is black) so nothing stalls later
    const litMat = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffb347, emissiveIntensity: 3 });
    const dummy = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), litMat); dummy.position.set(0, -50, 0); v.scene.add(dummy);
    const lampLights = v.lamps.map(lp => { const pl = new THREE.PointLight(0xffb347, 0, 9); pl.position.set(lp.position.x + 0.5, lp.position.y + 2.6, lp.position.z); v.scene.add(pl); return pl; });
    const cam = G.camera; cam.position.set(-5.2, 1.55, -18.4); cam.lookAt(-7.6, 1.0, -21.6);
    try { G.renderer.compile(v.scene, cam); } catch (e) {}
    await G.ui.fade(false, 1500);
    const tick = setInterval(() => wren.userData.update(0.016, G.t, 0), 16);
    await wait(1200);
    await G.ui.talk([
      { who: '', t: 'The rain has stopped. Someone small is standing beside you, holding a lit lantern.' },
      { who: 'WREN', t: 'I know who you are.' },
      { who: '', t: 'Her voice is hoarse. Like she hasn’t used it in a year.' },
      { who: 'WREN', t: 'Grandpa knows too. He never said, because he thought you’d break.', choices: [
        { t: 'It was my job to light them.', then: [{ who: 'WREN', t: 'It was a storm.' }] },
        { t: '…', then: [{ who: 'WREN', t: 'You don’t have to say anything. I didn’t, for ages.' }] },
      ] },
      { who: 'WREN', t: 'It wasn’t your fault.' },
      { who: 'WREN', t: 'You hid your dreams inside all of us, so you’d never have to dream this one.' },
      { who: 'WREN', t: 'There are more. The lighthouse keeper has one. And I have the last one.' },
      { who: 'WREN', t: 'Come and get them. I’ll be waiting.' },
      { who: 'WREN', t: 'I’ll even talk.' },
    ]);
    clearInterval(tick);
    G.audio.sfx('chime', 1);
    for (let i = v.lamps.length - 1; i >= 0; i--) {
      const lp = v.lamps[i]; const gl = lp.userData.lantern.userData.glass;
      gl.material = litMat; lampLights[i].intensity = 3;
      G.audio.sfx('mote', 0.7);
      await wait(380);
    }
    await wait(1500);
    await this.ending();
  }
  async ending() {
    const G = this.g;
    this.save('end');
    await G.ui.fade(true, 2000);
    G.audio.bed('title');
    G.ui.showHud(false);
    await G.ui.card([
      { t: 'END OF CHAPTER ONE', cls: 'small' },
      { t: 'Sleepwalker', cls: 'big' },
      { t: 'Thank you for playing. Chapter Two begins…', cls: 'dim' },
    ], { gap: 2000 });
    await this.ch2Start();
  }
}

installChapterTwo(Story);
