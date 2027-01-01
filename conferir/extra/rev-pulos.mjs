// Um toque em Próxima avança várias? Mede, no celular seis vezes mais lento e com uma coleção grande, quanto a tela demora a
// responder, e conta as músicas em cada caso em que a lista pode passar por cima de alguma. Só mostra; não aprova nem reprova.
//   node tests/rev-pulos.mjs [albuns] [faixas]
import { start, PHONE } from './navegador.mjs';
const [A, F] = [+(process.argv[2] || 120), +(process.argv[3] || 10)];
const t = await start({ expected: /./ });
const g = await t.open('celular', PHONE);
const { p, js } = g;
const cdp = await p.context().newCDPSession(p);
const cpu = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate });
const say = (k, v) => console.log(k.padEnd(58), typeof v === 'string' ? v : JSON.stringify(v));
await js(async ([A, F]) => {
  const enc = new TextEncoder();
  window.wav = (hz, tags, secs = 6, rate = 8000) => {
    const len = Math.round(rate * secs);
    const parts = Object.entries(tags).map(([k, v]) => { const b = enc.encode(v + '\0'); const n = b.length + (b.length & 1); const o = new Uint8Array(8 + n); o.set(enc.encode(k)); new DataView(o.buffer).setUint32(4, b.length, true); o.set(b, 8); return o; });
    const info = parts.reduce((n, x) => n + x.length, 4);
    const out = new Uint8Array(52 + info + len * 2), d = new DataView(out.buffer);
    const w = (o, x) => out.set(enc.encode(x), o);
    w(0, 'RIFF'); d.setUint32(4, out.length - 8, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
    w(36, 'LIST'); d.setUint32(40, info, true); w(44, 'INFO');
    let at = 48; for (const x of parts) { out.set(x, at); at += x.length; }
    w(at, 'data'); d.setUint32(at + 4, len * 2, true); at += 8;
    for (let i = 0; i < len; i++) d.setInt16(at + i * 2, Math.sin((i / rate) * hz * 6.2832) * 6000, true);
    return out;
  };
  const cover = async (i) => {
    const c = document.createElement('canvas'); c.width = c.height = 900; const x = c.getContext('2d');
    x.fillStyle = `hsl(${(i * 47) % 360} 60% 45%)`; x.fillRect(0, 0, 900, 900);
    for (let k = 0; k < 40; k++) { x.fillStyle = `hsl(${(i * 31 + k * 9) % 360} 70% ${30 + (k % 5) * 10}%)`; x.fillRect((k * 173) % 900, (k * 97 + i * 13) % 900, 160, 120); }
    return new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))], 'cover.jpg', { type: 'image/jpeg' });
  };
  const files = [];
  const two = (n) => String(n).padStart(2, '0');
  for (let a = 0; a < A; a++) {
    files.push({ path: `Coleção/CD ${two(a)}/cover.jpg`, file: await cover(a) });
    for (let f = 1; f <= F; f++) files.push({ path: `Coleção/CD ${two(a)}/${two(f)}.wav`, file: new File([wav(150 + a * 3 + f * 20, { INAM: `Faixa ${f} do ${two(a)}`, IART: 'Banda ' + (a % 30), IPRD: 'CD ' + two(a), ITRK: String(f) })], two(f) + '.wav', { type: 'audio/wav', lastModified: 1.7e12 + a * 100 + f }) });
  }
  await V.lib.importEntries(files);
  await V.lib.checkFiles?.();
  const [P, L] = [V.player, V.lib];
  window.moves = [];
  window.num = (id = P.current) => { const a = L.albums.get(L.albumOf.get(id)); return a ? a.title + '/' + (a.tracks.indexOf(id) + 1) : '?'; };
  V.on('track', (x) => x && moves.push(num(x.id)));
  window.cd = (a) => [...L.albums.values()].find((x) => x.title === 'CD ' + two(a));
  window.bem = async () => { for (let i = 0; i < 500 && !(P.isPlaying() && P.time() > 0.05); i++) await V.u.sleep(20); };
  window.toasts = () => [...document.querySelectorAll('.toast')].map((x) => x.textContent.trim().replace(/\s+/g, ' '));
  window.evs = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'click' || e.name === 'pointerup') evs.push([e.name, Math.round(e.duration), Math.round(e.processingStart - e.startTime)]); }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  window.longs = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(Math.round(e.duration)); }).observe({ type: 'longtask' });
  V.ui.settings.visual = 'tocando';
  V.fluxo.show(true, { instant: true });
  V.fluxo.visual('tocando');
}, [A, F]);
say('versão', await js(() => V.versao));
say('músicas', await js(() => V.lib.tracks.size));
const clear = () => js(() => { moves.length = evs.length = longs.length = 0; document.querySelectorAll('.toast').forEach((x) => x.remove()); });
const tap = async (what, ms = 2500) => {
  await clear();
  await p.tap('#fx-next');
  await p.waitForTimeout(ms);
  say(what, await js(() => ({ moves, clique: evs.filter((e) => e[0] === 'click').map((e) => e.slice(1)), longas: longs.slice(0, 12), avisos: toasts() })));
};
// ---- a resposta da tela
for (const rate of [1, 6]) {
  await cpu(rate);
  await js(async () => { V.player.setShuffle(false); V.ui.playCtx('album:' + cd(3).id, { index: 0 }); await bem(); });
  await p.waitForTimeout(3000);
  await tap(`CPU ${rate}x, no mesmo CD`);
  await tap(`CPU ${rate}x, no mesmo CD`);
  await js(async () => { V.ui.playCtx('songs', { shuffle: true }); await bem(); });
  await p.waitForTimeout(3000);
  for (let i = 0; i < 3; i++) await tap(`CPU ${rate}x, para outro CD`);
}
// ---- com músicas entrando e sendo conferidas
await js(async () => {
  V.player.setShuffle(false); V.ui.playCtx('album:' + cd(5).id, { index: 0 }); await bem();
  window.entra = V.lib.importEntries(Array.from({ length: 150 }, (_, i) => ({ path: `Nova/CD N${(i / 10) | 0}/${i}.wav`, file: new File([wav(300 + i, { INAM: 'Nova ' + i, IART: 'Outra', IPRD: 'CD N' + ((i / 10) | 0) }, 20, 44100)], i + '.wav', { type: 'audio/wav', lastModified: 1.71e12 + i }) })));
});
for (let i = 0; i < 4; i++) await tap('CPU 6x, com músicas entrando', 1500);
await js(() => entra);
for (let i = 0; i < 4; i++) await tap('CPU 6x, logo depois, com a conferência', 1500);
await cpu(1);
await js(() => V.lib.checkFiles?.());
// ---- o que faz passar por cima
const zero = (a = 7) => js(async (a) => { V.player.setShuffle(false); V.ui.playCtx('album:' + cd(a).id, { index: 1 }); await bem(); }, a);
for (const [what, times] of [['a leitura do arquivo falha 1 vez', 1], ['a leitura falha 2 vezes', 2], ['a leitura falha 3 vezes', 3]]) {
  await zero();
  await js((n) => { const real = V.lib.getFile; let k = 0; V.lib.getFile = async (...x) => { if (k++ < n) { await V.u.sleep(30); throw Object.assign(new Error('x'), { code: 'read' }); } return real(...x); }; window.undo = () => (V.lib.getFile = real); }, times);
  await tap(what);
  await js(() => undo());
}
await zero();
await js(() => { const c = V.player.ctx; for (const k of [2, 3, 4]) V.lib.tracks.get(c.ids[k]).codec = 'XYZ'; const real = V.lib.playable; V.lib.playable = (x) => x.codec !== 'XYZ' && real(x); });
await tap('três que o navegador não toca, 1ª vez');
await zero();
await tap('três que o navegador não toca, 2ª vez');
// um arquivo cortado, ou que acaba assim que começa
await js(async () => {
  const f = (i, secs, cut) => { const b = wav(400 + i * 30, { INAM: 'Curta ' + i, IART: 'Z', IPRD: 'Curtas', ITRK: String(i) }, secs); return { path: `Curtas/${i}.wav`, file: new File([cut ? b.slice(0, cut) : b], i + '.wav', { type: 'audio/wav', lastModified: 1.72e12 + i }) }; };
  await V.lib.importEntries([f(1, 6), f(2, 6, 400), f(3, 6, 300), f(4, 6)]);
  await V.lib.checkFiles?.();
  V.ui.playCtx('album:' + [...V.lib.albums.values()].find((x) => x.title === 'Curtas').id, { index: 0 }); await bem();
});
await tap('a 2 e a 3 cortadas no começo');
// ---- o aleatório que ficou ligado
await js(async () => { V.player.setShuffle(false); V.ui.playCtx('songs', { shuffle: true }); await bem(); });
await clear();
await js(async () => { V.ui.playCtx('album:' + cd(9).id, { first: true }); await bem(); });
for (let i = 0; i < 4; i++) { await p.tap('#fx-next'); await p.waitForTimeout(900); }
say('depois de "Tocar tudo no aleatório", Ouvir um CD e 4 toques', await js(() => ({ moves, aleatorio: V.player.shuffle })));
await js(() => V.fluxo.show(false, { instant: true }));
await g.close();
process.exit(0);
