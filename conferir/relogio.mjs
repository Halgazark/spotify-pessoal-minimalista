// O relógio de mentira: as passagens andam um quadro por vez, no tempo que a câmera quiser (de filmes.mjs).
export const clock = () => {
  const R = { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), date: Date.now.bind(Date), animate: Element.prototype.animate };
  const C = (window.__clock = { on: false, t: 0, n: 1e6, timers: new Map(), rafs: new Map(), anims: new Map(), rate: new WeakMap(), own: false });
  performance.now = () => (C.on ? C.t : R.now());
  Date.now = () => (C.on ? C.d0 + C.t - C.t0 : R.date());
  const arm = (id) => { const x = C.timers.get(id); x.real = R.st(() => { C.timers.delete(id); if (x.every != null) { x.due = R.now() + x.every; C.timers.set(id, x); arm(id); } x.fn(...x.args); }, Math.max(0, x.due - R.now())); };
  window.setTimeout = (fn, ms = 0, ...args) => { const id = ++C.n; C.timers.set(id, { fn: typeof fn === 'function' ? fn : () => {}, due: performance.now() + (+ms || 0), args }); if (!C.on) arm(id); return id; };
  window.setInterval = (fn, ms = 0, ...args) => { const id = ++C.n; C.timers.set(id, { fn, due: performance.now() + (+ms || 0), args, every: Math.max(4, +ms || 0) }); if (!C.on) arm(id); return id; };
  window.clearTimeout = window.clearInterval = (id) => { const x = C.timers.get(id); if (x) { R.ct(x.real); C.timers.delete(id); } };
  const armRaf = (id) => { const x = C.rafs.get(id); x.real = R.raf((t) => { C.rafs.delete(id); x.fn(t); }); };
  window.requestAnimationFrame = (fn) => { const id = ++C.n; C.rafs.set(id, { fn }); if (!C.on) armRaf(id); return id; };
  window.cancelAnimationFrame = (id) => { const x = C.rafs.get(id); if (x) { R.caf(x.real); C.rafs.delete(id); } };
  // Uma animação do CSS que ele mandou parar (animation-play-state) continua parada, e volta a andar quando ele deixa.
  const held = (a) => a instanceof CSSAnimation && a.effect?.target && getComputedStyle(a.effect.target, a.effect.pseudoElement || null).animationPlayState.split(', ')[Math.max(0, getComputedStyle(a.effect.target, a.effect.pseudoElement || null).animationName.split(', ').indexOf(a.animationName))] === 'paused';
  const take = (a) => { if (C.anims.has(a) || a.playState === 'idle' || a.playState === 'finished') return; C.anims.set(a, C.t - (+a.currentTime || 0)); a.pause(); };
  // A música anda no mesmo relógio: filmar um segundo leva muito mais que um segundo.
  const time = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  const songs = new Map();
  const song = (m) => { let x = songs.get(m); if (!x || x.src !== m.currentSrc) songs.set(m, x = { src: m.currentSrc, pos: time.get.call(m), t: C.t, on: !m.paused }); if (x.on) x.pos += (C.t - x.t) / 1000; x.t = C.t; x.on = !m.paused && m.readyState > 2; return x; };
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get() { return C.on ? song(this).pos : time.get.call(this); }, set(v) { if (C.on) song(this).pos = v; time.set.call(this, v); } });
  Element.prototype.animate = function (...x) { const a = R.animate.apply(this, x); if (C.on) take(a); return a; };
  // Quem acelera uma animação, ou a põe num instante dela, faz isso no relógio de mentira.
  const pace = (a) => C.rate.get(a) ?? 1;
  const faster = Animation.prototype.updatePlaybackRate;
  Animation.prototype.updatePlaybackRate = function (r) { if (!C.on || !C.anims.has(this)) return faster.call(this, r); const now = (C.t - C.anims.get(this)) * pace(this); C.rate.set(this, r); C.anims.set(this, C.t - now / r); };
  const head = Object.getOwnPropertyDescriptor(Animation.prototype, 'currentTime');
  Object.defineProperty(Animation.prototype, 'currentTime', { get() { return head.get.call(this); }, set(v) { if (C.on && !C.own && C.anims.has(this)) C.anims.set(this, C.t - v / pace(this)); head.set.call(this, v); } });
  // Quem marca a hora de começar de uma animação a marca no relógio de mentira.
  const at = Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime');
  Object.defineProperty(Animation.prototype, 'startTime', { get() { return C.on && C.anims.has(this) ? C.anims.get(this) : at.get.call(this); }, set(v) { if (!C.on || v == null) return at.set.call(this, v); C.anims.set(this, v); this.pause(); this.currentTime = Math.max(0, C.t - v); } });
  C.start = () => {
    C.t = C.t0 = R.now(); C.d0 = R.date(); C.on = true;
    for (const x of C.timers.values()) R.ct(x.real);
    for (const x of C.rafs.values()) R.caf(x.real);
    for (const a of document.getAnimations()) take(a);
  };
  C.stop = () => {
    for (const a of C.anims.keys()) if (a.playState === 'paused' && !held(a)) a.play();
    for (const [m, x] of songs) { song(m); if (m.currentSrc) time.set.call(m, x.pos); }
    songs.clear();
    C.anims.clear(); C.on = false;
    const skew = R.now() - C.t;
    for (const [id, x] of C.timers) { x.due += skew; arm(id); }
    for (const id of C.rafs.keys()) armRaf(id);
  };
  C.step = async (ms) => {
    C.t += ms;
    for (const [id, x] of [...C.timers].sort((a, b) => a[1].due - b[1].due)) {
      if (x.due > C.t || !C.timers.has(id)) continue;
      if (x.every != null) x.due += x.every; else C.timers.delete(id);
      try { x.fn(...x.args); } catch (e) { console.error(e); }
    }
    await null;
    const now = [...C.rafs]; C.rafs.clear();
    for (const [, x] of now) x.fn(C.t);
    for (const a of document.getAnimations()) take(a);
    for (const [a, at] of C.anims) {
      if (a.playState === 'idle' || a.playState === 'finished') { C.anims.delete(a); continue; }
      if (held(a)) { C.anims.set(a, C.t - (+a.currentTime || 0)); continue; }
      const end = a.effect.getComputedTiming().endTime, t = (C.t - at) * pace(a);
      if (t >= end) { a.finish(); C.anims.delete(a); } else { C.own = true; a.currentTime = t; C.own = false; }
    }
    await new Promise((ok) => { const ch = new MessageChannel(); ch.port1.onmessage = ok; ch.port2.postMessage(0); });
  };
};

