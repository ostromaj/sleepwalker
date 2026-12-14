// HUD, dialogue boxes, narrative cards, fades.
import { wait } from './util.js';
const $ = s => document.querySelector(s);

export class UI {
  constructor(audio) {
    this.audio = audio;
    this.el = { hud: $('#hud'), prompt: $('#prompt'), obj: $('#obj'), luc: $('#luc'), lucFill: $('#luc .fill'), whisper: $('#whisper'), inv: $('#inv'), dlg: $('#dlg'), name: $('#dlg .name'), txt: $('#dlg .txt'), ch: $('#dlg .ch'), hint: $('#dlg .hint'), card: $('#card'), lines: $('#card .lines'), go: $('#card .go'), fade: $('#fade'), flash: $('#flash') };
    this.dlg = null; this.cs = null; this.whT = 0; this.promptTxt = '';
  }
  get busy() { return !!(this.dlg || this.cs); }
  cross(on) { if (this._cr !== on) { this._cr = on; document.querySelector('#cross').style.opacity = on ? 0.55 : 0; } }
  showHud(on) { this.el.hud.hidden = !on; }
  objective(t, label = 'Now') {
    const o = this.el.obj; this.curObj = t ? { t, label } : null;
    if (!t) { o.style.opacity = 0; return; }
    o.style.opacity = 0;
    setTimeout(() => { o.innerHTML = `<small>${label}</small>`; o.append(document.createTextNode(t)); o.style.opacity = 1; }, 350);
  }
  prompt(t, locked = false, key = 'E') {
    if (t === this.promptTxt) return; this.promptTxt = t;
    const p = this.el.prompt;
    if (!t) { p.style.opacity = 0; return; }
    p.className = locked ? 'locked' : '';
    p.innerHTML = `<kbd>${locked ? '✕' : key}</kbd>`; p.append(document.createTextNode(t)); p.style.opacity = 1;
  }
  lucidity(v, show) {
    const l = this.el.luc; l.style.opacity = show ? 1 : 0;
    this.el.lucFill.style.width = Math.max(0, v) + '%';
    l.classList.toggle('low', v < 30);
  }
  // waking up: heavy eyelids that open, flutter shut, then open for real
  eyes() {
    let L = this._lids;
    if (!L) {
      const mk = top => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:-5%;width:110%;height:52%;${top ? 'top:0' : 'bottom:0'};z-index:28;pointer-events:none;background:#000;border-radius:${top ? '0 0 50% 50% / 0 0 22% 22%' : '50% 50% 0 0 / 22% 22% 0 0'};transform:translateY(0);box-shadow:0 0 60px 40px #000`; document.body.append(d); return d; };
      L = this._lids = [mk(true), mk(false)];
    }
    const cv = document.querySelector('canvas:not([data-fx])');
    const set = (o, ms) => { L[0].style.transition = L[1].style.transition = `transform ${ms}ms ease-in-out`; L[0].style.transform = `translateY(${-o * 105}%)`; L[1].style.transform = `translateY(${o * 105}%)`; };
    set(0, 0); if (cv) { cv.style.transition = 'filter 1.6s'; cv.style.filter = 'blur(7px) brightness(1.15)'; }
    return (async () => {
      await wait(700); set(0.35, 650); await wait(900); set(0.05, 380); await wait(520); set(1, 1100);
      if (cv) cv.style.filter = 'blur(0px) brightness(1)'; await wait(1300);
      if (cv) { cv.style.filter = ''; cv.style.transition = ''; }
    })();
  }
  toast(t) {
    let el = document.querySelector('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.style.cssText = 'position:fixed;right:22px;bottom:18px;z-index:40;font:600 13px Nunito;letter-spacing:.12em;color:#efe6ff;opacity:0;transition:opacity .5s;pointer-events:none;text-shadow:0 1px 6px #000'; document.body.append(el); }
    el.textContent = '\u263E  ' + t; el.style.opacity = 0.85; clearTimeout(this._tt); this._tt = setTimeout(() => el.style.opacity = 0, 1800);
  }
  inventory(items) { this.items = items; this.el.inv.innerHTML = items.map(i => `<span>${i}</span>`).join(''); }
  whisper(text, who = '', dur = 4) {
    const w = this.el.whisper;
    w.innerHTML = who ? `<span class="who">${who}</span>` : '';
    w.append(document.createTextNode(text));
    w.style.opacity = 1; this.whT = dur;
  }
  fade(on, ms = 900) { const f = this.el.fade; f.style.transition = `opacity ${ms}ms`; f.style.opacity = on ? 1 : 0; return wait(ms); }
  // Photosensitivity-safe: never snaps to full brightness. Light or red colours are capped low and eased in,
  // dark dips can go deeper (they only dim the screen). One flash at a time.
  flash(color = '#fff', ms = 500) {
    const f = this.el.flash, h = color.replace('#', ''), x = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const r = parseInt(x.slice(0, 2), 16) / 255, g = parseInt(x.slice(2, 4), 16) / 255, b = parseInt(x.slice(4, 6), 16) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b, red = r > 0.45 && r > g * 2;
    const peak = lum > 0.4 ? 0.3 : red ? 0.35 : 0.75;
    clearTimeout(this._flT); f.style.background = lum > 0.4 ? '#ffe6b8' : color;
    f.style.transition = 'opacity 180ms ease-out'; f.style.opacity = peak;
    this._flT = setTimeout(() => { f.style.transition = `opacity ${Math.max(ms, 400)}ms ease-in`; f.style.opacity = 0; }, 180);
  }

  // dialogue: lines = [{who, t, choices:[{t, v}]}]  -> resolves with list of choice values
  talk(lines) {
    return new Promise(res => {
      this.dlg = { lines, i: -1, res, picks: [], typing: false, shown: 0, full: '', sel: 0 };
      this.el.dlg.classList.add('on');
      this.nextLine();
    });
  }
  nextLine() {
    const d = this.dlg; d.i++;
    if (d.i >= d.lines.length) { this.el.dlg.classList.remove('on'); const r = d.res, p = d.picks; this.dlg = null; setTimeout(() => r(p), 50); return; }
    const L = d.lines[d.i];
    this.el.name.textContent = L.who || '';
    d.full = L.t; d.shown = 0; d.typing = true; d.sel = 0;
    this.el.txt.textContent = '';
    this.el.ch.innerHTML = ''; this.el.hint.textContent = '';
  }
  renderChoices() {
    const d = this.dlg, L = d.lines[d.i];
    this.el.ch.innerHTML = L.choices.map((c, i) => `<div class="${i === d.sel ? 'sel' : ''}"><b>${i + 1}</b></div>`).join('');
    [...this.el.ch.children].forEach((n, i) => n.append(document.createTextNode(L.choices[i].t)));
    this.el.hint.textContent = 'W/S or 1–' + L.choices.length + ' to choose · E to say it';
  }
  card(lines, { hold = false, gap = 1600 } = {}) {
    // lines: strings or {t, cls}
    return new Promise(async res => {
      const c = this.el.card; this.el.lines.innerHTML = '';
      const nodes = lines.map(l => { const d = document.createElement('div'); const o = typeof l === 'string' ? { t: l } : l; d.className = 'l ' + (o.cls || ''); d.textContent = o.t; this.el.lines.append(d); return d; });
      c.classList.add('on'); this.el.go.classList.remove('on');
      this.cs = { res, ready: false, skip: false };
      await wait(900);
      for (const n of nodes) { n.classList.add('on'); if (!this.cs.skip) await wait(gap); }
      nodes.forEach(n => n.classList.add('on'));
      this.cs.ready = true;
      if (!hold) this.el.go.classList.add('on');
      else { this.cs = null; res(); }
    });
  }
  closeCard() {
    this.el.card.classList.remove('on'); this.el.go.classList.remove('on');
    const r = this.cs && this.cs.res; this.cs = null; return wait(1100).then(() => r && r());
  }
  hideCard() { this.el.card.classList.remove('on'); this.el.go.classList.remove('on'); return wait(1100); }
  update(dt, input) {
    if (this.whT > 0) { this.whT -= dt; if (this.whT <= 0) this.el.whisper.style.opacity = 0; }
    const adv = input.hit('KeyE', 'Space', 'Enter', 'Click');
    if (this.cs) {
      if (adv) { if (this.cs.ready) { this.audio.sfx('ui'); this.closeCard(); } else this.cs.skip = true; }
      return;
    }
    const d = this.dlg; if (!d) return;
    const L = d.lines[d.i];
    if (d.typing) {
      d.shown += dt * 48;
      const n = Math.min(d.full.length, Math.floor(d.shown));
      this.el.txt.textContent = d.full.slice(0, n);
      if (n >= d.full.length) { d.typing = false; if (L.choices) this.renderChoices(); else this.el.hint.textContent = 'E to continue'; }
      if (adv) { d.typing = false; this.el.txt.textContent = d.full; if (L.choices) this.renderChoices(); else this.el.hint.textContent = 'E to continue'; }
      return;
    }
    if (L.choices) {
      const n = L.choices.length;
      if (input.hit('KeyW', 'ArrowUp')) { d.sel = (d.sel + n - 1) % n; this.renderChoices(); this.audio.sfx('ui', 0.5); }
      if (input.hit('KeyS', 'ArrowDown')) { d.sel = (d.sel + 1) % n; this.renderChoices(); this.audio.sfx('ui', 0.5); }
      for (let i = 0; i < n; i++) if (input.hit('Digit' + (i + 1))) { d.sel = i; this.pick(); return; }
      if (input.hit('KeyE', 'Enter')) this.pick();
      return;
    }
    if (adv) { this.audio.sfx('ui', 0.6); this.nextLine(); }
  }
  pick() {
    const d = this.dlg, L = d.lines[d.i], c = L.choices[d.sel];
    d.picks.push(c.v !== undefined ? c.v : d.sel);
    this.audio.sfx('ui');
    if (c.then) d.lines.splice(d.i + 1, 0, ...c.then);
    this.nextLine();
  }
}
