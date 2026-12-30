// Filma as passagens quadro a quadro, a 60 por segundo, no app e na prévia, com os mesmos CDs.
//   node filmes.mjs <pasta da versão> <nome> <saida> <celular|computador|previa> <cenas>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { open, PHONE, PC, pw, HERE } from './comum.mjs';
const [root, name, outDir, size, only = ''] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const clock = () => {
  const R = { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), date: Date.now.bind(Date), animate: Element.prototype.animate };
  const C = (window.__clock = { on: false, t: 0, n: 1e6, timers: new Map(), rafs: new Map(), anims: new Map() });
  performance.now = () => (C.on ? C.t : R.now());
  Date.now = () => (C.on ? C.d0 + C.t - C.t0 : R.date());
  const arm = (id) => { const x = C.timers.get(id); x.real = R.st(() => { C.timers.delete(id); if (x.every != null) { x.due = R.now() + x.every; C.timers.set(id, x); arm(id); } x.fn(...x.args); }, Math.max(0, x.due - R.now())); };
  window.setTimeout = (fn, ms = 0, ...args) => { const id = ++C.n; C.timers.set(id, { fn: typeof fn === 'function' ? fn : () => {}, due: performance.now() + (+ms || 0), args }); if (!C.on) arm(id); return id; };
  window.setInterval = (fn, ms = 0, ...args) => { const id = ++C.n; C.timers.set(id, { fn, due: performance.now() + (+ms || 0), args, every: Math.max(4, +ms || 0) }); if (!C.on) arm(id); return id; };
  window.clearTimeout = window.clearInterval = (id) => { const x = C.timers.get(id); if (x) { R.ct(x.real); C.timers.delete(id); } };
  const armRaf = (id) => { const x = C.rafs.get(id); x.real = R.raf((t) => { C.rafs.delete(id); x.fn(t); }); };
  window.requestAnimationFrame = (fn) => { const id = ++C.n; C.rafs.set(id, { fn }); if (!C.on) armRaf(id); return id; };
  window.cancelAnimationFrame = (id) => { const x = C.rafs.get(id); if (x) { R.caf(x.real); C.rafs.delete(id); } };
  const take = (a) => { if (C.anims.has(a) || a.playState === 'idle' || a.playState === 'finished') return; C.anims.set(a, C.t - (+a.currentTime || 0)); a.pause(); };
  Element.prototype.animate = function (...x) { const a = R.animate.apply(this, x); if (C.on) take(a); return a; };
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
    for (const a of C.anims.keys()) if (a.playState === 'paused') a.play();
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
      const end = a.effect.getComputedTiming().endTime, t = C.t - at;
      if (t >= end) { a.finish(); C.anims.delete(a); } else a.currentTime = t;
    }
    await new Promise((ok) => { const ch = new MessageChannel(); ch.port1.onmessage = ok; ch.port2.postMessage(0); });
  };
};

