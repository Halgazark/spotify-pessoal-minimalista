// Filma as animações da Trilha quadro a quadro, a 60 por segundo, seja qual for a velocidade da máquina: o relógio da página é
// de mentira, anda 1/60 s por vez, e as animações do navegador andam com ele.
//   node filmar.mjs <pasta da versão> <nome> <saida> <celular|computador> [cenas]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const [root, name, outDir, size, only = ''] = process.argv.slice(2);
const { startServer } = await import(pathToFileURL(path.resolve(root, 'tests/servidor.mjs')));
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const { server, port } = await startServer({ root: path.resolve(root) });
const phone = size === 'celular';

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
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const opts = phone ? { ...pw.devices['Galaxy S24'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1360, height: 820 } };
const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: process.env.TEMA || 'dark', ...opts });
await ctx.route(/^https:\/\//, (r) => r.abort());
await ctx.addInitScript(() => { window.__trilhaSync = { relays: [], ice: [] }; });
await ctx.addInitScript(clock);
const p = await ctx.newPage();
p.setDefaultTimeout(30000);
p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.goto(`http://127.0.0.1:${port}/index.html`);
await p.waitForSelector('html.ready');
// As músicas de exemplo ganham um arquivo pronto: compor cada uma levaria segundos.
await p.evaluate(async () => {
  const rate = 8000, len = rate * 60, b = new DataView(new ArrayBuffer(44 + len * 2));
  const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, len * 2, true);
  const wav = new Blob([b.buffer], { type: 'audio/wav' });
  V.demo.render = async () => wav;
  V.ui.settings.visual = 'encarte';
  V.fluxo.show(true, { instant: true });
});
await p.waitForTimeout(900);
const sleep = (ms) => p.waitForTimeout(ms);
const idOf = (t) => p.evaluate((t) => 'album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, t);
const shelf = async (t) => { const id = await idOf(t); await p.evaluate((id) => V.fluxo.encarte.pick(id, false), id); await sleep(900); };
const load = '.cd-actions [data-book=load]';
const click = (sel) => p.evaluate((s) => { V.fluxo.stir(); V.fluxo.stir(); const el = document.querySelector(s); el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' })); }, sel);

async function film(scene, ms, act, { every = 5 } = {}) {
  if (only && !only.split(',').includes(scene)) { await act(true); await sleep(2200); return; }
  const dir = `/tmp/quadros/${name}-${size}-${scene}`;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await p.evaluate(() => __clock.start());
  const n = Math.round(ms * 60 / 1000);
  let i = 0;
  const frame = async () => { await p.evaluate(() => __clock.step(1000 / 60)); await p.screenshot({ path: `${dir}/${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); };
  for (let k = 0; k < 6; k++) await frame();
  await act(false, frame);
  while (i < n) await frame();
  await p.evaluate(() => __clock.stop());
  const file = `${outDir}/${name}-${size}-${scene}`;
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '60', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-crf', '21', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-movflags', '+faststart', file + '.mp4'], { stdio: 'inherit' });
  const w = phone ? 220 : 420, cols = phone ? 9 : 5;
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '60', '-i', `${dir}/%04d.jpg`, '-vf', `select='not(mod(n,${every}))',scale=${w}:-1,tile=${cols}x${Math.ceil(Math.ceil(i / every) / cols)}:padding=4`, '-frames:v', '1', '-q:v', '4', file + '.jpg'], { stdio: 'inherit' });
  console.log('filmado', file, i, 'quadros');
  await sleep(500);
}
// O dedo, no relógio de mentira.
const drag = async (sel, x0, x1, y, frames, frame) => {
  const send = (type, x) => p.evaluate(([sel, type, x, y]) => {
    const at = document.elementFromPoint(x, y) || document.querySelector(sel);
    const e = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: 'touch' });
    Object.defineProperty(e, 'timeStamp', { value: performance.now() });
    const old = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = () => {};
    (type === 'pointerdown' ? at : document.querySelector(sel)).dispatchEvent(e);
    Element.prototype.setPointerCapture = old;
  }, [sel, type, x, y]);
  await send('pointerdown', x0);
  for (let i = 1; i <= frames; i++) { const k = i / frames; await send('pointermove', x0 + (x1 - x0) * k * (2 - k * .6) / 1.4); if (frame) await frame(); }
  await send('pointerup', x1);
};
const Y = phone ? 300 : 330;
await shelf('Café Lunar');
await film('estante', 3000, async (skip, frame) => {
  await drag('#cd-body', phone ? 300 : 800, phone ? 110 : 500, Y, 13, frame);
  if (frame) for (let k = 0; k < 62; k++) await frame();
  await drag('#cd-body', phone ? 320 : 860, phone ? 90 : 420, Y, 8, frame);
});
await shelf('Maré Mansa');
await film('ouvir', 3600, () => click(load), { every: 4 });
await sleep(1200);
await film('voltar', 1700, () => click('#fx-books'), { every: 3 });
await sleep(500);
await film('ir', 1700, () => click('#fx-visual'), { every: 3 });
await sleep(900);
await film('girando', 3000, async () => {}, { every: 10 });
await film('arrastar-disco', 1500, async (skip, frame) => { await drag('#fx-deck', phone ? 200 : 680, phone ? 120 : 560, phone ? 260 : 250, 14, frame); }, { every: 4 });
await sleep(400);
await click('#fx-books'); await sleep(1700);
await film('luz-parada', 5000, async () => {}, { every: 30 });
await shelf('Noite na Cidade');
await film('ouvir-outro', 3000, () => click(load), { every: 3 });
await sleep(1500);
await click('#fx-books'); await sleep(1500);
await shelf('Maré Mansa');
await film('ir-outro', 1400, () => click('#fx-visual'), { every: 3 });
await sleep(700);
await film('voltar-outro', 1400, () => click('#fx-books'), { every: 3 });
await sleep(500);
await film('encarte-abre', 1200, () => click('[data-offset="0"]'), { every: 3 });
await sleep(400);
await film('encarte-fecha', 1200, () => click('#fx-back'), { every: 3 });
await sleep(400);
await p.evaluate((ids) => { V.fluxo.visual('tocando'); }, []);
await sleep(900);
await p.evaluate(() => { const ids = [...V.lib.albums.values()].flatMap((a) => a.tracks.slice(0, 1)); return V.player.playContext(ids, 0, { type: 'songs', id: 'songs', name: 'Músicas' }); });
await sleep(2600);
await film('trocar-disco', 2200, () => click('#fx-next'), { every: 4 });
await sleep(1500);
await p.evaluate(() => { V.fluxo.show(false); V.ui.go('albuns'); });
await sleep(900);
await film('classica-album', 1300, () => click('#view .card [data-go="album"]'), { every: 3 });
await sleep(500);
await film('classica-voltar', 1200, () => p.evaluate(() => V.ui.goBack()), { every: 3 });
await browser.close();
server.close();
process.exit(0);
