// Quanto a importação lê e quanto demora, com arquivos grandes. Compare as versões.
import { start, PC } from './navegador.mjs';
const t = await start();
const g = await t.open('importar', PC);
for (const modo of ['session', 'copy']) console.log(modo, JSON.stringify(await g.js(async (modo) => {
  const wav = (mb, seed) => {
    const len = mb * 1048576; const b = new Uint8Array(len); const d = new DataView(b.buffer);
    const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, len - 8, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true);
    d.setUint32(24, 44100, true); d.setUint32(28, 176400, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len - 44, true);
    for (let i = 44; i < len; i += 4096) b[i] = (i * seed) & 255;
    return b;
  };
  let lido = 0; const real = Blob.prototype.slice, ab = Blob.prototype.arrayBuffer;
  Blob.prototype.arrayBuffer = function () { lido += this.size; return ab.call(this); };
  const files = Array.from({ length: 12 }, (_, i) => ({ path: `X ${modo}/Álbum/${i + 1} Faixa ${modo} ${i + 1}.wav`, file: new File([wav(30, i + 3)], `${i + 1} Faixa ${modo} ${i + 1}.wav`, { type: 'audio/wav', lastModified: 1700000000000 }) }));
  const a = performance.now();
  await V.lib.importEntries(files, { mode: modo });
  const ms = performance.now() - a;
  Blob.prototype.arrayBuffer = ab;
  return { arquivos: 12, MB: 360, 'MB lidos': Math.round(lido / 1048576), segundos: +(ms / 1000).toFixed(2) };
}, modo)));
await t.done();