const tema = process.env.TEMA || 'dark';
let p, end;
if (size === 'previa') {
  const srv = http.createServer((q, r) => { const f = path.join(HERE, 'previa', decodeURIComponent(q.url.slice(1)) || 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' }[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0);
  await new Promise((ok) => srv.once('listening', ok));
  const b = await pw.chromium.launch(); const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, colorScheme: 'dark' }); await c.addInitScript(clock);
  p = await c.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForTimeout(900); end = async () => { await b.close(); srv.close(); };
} else ({ p, end } = await open(root, size === 'celular' ? PHONE(390, 844) : PC(1360, 820), { init: clock, tema }));
const sleep = (ms) => p.waitForTimeout(ms);
async function film(scene, ms, act, every = 4) {
  if (only && !only.split(',').includes(scene)) { await act(); await sleep(3500); return; }
  const dir = `/tmp/quadros/${name}-${size}-${scene}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await p.evaluate(() => __clock.start());
  let i = 0; const n = Math.round(ms * 60 / 1000);
  const frame = async () => { await p.evaluate(() => __clock.step(1000 / 60)); await p.screenshot({ path: `${dir}/${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 }); };
  for (let k = 0; k < 8; k++) await frame();
  await act(frame);
  while (i < n) await frame();
  await p.evaluate(() => __clock.stop());
  const file = `${outDir}/${name}-${size}${tema === 'light' ? '-claro' : ''}-${scene}`;
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '60', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-movflags', '+faststart', file + '.mp4'], { stdio: 'inherit' });
  const w = size === 'computador' ? 420 : 230, cols = size === 'computador' ? 5 : 9;
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '60', '-i', `${dir}/%04d.jpg`, '-vf', `select='not(mod(n,${every}))',scale=${w}:-1,tile=${cols}x${Math.ceil(Math.ceil(i / every) / cols)}:padding=4`, '-frames:v', '1', '-q:v', '3', file + '.jpg'], { stdio: 'inherit' });
  console.log('filmado', file, i);
  await sleep(600);
}
const click = (sel) => p.evaluate((s) => { V.fluxo.stir(); V.fluxo.stir(); document.querySelector(s).dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' })); }, sel);
if (size === 'previa') await film('ouvir', 3900, () => p.evaluate(() => { void palco.ouvir(); }));
else {
  const load = '.cd-actions [data-book=load]';
  await p.evaluate(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); }); await sleep(1200);
  const shelf = async (t) => { await p.evaluate((t) => { V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, false); }, t); await sleep(1200); };
  const send = (type, x, y, sel = '#fx-deck') => p.evaluate(([sel, type, x, y]) => { const at = document.elementFromPoint(x, y) || document.querySelector(sel); const e = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: 'touch' }); Object.defineProperty(e, 'timeStamp', { value: performance.now() }); const old = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = () => {}; (type === 'pointerdown' ? at : document.querySelector(sel)).dispatchEvent(e); Element.prototype.setPointerCapture = old; }, [sel, type, x, y]);
  await shelf('Pequenas Órbitas');
  await film('ouvir', 3900, () => click(load));
  await sleep(1500);
  await film('voltar', 1500, () => click('#fx-books'), 3);
  await film('ir', 1500, () => click('#fx-visual'), 3);
  await sleep(500);
  await film('pausa', 2800, () => click('#fx-play'), 8);
  await click('#fx-play'); await sleep(1200);
  // Uma fila com um CD diferente por faixa: arrastar o disco troca de CD.
  await p.evaluate(() => { const ids = [...V.lib.albums.values()].flatMap((a) => a.tracks.slice(0, 1)); return V.player.playContext(ids, 0, { type: 'songs', id: 'songs', name: 'Músicas' }); }); await sleep(2600);
  const x0 = size === 'celular' ? 230 : 720, x1 = size === 'celular' ? 90 : 520, y = 260;
  await film('arrastar', 2200, async (frame) => { await send('pointerdown', x0, y); for (let k = 1; k <= 16; k++) { await send('pointermove', x0 + (x1 - x0) * k / 16, y); if (frame) await frame(); } await send('pointerup', x1, y); }, 3);
  // O player pequeno e os Ajustes, na Clássica.
  if (/mini|ajustes/.test(only)) {
    await p.evaluate(async () => { V.fluxo.show(false); await V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Domingo sem Fim').id, { index: 1 }); V.ui.go('inicio'); }); await sleep(2500);
    const finger = (type, x, y) => p.evaluate(([type, x, y]) => { const el = (window.__on = type === 'touchstart' ? document.elementFromPoint(x, y) : window.__on); const one = new Touch({ identifier: 1, target: el, clientX: x, clientY: y }); const now = type === 'touchend' ? [] : [one]; const e = new TouchEvent(type, { bubbles: true, cancelable: true, touches: now, targetTouches: now, changedTouches: [one] }); Object.defineProperty(e, 'timeStamp', { value: performance.now() }); el.dispatchEvent(e); }, [type, x, y]);
    const box = await p.evaluate(() => { const b = document.querySelector('#bar-title').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await film('mini', 1900, async (frame) => {
      const drag = async (from, to, n) => { await finger('touchstart', from, box[1]); for (let k = 1; k <= n; k++) { const e = k / n; await finger('touchmove', from + (to - from) * e * (2 - e), box[1]); if (frame) await frame(); } await finger('touchend', to, box[1]); };
      await drag(230, 70, 26); for (let k = 0; k < 42; k++) if (frame) await frame(); await drag(110, 250, 22);
    }, 3);
    if (size === 'computador') await p.evaluate(() => V.ui.go('ajustes')); else await p.tap('.tabs [data-nav=ajustes]').catch(() => p.evaluate(() => V.ui.go('ajustes'))); await sleep(900);
    await film('ajustes', 2600, async (frame) => {
      const go = (s) => p.evaluate((s) => document.querySelector(s).click(), s);
      await go('.set-list [data-id=lyr]'); for (let k = 0; k < 62; k++) if (frame) await frame();
      await (size === 'celular' ? go('#back') : go('.set-list [data-id=ui]'));
    }, 4);
  }
}
await end(); process.exit(0);
