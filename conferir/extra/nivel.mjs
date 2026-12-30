// O nível de cada som do aparelho, como o ouvido o percebe: o pico; o trecho de 100 ms mais forte, com o peso K (ITU-R BS.1770); e
// o mesmo só com o que o alto-falante de um celular reproduz (acima de 500 Hz). E o das músicas de exemplo, na mesma régua.
import { start, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('nivel', { ...t.devices[PHONE] });
const r = await g.js(async () => {
  const R = 48000, db = (x) => +(10 * Math.log10(x + 1e-12)).toFixed(1);
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const loud = (d, secs) => { const n = R * secs | 0; let s = 0, best = 0; for (let i = 0; i < d.length; i++) { s += d[i] ** 2 - (i >= n ? d[i - n] ** 2 : 0); best = Math.max(best, s / n); } return db(best) - .7; };
  const render = async (secs, make) => {
    const c = new OfflineAudioContext(3, R * secs, R), m = c.createChannelMerger(3), src = c.createGain();
    const f = (type, hz, gain = 0, q = .7071) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.gain.value = gain; b.Q.value = q; return b; };
    m.connect(c.destination);
    src.connect(m, 0, 0);
    const k = src.connect(f('highshelf', 1500, 4)).connect(f('highpass', 38, 0, -6)); k.connect(m, 0, 1);
    k.connect(f('highpass', 500, 0, -5.3)).connect(f('highpass', 500, 0, 2.3)).connect(m, 0, 2);
    await make(c, src);
    const b = await c.startRendering();
    return [0, 1, 2].map((i) => b.getChannelData(i));
  };
  const out = {};
  const list = [['abre'], ['solta'], ['assenta'], ['tampa'], ['giro', 1], ['laser', 5], ['laser', 3], ['tecla'], ['freia', .7], ['freia', .6], ['caixa']];
  for (const [name, how] of list) {
    const a = [];
    for (let i = 0; i < 15; i++) {
      const [x, k, ph] = await render(2.2, (c, o) => { const kit = V.ruidos.kit(c, o); kit[name]?.(.6, how); });
      let p = 0; for (const v of x) p = Math.max(p, Math.abs(v));
      a.push([+(20 * Math.log10(p + 1e-9)).toFixed(1), loud(k, .1), loud(k, .4), loud(ph, .1)]);
    }
    out[name + (how ?? '')] = [0, 1, 2, 3].map((i) => +mid(a.map((x) => x[i])).toFixed(1));
  }
  const songs = [];
  for (const s of [...V.lib.tracks.values()].slice(0, 5)) {
    const f = await V.lib.getFile(s).catch(() => null) || await V.lib.getFile(s.id).catch(() => null);
    if (!f) continue;
    const bytes = await (f.file || f).arrayBuffer();
    const buf = await new OfflineAudioContext(1, 1, R).decodeAudioData(bytes);
    const [x, k, ph] = await render(Math.min(40, buf.duration), (c, o) => { const b = c.createBufferSource(); b.buffer = buf; b.connect(o); b.start(); });
    let e = 0, p = 0; for (const v of k) e += v * v; for (const v of x) p = Math.max(p, Math.abs(v));
    songs.push([+(20 * Math.log10(p)).toFixed(1), 'inteira ' + (db(e / k.length) - .7).toFixed(1), loud(k, .1), loud(ph, .1)]);
  }
  return { out, songs, lib: Object.keys(V.lib).filter((k) => /url|file|blob|media/i.test(k)) };
});
console.log('NIVEL [pico, K 100 ms, K 400 ms, celular 100 ms]');
for (const [k, v] of Object.entries(r.out)) console.log(k.padEnd(9), v.join('  '));
console.log('MUSICAS', JSON.stringify(r.songs), r.lib.join());
await g.close(); await t.done();
